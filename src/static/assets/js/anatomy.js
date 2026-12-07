/* Anatomy page — interactive exploded 3D view of STEADY (real CAD parts). */
(function () {
  'use strict';
  if (!window.SteadyEngine || !window.SteadyDrone || !window.SteadyModels) return;
  const E = window.SteadyEngine, SD = window.SteadyDrone;
  const { M4, V3, clamp, lerp, smooth01 } = E;

  const canvas = document.getElementById('stageCanvas');
  const R = E.createRenderer(canvas, { maxDpr: 2 });
  if (!R) {
    var wf = document.getElementById('webglFail');
    if (wf) wf.style.display = 'flex';
    return;
  }

  /* ---------------- UI refs (exist before the model loads) ---------------- */
  const $ = (id) => document.getElementById(id);
  const range = $('explodeRange'), rangeVal = $('explodeVal');
  const sweepRange = $('sweepRange'), sweepVal = $('sweepVal');
  const info = { panel: $('infoPanel'), tag: $('infoTag'), name: $('infoName'), dims: $('infoDims'), desc: $('infoDesc'), empty: $('infoEmpty'), body: $('infoBody') };
  const listEl = $('partList');
  listEl.innerHTML = '<div class="panel-sub" style="padding:6px 2px;">Loading CAD meshes\u2026</div>';

  /* ---------------- state ---------------- */
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = {
    explode: { cur: 0, target: 0, vel: 0 },
    sweep: { cur: 0, target: 0 },
    doors: { cur: 0, target: 0 },
    props: { cur: 0, target: 0 },
    labels: true,
    xray: false,
    selected: null,
    isolate: false
  };

  function stepValue(v, dt, freq, zeta) {
    const x = v.cur - v.target;
    const a = -(freq * freq) * x - 2 * zeta * freq * (v.vel || 0);
    v.vel = (v.vel || 0) + a * dt; v.cur += v.vel * dt;
    v.cur = clamp(v.cur, 0, 1);
    if (Math.abs(x) < 0.0008 && Math.abs(v.vel) < 0.001) { v.cur = v.target; v.vel = 0; }
  }
  function setTarget(v, t, vel) { v.target = clamp(t, 0, 1); if (vel !== undefined) v.vel = clamp(vel, -2.5, 2.5); }

  /* ---------------- hint toast ---------------- */
  const hintEl = $('hintToast');
  let hintTimer = null;
  function hint(msg) {
    if (!hintEl) return;
    hintEl.textContent = msg;
    hintEl.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hintEl.classList.remove('show'), 2600);
  }

  /* ---------------- collapsible panels ---------------- */
  const PANELS = ['stageHead', 'morphPanel', 'stowPanel', 'infoWindow'];
  PANELS.forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.querySelectorAll('[data-collapse]').forEach((b) => b.addEventListener('click', () => el.classList.toggle('collapsed')));
    el.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { el.classList.add('panel-hidden'); syncPanelsBtn(); }));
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

  const cleanExit = $('cleanExit');
  function setClean(on) {
    document.body.classList.toggle('clean', on);
    if (cleanExit) cleanExit.style.display = on ? 'block' : 'none';
    if (on) hint('Clean view \u2014 Esc to bring the interface back');
  }
  $('btnClean').addEventListener('click', () => setClean(true));
  $('btnCleanExit').addEventListener('click', () => setClean(false));

  /* ---------------- load the CAD model, then wire everything ---------------- */
  let drone = null;
  const cam = { eye: [0, 0, 1], target: [0, 0.01, 0], fov: 44 * Math.PI / 180, near: 0.02, far: 40 };
  const controls = E.orbit(canvas, cam, { yaw: -0.85, pitch: 0.32, dist: 0.95, minDist: 0.3, maxDist: 3, target: [0, 0.01, 0] });

  SD.load().then((d) => {
    drone = d;
    drone.ensureMeshes(R);
    drone.setCamber(Number(camberRange.value) / 1000);
    drone.update(0.016);
    buildPartList();
    LABELLED.forEach((id) => {
      const p = drone.meta[id];
      if (!p) return;
      const el = document.createElement('div');
      el.className = 'lbl3d';
      el.textContent = p.name;
      labelsHost.appendChild(el);
      labels.push({ p, el });
    });
    hint('CAD assembly loaded \u2014 19 printed parts + wing');
    requestAnimationFrame(frame);
  }).catch((err) => {
    listEl.innerHTML = '<div class="panel-sub" style="padding:6px 2px;">Could not load the 3D model: ' + err.message + '</div>';
  });

  function buildPartList() {
    listEl.innerHTML = '';
    const shown = drone.parts.filter((p) => p.pickId !== undefined && !p.isSub && p.id !== 'Crate');
    shown.forEach((p, i) => {
      const b = document.createElement('button');
      b.innerHTML = '<span class="gid">' + String(i + 1).padStart(2, '0') + '</span><span>' + p.name + '</span>';
      b.addEventListener('click', () => selectPart(p));
      b.dataset.pid = p.id;
      listEl.appendChild(b);
    });
  }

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

  /* ---------------- sliders + dock buttons ---------------- */
  let scrubbing = false, sweepScrub = false;
  range.addEventListener('input', () => {
    scrubbing = true;
    ui.explode.vel = 0;
    ui.explode.cur = ui.explode.target = range.value / 1000;
    syncUI();
  });
  range.addEventListener('change', () => { scrubbing = false; });
  sweepRange.addEventListener('input', () => {
    sweepScrub = true;
    ui.sweep.vel = 0;
    ui.sweep.cur = ui.sweep.target = sweepRange.value / 1000;
  });
  sweepRange.addEventListener('change', () => { sweepScrub = false; });
  const camberRange = $('camberRange'), camberVal = $('camberVal');
  camberRange.addEventListener('input', () => {
    drone.setCamber(Number(camberRange.value) / 1000);
    camberRange.style.setProperty('--fill', (camberRange.value / 10) + '%');
    camberVal.textContent = Math.round(camberRange.value / 10) + '%';
  });
  $('btnProps').addEventListener('click', (e) => {
    const on = ui.props.target < 0.5;
    ui.props.target = on ? 1 : 0;
    e.currentTarget.classList.toggle('on', on);
    e.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false');
  });

  function docked() { return ui.explode.cur < 0.06 && ui.doors.cur < 0.1; }

  function syncUI() {
    const t = ui.explode.cur;
    if (!scrubbing) range.value = Math.round(t * 1000);
    range.style.setProperty('--fill', (t * 100) + '%');
    rangeVal.textContent = Math.round(t * 100) + '%';
    $('btnAssemble').setAttribute('aria-pressed', t < 0.1 ? 'true' : 'false');
    $('btnExplode').setAttribute('aria-pressed', t > 0.9 ? 'true' : 'false');
    const canStow = docked();
    if (sweepRange.disabled !== !canStow) sweepRange.disabled = !canStow;
    if (!sweepScrub) sweepRange.value = Math.round(ui.sweep.cur * 1000);
    sweepRange.style.setProperty('--fill', (ui.sweep.cur * 100) + '%');
    sweepVal.textContent = Math.round(SD.dims.sweepMax * 180 / Math.PI * ui.sweep.cur) + '\u00b0';
  }

  $('btnAssemble').addEventListener('click', () => {
    setTarget(ui.explode, 0, 0); setTarget(ui.sweep, 0); setTarget(ui.doors, 0);
    ui.props.target = 0; $('btnProps').classList.remove('on'); $('btnProps').setAttribute('aria-pressed', 'false');
  });
  $('btnExplode').addEventListener('click', () => { setTarget(ui.explode, 1, 0.4); });

  let stowPending = null;
  $('btnStow').addEventListener('click', (e) => {
    const on = ui.sweep.target < 0.5;
    if (on && !docked()) {
      setTarget(ui.explode, 0, 0.3);
      setTarget(ui.doors, 0);
      hint('Docking the airframe first \u2014 the stow sequence runs from the assembled state');
      clearTimeout(stowPending);
      stowPending = setTimeout(() => { setTarget(ui.sweep, 1); $('btnStow').classList.add('on'); }, 950);
      e.currentTarget.classList.remove('on');
      return;
    }
    clearTimeout(stowPending);
    setTarget(ui.sweep, on ? 1 : 0);
    e.currentTarget.classList.toggle('on', on);
    e.currentTarget.setAttribute('aria-pressed', String(on));
    if (on) setTarget(ui.explode, Math.min(ui.explode.target, 0.08));
  });
  $('btnDoors').addEventListener('click', (e) => {
    const on = ui.doors.target < 0.5;
    setTarget(ui.doors, on ? 1 : 0);
    e.currentTarget.classList.toggle('on', on);
    if (on) setTarget(ui.explode, Math.max(ui.explode.target, 0.4));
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
  const CHAPTERS = { all: 1, airframe: 0.30, drive: 0.56, payload: 0.82, systems: 0.66 };
  document.querySelectorAll('#chapters button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#chapters button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      setTarget(ui.explode, CHAPTERS[b.dataset.ch], 0.35);
      if (b.dataset.ch === 'payload') setTarget(ui.doors, 1); else setTarget(ui.doors, 0);
    });
  });

  /* focus buttons */
  $('btnFocusWing').addEventListener('click', () => {
    controls.set({ yaw: -1.15, pitch: 0.30, dist: 0.5, target: [0.0, 0.0, 0.05] });
  });
  $('btnFocusDrive').addEventListener('click', () => {
    controls.set({ yaw: -0.6, pitch: 0.5, dist: 0.4, target: [0.0, -0.03, 0.0] });
  });

  /* isolate */
  function applyIsolate() {
    if (!drone) return;
    for (const p of drone.parts) {
      if (p.isSub) continue;
      p.visible = ui.isolate ? (p === ui.selected) : (!p.interior || p.localT > 0.04 || ui.xray);
      if (p.extraMeshes) for (const s of p.extraMeshes) s.visible = ui.isolate ? (p === ui.selected) : p.visible;
    }
  }
  $('btnIsolate').addEventListener('click', (e) => {
    if (!ui.selected) { hint('Select a part first \u2014 then isolate it.'); return; }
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
    if (!drone) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    const hit = R.pickAt(drone.parts, cam, e.clientX, e.clientY, canvas);
    if (hit) selectPart(hit);
  });

  /* ---------------- labels ---------------- */
  const LABELLED = ['M1', 'M2', 'M3', 'M4', 'M5', 'V_tail', 'WingR', 'Hatch', 'Rack', 'Pinion_R', 'Door', 'Tray_Uno', 'Axle_R', 'RotorFR'];
  const labelsHost = $('labels');
  const labels = [];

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
    if (e.key === 'Escape') { setClean(false); ui.isolate = false; if (drone) applyIsolate(); const bi = $('btnIsolate'); if (bi) { bi.classList.remove('on'); bi.textContent = 'Isolate part'; } return; }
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
    setTimeout(() => setTarget(ui.explode, 0.55, 0.25), 1200);
    setTimeout(() => { if (ui.explode.target === 0.55 && !scrubbing) setTarget(ui.explode, 0); }, 3800);
  }

  /* ---------------- main loop ---------------- */
  let last = performance.now(), visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  function frame(now) {
    requestAnimationFrame(frame);
    if (!drone) return;
    if (!visible) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;

    stepValue(ui.explode, dt, 5.2, reduced ? 1 : 0.86);
    stepValue(ui.sweep, dt, 5.0, 1);
    stepValue(ui.doors, dt, 6.0, 1);
    stepValue(ui.props, dt, 5.0, 1);
    drone.setExplode(ui.explode.cur);
    drone.setSweep(ui.sweep.cur);
    drone.setDoors(ui.doors.cur);
    drone.setProps(ui.props.cur);
    drone.update(dt);
    if (ui.isolate && ui.selected) applyIsolate();
    syncUI();

    /* drive readouts */
    const sweepDeg = SD.dims.sweepMax * 180 / Math.PI * ui.sweep.cur;
    $('driveSweepVal').textContent = Math.round(sweepDeg) + '\u00b0';
    $('driveRackVal').textContent = (14.5 * ui.sweep.cur).toFixed(1);
    $('drivePinionVal').textContent = Math.round(95 * ui.sweep.cur) + '\u00b0';

    for (const p of drone.parts) p.emissive = (p === ui.selected) ? [0.05, 0.22, 0.6] : [0, 0, 0];

    R.setLightDir(V3.norm([-0.45, 0.95, 0.55]));
    const vp = R.render(drone.parts, cam, [0.028, 0.033, 0.042, 1]);
    updateLabels(vp, canvas.width, canvas.height);
  }
})();
