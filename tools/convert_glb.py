#!/usr/bin/env python3
"""Convert a GLB (binary glTF) of named parts into per-part .smb meshes.

The V10 GLB holds one node per printed part (34 nodes, no transforms,
indexed triangles, millimetres) with the CAD frame already matching the
site convention: x = length (+x aft), y = span, z = up.

For every node this writes <name>.smb (same layout convert_stl.py emits:
SMB1 | nVerts u32 | nTris u32 | pos f32*3n | idx u32*3t) and prints a
JSON summary (name, tris, verts, bounds in mm) that seeds the part
metadata in v10.js.

Usage: python3 tools/convert_glb.py model.glb [out_dir]
"""
import json
import os
import struct
import sys


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, _ver, _length = struct.unpack("<III", data[:12])
    if magic != 0x46546C67:
        raise SystemExit(f"{path}: not a GLB file")
    clen, ctype = struct.unpack("<II", data[12:20])
    if ctype != 0x4E4F534A:
        raise SystemExit(f"{path}: first chunk is not JSON")
    gltf = json.loads(data[20:20 + clen])
    off = 20 + clen
    blen, btype = struct.unpack("<II", data[off:off + 8])
    if btype != 0x004E4942:
        raise SystemExit(f"{path}: second chunk is not BIN")
    return gltf, data[off + 8:off + 8 + blen]


def accessor_view(gltf, bin_chunk, idx):
    acc = gltf["accessors"][idx]
    bv = gltf["bufferViews"][acc["bufferView"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    fmt = {5126: "f", 5123: "H", 5125: "I"}[acc["componentType"]]
    size = struct.calcsize(fmt)
    stride = bv.get("byteStride") or ncomp * size
    out = []
    for i in range(count):
        base = start + i * stride
        out.append(struct.unpack_from(f"<{ncomp}{fmt}", bin_chunk, base))
    return out


def weld(pos, tris, quant=10000.0):
    vmap = {}
    out_pos = []
    out_idx = []
    for tri in tris:
        face = []
        for vi in tri:
            v = pos[vi]
            key = (round(v[0] * quant), round(v[1] * quant), round(v[2] * quant))
            i = vmap.get(key)
            if i is None:
                i = len(out_pos)
                out_pos.append(v)
                vmap[key] = i
            face.append(i)
        a, b, c = face
        if a != b and b != c and a != c:
            out_idx.extend(face)
    return out_pos, out_idx


def write_smb(path, pos, idx):
    data = bytearray()
    data += b"SMB1"
    data += struct.pack("<II", len(pos), len(idx) // 3)
    for v in pos:
        data += struct.pack("<fff", *v)
    data += struct.pack(f"<{len(idx)}I", *idx)
    with open(path, "wb") as f:
        f.write(data)
    return len(data)


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else "src/static/assets/models"
    os.makedirs(out, exist_ok=True)
    gltf, bin_chunk = read_glb(src)
    summary = []
    for node in gltf["nodes"]:
        name = node.get("name", f"node_{len(summary)}")
        if "mesh" not in node:
            continue
        mesh = gltf["meshes"][node["mesh"]]
        pos, tris = [], []
        for prim in mesh["primitives"]:
            mode = prim.get("mode", 4)
            if mode != 4:
                raise SystemExit(f"{name}: unsupported primitive mode {mode}")
            p = accessor_view(gltf, bin_chunk, prim["attributes"]["POSITION"])
            base = len(pos)
            pos.extend(p)
            if "indices" in prim:
                ind = accessor_view(gltf, bin_chunk, prim["indices"])
                flat = [i[0] for i in ind]
                if len(flat) % 3:
                    raise SystemExit(f"{name}: index count {len(flat)} not a multiple of 3")
                tris.extend(
                    (base + flat[i], base + flat[i + 1], base + flat[i + 2])
                    for i in range(0, len(flat), 3)
                )
            else:
                tris.extend(
                    (base + i, base + i + 1, base + i + 2)
                    for i in range(0, len(p), 3)
                )
        wpos, widx = weld(pos, tris)
        size = write_smb(os.path.join(out, f"{name}.smb"), wpos, widx)
        mn = [round(min(v[k] for v in wpos), 1) for k in range(3)]
        mx = [round(max(v[k] for v in wpos), 1) for k in range(3)]
        summary.append({
            "name": name, "tris": len(widx) // 3, "verts": len(wpos),
            "min": mn, "max": mx, "kb": round(size / 1024),
        })
        print(f"{name:26s} tris={len(widx)//3:6d} verts={len(wpos):6d} "
              f"bounds=({mn})..({mx}) {size // 1024} KB")
    js = os.path.join(out, "v10_parts.json")
    with open(js, "w") as f:
        json.dump(summary, f, indent=1)
    print(f"wrote {len(summary)} parts + {js}")


if __name__ == "__main__":
    main()
