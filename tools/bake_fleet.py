#!/usr/bin/env python3
"""Offline 3D fleet baker: converts CC0 Kenney Watercraft, OpenBVE/DirectX
Budapest buses (Volvo 7700A, Ikarus 260), CEE cars, MOL Bubi bike & E-scooter
from /Volumes/T7/Game Assets into compact WebGL2 instanced assets:

    python3 tools/bake_fleet.py   # -> web/data/models/fleet.json + fleet.webp

Raw T7 archives are extracted strictly to a temporary directory and never
committed into the repository. Output matches bake_models.py's schema 100%
so MODEL_VS/MODEL_FS and ShadowMap render them natively in the browser.
"""
import base64, json, math, os, re, struct, subprocess, tempfile, xml.etree.ElementTree as ET, zipfile, zlib
import numpy as np
from PIL import Image, ImageDraw

T7 = "/Volumes/T7/Game Assets"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "data", "models")
CELL, COLS = 256, 8

COMP_FMT = {5120: "<b", 5121: "<B", 5122: "<h", 5123: "<H", 5125: "<I", 5126: "<f"}
TYPE_CNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def _mat4_from_node(node):
    if "matrix" in node:
        return np.array(node["matrix"], dtype=np.float64).reshape((4, 4)).T
    t = node.get("translation", [0.0, 0.0, 0.0])
    s = node.get("scale", [1.0, 1.0, 1.0])
    x, y, z, w = node.get("rotation", [0.0, 0.0, 0.0, 1.0])
    R = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0],
        [0, 0, 0, 1],
    ], dtype=np.float64)
    T = np.eye(4, dtype=np.float64)
    T[:3, 3] = t
    S = np.diag([s[0], s[1], s[2], 1.0])
    return T @ R @ S


