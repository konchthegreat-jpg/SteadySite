/* Landing hero — STEADY holding station: props spin with blur discs, figure-8
   drift with nose following travel, camber breathing, periodic yaw sweep. */
(function () {
  'use strict';
  const canvas = document.getElementById('heroCanvas');
  if (!canvas || !window.SteadyEngine || !window.SteadyDrone) return;
  const E = window.SteadyEngine, SD = window.SteadyDrone;
  const R = E.createRenderer(canvas, { maxDpr: 1.75 });
  if (!R) { canvas.style.display = 'none'; return; }

  const drone = SD.buildDrone();
  drone.setExplode(0);
  drone.ensureMeshes(R);
  drone.update(0.016);
  drone.refreshMeshes(R);
  drone.setSpin(80);

  const cam = { eye: [0.34, 0.13, 0.98], target: [0, 0.01, 0], fov: 40 * Math.PI / 180, near: 0.05, far: 30 };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = 0, last = performance.now(), visible = true;
  let mx = 0, my = 0, smx = 0, smy = 0;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  window.addEventListener('pointermove', (e) => {
    mx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    my = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
  }, { passive: true });

  /* drift path: figure-8 around the hold point */
  const HOLD = [0.02, 0.012, 0.02];
  function station(tt) {
    const r = reduced ? 0 : 0.085;
    return [
      HOLD[0] + Math.sin(tt * 0.21) * r,
      HOLD[1] + Math.sin(tt * 0.53) * 0.006 + Math.sin(tt * 1.15) * 0.004,
      HOLD[2] + Math.sin(tt * 0.42 + 1.2) * r * 0.6
    ];
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    t += dt;
    drone.update(dt);
    drone.refreshMeshes(R);

    smx += (mx - smx) * Math.min(dt * 2.2, 1);
    smy += (my - smy) * Math.min(dt * 2.2, 1);

    /* camber breathing — the morphing wing never sits still */
    drone.setCamber(0.02 + (reduced ? 0 : 0.038 * Math.sin(t * 0.33)));

    const [px, py, pz] = station(t);
    const vel = station(t + 0.35);
    let yaw = Math.atan2(vel[0] - px, vel[2] - pz);
    /* periodic slow yaw sweep — scans the room every ~14 s */
    const cyc = t % 14;
    if (cyc > 9 && cyc < 12.2 && !reduced) {
      const k = (cyc - 9) / 3.2;
      yaw += Math.sin(k * Math.PI) * Math.PI * 2;
    }
    const pitch = reduced ? 0 : Math.sin(t * 0.61) * 0.022 + smy * 0.05;
    const roll = reduced ? 0 : Math.sin(t * 0.47 + 1.1) * 0.05 - smx * 0.05;

    const root = E.M4.compose(E.M4.T(px, py, pz), E.M4.compose(E.M4.Ry(yaw), E.M4.compose(E.M4.Rx(pitch), E.M4.Rz(roll))));
    for (const p of drone.parts) p.model = E.M4.mul(root, p.model);

    cam.eye = [
      0.34 - smx * 0.05 + Math.sin(t * 0.08) * 0.03,
      0.13 - smy * 0.03,
      0.98 + Math.cos(t * 0.08) * 0.03
    ];
    cam.target = [px * 0.6, 0.01, pz * 0.6];

    R.setLightDir(E.V3.norm([-0.4, 0.9, 0.5]));
    R.render(drone.parts, cam, [0, 0, 0, 0]);

    const fade = Math.max(0, 1 - (window.scrollY || 0) / 620);
    canvas.style.opacity = fade.toFixed(3);
  }
  requestAnimationFrame(frame);
})();
