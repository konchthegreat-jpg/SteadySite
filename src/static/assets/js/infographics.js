/* Landing infographics — #fireCanvas: forest-fire SAR scene with hovering STEADY;
   #originsCanvas: slow exploded/reassembled drone loop. Each runs only when onscreen. */
(function () {
  'use strict';
  if (!window.SteadyEngine || !window.SteadyDrone) return;
  const E = window.SteadyEngine, SD = window.SteadyDrone;
  const { M4, V3, clamp } = E;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function makeScene(canvas) {
    const R = E.createRenderer(canvas, { maxDpr: 1.6 });
    return R ? { R, canvas } : null;
  }

  /* ---------------- FIRE SCENE ---------------- */
  function fireScene(canvas) {
    const sc = makeScene(canvas);
    if (!sc) { canvas.style.display = 'none'; return; }
    const R = sc.R;
    const GY = -0.14;
    const parts = [];
    const rand = (function () { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

    function add(geo, color, pos, opts) {
      parts.push(Object.assign({ geo, mesh: R.mesh(geo), color, model: M4.T(pos[0], pos[1], pos[2]), visible: true }, opts || {}));
    }
    function sphereGeo(r, seg) {
      const prof = [];
      for (let i = 0; i <= seg; i++) {
        const a = -Math.PI / 2 + i / seg * Math.PI;
        prof.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
      return E.latheGeo(prof, seg * 2);
    }
    function coneGeo(r, h, seg) {
      const prof = [[0, h], [r, h * 0.35], [r * 0.82, 0]];
      return E.latheGeo(prof, seg);
    }

    add(E.boxGeo(7, 0.02, 7, 0, GY - 0.011, 0), [0.055, 0.072, 0.058], [0, 0, 0]);

    /* forest: 18 trees, 5 burning */
    const trees = [];
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2 + rand() * 0.5;
      const d = 0.9 + rand() * 2.2;
      const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.8;
      const h = 0.5 + rand() * 0.4, fr = 0.30 + rand() * 0.16;
      const g = new E.Geo();
      g.merge(E.cylGeo(0.024, 0.034, h, 7, true, true), M4.T(0, h / 2, 0));
      g.merge(sphereGeo(fr, 9), M4.T(0, h + fr * 0.7, 0));
      g.merge(sphereGeo(fr * 0.7, 8), M4.T(fr * 0.38, h + fr * 1.22, fr * 0.18));
      const burning = i % 4 === 1;
      trees.push({ x, z, h, fr, burning, part: add(g, burning ? [0.10, 0.075, 0.055] : [0.05, 0.11, 0.062], [x, GY, z]) });
    }
    /* flames on burning trees */
    const flames = [];
    trees.forEach((tr) => {
      if (!tr.burning) return;
      for (let f = 0; f < 3; f++) {
        const fh = 0.22 + rand() * 0.20;
        const fx = tr.x + (rand() - 0.5) * tr.fr * 0.9;
        const fz = tr.z + (rand() - 0.5) * tr.fr * 0.9;
        const p = { geo: coneGeo(0.045 + rand() * 0.03, fh, 8), mesh: R.mesh(coneGeo(0.045 + rand() * 0.03, fh, 8)), color: [0.98, 0.42 + rand() * 0.2, 0.08], model: M4.T(fx, GY + tr.h * 0.7, fz), emissive: [0.55, 0.10, 0.0], opacity: 0.92, visible: true, _ph: rand() * 6.28, _fy: GY + tr.h * 0.7, _fx: fx, _fz: fz };
        parts.push(p); flames.push(p);
      }
    });
    /* embers */
    const embers = [];
    const emberGeo = E.latheGeo([[0, 0.011], [0.008, 0.004], [0, -0.011]], 6);
    for (let i = 0; i < 22; i++) {
      const src = trees.filter(t => t.burning)[i % trees.filter(t => t.burning).length];
      const p = { geo: emberGeo, mesh: R.mesh(emberGeo), color: [1.0, 0.62, 0.15], model: M4.identity(), emissive: [0.85, 0.30, 0.02], opacity: 0.9, visible: true, _t: rand(), _sp: 0.25 + rand() * 0.35, _x: src.x + (rand() - 0.5) * 0.3, _z: src.z + (rand() - 0.5) * 0.3, _sw: rand() * 6.28 };
      parts.push(p); embers.push(p);
    }
    /* smoke puffs */
    const smoke = [];
    const puffGeo = sphereGeo(0.075, 8);
    for (let i = 0; i < 10; i++) {
      const src = trees.filter(t => t.burning)[i % trees.filter(t => t.burning).length];
      const p = { geo: puffGeo, mesh: R.mesh(puffGeo), color: [0.30, 0.30, 0.33], model: M4.identity(), opacity: 0.16, visible: true, _t: rand(), _sp: 0.10 + rand() * 0.12, _x: src.x, _z: src.z };
      parts.push(p); smoke.push(p);
    }

    /* STEADY on station — scaled root model */
    const drone = SD.buildDrone();
    drone.setExplode(0); drone.setStow(0); drone.setDoors(0); drone.setSpin(60);
    drone.ensureMeshes(R); drone.update(0.016); drone.refreshMeshes(R);
    const DSCALE = 0.5, DY = 0.62, DX = 0.15, DZ = -0.35;

    /* scan cone from gimbal toward the hottest tree */
    const hot = trees.filter(t => t.burning)[0];
    const tip0 = [0.15, 0.55, -0.35];
    const hit0 = [hot.x, GY + 0.15, hot.z];
    const d0 = V3.sub(hit0, tip0);
    const len0 = V3.len(d0);
    const cone = E.latheGeo([[0.006, 0], [0.26, len0]], 20, true);
    const azim = Math.atan2(d0[0], d0[2]);
    const phi = Math.acos(clamp(d0[1] / len0, -1, 1));
    const scanModel = M4.compose(M4.T(tip0[0], tip0[1], tip0[2]), M4.compose(M4.Ry(azim), M4.Rx(phi)));
    const scan = { geo: cone, mesh: R.mesh(cone), color: [0.35, 0.62, 1.0], opacity: 0.07, visible: true, twoSided: true, model: scanModel };
    parts.push(scan);

    const cam = { eye: [1.75, 0.5, 1.55], target: [0, 0.18, 0], fov: 42 * Math.PI / 180, near: 0.02, far: 30 };
    let t = 0, last = performance.now(), on = false;

    function frame(now) {
      requestAnimationFrame(frame);
      if (!on) { last = now; return; }
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      t += dt;

      for (const f of flames) {
        const s = 0.8 + Math.sin(t * 7 + f._ph) * 0.18 + Math.sin(t * 13.7 + f._ph * 2) * 0.08;
        f.model = M4.compose(M4.T(f._fx, f._fy, f._fz), M4.S(s, s * (0.92 + Math.sin(t * 9 + f._ph) * 0.16), s));
      }
      for (const em of embers) {
        em._t += dt * em._sp;
        if (em._t > 1) { em._t = 0; }
        const y = GY + 0.35 + em._t * 1.05;
        const sway = Math.sin(t * 2.2 + em._sw) * 0.05 * em._t;
        em.model = M4.T(em._x + sway, y, em._z + sway * 0.6);
        em.opacity = 0.9 * (1 - em._t);
        em.visible = em.opacity > 0.02;
      }
      for (const sm of smoke) {
        sm._t += dt * sm._sp;
        if (sm._t > 1) sm._t = 0;
        const y = GY + 0.55 + sm._t * 1.5;
        const s = 0.7 + sm._t * 2.1;
        sm.model = M4.compose(M4.T(sm._x + Math.sin(t * 0.7 + sm._t * 4) * 0.14, y, sm._z), M4.S(s, s, s));
        sm.opacity = 0.15 * (1 - sm._t);
        sm.visible = sm.opacity > 0.01;
      }

      drone.update(dt); drone.refreshMeshes(R);
      const bob = reduced ? 0 : Math.sin(t * 1.05) * 0.012 + Math.sin(t * 0.47) * 0.007;
      const yaw = reduced ? 0 : Math.sin(t * 0.3) * 0.12 + Math.PI * 0.06;
      const root = M4.compose(M4.T(DX, DY + bob, DZ), M4.S(DSCALE, DSCALE, DSCALE));
      const rootYaw = M4.mul(root, M4.Ry(yaw));
      for (const p of drone.parts) p.model = M4.mul(rootYaw, p.model);

      scan.opacity = 0.055 + 0.025 * Math.sin(t * 2.4);

      R.setLightDir(V3.norm([-0.5, 0.85, 0.35]));
      R.render(parts.concat(drone.parts), cam, [0.01, 0.012, 0.016, 1]);
    }
    requestAnimationFrame(frame);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((en) => { on = en[0].isIntersecting; }, { threshold: 0.05 }).observe(canvas);
    } else { on = true; }
  }

  /* ---------------- ORIGINS EXPLODED LOOP ---------------- */
  function originsScene(canvas) {
    const sc = makeScene(canvas);
    if (!sc) { canvas.style.display = 'none'; return; }
    const R = sc.R;
    const drone = SD.buildDrone();
    drone.ensureMeshes(R); drone.update(0.016); drone.refreshMeshes(R);
    drone.setDoors(0.9);
    const cam = { eye: [0.5, 0.24, 0.72], target: [0, 0.02, 0], fov: 40 * Math.PI / 180, near: 0.02, far: 20 };
    let t = 0, last = performance.now(), on = false;

    function frame(now) {
      requestAnimationFrame(frame);
      if (!on) { last = now; return; }
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      t += dt;
      const ex = reduced ? 0.35 : 0.30 + 0.30 * Math.sin(t * 0.55);
      drone.setExplode(ex);
      drone.update(dt); drone.refreshMeshes(R);
      const root = M4.Ry(reduced ? 0.5 : t * 0.25);
      for (const p of drone.parts) p.model = M4.mul(root, p.model);
      R.setLightDir(V3.norm([-0.4, 0.9, 0.5]));
      R.render(drone.parts, cam, [0, 0, 0, 0]);
    }
    requestAnimationFrame(frame);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((en) => { on = en[0].isIntersecting; }, { threshold: 0.05 }).observe(canvas);
    } else { on = true; }
  }

  const fc = document.getElementById('fireCanvas');
  if (fc) fireScene(fc);
  const oc = document.getElementById('originsCanvas');
  if (oc) originsScene(oc);
})();
