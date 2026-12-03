/* Anatomy page — interactive exploded 3D view of STEADY. */
(function () {
  'use strict';
  if (!window.SteadyEngine || !window.SteadyDrone) return;
  const E = window.SteadyEngine, SD = window.SteadyDrone;
  const { M4, V3, clamp, lerp, smooth01 } = E;

  const canvas = document.getElementById('stageCanvas');
  const R = E.createRenderer(canvas, { maxDpr: 2 });
  if (!R) {
    var wf = document.getElementById('webglFail');
    if (wf) wf.style.display = 'flex';
    return;
  }

  const drone = SD.buildDrone();
  drone.ensureMeshes(R);
  drone.update(0.016);
  drone.refreshMeshes(R);

  /* ---------------- camera ---------------- */
  const cam = { eye: [0, 0, 1], target: [0, 0.03, 0], fov: 44 * Math.PI / 180, near: 0.02, far: 40 };
  const controls = E.orbit(canvas, cam, { yaw: -0.85, pitch: 0.32, dist: 1.05, minDist: 0.3, maxDist: 3, target: [0, 0.03, 0] });

  /* ---------------- state ---------------- */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = {
    explode: { cur: 0, target: 0, vel: 0 },
    sweep: { cur: 0, target: 0 },
    deploy: { cur: 0, target: 0 },
    doors: { cur: 0, target: 0 },
    labels: true,
    xray: false,
    selected: null
  };

  function stepValue(v, dt, freq, zeta) {
    const x = v.cur - v.target;
    const a = -(freq * freq) * x - 2 * zeta * freq * (v.vel || 0);
    v.vel = (v.vel || 0) + a * dt; v.cur += v.vel * dt;
    v.cur = clamp(v.cur, 0, 1);
    if (Math.abs(x) < 0.0008 && Math.abs(v.vel) < 0.001) { v.cur = v.target; v.vel = 0; }
  }
  function setTarget(v, t, vel) { v.target = clamp(t, 0, 1); if (vel !== undefined) v.vel = clamp(vel, -2.5, 2.5); }

  /* ---------------- UI refs ---------------- */
  const $ = (id) => document.getElementById(id);

  /* ---------------- collapsible panels (fixed positions, no dragging) ---------------- */
  const hintEl = $('hintToast');
  let hintTimer = null;
  function hint(msg) {
    if (!hintEl) return;
    hintEl.textContent = msg;
    hintEl.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hintEl.classList.remove('show'), 2600);
  }
  const PANELS = ['stageHead', 'morphPanel', 'stowPanel', 'infoWindow'];
  PANELS.forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.querySelectorAll('[data-collapse]').forEach((b) => b.addEventListener('click', () => {
      el.classList.toggle('collapsed');
    }));
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
      el.classList.add('panel-hidden');
      syncPanelsBtn();
    }));
  });
  function syncPanelsBtn() {
    const anyHidden = PANELS.some((id) => { const el = $(id); return el && el.classList.contains('panel-hidden'); });
    const bp = $('btnPanels');
    if (bp) bp.classList.toggle('on', anyHidden);
  }
  $('btnPanels').addEventListener('click', () => {
    PANELS.forEach((id) => { const el = $(id); if (el) el.classList.remove('panel-hidden'); });
    syncPanelsBtn();
  });

  /* ---------------- clean view (just the drone) ---------------- */
  const cleanExit = $('cleanExit');
  function setClean(on) {
    document.body.classList.toggle('clean', on);
    if (cleanExit) cleanExit.style.display = on ? 'block' : 'none';
    if (on) hint('Clean view — Esc to bring the interface back');
  }
  $('btnClean').addEventListener('click', () => setClean(true));
  $('btnCleanExit').addEventListener('click', () => setClean(false));

  const range = $('explodeRange'), rangeVal = $('explodeVal');
  const sweepRange = $('sweepRange'), sweepVal = $('sweepVal');
  const deployRange = $('deployRange'), deployVal = $('deployVal');
  const info = { panel: $('infoPanel'), tag: $('infoTag'), name: $('infoName'), dims: $('infoDims'), desc: $('infoDesc'), empty: $('infoEmpty'), body: $('infoBody') };

  let scrubbing = false;
  range.addEventListener('input', () => {
    scrubbing = true;
    ui.explode.vel = 0;
    ui.explode.cur = ui.explode.target = range.value / 1000;
    syncUI();
  });
  range.addEventListener('change', () => { scrubbing = false; });

  let sweepScrub = false, deployScrub = false;
  sweepRange.addEventListener('input', () => {
    sweepScrub = true;
    ui.sweep.vel = 0;
    ui.sweep.cur = ui.sweep.target = sweepRange.value / 1000;
  });
  sweepRange.addEventListener('change', () => { sweepScrub = false; });
  deployRange.addEventListener('input', () => {
    deployScrub = true;
    ui.deploy.vel = 0;
    ui.deploy.cur = ui.deploy.target = deployRange.value / 1000;
  });
  deployRange.addEventListener('change', () => { deployScrub = false; });

  function syncUI() {
    const t = ui.explode.cur;
    if (!scrubbing) { range.value = Math.round(t * 1000); }
    range.style.setProperty('--fill', (t * 100) + '%');
    rangeVal.textContent = Math.round(t * 100) + '%';
    $('btnAssemble').setAttribute('aria-pressed', t < 0.1 ? 'true' : 'false');
    $('btnExplode').setAttribute('aria-pressed', t > 0.9 ? 'true' : 'false');
    const canStow = docked();
    if (sweepRange.disabled !== !canStow) sweepRange.disabled = !canStow;
    if (deployRange.disabled !== !canStow) deployRange.disabled = !canStow;
    if (!sweepScrub) sweepRange.value = Math.round(ui.sweep.cur * 1000);
    sweepRange.style.setProperty('--fill', (ui.sweep.cur * 100) + '%');
    sweepVal.textContent = Math.round(SD.dims.sweepMax * 180 / Math.PI * ui.sweep.cur) + '\u00b0';
    if (!deployScrub) deployRange.value = Math.round(ui.deploy.cur * 1000);
    deployRange.style.setProperty('--fill', (ui.deploy.cur * 100) + '%');
    const dz = Math.round(lerp(SD.dims.podZdeployed, SD.dims.podZstowed, ui.deploy.cur) * 1000);
    deployVal.textContent = '\u00b1' + dz + ' mm';
  }

  $('btnAssemble').addEventListener('click', () => {
    setTarget(ui.explode, 0, 0); setTarget(ui.sweep, 0); setTarget(ui.deploy, 0); setTarget(ui.doors, 0);
  });
  $('btnExplode').addEventListener('click', () => { setTarget(ui.explode, 1, 0.4); });
  /* stow sequence only runs from the docked airframe */
  function docked() { return ui.explode.cur < 0.06 && ui.doors.cur < 0.1; }
  let stowPending = null;
  $('btnStow').addEventListener('click', (e) => {
    const on = ui.sweep.target < 0.5;
    if (on && !docked()) {
      setTarget(ui.explode, 0, 0.3);
      setTarget(ui.doors, 0);
      hint('Docking the airframe first — the stow sequence runs from the assembled state');
      clearTimeout(stowPending);
      stowPending = setTimeout(() => { setTarget(ui.sweep, 1); setTarget(ui.deploy, 1); $('btnStow').classList.add('on'); }, 950);
      e.currentTarget.classList.remove('on');
      return;
    }
    clearTimeout(stowPending);
    setTarget(ui.sweep, on ? 1 : 0);
    setTarget(ui.deploy, on ? 1 : 0);
    e.currentTarget.classList.toggle('on', on);
    e.currentTarget.setAttribute('aria-pressed', String(on));
    if (on) setTarget(ui.explode, Math.min(ui.explode.target, 0.08));
  });
  $('btnDoors').addEventListener('click', (e) => {
    const on = ui.doors.target < 0.5;
    setTarget(ui.doors, on ? 1 : 0);
    e.currentTarget.classList.toggle('on', on);
    if (on) setTarget(ui.explode, Math.min(ui.explode.target, 0.55));
  });
  $('btnXray').addEventListener('click', (e) => {
    ui.xray = !ui.xray;
    drone.setXray(ui.xray);
    e.currentTarget.classList.toggle('on', ui.xray);
    e.currentTarget.setAttribute('aria-pressed', String(ui.xray));
  });
  $('btnLabels').addEventListener('click', (e) => {
    ui.labels = !ui.labels;
    e.currentTarget.classList.toggle('on', ui.labels);
    e.currentTarget.setAttribute('aria-pressed', String(ui.labels));
  });

  /* chapters */
  const CHAPTERS = { all: 1, airframe: 0.34, propulsion: 0.56, payload: 0.82, systems: 0.66 };
  document.querySelectorAll('#chapters button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#chapters button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      const ch = b.dataset.ch;
      setTarget(ui.explode, CHAPTERS[ch], 0.35);
      if (ch === 'payload') setTarget(ui.doors, 1); else setTarget(ui.doors, 0);
    });
  });

  /* ---------------- morph wing panel ---------------- */
  const camberRange = $('camberRange');
  const airfoilPath = $('airfoilPath'), camberLinePath = $('camberLinePath'), chordPath = $('chordPath');
  function updateMorph() {
    const m = parseInt(camberRange.value, 10) / 1000;
    drone.setCamber(m);
    const a = SD.aero(m);
    $('camberVal').textContent = (m >= 0 ? '+' : '') + (m * 100).toFixed(1) + '%';
    $('clVal').textContent = a.cl0.toFixed(3);
    $('clmaxVal').textContent = a.clMax.toFixed(2);
    $('stallVal').textContent = a.stallDeg.toFixed(1) + '\u00b0';
    const af = E.naca4(m, 0.4, 0.12, 34);
    const S = 100;
    const up = af.up.map((p) => (p[0] * S).toFixed(2) + ',' + (-p[1] * S * 2.2).toFixed(2)).join(' L');
    const lo = af.lo.map((p) => (p[0] * S).toFixed(2) + ',' + (-p[1] * S * 2.2).toFixed(2)).reverse().join(' L');
    airfoilPath.setAttribute('d', 'M' + up + ' L' + lo + ' Z');
    const cb = af.camber.map((p) => (p[0] * S).toFixed(2) + ',' + (-p[1] * S * 2.2).toFixed(2)).join(' L');
    camberLinePath.setAttribute('d', 'M' + cb);
    chordPath.setAttribute('d', 'M0,0 L100,0');
    camberRange.style.setProperty('--fill', ((m + 4) / 10 * 100) + '%');
  }
  camberRange.addEventListener('input', updateMorph);
  document.querySelectorAll('.chip[data-camber]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.chip[data-camber]').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      camberRange.value = b.dataset.camber;
      updateMorph();
    });
  });
  $('btnFocusWing').addEventListener('click', () => {
    controls.set({ yaw: -1.15, pitch: 0.22, dist: 0.55, target: [0.03, 0.07, 0.17] });
  });
  updateMorph();

  /* ---------------- part list + info panel ---------------- */
  const listEl = $('partList');
  const shown = drone.parts.filter((p) => p.pickId !== undefined && p.id !== 'supplyTray' && p.id !== 'avTray');
  shown.forEach((p, i) => {
    const b = document.createElement('button');
    b.innerHTML = '<span class="gid">' + String(i + 1).padStart(2, '0') + '</span><span>' + p.name + '</span>';
    b.addEventListener('click', () => selectPart(p));
    b.dataset.pid = p.id;
    listEl.appendChild(b);
  });

  function selectPart(p) {
    ui.selected = p;
    if (ui.isolate) applyIsolate();
    info.panel.classList.add('has');
    info.empty.style.display = 'none';
    info.body.style.display = 'block';
    info.tag.textContent = p.group;
    info.name.textContent = p.name;
    info.dims.textContent = p.dims;
    info.desc.textContent = p.desc;
    listEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.pid === p.id));
  }

  /* isolate — show just the selected part */
  ui.isolate = false;
  function applyIsolate() {
    for (const p of drone.parts) p.visible = ui.isolate ? (p === ui.selected) : true;
  }
  $('btnIsolate').addEventListener('click', (e) => {
    if (!ui.selected) { hint('Select a part first — then isolate it.'); return; }
    ui.isolate = !ui.isolate;
    applyIsolate();
    e.currentTarget.classList.toggle('on', ui.isolate);
    e.currentTarget.setAttribute('aria-pressed', String(ui.isolate));
    e.currentTarget.textContent = ui.isolate ? 'Show all parts' : 'Isolate part';
  });

  /* picking */
  let downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const hit = R.pickAt(drone.parts, cam, e.clientX, e.clientY, canvas);
    if (hit) selectPart(hit);
  });

  /* ---------------- labels ---------------- */
  const LABELLED = ['hull', 'wingR', 'podFR', 'propFR', 'boomFR', 'vtailR', 'stiltFL', 'gimbal', 'mast', 'hatch', 'pcb', 'cooling', 'battery', 'crate', 'doorR'];
  const labelsHost = $('labels');
  const labels = [];
  LABELLED.forEach((id) => {
    const p = drone.meta[id];
    if (!p) return;
    const el = document.createElement('div');
    el.className = 'lbl3d';
    el.textContent = p.name;
    labelsHost.appendChild(el);
    labels.push({ p, el });
  });

  function updateLabels(vp, w, h) {
    for (const { p, el } of labels) {
      if (!ui.labels || !p.visible) { el.style.opacity = '0'; continue; }
      const world = V3.xform(p.model, p.anchor);
      const s = E.projectPoint(vp, world, w, h);
      if (!s || s.z > 6) { el.style.opacity = '0'; continue; }
      el.style.left = s.x + 'px';
      el.style.top = s.y + 'px';
      el.style.opacity = '0.92';
    }
  }

  /* ---------------- keyboard ---------------- */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setClean(false); ui.isolate = false; applyIsolate(); const bi = $('btnIsolate'); if (bi) { bi.classList.remove('on'); bi.textContent = 'Isolate part'; } return; }
    if (e.target && e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') { setTarget(ui.explode, ui.explode.target + 0.15, 0.4); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { setTarget(ui.explode, ui.explode.target - 0.15, 0.4); e.preventDefault(); }
    else if (e.key === 'l' || e.key === 'L') { $('btnLabels').click(); }
    else if (e.key === 'x' || e.key === 'X') { $('btnXray').click(); }
    else if (e.key === '0') { setTarget(ui.explode, 0); }
    else if (e.key === '1') { setTarget(ui.explode, 1); }
  });

  /* ---------------- intro ---------------- */
  if (reduced) { ui.explode.cur = ui.explode.target = 0; }
  else {
    setTimeout(() => setTarget(ui.explode, 0.55, 0.25), 500);
    setTimeout(() => { if (ui.explode.target === 0.55 && !scrubbing) setTarget(ui.explode, 0); }, 3000);
  }
  if (location.hash === '#morph') {
    const panel = $('morphPanel');
    if (panel) {
      panel.style.borderColor = 'rgba(10,132,255,.55)';
      setTimeout(() => panel.style.borderColor = '', 2400);
    }
  }

  /* ---------------- main loop ---------------- */
  let last = performance.now(), visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;

    stepValue(ui.explode, dt, 5.2, reduced ? 1 : 0.86);
    stepValue(ui.sweep, dt, 5.0, 1);
    stepValue(ui.deploy, dt, 5.0, 1);
    stepValue(ui.doors, dt, 6.0, 1);
    drone.setExplode(ui.explode.cur);
    drone.setSweep(ui.sweep.cur);
    drone.setDeploy(ui.deploy.cur);
    drone.setDoors(ui.doors.cur);
    drone.setSpin(reduced ? 0 : 0.6);
    drone.update(dt);
    if (ui.isolate && ui.selected) applyIsolate();
    drone.refreshMeshes(R);
    syncUI();

    for (const p of drone.parts) p.emissive = (p === ui.selected) ? [0.05, 0.22, 0.6] : [0, 0, 0];

    R.setLightDir(V3.norm([-0.45, 0.95, 0.55]));
    const vp = R.render(drone.parts, cam, [0.028, 0.033, 0.042, 1]);
    updateLabels(vp, canvas.width, canvas.height);
  }
  requestAnimationFrame(frame);
})();
