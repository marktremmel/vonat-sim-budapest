// Directional sun shadow map (2048x2048 / 1024x1024 DEPTH_COMPONENT24 FBO)
// Texel-snapped orthographic cascade centred ahead of the camera.
// All top-level symbols are prefixed with SHD_ for flat-bundle safety.
import { compile, norm, cross, dot } from "./engine.js";
import { CLOUD_FIELD_GLSL, CRATER_GLSL, VEG_BAND_GLSL } from "./shaders.js";
import { FOL_SPECIES_GLSL, FOL_MAP_GLSL } from "./foliage.js";

const SHD_TRK_VS = `#version 300 es
in vec3 aPos;
in vec4 aBld;
uniform mat4 uLightVP;
${CRATER_GLSL}
void main() {
  vec3 q = aPos;
  if (uCraterN > 0) {
    q.y += craterDip(q.xz);
    float b = abs(aBld.y) > 0.5 ? blastAt(q.xz) : 0.0;
    if (b > 0.0) {
      float heap = 1.2 + 2.6 * fract(sin(dot(floor(aPos.xz * 0.4), vec2(12.99, 78.23))) * 43758.55);
      q.y = min(q.y, mix(q.y, aBld.x + craterDip(q.xz) + heap, b));
    }
  }
  gl_Position = uLightVP * vec4(q, 1.0);
}`;

const SHD_BLD_VS = `#version 300 es
in vec3 aCorner;
in vec4 aPosSize;
in vec4 aRotHgtCls;
uniform mat4 uLightVP;
uniform sampler2D uHeightNear;
uniform vec2 uNearSize, uNearStep;
float shdDecode(vec3 c) { return (c.r * 255.0 * 256.0 + c.g * 255.0) * 0.1; }
${CRATER_GLSL}
void main() {
  float ang = aRotHgtCls.x, hgt = aRotHgtCls.y, flat_ = aRotHgtCls.w;
  float ca = cos(ang), sa = sin(ang);
  vec3 corner = aCorner;
  if (corner.y > 0.70) {
    if (flat_ > 0.5) {
      corner.x = sign(corner.x);
      corner.z = sign(corner.z);
      corner.y = 0.985;
    } else {
      if (aPosSize.z > aPosSize.w) corner.x = sign(corner.x) * 0.80;
      else                         corner.z = sign(corner.z) * 0.80;
      float pitch = hgt > 11.0 ? 0.30 : 1.0;
      corner.y = 0.70 + (corner.y - 0.70) * pitch;
    }
  }
  vec2 local = vec2(corner.x * aPosSize.z, corner.z * aPosSize.w);
  vec2 w = aPosSize.xy + vec2(local.x * ca - local.y * sa, local.x * sa + local.y * ca);
  float g = 1e9, gTop = -1e9;
  for (int k = 0; k < 5; k++) {
    vec2 c = k == 0 ? vec2(0.0) : vec2(k == 1 || k == 2 ? 1.0 : -1.0, k == 1 || k == 3 ? 1.0 : -1.0);
    vec2 lc = vec2(c.x * aPosSize.z, c.y * aPosSize.w);
    vec2 p = aPosSize.xy + vec2(lc.x * ca - lc.y * sa, lc.x * sa + lc.y * ca);
    vec2 nuv = p / (uNearSize * uNearStep);
    float gk = shdDecode(texture(uHeightNear, vec2(clamp(nuv.x, 0.0, 1.0), 1.0 - clamp(nuv.y, 0.0, 1.0))).rgb);
    g = min(g, gk); gTop = max(gTop, gk);
  }
  float lift = min(gTop - g, 30.0);
  if (lift > 1.5) lift += 1.0;
  vec3 wp = vec3(w.x, g - 1.2 + (corner.y < 0.01 ? 0.0 : lift + corner.y * hgt), -w.y);
  if (uCraterN > 0) {
    float dip = craterDip(wp.xz);
    wp.y += dip;
    float b = blastAt(vec2(aPosSize.x, -aPosSize.y));
    if (b > 0.0) wp.y = min(wp.y, mix(wp.y, g - 1.2 + dip + 1.5 + corner.y * 1.5, b));
  }
  gl_Position = uLightVP * vec4(wp, 1.0);
}`;

