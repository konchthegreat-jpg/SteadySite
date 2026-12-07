/* STEADY engine — compact WebGL2 renderer + geometry kit. No dependencies. */
(function (global) {
  'use strict';

  /* ============================ math ============================ */
  function m4Identity() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
  function m4Mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function m4Perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf;
    return m;
  }
  function m4LookAt(eye, c, up) {
    let zx = eye[0] - c[0], zy = eye[1] - c[1], zz = eye[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[3] = 0;
    m[4] = xy; m[5] = yy; m[6] = zy; m[7] = 0;
    m[8] = xz; m[9] = yz; m[10] = zz; m[11] = 0;
    m[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    m[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    m[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    m[15] = 1;
    return m;
  }
  function m4T(x, y, z) { const m = m4Identity(); m[12] = x; m[13] = y; m[14] = z; return m; }
  function m4Rx(a) { const c = Math.cos(a), s = Math.sin(a), m = m4Identity(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
  function m4Ry(a) { const c = Math.cos(a), s = Math.sin(a), m = m4Identity(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
  function m4Rz(a) { const c = Math.cos(a), s = Math.sin(a), m = m4Identity(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  function m4S(x, y, z) { const m = m4Identity(); m[0] = x; m[5] = (y === undefined ? x : y); m[10] = (z === undefined ? x : z); return m; }
  function m4Compose(t, r, s) {
    let m = m4Mul(t, r || m4Identity());
    if (s) m = m4Mul(m, s);
    return m;
  }
  function v3(x, y, z) { return [x || 0, y || 0, z || 0]; }
  function v3Add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function v3Cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function v3Len(a) { return Math.hypot(a[0], a[1], a[2]); }
  function v3Norm(a) { const l = v3Len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function v3Lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function v3Xform(m, p) {
    return [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
  }
  function projectPoint(viewProj, p, w, h) {
    const m = viewProj;
    const cx = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const cy = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const cw = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (cw <= 0) return null;
    return { x: (cx / cw * 0.5 + 0.5) * w, y: (1 - (cy / cw * 0.5 + 0.5)) * h, z: cw };
  }
  const clamp = (x, a, b) => x < a ? a : (x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth01 = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

  /* ======================= geometry builders ======================= */
  function Geo() { this.pos = []; this.idx = []; }
  Geo.prototype.tri = function (a, b, c) { const i = this.pos.length / 3; this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.idx.push(i, i + 1, i + 2); };
  Geo.prototype.quad = function (a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); };
  Geo.prototype.merge = function (other, mat) {
    const base = this.pos.length / 3;
    for (let i = 0; i < other.pos.length; i += 3) {
      const p = mat ? v3Xform(mat, [other.pos[i], other.pos[i + 1], other.pos[i + 2]]) : [other.pos[i], other.pos[i + 1], other.pos[i + 2]];
      this.pos.push(p[0], p[1], p[2]);
    }
    for (let i = 0; i < other.idx.length; i++) this.idx.push(other.idx[i] + base);
  };
  Geo.prototype.computeNormals = function () {
    const n = new Float32Array(this.pos.length);
    const idx = this.idx;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = this.pos[b] - this.pos[a], uy = this.pos[b + 1] - this.pos[a + 1], uz = this.pos[b + 2] - this.pos[a + 2];
      const vx = this.pos[c] - this.pos[a], vy = this.pos[c + 1] - this.pos[a + 1], vz = this.pos[c + 2] - this.pos[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 3; k++) { n[idx[i + k] * 3] += nx; n[idx[i + k] * 3 + 1] += ny; n[idx[i + k] * 3 + 2] += nz; }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    this.nrm = n;
    return this;
  };
  Geo.prototype.bounds = function () {
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = this.pos[i + k];
        if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v;
      }
    }
    return { min: mn, max: mx, center: [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2], size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
  };

  function boxGeo(sx, sy, sz, tx, ty, tz) {
    const g = new Geo();
    const x0 = (tx || 0) - sx / 2, x1 = (tx || 0) + sx / 2;
    const y0 = (ty || 0) - sy / 2, y1 = (ty || 0) + sy / 2;
    const z0 = (tz || 0) - sz / 2, z1 = (tz || 0) + sz / 2;
    g.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    g.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    g.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    g.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    g.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    g.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    return g;
  }
  function cylGeo(r0, r1, h, seg, cap0, cap1) {
    const g = new Geo();
    seg = seg || 24;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const p00 = [Math.cos(a0) * r0, -h / 2, Math.sin(a0) * r0], p01 = [Math.cos(a1) * r0, -h / 2, Math.sin(a1) * r0];
      const p10 = [Math.cos(a0) * r1, h / 2, Math.sin(a0) * r1], p11 = [Math.cos(a1) * r1, h / 2, Math.sin(a1) * r1];
      g.quad(p00, p01, p11, p10);
      if (cap0 && r0 > 0) g.tri([0, -h / 2, 0], p00, p01);
      if (cap1 && r1 > 0) g.tri([0, h / 2, 0], p11, p10);
    }
    return g;
  }
  /* lathe: profile = [[r,y]...] revolved around Y */
  function latheGeo(profile, seg) {
    const g = new Geo(); seg = seg || 28;
    const n = profile.length;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      for (let j = 0; j < n - 1; j++) {
        const p00 = [Math.cos(a0) * profile[j][0], profile[j][1], Math.sin(a0) * profile[j][0]];
        const p01 = [Math.cos(a1) * profile[j][0], profile[j][1], Math.sin(a1) * profile[j][0]];
        const p10 = [Math.cos(a0) * profile[j + 1][0], profile[j + 1][1], Math.sin(a0) * profile[j + 1][0]];
        const p11 = [Math.cos(a1) * profile[j + 1][0], profile[j + 1][1], Math.sin(a1) * profile[j + 1][0]];
        g.quad(p00, p01, p11, p10);
      }
    }
    return g;
  }
  /* loft: sections = [{x, pts:[[y,z]...]}], equal pt counts; caps ends */
  function loftGeo(sections, capStart, capEnd) {
    const g = new Geo();
    const n = sections.length, m = sections[0].pts.length;
    for (let i = 0; i < n - 1; i++) {
      const A = sections[i], B = sections[i + 1];
      for (let j = 0; j < m; j++) {
        const j2 = (j + 1) % m;
        const a = [A.x, A.pts[j][0], A.pts[j][1]], b = [A.x, A.pts[j2][0], A.pts[j2][1]];
        const c = [B.x, B.pts[j2][0], B.pts[j2][1]], d = [B.x, B.pts[j][0], B.pts[j][1]];
        g.quad(a, b, c, d);
      }
    }
    if (capStart) {
      const A = sections[0];
      for (let j = 1; j < m - 1; j++) {
        g.tri([A.x, A.pts[0][0], A.pts[0][1]], [A.x, A.pts[j + 1][0], A.pts[j + 1][1]], [A.x, A.pts[j][0], A.pts[j][1]]);
      }
    }
    if (capEnd) {
      const B = sections[n - 1];
      for (let j = 1; j < m - 1; j++) {
        g.tri([B.x, B.pts[0][0], B.pts[0][1]], [B.x, B.pts[j][0], B.pts[j][1]], [B.x, B.pts[j + 1][0], B.pts[j + 1][1]]);
      }
    }
    return g;
  }
  /* tube along polyline, around X by default via frames */
  function tubeGeo(points, radius, seg) {
    const g = new Geo(); seg = seg || 8;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dir = v3Norm(v3Sub(b, a));
      let up = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const side = v3Norm(v3Cross(dir, up));
      const up2 = v3Norm(v3Cross(side, dir));
      for (let k = 0; k < seg; k++) {
        const t0 = k / seg * Math.PI * 2, t1 = (k + 1) / seg * Math.PI * 2;
        const p = function (t, end) {
          const c = end ? b : a;
          const r = radius * (end && i === points.length - 2 ? 0.6 : 1);
          return [
            c[0] + (side[0] * Math.cos(t) + up2[0] * Math.sin(t)) * r,
            c[1] + (side[1] * Math.cos(t) + up2[1] * Math.sin(t)) * r,
            c[2] + (side[2] * Math.cos(t) + up2[2] * Math.sin(t)) * r
          ];
        };
        g.quad(p(t0, false), p(t1, false), p(t1, true), p(t0, true));
      }
    }
    return g;
  }
  /* NACA 4-digit airfoil. m=camber frac, p=position frac, t=thickness frac */
  function naca4(m, p, t, n) {
    const up = [], lo = [], camber = [];
    for (let i = 0; i <= n; i++) {
      const x = i / n;
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x);
      let yc = 0, dyc = 0;
      if (m !== 0) {
        if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dyc = 2 * m / (p * p) * (p - x); }
        else { yc = m / Math.pow(1 - p, 2) * ((1 - 2 * p) + 2 * p * x - x * x); dyc = 2 * m / Math.pow(1 - p, 2) * (p - x); }
      }
      const th = Math.atan(dyc);
      const xu = x - yt * Math.sin(th), yu = yc + yt * Math.cos(th);
      const xl = x + yt * Math.sin(th), yl = yc - yt * Math.cos(th);
      up.push([xu, yu]); lo.push([xl, yl]); camber.push([x, yc]);
    }
    return { up, lo, camber };
  }
  /* wing along +Z from root, chord along X (x=0 LE .. x=chord TE), y up */
  function wingGeo(halfSpan, chordRoot, chordTip, camber, thick, spanSeg, chordSeg) {
    const g = new Geo();
    const rows = [];
    for (let i = 0; i <= spanSeg; i++) {
      const t = i / spanSeg;
      const z = t * halfSpan;
      const chord = lerp(chordRoot, chordTip, t);
      const af = naca4(camber, 0.4, thick, chordSeg);
      const row = { z, chord, up: [], lo: [] };
      for (let j = 0; j <= chordSeg; j++) {
        row.up.push([af.up[j][0] * chord, af.up[j][1] * chord, z]);
        row.lo.push([af.lo[j][0] * chord, af.lo[j][1] * chord, z]);
      }
      rows.push(row);
    }
    for (let i = 0; i < spanSeg; i++) {
      const A = rows[i], B = rows[i + 1];
      for (let j = 0; j < chordSeg; j++) {
        g.quad(A.up[j], A.up[j + 1], B.up[j + 1], B.up[j]);
        g.quad(A.lo[j], B.lo[j], B.lo[j + 1], A.lo[j + 1]);
      }
      g.quad(A.up[chordSeg], [A.up[chordSeg][0] - 0.0001, A.up[chordSeg][1], A.up[chordSeg][2]], B.lo[chordSeg], B.up[chordSeg]);
      g.quad(A.up[0], B.up[0], B.lo[0], A.lo[0]);
    }
    /* tip cap */
    const T = rows[spanSeg];
    for (let j = 0; j < chordSeg; j++) {
      g.tri(T.up[j], T.up[j + 1], [T.up[j + 1][0] - 0.0001, (T.up[j + 1][1] + T.lo[j + 1][1]) / 2, T.up[j + 1][2]]);
    }
    return { geo: g, rows };
  }

  /* ============================ renderer ============================ */
  const VSH = `#version 300 es
  in vec3 aPos; in vec3 aNrm;
  uniform mat4 uModel, uVP; uniform mat3 uNrmMat;
  out vec3 vN; out vec3 vW;
  void main(){
    vec4 w = uModel * vec4(aPos,1.0);
    vW = w.xyz;
    vN = normalize(uNrmMat * aNrm);
    gl_Position = uVP * w;
  }`;
  const FSH = `#version 300 es
  precision highp float;
  in vec3 vN; in vec3 vW;
  uniform vec3 uColor; uniform float uOpacity; uniform vec3 uEmissive;
  uniform vec3 uCamPos; uniform vec3 uLightDir; uniform float uUnlit; uniform float uTwoSide;
  out vec4 frag;
  void main(){
    vec3 n = normalize(vN);
    if (uTwoSide > 0.5 && !gl_FrontFacing) n = -n;
    vec3 v = normalize(uCamPos - vW);
    vec3 l = normalize(uLightDir);
    float diff = max(dot(n,l),0.0);
    vec3 fillDir = normalize(vec3(-l.x, 0.30, -l.z));
    float fill = max(dot(n,fillDir),0.0);
    vec3 h = normalize(l+v);
    float spec = pow(max(dot(n,h),0.0), 42.0);
    float sheen = pow(max(dot(n,fillDir),0.0), 10.0);
    float hemi = 0.5 * n.y + 0.5;
    vec3 sky = vec3(0.34,0.40,0.50);
    vec3 gnd = vec3(0.06,0.065,0.085);
    vec3 base = uColor * (0.24 + 0.62*diff) * mix(gnd, sky, hemi);
    base += uColor * vec3(0.38,0.47,0.66) * fill * 0.34;
    base += vec3(0.92,0.96,1.0) * max(n.y,0.0) * 0.05;
    base += uColor * spec * 0.9 + vec3(1.0)*spec*0.22;
    base += uColor * vec3(0.30,0.38,0.55) * sheen * 0.10;
    float rim = pow(1.0 - max(dot(n,v),0.0), 3.0);
    base += vec3(0.16,0.42,1.0) * rim * 0.30;
    vec3 col = mix(base, uColor, uUnlit) + uEmissive;
    frag = vec4(col, uOpacity);
  }`;
  const VSH_PICK = `#version 300 es
  in vec3 aPos; uniform mat4 uModel, uVP;
  void main(){ gl_Position = uVP * uModel * vec4(aPos,1.0); }`;
  const FSH_PICK = `#version 300 es
  precision highp float; uniform vec3 uPick; out vec4 frag;
  void main(){ frag = vec4(uPick, 1.0); }`;

  function compile(gl, vs, fs) {
    const p = gl.createProgram();
    const mk = (t, src) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    };
    mk(gl.VERTEX_SHADER, vs); mk(gl.FRAGMENT_SHADER, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  function createRenderer(canvas, opts) {
    opts = opts || {};
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const prog = compile(gl, VSH, FSH);
    const pickProg = compile(gl, VSH_PICK, FSH_PICK);
    const U = {}, PU = {};
    ['uModel','uVP','uNrmMat','uColor','uOpacity','uEmissive','uCamPos','uLightDir','uUnlit','uTwoSide'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    ['uModel','uVP','uPick'].forEach(n => PU[n] = gl.getUniformLocation(pickProg, n));
    const aPos = gl.getAttribLocation(prog, 'aPos');
    const aNrm = gl.getAttribLocation(prog, 'aNrm');
    const paPos = gl.getAttribLocation(pickProg, 'aPos');

    function mesh(geo) {
      geo.computeNormals();
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const pb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.pos), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
      const nb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nb);
      gl.bufferData(gl.ARRAY_BUFFER, geo.nrm, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(aNrm);
      gl.vertexAttribPointer(aNrm, 3, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(geo.idx), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: geo.idx.length, pb, nb, ib };
    }
    function disposeMesh(m) { gl.deleteBuffer(m.pb); gl.deleteBuffer(m.nb); gl.deleteBuffer(m.ib); gl.deleteVertexArray(m.vao); }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr || 2);
      const w = Math.floor(canvas.clientWidth * dpr), h = Math.floor(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, canvas.width, canvas.height);
      return { w, h };
    }

    let lightDir = v3Norm(v3(-0.5, 1.0, 0.6));

    function render(parts, cam, bg) {
      const { w, h } = resize();
      gl.clearColor(bg[0], bg[1], bg[2], bg[3] === undefined ? 1 : bg[3]);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const proj = m4Perspective(cam.fov || 50 * Math.PI / 180, w / h, cam.near || 0.02, cam.far || 60);
      const view = m4LookAt(cam.eye, cam.target, cam.up || [0, 1, 0]);
      const vp = m4Mul(proj, view);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(U.uVP, false, vp);
      gl.uniform3fv(U.uCamPos, cam.eye);
      gl.uniform3fv(U.uLightDir, lightDir);
      gl.uniform1f(U.uUnlit, 0);
      const opaque = [], trans = [];
      for (const p of parts) if (p.visible !== false) (p.opacity !== undefined && p.opacity < 1 ? trans : opaque).push(p);
      const draw = (p) => {
        gl.uniformMatrix4fv(U.uModel, false, p.model);
        const nm = normalMat3(p.model);
        gl.uniformMatrix3fv(U.uNrmMat, false, nm);
        gl.uniform3fv(U.uColor, p.color);
        gl.uniform1f(U.uOpacity, p.opacity === undefined ? 1 : p.opacity);
        gl.uniform3fv(U.uEmissive, p.emissive || [0, 0, 0]);
        gl.uniform1f(U.uTwoSide, p.twoSided ? 1 : 0);
        gl.bindVertexArray(p.mesh.vao);
        if (p.opacity !== undefined && p.opacity < 1) gl.depthMask(false);
        gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
        if (p.opacity !== undefined && p.opacity < 1) gl.depthMask(true);
      };
      opaque.forEach(draw); trans.forEach(draw);
      gl.bindVertexArray(null);
      return vp;
    }

    function pickAt(parts, cam, clientX, clientY, canvas) {
      const rect = canvas.getBoundingClientRect();
      const px = Math.floor((clientX - rect.left) / rect.width * canvas.width);
      const py = Math.floor((1 - (clientY - rect.top) / rect.height) * canvas.height);
      if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return null;
      const { w, h } = resize();
      const proj = m4Perspective(cam.fov || 50 * Math.PI / 180, w / h, cam.near || 0.02, cam.far || 60);
      const vp = m4Mul(proj, m4LookAt(cam.eye, cam.target, cam.up || [0, 1, 0]));
      gl.useProgram(pickProg);
      gl.uniformMatrix4fv(PU.uVP, false, vp);
      gl.clearColor(0, 0, 0, 1);
      gl.disable(gl.BLEND);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let hit = null;
      for (const p of parts) {
        if (p.visible === false || p.pickId === undefined) continue;
        gl.uniformMatrix4fv(PU.uModel, false, p.model);
        const id = p.pickId;
        gl.uniform3f(PU.uPick, ((id >> 16) & 255) / 255, ((id >> 8) & 255) / 255, (id & 255) / 255);
        gl.bindVertexArray(p.mesh.vao);
        gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindVertexArray(null);
      const buf = new Uint8Array(4);
      gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      const id = (buf[0] << 16) | (buf[1] << 8) | buf[2];
      if (id) hit = parts.find(p => p.pickId === id) || null;
      return hit;
    }

    return { gl, mesh, disposeMesh, render, pickAt, resize, canvas, setLightDir: (d) => { lightDir = v3Norm(d); } };
  }

  function normalMat3(m) {
    return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
  }

  /* orbit controls: drag orbit, wheel zoom, shift-drag / two-finger pan */
  function orbit(canvas, cam, opts) {
    opts = opts || {};
    let yaw = opts.yaw !== undefined ? opts.yaw : -0.9, pitch = opts.pitch !== undefined ? opts.pitch : 0.42;
    let dist = opts.dist || 1.2, target = (opts.target || v3(0, 0, 0)).slice();
    const minD = opts.minDist || 0.25, maxD = opts.maxDist || 4;
    let mode = 0, lx = 0, ly = 0, pinch = 0, interacting = false;
    function apply() {
      pitch = clamp(pitch, -1.35, 1.45);
      dist = clamp(dist, minD, maxD);
      cam.eye = [
        target[0] + dist * Math.cos(pitch) * Math.sin(yaw),
        target[1] + dist * Math.sin(pitch),
        target[2] + dist * Math.cos(pitch) * Math.cos(yaw)
      ];
      cam.target = target;
      if (opts.onChange) opts.onChange();
    }
    apply();
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      mode = e.shiftKey || e.button === 1 ? 2 : 1;
      interacting = true;
      lx = e.clientX; ly = e.clientY;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!mode) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      if (mode === 1) {
        yaw -= dx * 0.0055; pitch += dy * 0.0055;
      } else {
        const s = dist * 0.0016;
        const rx = Math.cos(yaw), rz = Math.sin(yaw);
        target[0] -= dx * s * rx; target[2] -= dx * s * rz;
        target[1] += dy * s;
      }
      apply();
    });
    const end = (e) => { mode = 0; interacting = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      dist *= Math.pow(1.0016, e.deltaY);
      apply();
    }, { passive: false });
    canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinch) {
        e.preventDefault();
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        dist *= pinch / d; pinch = d; apply();
      }
    }, { passive: false });
    return {
      apply, set: (o) => { if (o.yaw !== undefined) yaw = o.yaw; if (o.pitch !== undefined) pitch = o.pitch; if (o.dist !== undefined) dist = o.dist; if (o.target) target = o.target.slice(); apply(); },
      get state() { return { yaw, pitch, dist, target }; },
      get userInteracting() { return interacting; }
    };
  }

  const STEADY = {
    M4: { identity: m4Identity, mul: m4Mul, perspective: m4Perspective, lookAt: m4LookAt, T: m4T, Rx: m4Rx, Ry: m4Ry, Rz: m4Rz, S: m4S, compose: m4Compose },
    V3: { add: v3Add, sub: v3Sub, scale: v3Scale, dot: v3Dot, cross: v3Cross, len: v3Len, norm: v3Norm, lerp: v3Lerp, xform: v3Xform, v: v3 },
    Geo, boxGeo, cylGeo, latheGeo, loftGeo, tubeGeo, naca4, wingGeo,
    projectPoint, clamp, lerp, smooth01, normalMat3,
    createRenderer, orbit
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = STEADY;
  global.SteadyEngine = STEADY;
})(typeof window !== 'undefined' ? window : globalThis);
