/* Landing hero — the CAD model in the top panel: slow orbit, periodic
   deploy/stow cycle showing the wing drive. Fades as you scroll. */
(function () {
  'use strict';
  const canvas = document.getElementById('heroCanvas');
  if (!canvas || !window.SteadyEngine || !window.SteadyDrone) return;
  const wingStateEl = document.getElementById('heroWingState');
  const E = window.SteadyEngine;
  const R = E.createRenderer(canvas, { maxDpr: 1.75 });
  if (!R) { canvas.style.display = 'none'; return; }

  const cam = { eye: [0.42, 0.18, 0.62], target: [0, 0.01, 0], fov: 40 * Math.PI / 180, near: 0.05, far: 30 };
  const orbit = E.orbit(canvas, cam, { yaw: -0.9, pitch: 0.35, dist: 0.72, minDist: 0.35, maxDist: 1.6, target: [0, 0.01, 0] });

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let t = 0, last = performance.now(), visible = true, loaded = false;
  let drone = null;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });

  window.SteadyDrone.load().then((d) => {
    drone = d;
    drone.ensureMeshes(R);
    drone.update(0.016);
    loaded = true;
    const boot = document.getElementById('boot');
    if (boot) boot.classList.add('done');
  }).catch(() => {});

  /* stow cycle: deploy 6 s -> sweep stow 3 s -> hold 3 s -> deploy */
  function sweepTarget(tt) {
    if (reduced) return 0;
    const cyc = tt % 13;
    if (cyc < 6) return 0;
    if (cyc < 9) return (cyc - 6) / 3;
    if (cyc < 11.5) return 1;
    return 1 - (cyc - 11.5) / 1.5;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!loaded || !visible) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    t += dt;
    drone.update(dt);

    /* slow auto orbit until the visitor grabs it */
    const st = orbit.state;
    if (!orbit.userInteracting) orbit.set({ yaw: st.yaw + dt * 0.12 });
    const sweep = sweepTarget(t);
    drone.setSweep(sweep);
    /* complementary morph: as the wings stow, the four tilt rotors fold out
       into the quad VTOL configuration; as they deploy, the props stow away */
    drone.setProps(sweep);
    drone.setTilt(0.16 * sweep);
    drone.setSpin(sweep > 0.5 ? 0.55 : 0);
    if (wingStateEl) wingStateEl.textContent = sweep > 0.5 ? 'wings stowed · rotors out' : 'wings out';

    R.setLightDir(E.V3.norm([-0.4, 0.9, 0.5]));
    R.render(drone.parts, cam, [0, 0, 0, 0]);

    const fade = Math.max(0, 1 - (window.scrollY || 0) / 620);
    canvas.style.opacity = fade.toFixed(3);
  }
  requestAnimationFrame(frame);
})();