def _make_swatch_atlas(colors):
    """Pack a list of RGB(A) tuples into an 8x8 tile grid of 256x256."""
    im = Image.new("RGB", (CELL, CELL), (140, 140, 140))
    dr = ImageDraw.Draw(im)
    step = CELL // 8
    uvs = []
    for idx, rgba in enumerate(colors[:64]):
        r, g, b = [max(0, min(255, int(round(c * 255)))) for c in rgba[:3]]
        cx, cy = (idx % 8) * step, (idx // 8) * step
        dr.rectangle([cx, cy, cx + step - 1, cy + step - 1], fill=(r, g, b))
        uvs.append(((cx + step * 0.5) / CELL, (cy + step * 0.5) / CELL))
    return im, uvs


def _pack_subimages(img_list):
    """Pack N PIL images into a grid inside one CELL x CELL image; return image and (u0,v0,du,dv) rects."""
    im = Image.new("RGB", (CELL, CELL), (180, 180, 180))
    n = max(1, len(img_list))
    g = math.ceil(math.sqrt(n))
    tile = max(8, CELL // g)
    rects = []
    for idx, src in enumerate(img_list):
        gx, gy = idx % g, idx // g
        x0, y0 = gx * tile, gy * tile
        w = h = max(2, tile - 2)
        if src is not None:
            im.paste(src.convert("RGB").resize((w, h), Image.BILINEAR), (x0 + 1, y0 + 1))
        rects.append(((x0 + 1) / CELL, (y0 + 1) / CELL, w / CELL, h / CELL))
    return im, rects


def _load_glb_accessor(j, binary, acc_idx):
    a = j["accessors"][acc_idx]
    bv = j["bufferViews"][a["bufferView"]]
    k = TYPE_CNT[a["type"]]
    fmt = COMP_FMT[a["componentType"]]
    esize = struct.calcsize(fmt) * k
    stride = bv.get("byteStride") or esize
    base_off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    out = np.empty((a["count"], k), dtype=np.float64)
    for i in range(a["count"]):
        out[i] = struct.unpack_from(fmt[0] + fmt[1] * k, binary, base_off + i * stride)
    if a.get("normalized"):
        if a["componentType"] == 5121:
            out /= 255.0
        elif a["componentType"] == 5123:
            out /= 65535.0
        elif a["componentType"] == 5120:
            out = np.maximum(-1.0, out / 127.0)
        elif a["componentType"] == 5122:
            out = np.maximum(-1.0, out / 32767.0)
    return out


def _extract_glb_image(j, binary, img_idx, base_dir):
    img = j["images"][img_idx]
    if "bufferView" in img:
        bv = j["bufferViews"][img["bufferView"]]
        off = bv.get("byteOffset", 0)
        raw = binary[off:off + bv["byteLength"]]
        import io
        return Image.open(io.BytesIO(raw)).convert("RGB")
    uri = img.get("uri", "")
    if uri:
        p = os.path.join(base_dir, uri)
        if os.path.exists(p):
            return Image.open(p).convert("RGB")
    return None


def load_glb(path, mesh_filter=None, swatch_overrides=None, mat_filter=None):
    """Return list of triangles: pos (N,3), nrm (N,3), uv (N,2), and 256x256 cell PIL Image."""
    raw = open(path, "rb").read()
    clen = struct.unpack("<I", raw[12:16])[0]
    j = json.loads(raw[20:20 + clen])
    binary = raw[20 + clen + 8:]
    base_dir = os.path.dirname(path)

    mats = j.get("materials", [])
    imgs = j.get("images", [])
    texs = j.get("textures", [])
    has_tex = False
    mat_tex_idx = []
    mat_colors = []
    for mi, mat in enumerate(mats):
        pbr = mat.get("pbrMetallicRoughness", {})
        bct = pbr.get("baseColorTexture")
        if bct is not None and "index" in bct and bct["index"] < len(texs):
            src_i = texs[bct["index"]].get("source", 0)
            mat_tex_idx.append(src_i)
            has_tex = True
        else:
            mat_tex_idx.append(None)
        col = list(pbr.get("baseColorFactor", [0.75, 0.75, 0.75, 1.0]))
        mname = mat.get("name", "")
        if swatch_overrides and mname in swatch_overrides:
            col = list(swatch_overrides[mname]) + [1.0]
        mat_colors.append(col)

    if not mats:
        mat_colors = [[0.78, 0.78, 0.78, 1.0]]
        mat_tex_idx = [None]

    # Pre-scan scene nodes to see which material indices are actually used by filtered meshes
    nodes = j.get("nodes", [])
    scene_idx = j.get("scene", 0)
    roots = j["scenes"][scene_idx]["nodes"] if j.get("scenes") else list(range(len(nodes)))
    used_mat_indices = set()
    def _scan_mats(ni):
        nd = nodes[ni]
        if "mesh" in nd:
            mesh = j["meshes"][nd["mesh"]]
            mname = mesh.get("name", "")
            if mesh_filter is None or mesh_filter(mname, nd.get("name", "")):
                for prim in mesh["primitives"]:
                    if prim.get("mode", 4) != 4:
                        continue
                    mi = prim.get("material", 0)
                    mat_name = mats[mi].get("name", "") if mi < len(mats) else ""
                    if mat_filter is not None and not mat_filter(mat_name):
                        continue
                    mi = prim.get("material", 0)
                    mat_name = mats[mi].get("name", "") if mi < len(mats) else ""
                    if mat_filter is not None and not mat_filter(mat_name):
                        continue
                    used_mat_indices.add(mi)
        for ch in nd.get("children", []):
            _scan_mats(ch)
    for r in roots:
        _scan_mats(r)
    if not used_mat_indices:
        used_mat_indices = set(range(len(mat_colors)))

    # Build cell image(s) using ONLY images referenced by filtered primitives
    used_imgs = sorted({mat_tex_idx[mi] for mi in used_mat_indices if mi < len(mat_tex_idx) and mat_tex_idx[mi] is not None})
    needs_swatch = any(mi < len(mat_tex_idx) and mat_tex_idx[mi] is None for mi in used_mat_indices)
    if used_imgs and len(used_imgs) == 1 and not needs_swatch:
        cell_im = (_extract_glb_image(j, binary, used_imgs[0], base_dir) or Image.new("RGB", (CELL, CELL), (180, 180, 180)))
        cell_im = cell_im.resize((CELL, CELL), Image.BILINEAR)
        tex_rects = {used_imgs[0]: (0.0, 0.0, 1.0, 1.0)}
        swatch_uvs = [(0.5, 0.5)] * len(mat_colors)
    elif used_imgs:
        packed_imgs = [_extract_glb_image(j, binary, idx, base_dir) for idx in used_imgs]
        swatch_im, swatch_uvs = _make_swatch_atlas(mat_colors)
        all_items = packed_imgs + ([swatch_im] if needs_swatch else [])
        cell_im, rects = _pack_subimages(all_items)
        tex_rects = {idx: rects[k] for k, idx in enumerate(used_imgs)}
        sw_rect = rects[-1] if needs_swatch else (0, 0, 1, 1)
        swatch_uvs = [(sw_rect[0] + u * sw_rect[2], sw_rect[1] + v * sw_rect[3]) for u, v in swatch_uvs]
    else:
        cell_im, swatch_uvs = _make_swatch_atlas(mat_colors)
        tex_rects = {}

    P_list, N_list, U_list = [], [], []

    def walk(ni, parent_M):
        nd = nodes[ni]
        M = parent_M @ _mat4_from_node(nd)
        nmat = np.linalg.inv(M[:3, :3]).T if abs(np.linalg.det(M[:3, :3])) > 1e-12 else np.eye(3)
        if "mesh" in nd:
            mesh = j["meshes"][nd["mesh"]]
            mname = mesh.get("name", "")
            if mesh_filter is None or mesh_filter(mname, nd.get("name", "")):
                for prim in mesh["primitives"]:
                    if prim.get("mode", 4) != 4:
                        continue
                    mi = prim.get("material", 0)
                    mat_name = mats[mi].get("name", "") if mi < len(mats) else ""
                    if mat_filter is not None and not mat_filter(mat_name):
                        continue
                    at = prim["attributes"]
                    pos = _load_glb_accessor(j, binary, at["POSITION"])
                    pos_h = np.hstack([pos, np.ones((len(pos), 1))])
                    wp = (M @ pos_h.T).T[:, :3]
                    if "NORMAL" in at:
                        nrm = _load_glb_accessor(j, binary, at["NORMAL"])
                        wn = (nmat @ nrm.T).T
                        ln = np.linalg.norm(wn, axis=1, keepdims=True)
                        wn = np.where(ln > 1e-8, wn / ln, np.array([0.0, 1.0, 0.0]))
                    else:
                        wn = None
                    if "TEXCOORD_0" in at:
                        uv = _load_glb_accessor(j, binary, at["TEXCOORD_0"])
                    else:
                        uv = np.full((len(pos), 2), 0.5)
                    if "indices" in prim:
                        idx = _load_glb_accessor(j, binary, prim["indices"]).astype(np.int64).ravel()
                    else:
                        idx = np.arange(len(pos), dtype=np.int64)
                    idx = idx[: (len(idx) // 3) * 3]
                    mi = prim.get("material", 0)
                    tidx = mat_tex_idx[mi] if mi < len(mat_tex_idx) else None

                    tri_p = wp[idx]
                    if tidx is not None and tidx in tex_rects:
                        u0, v0, du, dv = tex_rects[tidx]
                        tu = uv[idx]
                        # Clamp [0,1] UVs without wrapping boundary 1.0 -> 0.0; only wrap tiled UVs
                        if tu.min() >= -0.02 and tu.max() <= 1.02:
                            tu_clean = np.clip(tu, 0.002, 0.998)
                        else:
                            tu_clean = np.mod(tu, 1.0)
                        tri_u = np.column_stack([u0 + tu_clean[:, 0] * du, v0 + tu_clean[:, 1] * dv])
                    else:
                        su, sv = swatch_uvs[mi if mi < len(swatch_uvs) else 0]
                        tri_u = np.tile([su, sv], (len(idx), 1))

                    if wn is not None:
                        tri_n = wn[idx]
                    else:
                        t3 = tri_p.reshape(-1, 3, 3)
                        fn = np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0])
                        fln = np.linalg.norm(fn, axis=1, keepdims=True)
                        fn = np.where(fln > 1e-8, fn / fln, np.array([0.0, 1.0, 0.0]))
                        tri_n = np.repeat(fn, 3, axis=0)

                    P_list.append(tri_p)
                    N_list.append(tri_n)
                    U_list.append(tri_u)
        for ch in nd.get("children", []):
            walk(ch, M)

    for r in roots:
        walk(r, np.eye(4, dtype=np.float64))

    return np.vstack(P_list), np.vstack(N_list), np.vstack(U_list), cell_im


def load_openbve_csv(csv_path, tex_dir, bg_tint=None):
    """Parse OpenBVE .csv / .b3d vehicle mesh (left-handed -> right-handed) + packed texture atlas."""
    text = open(csv_path, "r", encoding="latin1", errors="ignore").read().lstrip("\xef\xbb\xbf\ufeff")
    builders = []
    cur = None

    def new_builder():
        return {"V": [], "UV": {}, "F": [], "tex": None, "col": (200, 200, 200), "trans": None}

    def split_args(s):
        # B3D mixes spaces and commas (`Vertex 1, 2, 3` or `Load foo.bmp` or `Transparent 0,0,255`)
        return [p.strip() for p in re.split(r"[,]", s) if p.strip() != ""]

    for raw_line in text.splitlines():
        line = raw_line.split(";")[0].strip()
        if not line:
            continue
        # Parse either `Cmd, arg1, arg2` (CSV) or `[Section]` / `Cmd arg1, arg2` (B3D)
        if line.startswith("[") and line.endswith("]"):
            sec = line[1:-1].strip().lower()
            if sec == "meshbuilder":
                cur = new_builder()
                builders.append(cur)
            continue
        m_cmd = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)\s*(?:,\s*(.*)|\s+(.*)|)$", line)
        if not m_cmd:
            continue
        cmd = m_cmd.group(1).lower()
        rest = (m_cmd.group(2) if m_cmd.group(2) is not None else (m_cmd.group(3) or "")).strip()
        args = split_args(rest)
        if cmd == "createmeshbuilder":
            cur = new_builder()
            builders.append(cur)
        elif cur is None:
            continue
        elif cmd in ("addvertex", "vertex") and len(args) >= 3:
            try:
                cur["V"].append([float(args[0]), float(args[1]), float(args[2])])
            except ValueError:
                pass
        elif cmd in ("addface", "addface2", "face", "face2") and len(args) >= 3:
            try:
                idxs = [int(float(a)) for a in args if a != ""]
            except ValueError:
                continue
            dbl = cmd in ("addface2", "face2")
            for k in range(1, len(idxs) - 1):
                # Flip winding because X is mirrored (-x) from OpenBVE left-handed
                cur["F"].append((idxs[0], idxs[k + 1], idxs[k]))
                if dbl:
                    cur["F"].append((idxs[0], idxs[k], idxs[k + 1]))
        elif cmd in ("loadtexture", "load") and rest:
            # Handle optional day/night 2nd arg: `LoadTexture a.png, b.png`
            tname = rest.split(",")[0].strip().strip('"').replace("\\", "/")
            if tname:
                cur["tex"] = tname
        elif cmd in ("setcolor", "color") and len(args) >= 3:
            try:
                cur["col"] = (int(float(args[0])), int(float(args[1])), int(float(args[2])))
            except ValueError:
                pass
        elif cmd in ("setdecaltransparentcolor", "transparent") and len(args) >= 3:
            try:
                cur["trans"] = (int(float(args[0])), int(float(args[1])), int(float(args[2])))
            except ValueError:
                pass
        elif cmd in ("settexturecoordinates", "coordinates") and len(args) >= 3:
            try:
                cur["UV"][int(float(args[0]))] = (float(args[1]), float(args[2]))
            except ValueError:
                pass
        elif cmd == "cube" and len(args) >= 3:
            hx, hy, hz = float(args[0]), float(args[1]), float(args[2])
            base = len(cur["V"])
            for sx in (-hx, hx):
                for sy in (-hy, hy):
                    for sz in (-hz, hz):
                        cur["V"].append([sx, sy, sz])
            for q in [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]:
                a, b, c, d = [base + i for i in q]
                cur["F"].extend([(a, c, b), (a, d, c)])
        elif cmd == "cylinder" and len(args) >= 4:
            n_seg = max(4, min(24, int(float(args[0]))))
            r1, r2, h = float(args[1]), float(args[2]), float(args[3])
            base = len(cur["V"])
            for k in range(n_seg):
                th = 2.0 * math.pi * k / n_seg
                ct, st = math.cos(th), math.sin(th)
                cur["V"].append([r1 * ct, h * 0.5, r1 * st])
                cur["V"].append([r2 * ct, -h * 0.5, r2 * st])
            for k in range(n_seg):
                nk = (k + 1) % n_seg
                t0, b0 = base + k * 2, base + k * 2 + 1
                t1, b1 = base + nk * 2, base + nk * 2 + 1
                cur["F"].extend([(t0, b0, b1), (t0, b1, t1)])
                if k > 0 and k + 1 < n_seg:
                    cur["F"].append((base, base + k * 2, base + nk * 2))
                    cur["F"].append((base + 1, base + nk * 2 + 1, base + k * 2 + 1))
        elif cmd == "translate" and len(args) >= 3:
            dx, dy, dz = float(args[0]), float(args[1]), float(args[2])
            for v in cur["V"]:
                v[0] += dx; v[1] += dy; v[2] += dz
        elif cmd == "scale" and len(args) >= 3:
            sx, sy, sz = float(args[0]), float(args[1]), float(args[2])
            for v in cur["V"]:
                v[0] *= sx; v[1] *= sy; v[2] *= sz
        elif cmd == "rotate" and len(args) >= 4:
            rx, ry, rz, ang = float(args[0]), float(args[1]), float(args[2]), math.radians(float(args[3]))
            ln = math.hypot(rx, ry, rz) or 1.0
            ux, uy, uz = rx / ln, ry / ln, rz / ln
            ca, sa = math.cos(ang), math.sin(ang)
            ic = 1.0 - ca
            R = np.array([
                [ca + ux*ux*ic, ux*uy*ic - uz*sa, ux*uz*ic + uy*sa],
                [uy*ux*ic + uz*sa, ca + uy*uy*ic, uy*uz*ic - ux*sa],
                [uz*ux*ic - uy*sa, uz*uy*ic + ux*sa, ca + uz*uz*ic],
            ])
            for v in cur["V"]:
                nv = R @ np.array(v)
                v[0], v[1], v[2] = float(nv[0]), float(nv[1]), float(nv[2])

    # Recursive case-insensitive lookup under tex_dir AND mesh parent dir
    tex_map_files = {}
    search_roots = list({os.path.abspath(tex_dir), os.path.abspath(os.path.dirname(csv_path))})
    for sr in search_roots:
        for dp, _, fns in os.walk(sr):
            for f in fns:
                fp = os.path.join(dp, f)
                rel = os.path.relpath(fp, sr).replace("\\", "/").lower()
                tex_map_files.setdefault(rel, fp)
                tex_map_files.setdefault(f.lower(), fp)

    def resolve_tex(raw_t):
        if not raw_t:
            return None
        k = raw_t.lower()
        return tex_map_files.get(k) or tex_map_files.get(os.path.basename(k))

    used_tex = sorted({b["tex"].lower() for b in builders if resolve_tex(b["tex"])})
    used_cols = sorted({b["col"] for b in builders if not resolve_tex(b["tex"])})

    items = []
    tex_idx = {}
    trans_for_tex = {}
    for b in builders:
        if b["tex"] and b["trans"]:
            trans_for_tex[b["tex"].lower()] = b["trans"]
    for tn in used_tex:
        tex_idx[tn] = len(items)
        arr = np.asarray(Image.open(resolve_tex(tn)).convert("RGB")).copy()
        # Strip OpenBVE SetDecalTransparentColor magenta / custom chroma-key to dark undercarriage grey
        tr = trans_for_tex.get(tn)
        if tr:
            ck = (np.abs(arr[..., 0].astype(int) - tr[0]) < 28) & (np.abs(arr[..., 1].astype(int) - tr[1]) < 28) & (np.abs(arr[..., 2].astype(int) - tr[2]) < 28)
            arr[ck] = [24, 26, 30]
        mag = (arr[..., 0] > 185) & (arr[..., 1] < 85) & (arr[..., 2] > 185)
        arr[mag] = [26, 28, 32]
        items.append(Image.fromarray(arr))
    col_idx = {}
    for c in used_cols:
        col_idx[c] = len(items)
        items.append(Image.new("RGB", (16, 16), c))

    cell_im, rects = _pack_subimages(items)

    P_list, N_list, U_list = [], [], []
    for b in builders:
        V = b["V"]
        if not V or not b["F"]:
            continue
        tn = b["tex"].lower() if resolve_tex(b["tex"]) else None
        if tn and tn in tex_idx:
            u0, v0, du, dv = rects[tex_idx[tn]]
        else:
            u0, v0, du, dv = rects[col_idx[b["col"]]]
            u0 += du * 0.5; v0 += dv * 0.5; du = 0.0; dv = 0.0
        for a, b_i, c in b["F"]:
            if max(a, b_i, c) >= len(V) or min(a, b_i, c) < 0:
                continue
            # Flip X for left->right handedness
            pa = np.array([-V[a][0], V[a][1], V[a][2]], dtype=np.float64)
            pb = np.array([-V[b_i][0], V[b_i][1], V[b_i][2]], dtype=np.float64)
            pc = np.array([-V[c][0], V[c][1], V[c][2]], dtype=np.float64)
            fn = np.cross(pb - pa, pc - pa)
            fl = np.linalg.norm(fn)
            if fl < 1e-9:
                continue
            fn /= fl
            for idx, pt in ((a, pa), (b_i, pb), (c, pc)):
                P_list.append(pt)
                N_list.append(fn)
                uu, vv = b["UV"].get(idx, (0.5, 0.5))
                uu = max(0.0, min(1.0, uu % 1.0 if uu > 1.0 or uu < 0.0 else uu))
                vv = max(0.0, min(1.0, vv % 1.0 if vv > 1.0 or vv < 0.0 else vv))
                U_list.append([u0 + uu * du, v0 + vv * dv])

    return np.array(P_list), np.array(N_list), np.array(U_list), cell_im


def load_collada_dae(zip_path):
    """Parse COLLADA .dae inside a SketchUp/KMZ zip (e.g. Combino Supra Budapest)."""
    import io as _io
    ns = {"c": "http://www.collada.org/2005/11/COLLADASchema"}
    with zipfile.ZipFile(zip_path) as zf:
        dae_name = next(n for n in zf.namelist() if n.lower().endswith(".dae"))
        root = ET.fromstring(zf.read(dae_name))
        imgs_by_id = {}
        for im_el in root.findall(".//c:library_images/c:image", ns):
            init = im_el.find("c:init_from", ns)
            if init is not None and init.text:
                imgs_by_id[im_el.attrib["id"]] = init.text.strip()
        eff_tex = {}
        eff_col = {}
        for ef in root.findall(".//c:library_effects/c:effect", ns):
            eid = ef.attrib["id"]
            params = {}
            for np_el in ef.findall(".//c:newparam", ns):
                sid = np_el.attrib.get("sid")
                surf = np_el.find("c:surface/c:init_from", ns)
                s2d = np_el.find("c:sampler2D/c:source", ns)
                if surf is not None and surf.text:
                    params[sid] = ("img", surf.text.strip())
                elif s2d is not None and s2d.text:
                    params[sid] = ("samp", s2d.text.strip())
            tex = ef.find(".//c:diffuse/c:texture", ns)
            col_el = ef.find(".//c:diffuse/c:color", ns)
            if tex is not None:
                ref = tex.attrib.get("texture", "")
                if ref in params and params[ref][0] == "samp":
                    ref = params[ref][1]
                if ref in params and params[ref][0] == "img":
                    ref = params[ref][1]
                eff_tex[eid] = imgs_by_id.get(ref)
            elif col_el is not None and col_el.text:
                rgba = [float(x) for x in col_el.text.split()[:3]]
                eff_col[eid] = tuple(max(0, min(255, int(c * 255))) for c in rgba)
        mat_eff = {}
        for mt in root.findall(".//c:library_materials/c:material", ns):
            ie = mt.find("c:instance_effect", ns)
            if ie is not None:
                mat_eff[mt.attrib["id"]] = ie.attrib.get("url", "").lstrip("#")

        geom_map = {g.attrib["id"]: g for g in root.findall(".//c:library_geometries/c:geometry", ns)}
        up_el = root.find(".//c:asset/c:up_axis", ns)
        z_up = up_el is not None and up_el.text.strip().upper() == "Z_UP"

        # Gather all used textures & fallback flat colors first
        used_imgs, used_cols = set(), set()
        for eid in mat_eff.values():
            if eid in eff_tex and eff_tex[eid] and eff_tex[eid] in zf.namelist():
                used_imgs.add(eff_tex[eid])
            else:
                used_cols.add(eff_col.get(eid, (215, 175, 22)))
        used_imgs = sorted(used_imgs)
        used_cols = sorted(used_cols)
        items = []
        img_idx = {}
        for nm in used_imgs:
            img_idx[nm] = len(items)
            items.append(Image.open(_io.BytesIO(zf.read(nm))).convert("RGB"))
        col_idx = {}
        for c in used_cols or [(215, 175, 22)]:
            col_idx[c] = len(items)
            items.append(Image.new("RGB", (16, 16), c))
        cell_im, rects = _pack_subimages(items)

        P_list, N_list, U_list = [], [], []
        def parse_node(nd, M):
            mat_el = nd.find("c:matrix", ns)
            if mat_el is not None and mat_el.text:
                L = np.fromstring(mat_el.text, sep=" ").reshape(4, 4)
                M = M @ L
            for ig in nd.findall("c:instance_geometry", ns):
                gid = ig.attrib.get("url", "").lstrip("#")
                g = geom_map.get(gid)
                if g is None:
                    continue
                sym_map = {}
                for bm in ig.findall(".//c:instance_material", ns):
                    sym_map[bm.attrib.get("symbol", "")] = bm.attrib.get("target", "").lstrip("#")
                mesh = g.find("c:mesh", ns)
                if mesh is None:
                    continue
                sources = {s.attrib["id"]: np.fromstring(s.find("c:float_array", ns).text, sep=" ")
                           for s in mesh.findall("c:source", ns) if s.find("c:float_array", ns) is not None and s.find("c:float_array", ns).text}
                verts_id = mesh.find("c:vertices/c:input", ns).attrib.get("source", "").lstrip("#")
                for tri_el in mesh.findall("c:triangles", ns):
                    cnt = int(tri_el.attrib.get("count", 0))
                    if cnt == 0:
                        continue
                    inps = tri_el.findall("c:input", ns)
                    stride = max((int(el.attrib.get("offset", 0)) for el in inps), default=0) + 1
                    p_off = next((int(el.attrib.get("offset", 0)) for el in inps if el.attrib.get("semantic") == "VERTEX"), 0)
                    uv_el = next((el for el in inps if el.attrib.get("semantic") == "TEXCOORD"), None)
                    uv_off = int(uv_el.attrib.get("offset", 0)) if uv_el is not None else -1
                    uv_src = uv_el.attrib.get("source", "").lstrip("#") if uv_el is not None else ""
                    pos_arr = sources[verts_id].reshape(-1, 3)
                    wp = (M @ np.hstack([pos_arr, np.ones((len(pos_arr), 1))]).T).T[:, :3]
                    if z_up:
                        wp = np.column_stack([wp[:, 0], wp[:, 2], -wp[:, 1]])
                    uv_arr = sources[uv_src].reshape(-1, 2) if uv_src in sources else None
                    idx = np.fromstring(tri_el.find("c:p", ns).text, dtype=np.int64, sep=" ").reshape(-1, stride)
                    mid = sym_map.get(tri_el.attrib.get("material", ""), "")
                    eid = mat_eff.get(mid, "")
                    img_n = eff_tex.get(eid)
                    if img_n and img_n in img_idx:
                        u0, v0, du, dv = rects[img_idx[img_n]]
                    else:
                        c_val = eff_col.get(eid, (215, 175, 22))
                        u0, v0, du, dv = rects[col_idx[c_val]]
                        u0 += du * 0.5; v0 += dv * 0.5; du = 0.0; dv = 0.0
                    tp = wp[idx[:, p_off]].reshape(-1, 3, 3)
                    fn = np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0])
                    fl = np.linalg.norm(fn, axis=1, keepdims=True)
                    valid = fl[:, 0] > 1e-9
                    if not np.any(valid):
                        continue
                    tp = tp[valid]
                    fn = np.repeat(fn[valid] / fl[valid], 3, axis=0)
                    P_list.append(tp.reshape(-1, 3))
                    N_list.append(fn)
                    if uv_arr is not None and uv_off >= 0 and du > 0:
                        u_idx = idx[:, uv_off].reshape(-1, 3)[valid].ravel()
                        tu = uv_arr[np.clip(u_idx, 0, len(uv_arr) - 1)]
                        uu = np.where((tu[:, 0] >= -0.02) & (tu[:, 0] <= 1.02), np.clip(tu[:, 0], 0.002, 0.998), np.mod(tu[:, 0], 1.0))
                        vv = 1.0 - np.where((tu[:, 1] >= -0.02) & (tu[:, 1] <= 1.02), np.clip(tu[:, 1], 0.002, 0.998), np.mod(tu[:, 1], 1.0))
                        U_list.append(np.column_stack([u0 + uu * du, v0 + vv * dv]))
                    else:
                        U_list.append(np.tile([u0, v0], (len(tp) * 3, 1)))
            for ch in nd.findall("c:node", ns):
                parse_node(ch, M)
        for ch in root.findall(".//c:visual_scene/c:node", ns):
            parse_node(ch, np.eye(4, dtype=np.float64))
    return np.vstack(P_list), np.vstack(N_list), np.vstack(U_list), cell_im


