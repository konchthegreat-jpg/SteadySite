#!/usr/bin/env python3
"""Convert binary STL parts into a compact indexed binary mesh format (.smb).

The CAD STLs are non-indexed (3 vertices per triangle) and large; the web
loader needs welded, indexed geometry. Coordinates are kept in millimetres,
in the CAD frame: x = length (nose at x=0, +x aft), y = span, z = up.

Output layout (little-endian):
  magic   4s   b"SMB1"
  nVerts  u32
  nTris   u32
  pos     f32 * nVerts * 3
  idx     u32 * nTris * 3

Usage: python3 tools/convert_stl.py [src_dir] [out_dir]
"""
import glob
import os
import struct
import sys

def read_stl(path):
    with open(path, "rb") as f:
        header = f.read(80)
        if header[:5].lower() == b"solid" and b"facet" in f.read(200) + b"":
            raise SystemExit(f"{path}: ASCII STL not supported")
        f.seek(80)
        (n,) = struct.unpack("<I", f.read(4))
        tris = []
        for _ in range(n):
            data = f.read(50)
            vals = struct.unpack("<12fH", data)
            tris.append((vals[3:6], vals[6:9], vals[9:12]))
    return tris

def weld(tris, quant=10000.0):
    """Merge coincident vertices; returns (positions, indices)."""
    vmap = {}
    pos = []
    idx = []
    for tri in tris:
        face = []
        for v in tri:
            key = (round(v[0] * quant), round(v[1] * quant), round(v[2] * quant))
            i = vmap.get(key)
            if i is None:
                i = len(pos)
                pos.append(v)
                vmap[key] = i
            face.append(i)
        a, b, c = face
        if a != b and b != c and a != c:
            idx.extend(face)
    return pos, idx

def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "."
    out = sys.argv[2] if len(sys.argv) > 2 else "src/static/assets/models"
    os.makedirs(out, exist_ok=True)
    total_in = total_out = 0
    for stl in sorted(glob.glob(os.path.join(src, "*.stl"))):
        name = os.path.splitext(os.path.basename(stl))[0]
        tris = read_stl(stl)
        pos, idx = weld(tris)
        data = bytearray()
        data += b"SMB1"
        data += struct.pack("<II", len(pos), len(idx) // 3)
        for v in pos:
            data += struct.pack("<fff", *v)
        data += struct.pack(f"<{len(idx)}I", *idx)
        dest = os.path.join(out, name + ".smb")
        with open(dest, "wb") as f:
            f.write(data)
        total_in += os.path.getsize(stl)
        total_out += len(data)
        print(f"{name:34s} tris={len(idx)//3:6d} verts={len(pos):6d} "
              f"{os.path.getsize(stl)//1024:5d} KB -> {len(data)//1024:5d} KB")
    print(f"total: {total_in//1024} KB -> {total_out//1024} KB")

if __name__ == "__main__":
    main()
