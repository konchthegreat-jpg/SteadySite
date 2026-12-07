/* STEADY model loader \u2014 fetches the welded CAD meshes (.smb, millimetres)
   produced by tools/convert_stl.py and converts them into engine geometry.
   CAD frame: x = length (nose at x=0, +x aft), y = span, z = up.
   Engine frame: x = length, y = up, z = span right. Units: metres. */
(function (global) {
  'use strict';

  const SCALE = 0.001;

  function parseSmb(buf) {
    const dv = new DataView(buf);
    if (dv.getUint8(0) !== 0x53 || dv.getUint8(1) !== 0x4D || dv.getUint8(2) !== 0x42 || dv.getUint8(3) !== 0x31) {
      throw new Error('bad mesh file');
    }
    const nVerts = dv.getUint32(4, true);
    const nTris = dv.getUint32(8, true);
    const pos = new Float32Array(nVerts * 3);
    let o = 12;
    for (let i = 0; i < nVerts; i++) {
      pos[i * 3] = dv.getFloat32(o, true) * SCALE;
      pos[i * 3 + 1] = dv.getFloat32(o + 8, true) * SCALE;  /* CAD z -> engine y */
      pos[i * 3 + 2] = dv.getFloat32(o + 4, true) * SCALE;  /* CAD y -> engine z */
      o += 12;
    }
    const idx = new Uint32Array(nTris * 3);
    for (let i = 0; i < idx.length; i++) { idx[i] = dv.getUint32(o, true); o += 4; }
    return { pos, idx };
  }

  /* split so every chunk stays inside the renderer's 16-bit index budget */
  function chunk(pos, idx) {
    const MAXV = 62000;
    if (pos.length / 3 <= MAXV) return [{ pos, idx }];
    const out = [];
    let i = 0;
    while (i < idx.length) {
      const remap = new Map();
      const cpos = [], cidx = [];
      while (i < idx.length) {
        const tri = [idx[i], idx[i + 1], idx[i + 2]];
        let newCount = 0;
        for (const v of tri) if (!remap.has(v)) newCount++;
        if (cpos.length / 3 + newCount > MAXV && cidx.length) break;
        const ids = [];
        for (const v of tri) {
          let m = remap.get(v);
          if (m === undefined) { m = cpos.length / 3; remap.set(v, m); cpos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
          ids.push(m);
        }
        cidx.push(ids[0], ids[1], ids[2]);
        i += 3;
      }
      out.push({ pos: new Float32Array(cpos), idx: new Uint32Array(cidx) });
    }
    return out;
  }

  const cache = {};
  const CENTER = [0, 0, 0];
  let loaded = false;

  function load(names, onProgress) {
    const uniq = names.filter((n) => !cache[n]);
    let done = 0;
    const jobs = uniq.map((name) =>
      fetch('assets/models/' + name + '.smb')
        .then((r) => { if (!r.ok) throw new Error('mesh ' + name + ': HTTP ' + r.status); return r.arrayBuffer(); })
        .then((buf) => {
          const m = parseSmb(buf);
          cache[name] = chunk(m.pos, m.idx).map((c) => {
            const g = new global.SteadyEngine.Geo();
            g.pos = Array.prototype.slice.call(c.pos);
            g.idx = Array.prototype.slice.call(c.idx);
            return g;
          });
          done++;
          if (onProgress) onProgress(done, uniq.length);
        })
    );
    return Promise.all(jobs).then(() => {
      if (!loaded) {
        /* overall bounds across everything loaded so far */
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const name in cache) {
          for (const g of cache[name]) {
            for (let i = 0; i < g.pos.length; i += 3) {
              for (let k = 0; k < 3; k++) {
                const v = g.pos[i + k];
                if (v < mn[k]) mn[k] = v;
                if (v > mx[k]) mx[k] = v;
              }
            }
          }
        }
        CENTER[0] = (mn[0] + mx[0]) / 2;
        CENTER[1] = (mn[1] + mx[1]) / 2;
        CENTER[2] = (mn[2] + mx[2]) / 2;
        loaded = true;
      }
      const out = {};
      for (const n of names) out[n] = cache[n];
      return out;
    });
  }

  global.SteadyModels = { load, parseSmb, center: CENTER };
})(typeof window !== 'undefined' ? window : globalThis);