const SHD_MDL_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 aInst;
layout(location = 4) in vec4 aInst2;
uniform mat4 uLightVP;
void main() {
  float c = cos(aInst.w), s = sin(aInst.w);
  vec3 f = vec3(s, 0.0, -c), l = vec3(-c, 0.0, -s);
  vec3 p = aPos * aInst2.x;
  vec3 w = aInst.xyz + l * p.x + vec3(0.0, p.y, 0.0) + f * p.z;
  gl_Position = uLightVP * vec4(w, 1.0);
}`;

const SHD_FOL_VS = `#version 300 es
layout(location = 0) in vec4 aQ;
layout(location = 1) in vec4 aC;
layout(location = 2) in vec4 aFoot;
layout(location = 3) in vec4 aDim;
layout(location = 4) in vec4 aExt;
uniform mat4 uLightVP;
uniform vec3 uEye, uSunDir;
uniform vec4 uSeason, uWind;
uniform float uTime, uShadowRad;
out vec2 vUv;
out float vKind, vSp, vSeed, vCard;
${VEG_BAND_GLSL}
${FOL_SPECIES_GLSL}
${FOL_MAP_GLSL}
void main() {
  float tall = aDim.x;
  if (tall <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int sp = int(aFoot.w + 0.5);
  float wide = aDim.y, seed = aDim.z, d = length(aFoot.xyz - uEye);
  vec2 nf = vegBand(aExt.w, seed);
  if (d > min(nf.y, uShadowRad)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float cf, rw, dens, trunkF, cardF; int shape;
  folSpecies(sp, cf, rw, shape, dens, trunkF, cardF);
  float R = rw * wide, Hc = (1.0 - cf) * tall * 0.5;
  vec3 foot = aFoot.xyz;
  float ang = seed * 6.2831853, ca = cos(ang), sa = sin(ang);
  float mir = aDim.w > 0.5 ? -1.0 : 1.0;
  vec3 q = aQ.xyz; q.x *= mir;
  q.xz = vec2(ca * q.x - sa * q.z, sa * q.x + ca * q.z);
  float t; vec3 off = folMap(q, tall, cf, R, shape, t);
  vec2 wd = uWind.xy * max(uWind.z, 1.0);
  float wGust = sin(uTime * (1.2 + uWind.z * 0.18) + dot(foot.xz, uWind.xy) * 0.06 + seed * 12.0);
  off.xz += wd * (0.012 * t * t * tall * (0.6 + 0.5 * wGust));
  vec3 P;
  if (aQ.w > 0.5) {
    vec3 dv = aC.xyz; dv.x *= mir;
    dv.xz = vec2(ca * dv.x - sa * dv.z, sa * dv.x + ca * dv.z);
    P = foot + off + dv * max(trunkF * wide, 0.05) * aC.w;
    vUv = vec2(0.0);
  } else {
    float budget = aExt.z * 0.55 * mix(1.0, 0.45, smoothstep(nf.y * 0.25, nf.y, d));
    if (aC.w >= budget) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    float hs = cardF * 1.25 * min(0.65 * R + 0.35 * Hc, 1.1 * R) * (0.75 + 0.5 * aC.z) * inversesqrt(max(budget, 0.2));
    vec3 A = foot + off;
    vec3 lDir = normalize(uSunDir);
    vec3 rgt = cross(lDir, vec3(0.0, 1.0, 0.0));
    rgt = dot(rgt, rgt) > 1e-4 ? normalize(rgt) : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(rgt, lDir);
    float roll = aC.z * 6.2831853;
    vec2 c = vec2(cos(roll) * aC.x - sin(roll) * aC.y, sin(roll) * aC.x + cos(roll) * aC.y);
    P = A + (rgt * c.x + up * c.y) * hs;
    vUv = aC.xy;
  }
  vKind = aQ.w; vSp = float(sp); vSeed = seed; vCard = aC.z;
  gl_Position = uLightVP * vec4(P, 1.0);
}`;

const SHD_NULL_FS = `#version 300 es
precision mediump float;
void main() {}`;

const SHD_FOL_FS = `#version 300 es
precision mediump float;
in vec2 vUv;
in float vKind, vSp, vSeed, vCard;
uniform vec4 uSeason;
out vec4 fc;
float shdFolHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  if (vKind < 0.5) {
    if (dot(vUv, vUv) > 0.92) discard;
    int sp = int(vSp + 0.5);
    bool ever = sp == 5 || sp == 14;
    float leafAmt = ever ? 1.0 : uSeason.x;
    float h = shdFolHash(floor((vUv * 0.5 + 0.5) * 4.0) + vCard * 19.0 + vSeed * 7.0);
    if (!ever && h > leafAmt * 0.85 + 0.12) discard;
    if (ever && h > 0.82) discard;
  }
  fc = vec4(0.0);
}`;

const SHD_RAD  = [0, 220, 285];
const SHD_SIZE = [0, 1024, 2048];

export class ShadowMap {
  constructor(gl) {
    this.gl = gl;
    this.tier = 0;
    this.size = 0;
    this.radius = 285;
    this.active = false;
    this.broken = false;
    this.lightVP = new Float32Array(16);
    this.tex = null;
    this.fbo = gl.createFramebuffer();
    this.pTrk = compile(gl, SHD_TRK_VS, SHD_NULL_FS);
    this.pBld = compile(gl, SHD_BLD_VS, SHD_NULL_FS);
    this.pMdl = compile(gl, SHD_MDL_VS, SHD_NULL_FS);
    this.pFol = compile(gl, SHD_FOL_VS, SHD_FOL_FS);
  }

  _ensureSize(size) {
    if (this.size === size && this.tex) return;
    const gl = this.gl;
    if (this.tex) gl.deleteTexture(this.tex);
    this.size = size;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (st !== gl.FRAMEBUFFER_COMPLETE) {
      console.warn("ShadowMap FBO incomplete:", st);
      gl.deleteTexture(this.tex); this.tex = null;
      this.size = 0; this.active = false; this.broken = true;
    }
  }

  /** Build texel-snapped directional orthographic lightVP ahead of camera */
  update(camEye, fwd, sunDir, tier = 2) {
    if (this.broken) { this.active = false; return false; }
    const t = (tier === 0 || sunDir[1] <= 0.04) ? 0 : (tier === 1 ? 1 : 2);
    this.tier = t;
    if (!t) { this.active = false; return false; }
    const size = SHD_SIZE[t];
    const R = SHD_RAD[t];
    this.radius = R;
    this._ensureSize(size);
    this.active = true;

    const L = norm(sunDir);
    const upRef = Math.abs(L[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
    const right = norm(cross(upRef, L));
    const up = cross(L, right);

    const fLen = Math.hypot(fwd[0], fwd[2]) || 1;
    const fx = fwd[0] / fLen, fz = fwd[2] / fLen;
    const cx0 = camEye[0] + fx * (R * 0.35);
    const cy0 = camEye[1];
    const cz0 = camEye[2] + fz * (R * 0.35);

    const texel = (2 * R) / size;
    const px = Math.round(dot([cx0, cy0, cz0], right) / texel) * texel;
    const py = Math.round(dot([cx0, cy0, cz0], up) / texel) * texel;
    const pz = dot([cx0, cy0, cz0], L);

    // Light orthographic matrix (maps view box [-R..R, -R..R, -420..420] to NDC [-1..1])
    const s = 1 / R;
    const sz = -1 / 420; // look along -L
    const m = this.lightVP;
    m[0] = right[0] * s;  m[4] = right[1] * s;  m[8]  = right[2] * s;  m[12] = -px * s;
    m[1] = up[0] * s;     m[5] = up[1] * s;     m[9]  = up[2] * s;     m[13] = -py * s;
    m[2] = L[0] * sz;     m[6] = L[1] * sz;     m[10] = L[2] * sz;     m[14] = pz / 420;
    m[3] = 0;             m[7] = 0;             m[11] = 0;             m[15] = 1;
    return true;
  }

  /** Execute shadow depth pass across static, instanced, dynamic and foliage casters */
  render(o) {
    if (!this.active || !this.tex) return;
    const gl = this.gl;
    // Unbind shadow map from TEXTURE3 before rendering into its attached FBO to avoid feedback loops
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.size, this.size);
    gl.colorMask(false, false, false, false);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.CULL_FACE);
    gl.clearDepth(1.0);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.2, 4.5);

    // 1) Track-shader-format meshes (polygons, landmarks, HeroZones, OSM parts, sheds, trains, trams, cars, air)
    {
      const p = this.pTrk, U = p.u;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(U.uLightVP, false, this.lightVP);
      if (o.setCraters) o.setCraters(p);
      for (const m of o.trkMeshes) {
        if (!m || !m.count) continue;
        gl.bindVertexArray(m.vao);
        gl.drawArrays(gl.TRIANGLES, 0, m.count);
      }
      if (o.polyMesh && o.polyMesh.count && o.polyCells) {
        gl.bindVertexArray(o.polyMesh.vao);
        for (const c of o.polyCells) {
          if (Math.abs(c.cx - o.kx) > 1 || Math.abs(c.cy - o.kz) > 1) continue;
          gl.drawArrays(gl.TRIANGLES, c.start, c.count);
        }
      }
    }

    // 2) Instanced buildings (BLDG_VS)
    if (o.bldN > 0 && o.bldVao) {
      const p = this.pBld, U = p.u;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(U.uLightVP, false, this.lightVP);
      gl.uniform2f(U.uNearSize, o.nearSize[0], o.nearSize[1]);
      gl.uniform2f(U.uNearStep, o.nearStep, o.nearStep);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, o.texNear);
      gl.uniform1i(U.uHeightNear, 0);
      if (o.setCraters) o.setCraters(p);
      gl.bindVertexArray(o.bldVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 54, o.bldN);
    }

    // 3) Textured vehicles (cars, buses) & props
    if (o.mdlSets) {
      const p = this.pMdl, U = p.u;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(U.uLightVP, false, this.lightVP);
      for (const set of o.mdlSets) {
        if (!set || !set.models) continue;
        for (const m of set.models) {
          if (!m.n) continue;
          gl.bindVertexArray(m.vao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, m.count, m.n);
        }
      }
    }

    // 4) Near volumetric foliage (trees + leafy bushes)
    if (o.foliage && o.foliage.trees > 0) {
      const p = this.pFol, U = p.u;
      gl.useProgram(p.p);
      gl.uniformMatrix4fv(U.uLightVP, false, this.lightVP);
      gl.uniform3fv(U.uEye, o.eye);
      gl.uniform3fv(U.uSunDir, o.sunDir);
      gl.uniform4fv(U.uSeason, o.season);
      gl.uniform4fv(U.uWind, o.wind || [1, 0, 2.5, 1.3]);
      gl.uniform1f(U.uTime, o.time);
      if (U.uShadowRad) gl.uniform1f(U.uShadowRad, this.radius + 35);
      gl.bindVertexArray(o.foliage.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, o.foliage.mesh.nIdx, gl.UNSIGNED_SHORT, 0, o.foliage.trees);
    }

    gl.bindVertexArray(null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}