def load_directx_x(x_path, tex_dir):
    """Parse DirectX ASCII xof 0303txt mesh + materials + TextureFilename."""
    txt = open(x_path, "r", encoding="latin1", errors="ignore").read()
    m_mesh = list(re.finditer(r"Mesh\s*\{\s*(\d+)\s*;", txt))
    if not m_mesh:
        raise ValueError(f"No Mesh block in {x_path}")
    # Take the concrete Mesh block (skip template definition)
    start = m_mesh[-1].end()
    nv = int(m_mesh[-1].group(1))

    # Extract brace-balanced Mesh block
    depth = 1
    pos = start
    while pos < len(txt) and depth > 0:
        if txt[pos] == "{": depth += 1
        elif txt[pos] == "}": depth -= 1
        pos += 1
    body = txt[start:pos]

    # Vertices end at `;;`
    v_end = body.find(";;")
    v_nums = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", body[:v_end])]
    verts = np.array(v_nums[: nv * 3], dtype=np.float64).reshape((nv, 3))
    # Flip X left->right handedness
    verts[:, 0] = -verts[:, 0]

    # Next integer after `;;` is nFaces
    after_v = body[v_end + 2:]
    m_nf = re.search(r"(\d+)\s*;", after_v)
    nf = int(m_nf.group(1))
    f_sec = after_v[m_nf.end():]
    f_end = f_sec.find(";;")
    face_lines = f_sec[:f_end + 1]
    faces = []
    for fm in re.finditer(r"(\d+)\s*;([^;]+);", face_lines):
        cnt = int(fm.group(1))
        idxs = [int(x) for x in re.findall(r"\d+", fm.group(2))][:cnt]
        for k in range(1, len(idxs) - 1):
            faces.append((idxs[0], idxs[k + 1], idxs[k]))  # reverse winding for flipped X
        if len(faces) > 60000:
            break

    # Map original polygon index -> list of triangles for material assignment
    poly_tris = []
    t_cursor = 0
    for fm in re.finditer(r"(\d+)\s*;([^;]+);", face_lines):
        cnt = int(fm.group(1))
        n_sub = max(0, cnt - 2)
        poly_tris.append((t_cursor, t_cursor + n_sub))
        t_cursor += n_sub

    # Parse MeshTextureCoords
    uvs = np.full((nv, 2), 0.5, dtype=np.float64)
    m_uv = re.search(r"MeshTextureCoords\s*\{\s*(\d+)\s*;", body)
    if m_uv:
        u_sec = body[m_uv.end():]
        u_end = u_sec.find(";;")
        u_nums = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", u_sec[:u_end])]
        nu = min(nv, int(m_uv.group(1)), len(u_nums) // 2)
        uvs[:nu] = np.array(u_nums[: nu * 2], dtype=np.float64).reshape((nu, 2))

    # Parse MeshMaterialList + Material blocks
    face_mats = [0] * len(poly_tris)
    mat_textures = []
    m_ml = re.search(r"MeshMaterialList\s*\{\s*(\d+)\s*;\s*(\d+)\s*;", body)
    if m_ml:
        n_mats = int(m_ml.group(1))
        n_fm = int(m_ml.group(2))
        ml_sec = body[m_ml.end():]
        ml_end = ml_sec.find(";")
        f_list = [int(x) for x in re.findall(r"\d+", ml_sec[:ml_end])][:n_fm]
        for pi, mi in enumerate(f_list):
            if pi < len(face_mats):
                face_mats[pi] = mi
        for mm in re.finditer(r"Material\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}", ml_sec):
            mb = mm.group(1)
            tf = re.search(r'TextureFilename\s*\{\s*"([^"]+)"', mb)
            nums = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", mb.split(";")[0])]
            col = tuple(max(0, min(255, int(c * 255))) for c in (nums[:3] if len(nums) >= 3 else [0.7, 0.7, 0.7]))
            mat_textures.append((tf.group(1) if tf else None, col))

    files_ci = {f.lower(): os.path.join(tex_dir, f) for f in os.listdir(tex_dir)}
    items = []
    for tname, col in mat_textures or [(None, (180, 180, 180))]:
        if tname and os.path.basename(tname).lower() in files_ci:
            items.append(Image.open(files_ci[os.path.basename(tname).lower()]).convert("RGB"))
        else:
            items.append(Image.new("RGB", (16, 16), col))
    cell_im, rects = _pack_subimages(items)

    tri_mat = [0] * len(faces)
    for pi, (ts, te) in enumerate(poly_tris):
        mi = face_mats[pi] if pi < len(face_mats) else 0
        for ti in range(ts, min(te, len(faces))):
            tri_mat[ti] = mi

    P_list, N_list, U_list = [], [], []
    for ti, (a, b, c) in enumerate(faces):
        pa, pb, pc = verts[a], verts[b], verts[c]
        fn = np.cross(pb - pa, pc - pa)
        fl = np.linalg.norm(fn)
        if fl < 1e-9:
            continue
        fn /= fl
        mi = tri_mat[ti] if tri_mat[ti] < len(rects) else 0
        u0, v0, du, dv = rects[mi]
        for idx, pt in ((a, pa), (b, pb), (c, pc)):
            P_list.append(pt)
            N_list.append(fn)
            uu = uvs[idx, 0] % 1.0
            vv = uvs[idx, 1] % 1.0
            U_list.append([u0 + uu * du, v0 + vv * dv])

    return np.array(P_list), np.array(N_list), np.array(U_list), cell_im


def _fbx_rot_matrix(deg, order=0):
    rx, ry, rz = [math.radians(float(x)) for x in deg]
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0, 0], [0, cx, -sx, 0], [0, sx, cx, 0], [0, 0, 0, 1]], dtype=np.float64)
    Ry = np.array([[cy, 0, sy, 0], [0, 1, 0, 0], [-sy, 0, cy, 0], [0, 0, 0, 1]], dtype=np.float64)
    Rz = np.array([[cz, -sz, 0, 0], [sz, cz, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], dtype=np.float64)
    # FBX RotationOrder: 0=XYZ, 1=XZY, 2=YZX, 3=YXZ, 4=ZXY, 5=ZYX (extrinsic product Rc @ Rb @ Ra)
    tbl = {
        0: Rz @ Ry @ Rx,
        1: Ry @ Rz @ Rx,
        2: Rx @ Rz @ Ry,
        3: Rz @ Rx @ Ry,
        4: Ry @ Rx @ Rz,
        5: Rx @ Ry @ Rz,
    }
    return tbl.get(int(order), Rz @ Ry @ Rx)


def load_fbx_bin(fbx_path, main_tex_path, skip_models=None, mat_map=None, flip_v=True):
    """Parse Kaydara Binary FBX (v7400/v7500) with hierarchy transforms & indexed UVs."""
    data = open(fbx_path, "rb").read()
    ver = struct.unpack_from("<I", data, 23)[0]
    pos = [27]

    def read_prop():
        tc = chr(data[pos[0]])
        pos[0] += 1
        if tc == "Y": v = struct.unpack_from("<h", data, pos[0])[0]; pos[0] += 2; return v
        if tc == "C": v = data[pos[0]] != 0; pos[0] += 1; return v
        if tc == "I": v = struct.unpack_from("<i", data, pos[0])[0]; pos[0] += 4; return v
        if tc == "F": v = struct.unpack_from("<f", data, pos[0])[0]; pos[0] += 4; return v
        if tc == "D": v = struct.unpack_from("<d", data, pos[0])[0]; pos[0] += 8; return v
        if tc == "L": v = struct.unpack_from("<q", data, pos[0])[0]; pos[0] += 8; return v
        if tc in ("S", "R"):
            l = struct.unpack_from("<I", data, pos[0])[0]; pos[0] += 4
            b = data[pos[0]:pos[0] + l]; pos[0] += l
            return b.decode("utf-8", "replace") if tc == "S" else b
        mp = {"f": "<f", "d": "<d", "l": "<q", "i": "<i", "b": "?"}
        _, enc, cl = struct.unpack_from("<III", data, pos[0]); pos[0] += 12
        raw = data[pos[0]:pos[0] + cl]; pos[0] += cl
        if enc == 1:
            raw = zlib.decompress(raw)
        return np.frombuffer(raw, dtype=mp[tc])

    def read_node():
        eo, np_, _ = struct.unpack_from("<III" if ver < 7500 else "<QQQ", data, pos[0])
        pos[0] += 12 if ver < 7500 else 24
        nl = data[pos[0]]; pos[0] += 1
        if eo == 0:
            return None
        nm = data[pos[0]:pos[0] + nl].decode("utf-8", "replace"); pos[0] += nl
        ps = [read_prop() for _ in range(np_)]
        cs = []
        while pos[0] < eo:
            c = read_node()
            if c is None:
                break
            cs.append(c)
        pos[0] = eo
        return (nm, ps, cs)

    nodes = []
    while pos[0] < len(data) - 20:
        n = read_node()
        if n is None:
            break
        nodes.append(n)

    top = {n[0]: n for n in nodes}
    objs = top["Objects"][2]
    conns = top["Connections"][2]
    models = {o[1][0]: o for o in objs if o[0] == "Model"}
    geoms = {o[1][0]: o for o in objs if o[0] == "Geometry"}
    mats = {o[1][0]: o for o in objs if o[0] == "Material"}
    parent_of, geom_of, mats_of = {}, {}, {}
    for c in conns:
        if c[1][0] == "OO":
            src, dst = c[1][1], c[1][2]
            if src in models and dst in models: parent_of[src] = dst
            if src in geoms and dst in models: geom_of[dst] = src
            if src in mats and dst in models: mats_of.setdefault(dst, []).append(mats[src][1][1].split("\x00")[0])

    M_cache = {}
    def get_M(mid):
        if mid in M_cache:
            return M_cache[mid]
        m = models[mid]
        p70s = [c for c in m[2] if c[0] == "Properties70"]
        p70 = {pr[1][0]: pr[1][4:] for pr in p70s[0][2]} if p70s else {}
        ord_r = p70.get("RotationOrder", [0])[0]
        T = np.eye(4, dtype=np.float64)
        T[:3, 3] = p70.get("Lcl Translation", [0.0, 0.0, 0.0])[:3]
        Pre = _fbx_rot_matrix(p70.get("PreRotation", [0.0, 0.0, 0.0])[:3], 0)
        R = _fbx_rot_matrix(p70.get("Lcl Rotation", [0.0, 0.0, 0.0])[:3], ord_r)
        s = p70.get("Lcl Scaling", [1.0, 1.0, 1.0])[:3]
        L = T @ Pre @ R @ np.diag([s[0], s[1], s[2], 1.0])
        M = (get_M(parent_of[mid]) @ L) if mid in parent_of else L
        M_cache[mid] = M
        return M

    main_im = Image.open(main_tex_path).convert("RGB").resize((CELL, CELL), Image.BILINEAR)
    P_list, N_list, U_list = [], [], []
    skip_set = set(skip_models or ())

    for mid, m in models.items():
        if mid not in geom_of:
            continue
        mname = m[1][1].split("\x00")[0]
        if mname in skip_set:
            continue
        M = get_M(mid)
        neg_det = np.linalg.det(M[:3, :3]) < 0
        cd = {c[0]: c for c in geoms[geom_of[mid]][2]}
        verts = cd["Vertices"][1][0].astype(np.float64).reshape(-1, 3)
        wp = (M @ np.hstack([verts, np.ones((len(verts), 1))]).T).T[:, :3]
        pvi = cd["PolygonVertexIndex"][1][0].astype(np.int64)

        luvs = [c for c in geoms[geom_of[mid]][2] if c[0] == "LayerElementUV"]
        uv_arr = np.full((len(pvi), 2), 0.5, dtype=np.float64)
        if luvs:
            ucd = {c[0]: c for c in luvs[0][2]}
            uv_raw = ucd["UV"][1][0].astype(np.float64).reshape(-1, 2)
            mm = ucd.get("MappingInformationType", ("", [None]))[1][0]
            rm = ucd.get("ReferenceInformationType", ("", [None]))[1][0]
            uv_idx = ucd["UVIndex"][1][0].astype(np.int64) if "UVIndex" in ucd else None
            if mm == "ByPolygonVertex":
                if rm == "IndexToDirect" and uv_idx is not None:
                    uv_arr = uv_raw[np.clip(uv_idx[:len(pvi)], 0, len(uv_raw) - 1)]
                else:
                    uv_arr = uv_raw[:len(pvi)]
            elif mm == "ByVertice":
                vidx = np.where(pvi < 0, ~pvi, pvi)
                if rm == "IndexToDirect" and uv_idx is not None:
                    uv_arr = uv_raw[uv_idx[vidx]]
                else:
                    uv_arr = uv_raw[np.clip(vidx, 0, len(uv_raw) - 1)]

        # Optional per-material solid tint override (e.g., glass panes in Ikarus/BusHybrid)
        lmats = [c for c in geoms[geom_of[mid]][2] if c[0] == "LayerElementMaterial"]
        poly_mats, mat_ref = None, []
        if lmats:
            mcd = {c[0]: c for c in lmats[0][2]}
            if "Materials" in mcd:
                poly_mats = mcd["Materials"][1][0].astype(np.int64)
            mat_ref = mats_of.get(mid, [])

        poly_start = 0
        poly_i = 0
        for ci, raw_vi in enumerate(pvi):
            if raw_vi < 0:
                end = ci + 1
                cnt = end - poly_start
                if cnt >= 3:
                    override_uv = None
                    if mat_map and mat_ref:
                        mi = int(poly_mats[poly_i]) if poly_mats is not None and poly_i < len(poly_mats) else (int(poly_mats[0]) if poly_mats is not None and len(poly_mats) == 1 else 0)
                        mn = mat_ref[mi] if mi < len(mat_ref) else ""
                        if mn in mat_map:
                            override_uv = mat_map[mn]
                    for k in range(1, cnt - 1):
                        a_c, b_c, c_c = (poly_start, poly_start + k + 1, poly_start + k) if neg_det else (poly_start, poly_start + k, poly_start + k + 1)
                        ia = ~int(pvi[a_c]) if pvi[a_c] < 0 else int(pvi[a_c])
                        ib = ~int(pvi[b_c]) if pvi[b_c] < 0 else int(pvi[b_c])
                        ic = ~int(pvi[c_c]) if pvi[c_c] < 0 else int(pvi[c_c])
                        pa, pb, pc = wp[ia], wp[ib], wp[ic]
                        fn = np.cross(pb - pa, pc - pa)
                        fl = np.linalg.norm(fn)
                        if fl < 1e-9:
                            continue
                        fn /= fl
                        P_list.extend((pa, pb, pc))
                        N_list.extend((fn, fn, fn))
                        for cc in (a_c, b_c, c_c):
                            if override_uv is not None:
                                U_list.append(override_uv)
                            else:
                                uu = float(uv_arr[cc, 0])
                                vv = float(uv_arr[cc, 1])
                                if flip_v:
                                    vv = 1.0 - vv
                                U_list.append([uu if 0.0 <= uu <= 1.0 else (uu % 1.0), vv if 0.0 <= vv <= 1.0 else (vv % 1.0)])
                poly_start = end
                poly_i += 1

    return np.array(P_list), np.array(N_list), np.array(U_list), main_im


def decimate_mesh(P, N, U, target_tris):
    """Fast spatial voxel clustering decimation preserving UV/normal appearance."""
    cur_tris = len(P) // 3
    if cur_tris <= target_tris:
        return P, N, U
    lo = P.min(axis=0)
    span = np.maximum(P.max(axis=0) - lo, 1e-6)
    res = max(12, int(round((target_tris * 1.4) ** 0.55)))
    for _ in range(10):
        step = span.max() / res
        vid = np.floor((P - lo) / step).astype(np.int64)
        # Merge position by voxel, keep per-triangle check
        keys = vid[:, 0] * 1000003 * 1000003 + vid[:, 1] * 1000003 + vid[:, 2]
        uniq, inv = np.unique(keys, return_inverse=True)
        # Snap positions to centroid of each voxel
        v_sum = np.zeros((len(uniq), 3), dtype=np.float64)
        v_cnt = np.bincount(inv)
        np.add.at(v_sum, inv, P)
        v_pos = v_sum / v_cnt[:, None]

        tri_inv = inv.reshape(-1, 3)
        keep = (tri_inv[:, 0] != tri_inv[:, 1]) & (tri_inv[:, 1] != tri_inv[:, 2]) & (tri_inv[:, 0] != tri_inv[:, 2])
        n_keep = int(keep.sum())
        if n_keep <= target_tris * 1.18 or res <= 10:
            idx3 = np.repeat(keep, 3)
            new_P = v_pos[inv[idx3]]
            t3 = new_P.reshape(-1, 3, 3)
            fn = np.cross(t3[:, 1] - t3[:, 0], t3[:, 2] - t3[:, 0])
            fl = np.linalg.norm(fn, axis=1, keepdims=True)
            fn = np.where(fl > 1e-9, fn / fl, N[idx3].reshape(-1, 3, 3).mean(axis=1))
            new_N = np.repeat(fn, 3, axis=0)
            return new_P, new_N, U[idx3]
        res = max(8, int(res * math.sqrt(target_tris / max(1, n_keep))))
    return P, N, U


def normalize_mesh(P, N, rot_y_deg=0.0):
    """Center X/Z, rest min Y at 0, scale longest horizontal axis onto +Z = length 1.0."""
    # Auto-align length along Z if X is clearly longer
    ext = P.max(axis=0) - P.min(axis=0)
    if rot_y_deg == 0.0 and ext[0] > ext[2] * 1.15:
        rot_y_deg = 90.0
    if abs(rot_y_deg) > 1e-4:
        a = math.radians(rot_y_deg)
        ca, sa = math.cos(a), math.sin(a)
        R = np.array([[ca, 0.0, sa], [0.0, 1.0, 0.0], [-sa, 0.0, ca]])
        P = P @ R.T
        N = N @ R.T
    lo, hi = P.min(axis=0), P.max(axis=0)
    L = max(1e-5, float(hi[2] - lo[2]))
    cx, cz, y0 = (lo[0] + hi[0]) * 0.5, (lo[2] + hi[2]) * 0.5, lo[1]
    P = np.column_stack([(P[:, 0] - cx) / L, (P[:, 1] - y0) / L, (P[:, 2] - cz) / L])
    w = float((hi[0] - lo[0]) / L)
    h = float((hi[1] - y0) / L)
    return P, N, round(w, 3), round(h, 3)


def recolor_bkk_volan(im, to_volan=False, to_bkk_blue=False):
    """Hue/palette shift on bus textures for BKK Blue <-> Volanbusz Yellow liveries."""
    arr = np.asarray(im).astype(np.float32)
    if to_volan:
        # Shift cool blue hues toward Volanbusz yellow-amber
        blue_mask = (arr[..., 2] > arr[..., 0] * 1.18) & (arr[..., 2] > 70)
        arr[blue_mask, 0] = np.clip(arr[blue_mask, 2] * 0.98, 0, 255)
        arr[blue_mask, 1] = np.clip(arr[blue_mask, 2] * 0.80, 0, 255)
        arr[blue_mask, 2] = np.clip(arr[blue_mask, 0] * 0.25, 0, 255)
    if to_bkk_blue:
        # Shift Volan yellow/ochre body panels toward classic BKK blue (#0E5CA8)
        yel_mask = (arr[..., 0] > arr[..., 2] * 1.25) & (arr[..., 1] > arr[..., 2] * 1.12) & (arr[..., 0] > 90)
        lum = arr[yel_mask, 0] * 0.45 + arr[yel_mask, 1] * 0.45
        arr[yel_mask, 0] = np.clip(lum * 0.14, 0, 255)
        arr[yel_mask, 1] = np.clip(lum * 0.52, 0, 255)
        arr[yel_mask, 2] = np.clip(lum * 1.08, 0, 255)
    return Image.fromarray(arr.astype(np.uint8))


def _tint_neutral_livery(im, target_rgb, y_min=0, lum_lo=100, lum_hi=256, sat_max=34, protect_top_right=False):
    """Recolor neutral light-grey/white painted body panels without touching glass/wheels/lamps."""
    arr = np.asarray(im).astype(np.float32)
    sat = arr.max(axis=2) - arr.min(axis=2)
    lum = arr.mean(axis=2)
    ys, xs = np.ogrid[:arr.shape[0], :arr.shape[1]]
    mask = (ys >= y_min) & (sat <= sat_max) & (lum >= lum_lo) & (lum <= lum_hi)
    if protect_top_right:
        mask &= ~((xs >= int(arr.shape[1] * 0.80)) & (ys < int(arr.shape[0] * 0.34)))
    scale = lum[mask] / 195.0
    for ch in range(3):
        arr[mask, ch] = np.clip(target_rgb[ch] * scale, 0, 255)
    return Image.fromarray(arr.astype(np.uint8))


def _recolor_ikarus_palette(im, body_rgb, roof_rgb):
    """Recolor Ikarus Pallete128 warm orange/brown body & peach stripe into BKK Blue or Volan Yellow."""
    arr = np.asarray(im).astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    sat = arr.max(axis=2) - arr.min(axis=2)
    warm = (r > b * 1.22) & (sat > 18) & (g < r * 0.96)
    dark_body = warm & (r < 205)
    bright_trim = warm & (r >= 205)
    lum_d = np.clip((r[dark_body] * 0.5 + g[dark_body] * 0.4) / 72.0, 0.55, 1.35)
    lum_b = np.clip(r[bright_trim] / 235.0, 0.80, 1.08)
    for ch in range(3):
        arr[dark_body, ch] = np.clip(body_rgb[ch] * lum_d, 0, 255)
        arr[bright_trim, ch] = np.clip(roof_rgb[ch] * lum_b, 0, 255)
    return Image.fromarray(arr.astype(np.uint8))


def _recolor_caf_livery(im, body_rgb, stripe_rgb=None):
    """Recolor blue body panels on CAF Urbos 100 exterior atlas to BKK Yellow or Alstom M2/M4."""
    arr = np.asarray(im).astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    blue = (b > r * 1.32) & (b > 82)
    lum = np.clip((b[blue] * 0.65 + g[blue] * 0.35) / 145.0, 0.55, 1.28)
    if stripe_rgb is None:
        for ch in range(3):
            arr[blue, ch] = np.clip(body_rgb[ch] * lum, 0, 255)
    else:
        ys = np.broadcast_to(np.arange(arr.shape[0])[:, None], arr.shape[:2])
        lower = blue & (ys >= int(arr.shape[0] * 0.38)) & (ys < arr.shape[0] // 2)
        upper = blue & ~lower
        lum_u = np.clip((b[upper] * 0.65 + g[upper] * 0.35) / 145.0, 0.72, 1.15)
        lum_l = np.clip((b[lower] * 0.65 + g[lower] * 0.35) / 145.0, 0.65, 1.25)
        for ch in range(3):
            arr[upper, ch] = np.clip(body_rgb[ch] * lum_u, 0, 255)
            arr[lower, ch] = np.clip(stripe_rgb[ch] * lum_l, 0, 255)
    return Image.fromarray(arr.astype(np.uint8))


def main():
    if not os.path.isdir(T7):
        raise SystemExit(f"Missing T7 drive: {T7}")
    os.makedirs(OUT_DIR, exist_ok=True)
    cells = []
    models = []

    with tempfile.TemporaryDirectory() as tmp:
        wc = os.path.join(T7, "13_Kenney_All_in_1/Kenney Game Assets All-in-1 3.7.0/3D assets/Watercraft Pack/Models/GLB format")
        city = os.path.join(T7, "Ton of City Stuff")
        hu = os.path.join(T7, "14_3D_Budapest_Hungary")
        cee = os.path.join(T7, "3D CEE Vehicles")
        tcp = f"{city}/traffic_car_pack.glb"
        m2033 = f"{city}/metro_2033_train.glb"
        caf_p = f"{city}/west_midlands_metro_caf_urbos_100_tram.glb"
        skoda_p = f"{city}/2004_skoda_octavia.glb"
        citaro_fbx = f"{hu}/1997-mercedes-benz-citaro-c-hybrid-bus-hybrid/source/BusHybrid/BusHybrid.fbx"
        citaro_tex = f"{hu}/1997-mercedes-benz-citaro-c-hybrid-bus-hybrid/source/textures/bus02.png"
        ikarus_fbx = f"{hu}/ussr-bus-ikarus-from-everlasting-summer/source/Ikarus.fbx"
        ikarus_tex = f"{hu}/ussr-bus-ikarus-from-everlasting-summer/source/textures/Pallete128.png"

        # Extract Hungarian OpenBVE (.b3d/.csv) archives into temporary directory
        bve_dirs = {}
        for key, arc in [
            ("alstom", f"{cee}/alstom-metropolis.7z"),
            ("kcsv", f"{cee}/KCSV-6.7z"),
            ("t5c5", f"{cee}/t5c5.7z"),
            ("flirt", f"{cee}/Stadler-FLIRT-motorvonat.7z"),
            ("uzsgyi", f"{cee}/Uzsgyi-csomag.7z"),
            ("bzmot", f"{cee}/Bzmot-csomag.7z"),
            ("v43", f"{cee}/bve_szili.7z"),
            ("ic", f"{cee}/MAV_Bp_20-67_IC.7z"),
        ]:
            d_ex = os.path.join(tmp, key)
            os.makedirs(d_ex, exist_ok=True)
            subprocess.run(["bsdtar", "-xf", arc, "-C", d_ex], check=True)
            bve_dirs[key] = d_ex

        specs = [
            # Danube Watercraft (CC0 Kenney Watercraft Pack — authored facing +Z)
            ("ship_cruise", ["ship_cruise"], ("glb", f"{wc}/ship-ocean-liner-small.glb", None, None, 0.0, 2200), 1),
            ("ship_cargo",  ["ship_cargo"],  ("glb", f"{wc}/ship-cargo-a.glb", None, None, 0.0, 2000), 1),
            ("ship_convoy", ["ship_convoy"], ("glb", f"{wc}/ship-cargo-b.glb", None, None, 0.0, 2000), 1),
            ("ship_tug",    ["ship_tug"],    ("glb", f"{wc}/boat-tug-a.glb", None, None, 0.0, 2000), 1),
            ("ship_ferry",  ["ship_ferry"],  ("glb", f"{wc}/boat-house-a.glb", None, None, 0.0, 2000), 1),
            ("ship_launch", ["ship_launch"], ("glb", f"{wc}/boat-speed-a.glb", None, None, 0.0, 2000), 1),
            ("ship_sail",   ["ship_sail"],   ("glb", f"{wc}/boat-sail-a.glb", None, None, 0.0, 2000), 1),
            # 3D MOL Bubi Bike & TIER / Lime E-Scooter
            ("bubi_bike", ["bike"],    ("glb", f"{city}/city_bike_low_poly.glb", None, {"Cadre.001": (0.38, 0.78, 0.12)}, 180.0, 2000), 1),
            ("escooter",  ["scooter"], ("glb", f"{city}/electric_scooter.glb", None, None, 0.0, 1100), 1),
            # Complete 3D Road Cars: CEE Traffic Pack + Skoda Octavia + VW Golf Mk2 + Police Car
            ("cee_car_1",     ["car", "sports"],    ("glb_set", tcp, {"Car_1_car_1_0", "arka_teker_wheel_0", "on_teker_wheel_0"}, None, 0.0, 1600), 2),
            ("cee_car_2",     ["suv", "car"],       ("glb_set", tcp, {"Car_2_car_2_0", "arka_teker_1_wheel_0", "on_teker_1_wheel_0"}, None, 0.0, 1600), 1),
            ("cee_car_3",     ["car", "hatchback"], ("glb_set", tcp, {"Car_3_car_3_0", "arka_teker_2_wheel_0", "on_teker_2_wheel_0"}, None, 0.0, 1600), 1),
            ("cee_car_4",     ["suv", "small"],     ("glb_set", tcp, {"Car_4_car_4_0", "arka_teker_3_wheel_0", "on_teker_3_wheel_0"}, None, 0.0, 1600), 1),
            ("cee_car_5",     ["car", "hatchback"], ("glb_set", tcp, {"Car_5_car_5_0", "arka_teker_4_wheel_0", "on_teker_4_wheel_0"}, None, 0.0, 1600), 1),
            ("skoda_octavia", ["car", "sedan"],     ("glb", skoda_p, None, None, 0.0, 2000), 1),
            ("vw_golf_mk2",   ["car", "hatchback"], ("glb", f"{city}/1992_volkswagen_golf_gti_mk2.glb", None, None, 0.0, 1800), 1),
            ("police_car",    ["car", "sedan"],     ("glb", f"{city}/police_car.glb", None, None, 0.0, 1800), 1),
            # 3D Buses: Citaro 12m (BKK Blue / Trolley Red / Volan Yellow), Classic Ikarus (BKK Blue)
            ("citaro_bus",    ["bus", "trolley"],   ("fbx", citaro_fbx, citaro_tex, {"Steering_wheel"}, None, 0.0, 2400), 3),
            ("ikarus_bus",  ["bus"], ("fbx", ikarus_fbx, ikarus_tex, {"Cylinder.002"}, {"Стекло": (0.28, 0.18)}, 0.0, 2400), 1),
            # 3D Budapest Trams: CAF Urbos 100 (1/3), Combino Supra (4/6), Ganz KCSV-6/7 (2), Tatra T5C5 (56/61)
            ("caf_tram",      ["tram"], ("glb_mat", caf_p, lambda m: "exterior" in m.lower(), 90.0, 3200), 1),
            ("combino_tram",  ["tram"], ("dae", f"{cee}/Combino+Supra+NF+Budapest.zip", 0.0, 2600), 1),
            ("kcsv_tram",     ["tram"], ("csv", f"{bve_dirs['kcsv']}/503a.b3d", bve_dirs["kcsv"], 180.0, 2500), 1),
            ("tatra_tram",    ["tram"], ("csv", f"{bve_dirs['t5c5']}/T5C5a.b3d", bve_dirs["t5c5"], 0.0, 2500), 1),
            # 3D Budapest Metros: M2/M4 Alstom Metropolis + Pure White M3 81-717.2K (M1 uses generic procedural)
            ("alstom_metro",  ["metro"], ("csv", f"{bve_dirs['alstom']}/410.b3d", bve_dirs["alstom"], 0.0, 2200), 2),
            ("metro_car",     ["metro"], ("glb_mat", m2033, lambda m: "02" not in m.lower(), 0.0, 2400), 1),
            # 3D Hungarian Regional Rail: Stadler FLIRT cab+mid (Red/White + MAV-START Blue S70), Uzsgyi, Bzmot, V43 Szili, IC
            ("mav_flirt_cab", ["train"], ("csv", f"{bve_dirs['flirt']}/VAGON-1.b3d", bve_dirs["flirt"], -90.0, 2200), 2),
            ("mav_flirt_mid", ["train"], ("csv", f"{bve_dirs['flirt']}/VAGON-2.b3d", bve_dirs["flirt"], -90.0, 1800), 2),
            ("mav_uzsgyi",    ["train"], ("csv", f"{bve_dirs['uzsgyi']}/416-008/416_a.b3d", bve_dirs["uzsgyi"], 180.0, 2200), 1),
            ("mav_bzmot",     ["train"], ("csv", f"{bve_dirs['bzmot']}/Bzmot-209/BzMot_209.b3d", bve_dirs["bzmot"], 0.0, 2000), 1),
            ("mav_v43",       ["train"], ("csv", f"{bve_dirs['v43']}/V43/V43-1299/v43_1299.b3d", bve_dirs["v43"], 0.0, 2200), 1),
            ("mav_ic",        ["train"], ("csv", f"{bve_dirs['ic']}/MAV_Bp_20-67_IC/MAV_BpIC.b3d", bve_dirs["ic"], 0.0, 1800), 1),
        ]

        cell_hashes = {}

        def add_cell(im_in):
            im_r = im_in.convert("RGB").resize((CELL, CELL), Image.BILINEAR)
            h_val = im_r.tobytes()
            if h_val in cell_hashes:
                return cell_hashes[h_val]
            idx = len(cells)
            cells.append(im_r)
            cell_hashes[h_val] = idx
            return idx

        for name, kinds, src, n_skins in specs:
            kind_src = src[0]
            try:
                if kind_src == "glb":
                    _, path, prefix, sw_ov, rot_y, max_t = src
                    filt = (lambda m, n, px=prefix: px in m.lower() or px in n.lower()) if prefix else None
                    P, N, U, im = load_glb(path, filt, sw_ov)
                elif kind_src == "glb_set":
                    _, path, mesh_set, sw_ov, rot_y, max_t = src
                    P, N, U, im = load_glb(path, lambda m, n, ms=mesh_set: m in ms, sw_ov)
                elif kind_src == "glb_mat":
                    _, path, mf, rot_y, max_t = src
                    P, N, U, im = load_glb(path, None, None, mf)
                elif kind_src == "fbx":
                    _, path, tex_p, skip_m, mat_m, rot_y, max_t = src
                    P, N, U, im = load_fbx_bin(path, tex_p, skip_m, mat_m)
                elif kind_src == "dae":
                    _, zpath, rot_y, max_t = src
                    P, N, U, im = load_collada_dae(zpath)
                elif kind_src == "csv":
                    _, path, tex_d, rot_y, max_t = src
                    P, N, U, im = load_openbve_csv(path, tex_d)
                elif kind_src == "csv_glob":
                    _, root_d, rot_y, max_t = src
                    csv_p = None
                    for dp, _, fns in os.walk(root_d):
                        for fn in fns:
                            if fn.lower().endswith((".csv", ".b3d")):
                                csv_p = os.path.join(dp, fn)
                                break
                        if csv_p: break
                    P, N, U, im = load_openbve_csv(csv_p, os.path.dirname(csv_p))
                elif kind_src == "x":
                    _, path, tex_d, rot_y, max_t = src
                    P, N, U, im = load_directx_x(path, tex_d)
                else:
                    continue

                if len(P) == 0:
                    print(f"SKIP {name}: empty geometry")
                    continue
                P, N, U = decimate_mesh(P, N, U, max_t)
                P, N, w, h = normalize_mesh(P, N, rot_y)
                if name == "mav_flirt_mid" and w > 0.134:
                    sx = 0.133 / w
                    P[:, 0] *= sx
                    N[:, 0] /= sx
                    nl = np.linalg.norm(N, axis=1, keepdims=True)
                    N = np.where(nl > 1e-8, N / np.maximum(nl, 1e-8), N)
                    w = 0.133

                skins = []
                if name == "bubi_bike":
                    skins.append(add_cell(im))
                elif name == "escooter":
                    skins.append(add_cell(im))
                elif name.startswith("cee_car_"):
                    # Keep authentic original paint + generate Budapest Yellow Taxi & Silver/Dark variants (wheel tile untouched!)
                    skins.append(add_cell(im))
                    if n_skins > 1:
                        arr = np.asarray(im).astype(np.float32)
                        sat = arr.max(axis=2) - arr.min(axis=2)
                        lum = arr.mean(axis=2)
                        h_im, w_im = arr.shape[:2]
                        ys_g, xs_g = np.ogrid[:h_im, :w_im]
                        wheel_on_left = (name != "cee_car_1")
                        car_half = (xs_g >= w_im // 2) if wheel_on_left else (xs_g < w_im // 2)
                        paint_mask = car_half & (ys_g < h_im // 2) & (lum > 72)
                        if name == "cee_car_1":
                            # Include bright specular highlights (<= 255) so Taxi hood has no white patch
                            paint_px = paint_mask & (sat < 35) & (lum > 110) & (lum <= 255)
                            arr_taxi = arr.copy()
                            arr_taxi[paint_px, 0] = np.clip(lum[paint_px] * 1.18, 0, 255)
                            arr_taxi[paint_px, 1] = np.clip(lum[paint_px] * 0.96, 0, 255)
                            arr_taxi[paint_px, 2] = np.clip(lum[paint_px] * 0.14, 0, 255)
                            skins.append(add_cell(Image.fromarray(arr_taxi.astype(np.uint8))))
                        else:
                            paint_px = paint_mask & ((sat > 16) | (lum > 118))
                            arr_silv = arr.copy()
                            arr_silv[paint_px, 0] = np.clip(lum[paint_px] * 1.12, 0, 255)
                            arr_silv[paint_px, 1] = np.clip(lum[paint_px] * 1.12, 0, 255)
                            arr_silv[paint_px, 2] = np.clip(lum[paint_px] * 1.14, 0, 255)
                            skins.append(add_cell(Image.fromarray(arr_silv.astype(np.uint8))))
                elif name == "skoda_octavia":
                    skins.append(add_cell(im))  # Skin 0: Classic Cream/Silver Octavia
                elif name == "citaro_bus":
                    # Top portion contains grille/headlights/windscreen/wheels; protect right-hand wheel rims
                    skins.append(add_cell(_tint_neutral_livery(im, (14, 118, 206), y_min=int(CELL * 0.08), protect_top_right=True)))   # Skin 0: BKK Sky Blue
                    skins.append(add_cell(_tint_neutral_livery(im, (196, 36, 40), y_min=int(CELL * 0.08), protect_top_right=True)))    # Skin 1: BKK Crimson Trolley
                    skins.append(add_cell(_tint_neutral_livery(im, (234, 178, 22), y_min=int(CELL * 0.08), protect_top_right=True)))   # Skin 2: Volanbusz Yellow
                elif name == "ikarus_bus":
                    skins.append(add_cell(_recolor_ikarus_palette(im, (14, 92, 168), (222, 226, 232))))   # Skin 0: BKK Dark Blue
                elif name == "caf_tram":
                    skins.append(add_cell(_recolor_caf_livery(im, (242, 192, 22))))                       # Skin 0: BKK Yellow CAF Urbos
                elif name == "combino_tram":
                    skins.append(add_cell(im))
                elif name == "alstom_metro":
                    skins.append(add_cell(im))                                                           # Skin 0: Alstom M2 Crimson/White
                    arr_al = np.asarray(im).astype(np.float32)
                    red_m = (arr_al[..., 0] > arr_al[..., 1] * 1.35) & (arr_al[..., 0] > 80)
                    r_v = arr_al[red_m, 0]
                    arr_al[red_m, 0] = np.clip(r_v * 0.12, 0, 255)
                    arr_al[red_m, 1] = np.clip(r_v * 0.78, 0, 255)
                    arr_al[red_m, 2] = np.clip(r_v * 0.44, 0, 255)
                    skins.append(add_cell(Image.fromarray(arr_al.astype(np.uint8))))                   # Skin 1: Alstom M4 Emerald/White
                elif name == "metro_car":
                    # Exterior shell (mat 0) + bogies/roof (mat 2): paint pure crisp White for refurbished Budapest M3 Panda
                    arr = np.asarray(im).astype(np.float32)
                    h_m, w_m = arr.shape[:2]
                    ys_m, xs_m = np.ogrid[:h_m, :w_m]
                    body_mask = (ys_m < h_m // 2) & (xs_m < w_m // 2) & ((arr[..., 2] > arr[..., 0] * 1.12) | (arr[..., 1] > arr[..., 0] * 1.15)) & (arr[..., 1] > 42)
                    lum = np.clip((arr[..., 0] * 0.25 + arr[..., 1] * 0.45 + arr[..., 2] * 0.30) / 115.0, 0.75, 1.35)
                    arr[body_mask, 0] = np.clip(234 * lum[body_mask], 0, 255)
                    arr[body_mask, 1] = np.clip(236 * lum[body_mask], 0, 255)
                    arr[body_mask, 2] = np.clip(240 * lum[body_mask], 0, 255)
                    skins.append(add_cell(Image.fromarray(arr.astype(np.uint8))))
                elif name in ("mav_flirt_cab", "mav_flirt_mid"):
                    skins.append(add_cell(im))                                                           # Skin 0: Authentic MAV Red/White FLIRT
                    arr_fl = np.asarray(im).astype(np.float32)
                    red_f = (arr_fl[..., 0] > arr_fl[..., 1] * 1.18) & (arr_fl[..., 0] > arr_fl[..., 2] * 1.18) & (arr_fl[..., 0] > 48)
                    lum_f = np.clip(arr_fl[red_f, 0] / 185.0, 0.65, 1.25)
                    arr_fl[red_f, 0] = np.clip(18 * lum_f, 0, 255)
                    arr_fl[red_f, 1] = np.clip(96 * lum_f, 0, 255)
                    arr_fl[red_f, 2] = np.clip(198 * lum_f, 0, 255)
                    skins.append(add_cell(Image.fromarray(arr_fl.astype(np.uint8))))                   # Skin 1: MAV-START Blue/White/Yellow (S70)
                else:
                    skins.append(add_cell(im))
                pos = P.astype(np.float32).ravel()
                nrm = N.astype(np.float32).ravel()
                uv = np.clip(U, 0.002, 0.998).astype(np.float32).ravel()
                models.append({
                    "name": name, "kinds": kinds, "w": w, "h": h,
                    "skins": skins, "snow": [], "count": len(P),
                    "pos": base64.b64encode(pos.tobytes()).decode(),
                    "uv": base64.b64encode(uv.tobytes()).decode(),
                    "nrm": base64.b64encode(nrm.tobytes()).decode(),
                })
                print(f"  OK {name:16s} tris={len(P)//3:5d} w={w:.3f} h={h:.3f} skins={len(skins)}")
            except Exception as ex:
                print(f"  ERR {name}: {ex}")

    rows = max(1, math.ceil(len(cells) / COLS))
    atlas = Image.new("RGB", (COLS * CELL, rows * CELL), (128, 128, 128))
    for i, im in enumerate(cells):
        atlas.paste(im.convert("RGB").resize((CELL, CELL), Image.BILINEAR), ((i % COLS) * CELL, (i // COLS) * CELL))
    webp_path = os.path.join(OUT_DIR, "fleet.webp")
    json_path = os.path.join(OUT_DIR, "fleet.json")
    atlas.save(webp_path, "WEBP", quality=88)
    with open(json_path, "w") as f:
        json.dump({"atlas": "fleet.webp", "cell": CELL, "cols": COLS, "rows": rows, "models": models}, f, separators=(",", ":"))
    print(f"DONE: {len(models)} models, {len(cells)} cells ({COLS*CELL}x{rows*CELL}), "
          f"{sum(m['count'] for m in models)//3} tris, "
          f"{os.path.getsize(json_path)//1024} KB json, {os.path.getsize(webp_path)//1024} KB atlas")


if __name__ == "__main__":
    main()
