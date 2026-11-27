#!/usr/bin/env python3
"""Bake OSM park and grass areas into Budapest city tiles for lush turf grass rendering.

Reads OSM leisure=park, landuse=grass from data/raw/landcover.json, ear-clips
them into 2D triangles, and writes them into each web/data/city/t_*.json.
"""
import sys, json, os, time

data_path = 'data/raw/landcover.json'
world_path = 'web/data/world.json'
city_dir = 'web/data/city'

if not os.path.exists(data_path):
    print(f"Skipping bake_parks: {data_path} not found")
    sys.exit(0)

data = json.load(open(data_path, encoding='utf-8'))
W = json.load(open(world_path, encoding='utf-8'))['near']

MLAT, MLON = 111183.84427765591, 75101.61052600462
S, WEST, N, E = 47.39, 18.93, 47.58, 19.25
DLAT, DLON = 0.009, 0.0133

def tile_of(lat, lon): return int((lat - S) // DLAT), int((lon - WEST) // DLON)
def origin(i, j): return (WEST + j * DLON - W['west']) * MLON, (S + i * DLAT - W['south']) * MLAT

def ccw(p1, p2, p3):
    return (p2[0]-p1[0]) * (p3[1]-p1[1]) - (p2[1]-p1[1]) * (p3[0]-p1[0])

def inside_tri(a, b, c, q):
    return ccw(a, b, q) > 1e-7 and ccw(b, c, q) > 1e-7 and ccw(c, a, q) > 1e-7

def ear_clip(p):
    n = len(p)
    if n < 3: return []
    if n == 3: return [(0, 1, 2)]
    idx = list(range(n))
    area = sum(p[i][0] * p[(i+1)%n][1] - p[(i+1)%n][0] * p[i][1] for i in range(n)) / 2
    if area < 0: idx.reverse()
    out, guard = [], 0
    while len(idx) > 3 and guard < 1000:
        guard += 1
        clipped = False
        for i in range(len(idx)):
            prev, cur, nxt = idx[i-1], idx[i], idx[(i+1) % len(idx)]
            a, b, c = p[prev], p[cur], p[nxt]
            if ccw(a, b, c) <= 1e-7: continue
            if any(inside_tri(a, b, c, p[q]) for q in idx if q not in (prev, cur, nxt)): continue
            out.append((prev, cur, nxt))
            idx.pop(i)
            clipped = True
            break
        if not clipped: break
    if len(idx) == 3: out.append((idx[0], idx[1], idx[2]))
    return out

tile_parks = {}
for e in data.get('elements', []):
    t = e.get('tags', {})
    if t.get('leisure') in ('park', 'garden', 'pitch', 'recreation_ground', 'village_green') or t.get('landuse') in ('grass', 'meadow', 'village_green'):
        g = e.get('geometry', [])
        if len(g) >= 3:
            lats = [p['lat'] for p in g]
            lons = [p['lon'] for p in g]
            min_la, max_la = min(lats), max(lats)
            min_lo, max_lo = min(lons), max(lons)
            if max_la < S or min_la > N or max_lo < WEST or min_lo > E:
                continue
            ring = [[round((p['lon'] - W['west']) * MLON, 1), round((p['lat'] - W['south']) * MLAT, 1)] for p in g]
            tris = ear_clip(ring)
            for i0, i1, i2 in tris:
                p0, p1, p2 = ring[i0], ring[i1], ring[i2]
                cx = (p0[0] + p1[0] + p2[0]) / 3
                cy = (p0[1] + p1[1] + p2[1]) / 3
                t_lon = cx / MLON + W['west']
                t_lat = cy / MLAT + W['south']
                ti, tj = tile_of(t_lat, t_lon)
                if 0 <= ti <= 21 and 0 <= tj <= 24:
                    ox, oy = origin(ti, tj)
                    k = f't_{ti}_{tj}.json'
                    if k not in tile_parks: tile_parks[k] = []
                    tile_parks[k].append([
                        round(p0[0] - ox, 1), round(p0[1] - oy, 1),
                        round(p1[0] - ox, 1), round(p1[1] - oy, 1),
                        round(p2[0] - ox, 1), round(p2[1] - oy, 1)
                    ])

updated = 0
for fname, tris in tile_parks.items():
    fpath = os.path.join(city_dir, fname)
    if os.path.exists(fpath):
        with open(fpath, 'r', encoding='utf-8') as f:
            d = json.load(f)
        d['parks'] = tris
        with open(fpath, 'w', encoding='utf-8') as f:
            json.dump(d, f, separators=(',', ':'))
        updated += 1

print(f"Bake parks: updated {updated} tiles with park geometry")

