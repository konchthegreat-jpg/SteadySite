/* Flight lab — open-yard flight test of the V10 airframe: takeoff, hover,
   cruise, patrol, land. WASD moves relative to the camera; Q/E yaw;
   R/Space up, F down; G vectors the pods; X drops the payload. */
(function () {
  'use strict';
  if (!window.SteadyEngine || !window.SteadyV10) return;
  const E = window.SteadyEngine, SD = window.SteadyV10;
  const { M4, V3, clamp, lerp } = E;

  const canvas = document.getElementById('stageCanvas');
  const R = E.createRenderer(canvas, { maxDpr: 2 });
  if (!R) { document.getElementById('webglFail').style.display = 'flex'; return; }

  const $ = (id) => document.getElementById(id);
  const hud = { alt: $('hudAlt'), spd: $('hudSpd'), mode: $('hudMode'), bat: $('hudBat'), thr: $('thrFill'), ctr: $('hudCtr') };
  let envReady = false;
  $('btnWings').disabled = true;
  if (hud.ctr) hud.ctr.textContent = 'loading CAD model\u2026';

  /* ---------------- flight state ---------------- */
  const S = {
    mode: 'ground', alt: 0, pos: [0, 0, 0], vel: [0, 0, 0],
    yaw: 0.6, pitch: 0, roll: 0, throttle: 0, bat: 87, wp: 0,
    wingT: 0, sweepCur: 0, gliding: false, msg: '', msgT: 0,
    doorT: 0, doorCur: 0, payload: 2, doorTimer: 0,
    camberT: 0.5, camber: 0.5, propsCur: 0, tiltCur: 0
  };
  const PATROL = [[2.2, 1.3, 2.2], [2.2, 1.3, -2.2], [-2.2, 1.3, -2.2], [-2.2, 1.3, 2.2]];
  const keys = {};
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName && ['INPUT', 'BUTTON', 'TEXTAREA'].indexOf(e.target.tagName) >= 0) return;
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (['w', 'a', 's', 'd', 'r', 'f', 'q', 'e', ' '].indexOf(k) >= 0) {
      if (S.mode === 'hover' || S.mode === 'patrol' || S.mode === 'takeoff') S.mode = 'manual';
      if (e.key === ' ') e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

  function say(msg, secs) { S.msg = msg; S.msgT = secs || 2.4; }
  function setWings(stowed) {
    /* V10: the toggle vectors the pods — 0 = hover (discs down), 1 = cruise */
    S.wingT = stowed ? 1 : 0;
    const b = $('btnWings');
    b.classList.toggle('on', !stowed);
    b.textContent = stowed ? 'Pods \u00b7 cruise' : 'Pods \u00b7 hover';
    say(stowed ? 'Pods vectoring aft \u2014 pusher takes cruise' : 'Pods back to vertical lift');
  }
  $('btnWings').addEventListener('click', () => setWings(S.wingT < 0.5));
  $('btnDrop').addEventListener('click', () => dropPayload());
  function dropPayload() {
    if (S.mode === 'ground') { say('Get airborne first \u2014 the bay releases in flight'); return; }
    if (S.payload <= 0) { say('Bay empty \u2014 land to reload the ration crates'); return; }
    S.payload -= 1;
    S.doorT = 1;
    S.doorTimer = 1.4;
    spawnCrate();
    say('Payload away \u2014 ' + S.payload + ' ration crate' + (S.payload === 1 ? '' : 's') + ' remaining');
  }
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (e.target && e.target.tagName && ['INPUT', 'BUTTON', 'TEXTAREA'].indexOf(e.target.tagName) >= 0) return;
    if (k === 'x' && !e.repeat) dropPayload();
    else if (k === 'g' && !e.repeat) setWings(S.wingT < 0.5);
  });
  /* Wing morphing tab: camber slider + tab switching */
  const toolTabs = $('toolTabs');
  if (toolTabs) {
    toolTabs.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-t]');
      if (!b) return;
      toolTabs.querySelectorAll('button').forEach((o) => o.classList.toggle('on', o === b));
      $('toolsFlight').hidden = b.dataset.t !== 'flight';
      $('toolsWing').hidden = b.dataset.t !== 'wing';
    });
  }
  const camberRange = $('camberRange');
  if (camberRange) {
    camberRange.addEventListener('input', () => { S.camberT = Number(camberRange.value) / 1000; });
    camberRange.disabled = true;
  }
  $('btnTakeoff').addEventListener('click', () => {
    if (S.mode !== 'ground') return;
    if (S.wingT > 0.5) setWings(false);
    S.mode = 'takeoff';
  });
  $('btnLand').addEventListener('click', () => {
    if (S.mode !== 'ground') S.mode = 'land';
  });
  $('btnPatrol').addEventListener('click', (e) => {
    if (S.mode === 'ground' || S.mode === 'land') { S.mode = 'patrol'; e.currentTarget.classList.add('on'); }
    else if (S.mode === 'patrol') { S.mode = 'hover'; e.currentTarget.classList.remove('on'); }
    else { S.mode = 'patrol'; e.currentTarget.classList.add('on'); }
  });

  /* ---------------- audio (synthesized) ---------------- */
  const audio = { on: false, ctx: null };
  function initAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || audio.ctx) return;
    const ctx = new AC();
    const master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800; lp.Q.value = 0.8; lp.connect(master);
    const mg = ctx.createGain(); mg.gain.value = 0; mg.connect(lp);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 90; o1.connect(mg); o1.start();
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 91.7; o2.connect(mg); o2.start();
    const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 45;
    const subG = ctx.createGain(); subG.gain.value = 0.5; sub.connect(subG); subG.connect(mg); sub.start();
    const nLen = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < nLen; i++) ch[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.4;
    const ng = ctx.createGain(); ng.gain.value = 0;
    noise.connect(bp); bp.connect(ng); ng.connect(master); noise.start();
    audio.ctx = ctx; audio.o1 = o1; audio.o2 = o2; audio.mg = mg; audio.lp = lp; audio.ng = ng; audio.master = master;
  }
  $('btnSound').addEventListener('click', (e) => {
    initAudio();
    if (!audio.ctx) return;
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    audio.on = !audio.on;
    audio.master.gain.value = audio.on ? 0.5 : 0;
    e.currentTarget.classList.toggle('on', audio.on);
    e.currentTarget.setAttribute('aria-pressed', String(audio.on));
    e.currentTarget.innerHTML = 'Sound&nbsp;\u00b7&nbsp;' + (audio.on ? 'on' : 'off');
  });

  /* ---------------- camera ---------------- */
  const cam = { eye: [1.6, 0.6, 1.6], target: [0, 0, 0], fov: 50 * Math.PI / 180, near: 0.02, far: 90 };
  const orbitCam = E.orbit(canvas, cam, { yaw: 0.7, pitch: 0.42, dist: 1.8, minDist: 0.4, maxDist: 16, target: [0, 0, 0] });
  let camMode = 'chase';
  document.querySelectorAll('#camSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#camSeg button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      camMode = b.dataset.cam;
      if (camMode === 'orbit') { const st = orbitCam.state; orbitCam.set({ target: [S.pos[0], S.alt + 0.05, S.pos[2]], dist: Math.max(st.dist, 1.2) }); }
    });
  });

  /* touch pad */
  [['tFwd', 'w'], ['tBack', 's'], ['tLeft', 'a'], ['tRight', 'd'], ['tUp', 'r'], ['tDown', 'f']].forEach(([id, key]) => {
    const el = $(id);
    if (!el) return;
    const on = (e) => { e.preventDefault(); keys[key] = true; if (S.mode === 'hover' || S.mode === 'patrol') S.mode = 'manual'; };
    const off = () => { keys[key] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  });

  /* ---------------- dynamics (crates) ---------------- */
  const dyn = [];
  const fires = [];
  const crates = [];
  const rand = (function () { let s = 42; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

  function spawnCrate() {
    if (!drone) return;
    const geo = drone.meta.Crate.geo;
    const p = { geo, mesh: R.mesh(geo), color: [0.93, 0.68, 0.22], visible: true, model: M4.identity(), pos: [S.pos[0], GY + S.alt - 0.05, S.pos[2]], vel: [S.vel[0] * 0.35, -0.15, S.vel[2] * 0.35], rot: rand() * Math.PI, settled: false };
    crates.push(p);
    dyn.push(p);
  }
  function updateDynamics(dt, t) {
    for (const f of fires) {
      if (f.emissive && f.color[1] > 0.3) {
        const s = f._s * (0.82 + Math.sin(t * 8 + f._ph) * 0.16 + Math.sin(t * 15.3 + f._ph * 2) * 0.07);
        f.model = M4.compose(M4.T(f._x, GY + 0.02, f._z), M4.S(s, s * (0.9 + Math.sin(t * 10 + f._ph) * 0.18), s));
      } else {
        f._t += dt * f._sp;
        if (f._t > 1) f._t = 0;
        const y = GY + 0.06 + f._t * 0.9;
        const sway = Math.sin(t * 2.4 + f._sw) * 0.06 * f._t;
        f.model = M4.T(f._x + sway, y, f._z + sway * 0.55);
        f.opacity = 0.9 * (1 - f._t);
        f.visible = f.opacity > 0.03;
      }
    }
    for (const c of crates) {
      if (c.settled) continue;
      c.vel[1] -= 2.1 * dt;
      c.pos[0] += c.vel[0] * dt; c.pos[1] += c.vel[1] * dt; c.pos[2] += c.vel[2] * dt;
      c.rot += dt * 1.2;
      const floor = GY + 0.019;
      if (c.pos[1] <= floor) {
        c.pos[1] = floor;
        c.settled = true;
        c.rot = Math.round(c.rot / (Math.PI / 2)) * (Math.PI / 2);
        c.pos[0] = clamp(c.pos[0], -13, 13); c.pos[2] = clamp(c.pos[2], -13, 13);
      }
      c.model = M4.compose(M4.T(c.pos[0], c.pos[1], c.pos[2]), M4.compose(M4.Ry(c.rot), M4.Rz(c.settled ? 0 : 0.35)));
    }
  }

  /* ---------------- HUD ---------------- */
  function updateHUD() {
    hud.alt.textContent = S.alt.toFixed(2);
    hud.spd.textContent = Math.hypot(S.vel[0], S.vel[2]).toFixed(2);
    hud.mode.textContent = (S.gliding ? 'CRUISE \u00b7 ' : '') + S.mode.toUpperCase();
    hud.bat.textContent = Math.round(S.bat) + '%';
    hud.thr.style.width = Math.round(S.throttle * 100) + '%';
    const cv = $('wingCamberVal'), ca = $('wingAeroVal'), ct = $('wingTiltVal');
    if (cv) cv.textContent = Math.round(S.camber * 100) + '%';
    if (ca) {
      const a = SD.aero(lerp(SD.dims.camberMin, SD.dims.camberMax, S.camber));
      ca.textContent = 'Cl,0 ' + a.cl0.toFixed(2) + ' \u00b7 Cl,max ' + a.clMax.toFixed(2) + ' \u00b7 stall ' + Math.round(a.stallDeg) + '\u00b0';
    }
    if (ct) ct.textContent = Math.round(S.sweepCur * 83) + '\u00b0';
    if (hud.ctr) {
      const wings = S.wingT < 0.5 ? 'pods hover' : 'pods cruise';
      const touch = ['w', 'a', 's', 'd'].filter((k) => keys[k]).join(' ').toUpperCase();
      const lift = (keys.r || keys[' ']) ? '\u00b7 climb' : (keys.f ? '\u00b7 descend' : '');
      hud.ctr.textContent = (S.msgT > 0 && S.msg) ? S.msg : (wings + ' \u00b7 ' + S.payload + ' crate' + (S.payload === 1 ? '' : 's') + (touch ? ' \u00b7 ' + touch : '') + (lift ? ' ' + lift : ''));
      hud.ctr.style.color = (S.msgT > 0 && S.msg) ? 'var(--blue-hi)' : '';
    }
  }

  /* ---------------- physics ---------------- */
  function physics(dt) {
    /* WASD is camera-relative: W flies away from the camera, S toward it,
       A/D strafe left/right on the screen plane. Q/E yaw the airframe. */
    const inputF = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
    const inputR = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
    const inputU = ((keys.r || keys[' ']) ? 1 : 0) - (keys.f ? 1 : 0);
    const inputYaw = (keys.e ? 1 : 0) - (keys.q ? 1 : 0);

    /* wing sweep and morph-camber follow their targets */
    S.sweepCur += (S.wingT - S.sweepCur) * clamp(2.6 * dt, 0, 1);
    S.camber += (S.camberT - S.camber) * clamp(2.2 * dt, 0, 1);

    let thrTarget = 0;
    if (S.mode === 'ground') {
      thrTarget = 0;
      S.vel = [0, 0, 0];
    } else if (S.mode === 'takeoff') {
      thrTarget = 0.75;
      S.vel[1] = clamp((1.1 - S.alt) * 1.6, -0.4, 0.9);
      if (S.alt > 1.02) { S.mode = 'hover'; $('btnPatrol').classList.remove('on'); }
    } else if (S.mode === 'hover') {
      thrTarget = 0.55;
      S.vel[1] = clamp((1.1 - S.alt) * 2.2, -0.5, 0.5);
      S.vel[0] *= Math.pow(0.2, dt); S.vel[2] *= Math.pow(0.2, dt);
    } else if (S.mode === 'manual') {
      const hspeed = Math.hypot(S.vel[0], S.vel[2]);
      /* cruise: pods vectored aft + pusher driving; more TE morph = earlier
         engagement and flatter sink */
      const podsAft = S.wingT > 0.75;
      S.gliding = podsAft && inputF > 0 && S.alt > 0.3 && hspeed > 0.85 - S.camber * 0.2;
      if (S.gliding) {
        thrTarget = 0.30;
        S.vel[1] += ((-(0.050 - S.camber * 0.018)) - S.vel[1]) * clamp(1.8 * dt, 0, 1);
        /* the pusher adds thrust along the nose (nose = (cos yaw, -sin yaw)) */
        S.vel[0] += Math.cos(S.yaw) * 0.55 * dt;
        S.vel[2] += -Math.sin(S.yaw) * 0.55 * dt;
      } else {
        thrTarget = 0.5 + Math.max(0, inputU) * 0.25;
      }
      /* move in the camera's horizontal plane */
      let fx = cam.target[0] - cam.eye[0], fz = cam.target[2] - cam.eye[2];
      const fl = Math.hypot(fx, fz) || 1;
      fx /= fl; fz /= fl;
      const rx = -fz, rz = fx;                       /* screen-right on the ground plane */
      const accel = 1.6;
      S.vel[0] += (inputF * fx + inputR * rx) * accel * dt;
      S.vel[2] += (inputF * fz + inputR * rz) * accel * dt;
      /* drag */
      const drag = S.gliding ? 0.90 : 0.55;
      S.vel[0] *= Math.pow(drag, dt); S.vel[2] *= Math.pow(drag, dt);
      /* yaw: manual Q/E (E yaws right on screen), else the nose eases toward travel */
      S.yaw -= inputYaw * 2.2 * dt;
      if (!inputYaw && hspeed > 0.12) {
        const target = Math.atan2(-S.vel[2], S.vel[0]);
        let d = target - S.yaw;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        S.yaw += clamp(d, -1.6 * dt, 1.6 * dt);
      }
      if (!S.gliding) {
        S.vel[1] = clamp(S.vel[1] + inputU * 1.6 * dt, -0.9, 0.9);
        if (inputU === 0 && S.alt > 0.02) S.vel[1] *= Math.pow(0.3, dt);
      }
    } else if (S.mode === 'patrol') {
      thrTarget = 0.62;
      const wp = PATROL[S.wp];
      const dx = wp[0] - S.pos[0], dz = wp[2] - S.pos[2];
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) S.wp = (S.wp + 1) % PATROL.length;
      const des = [dx / (dist || 1) * 0.85, 0, dz / (dist || 1) * 0.85];
      const altErr = wp[1] - S.alt;
      des[1] = clamp(altErr * 1.4, -0.4, 0.5);
      S.vel[0] += (des[0] - S.vel[0]) * clamp(2.2 * dt, 0, 1);
      S.vel[1] += (des[1] - S.vel[1]) * clamp(2.2 * dt, 0, 1);
      S.vel[2] += (des[2] - S.vel[2]) * clamp(2.2 * dt, 0, 1);
      S.yaw = lerp(S.yaw, Math.atan2(-S.vel[2], S.vel[0]), clamp(3 * dt, 0, 1));
    } else if (S.mode === 'land') {
      thrTarget = 0.32;
      S.vel[1] = clamp((0 - S.alt) * 1.4, -0.42, 0);
      S.vel[0] *= Math.pow(0.15, dt); S.vel[2] *= Math.pow(0.15, dt);
      if (S.alt <= 0.005) {
        S.mode = 'ground'; S.vel = [0, 0, 0]; S.pos = [S.pos[0], 0, S.pos[2]];
        $('btnPatrol').classList.remove('on');
        if (audio.on && audio.ctx) {
          const t0 = audio.ctx.currentTime;
          audio.ng.gain.cancelScheduledValues(t0);
          audio.ng.gain.setValueAtTime(0.25, t0);
          audio.ng.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
        }
      }
    }
    S.throttle = lerp(S.throttle, thrTarget, clamp(4 * dt, 0, 1));
    S.bat = Math.max(5, S.bat - dt * (0.02 + S.throttle * 0.09));

    /* the four tilt rotors are the VTOL: they fold out for any airborne
       mode and pitch forward with airspeed (full forward in the glide) */
    const propsT = (S.mode === 'ground' || (S.mode === 'land' && S.alt < 0.06)) ? 0 : 1;
    S.propsCur += (propsT - S.propsCur) * clamp(2.4 * dt, 0, 1);

    /* integrate */
    if (S.mode !== 'ground') {
      S.pos[0] += S.vel[0] * dt; S.pos[1] += S.vel[1] * dt; S.pos[2] += S.vel[2] * dt;
    }
    S.alt = Math.max(0, S.pos[1]);
    if (S.alt === 0 && (S.mode === 'manual' || S.mode === 'patrol' || S.mode === 'takeoff')) S.pos[1] = 0;
    const px = S.pos[0], pz = S.pos[2];
    S.pos[0] = clamp(S.pos[0], -12.5, 12.5);
    S.pos[2] = clamp(S.pos[2], -12.5, 12.5);
    if ((px !== S.pos[0] || pz !== S.pos[2]) && S.msgT <= 0) say('Edge of the test range \u2014 turning back is on you', 1.6);
    if (S.pos[1] > 6) { S.pos[1] = 6; S.vel[1] = Math.min(0, S.vel[1]); if (S.msgT <= 0) say('Ceiling: 6 m in the yard test', 1.6); }
    if (S.msgT > 0) S.msgT -= dt;

    /* attitude: bank into the turn, tip with the stick input */
    const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw);
    const vf = S.vel[0] * cs - S.vel[2] * sn;
    const vr = S.vel[0] * sn + S.vel[2] * cs;
    let tp = clamp(-vf * 0.55, -0.38, 0.38) + (S.gliding ? -0.10 : 0);
    let tr = clamp(vr * 0.55, -0.38, 0.38);
    if (S.mode === 'manual' || S.mode === 'patrol') {
      tp += -inputF * 0.15;
      tr += inputR * 0.17;
    }
    if (S.alt < 0.02 && (S.mode === 'ground' || S.mode === 'land')) { tp = 0; tr = 0; }
    S.pitch = lerp(S.pitch, clamp(tp, -0.42, 0.42), clamp(5 * dt, 0, 1));
    S.roll = lerp(S.roll, clamp(tr, -0.42, 0.42), clamp(5 * dt, 0, 1));
  }

  function updateAudio() {
    if (!audio.ctx || !audio.on) return;
    const t = audio.ctx.currentTime;
    const spinning = S.throttle > 0.02;
    const f = 74 + S.throttle * 175;
    audio.o1.frequency.setTargetAtTime(f, t, 0.06);
    audio.o2.frequency.setTargetAtTime(f * 1.02, t, 0.06);
    audio.lp.frequency.setTargetAtTime(420 + S.throttle * 1500, t, 0.08);
    audio.mg.gain.setTargetAtTime(spinning ? 0.028 + S.throttle * 0.075 : 0, t, 0.09);
    const spd = Math.hypot(S.vel[0], S.vel[2]);
    audio.ng.gain.setTargetAtTime(Math.min(spd * 0.012, 0.035) + S.throttle * 0.012, t, 0.12);
  }

  /* ---------------- environment ---------------- */
  let drone = null;
  let GY = -0.06;
  function sphereGeo(r, seg) {
    const prof = [];
    for (let i = 0; i <= seg; i++) {
      const a = -Math.PI / 2 + i / seg * Math.PI;
      prof.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return E.latheGeo(prof, seg * 2);
  }
  const env = [];
  function addEnv(geo, color, pos, opts) {
    env.push(Object.assign({ geo, mesh: R.mesh(geo), color, model: M4.T(pos[0], pos[1], pos[2]), pickId: undefined, visible: true }, opts || {}));
  }
  function buildEnv() {
    addEnv(E.boxGeo(34, 0.02, 34, 0, GY - 0.011, 0), [0.075, 0.10, 0.082], [0, 0, 0]);    /* grass */
    addEnv(E.cylGeo(0.7, 0.7, 0.006, 40, false, true), [0.10, 0.14, 0.30], [0, GY + 0.003, 0]); /* pad */
    addEnv(E.cylGeo(0.52, 0.52, 0.004, 40, false, true), [0.30, 0.42, 0.66], [0, GY + 0.006, 0]); /* pad ring */
    for (let i = 0; i < 16; i++) {
      const a = rand() * Math.PI * 2, d = 3.2 + rand() * 9;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = 0.45 + rand() * 0.35, fr = 0.34 + rand() * 0.22;
      const g = new E.Geo();
      g.merge(E.cylGeo(0.028, 0.040, h, 8, true, true), M4.T(0, h / 2, 0));
      g.merge(sphereGeo(fr, 10), M4.T(0, h + fr * 0.72, 0));
      g.merge(sphereGeo(fr * 0.72, 9), M4.T(fr * 0.4, h + fr * 1.25, fr * 0.2));
      addEnv(g, [0.052, 0.115, 0.062], [x, GY, z]);
    }
    [[1.6, 0.9], [-1.9, 1.2], [1.1, -1.8], [-1.4, -1.6], [2.4, -0.6]].forEach(([x, z], i) => {
      const s = 0.16 + rand() * 0.1;
      addEnv(E.boxGeo(s, s, s, 0, 0, 0), i % 2 ? [0.20, 0.16, 0.10] : [0.16, 0.17, 0.19], [x, GY + s / 2, z]);
    });
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2;
      addEnv(E.boxGeo(0.03, 0.42, 0.03, 0, 0.21, 0), [0.16, 0.17, 0.19], [Math.cos(a) * 13.5, GY, Math.sin(a) * 13.5]);
    }
    /* campfires on the range */
    const flamePts = [[0, 0.09], [0.030, 0.030], [0.024, 0]];
    const emberGeo = E.latheGeo([[0, 0.009], [0.006, 0.003], [0, -0.009]], 6);
    [[4.6, 3.1], [-5.2, 2.2], [3.4, -5.0]].forEach(([fx, fz]) => {
      addEnv(E.cylGeo(0.5, 0.5, 0.004, 18, false, true), [0.09, 0.07, 0.06], [fx, GY + 0.005, fz]);
      for (let f = 0; f < 3; f++) {
        const ox = (rand() - 0.5) * 0.4, oz = (rand() - 0.5) * 0.4;
        const p = { geo: E.latheGeo(flamePts, 8), mesh: R.mesh(E.latheGeo(flamePts, 8)), color: [0.98, 0.46, 0.08], emissive: [0.5, 0.09, 0], opacity: 0.9, visible: true, model: M4.identity(), _ph: rand() * 6.28, _x: fx + ox, _z: fz + oz, _s: 0.8 + rand() * 0.9 };
        dyn.push(p); fires.push(p);
      }
      for (let i = 0; i < 6; i++) {
        const p = { geo: emberGeo, mesh: R.mesh(emberGeo), color: [1.0, 0.60, 0.14], emissive: [0.8, 0.28, 0.02], opacity: 0.9, visible: true, model: M4.identity(), _t: rand(), _sp: 0.3 + rand() * 0.4, _x: fx + (rand() - 0.5) * 0.3, _z: fz + (rand() - 0.5) * 0.3, _sw: rand() * 6.28 };
        dyn.push(p); fires.push(p);
      }
    });
    envReady = true;
  }

  /* ---------------- boot ---------------- */
  SD.load().then((d) => {
    drone = d;
    drone.ensureMeshes(R);
    drone.update(0.016);
    drone.setExplode(0); drone.setStow(0); drone.setDoors(0);
    drone.setProps(0); drone.setCamber(S.camber);
    GY = drone.groundY();
    cam.target = [0, GY + 0.05, 0];
    orbitCam.set({ target: [0, GY + 0.05, 0] });
    buildEnv();
    $('btnWings').disabled = false;
    if (camberRange) camberRange.disabled = false;
    const boot = document.getElementById('boot');
    if (boot) boot.classList.add('done');
  }).catch((err) => {
    const boot = document.getElementById('boot');
    if (boot) boot.classList.add('done');
    if (hud.ctr) hud.ctr.textContent = 'could not load the model: ' + err.message;
  });

  /* ---------------- main loop ---------------- */
  let last = performance.now(), visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
  function frame(now) {
    requestAnimationFrame(frame);
    if (!drone || !envReady) { last = now; return; }
    if (!visible) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05); last = now;

    physics(dt);
    updateAudio();
    updateHUD();

    if (S.doorTimer > 0) { S.doorTimer -= dt; if (S.doorTimer <= 0) S.doorT = 0; }
    S.doorCur += (S.doorT - S.doorCur) * clamp(5 * dt, 0, 1);

    drone.setSweep(S.sweepCur);
    drone.setDoors(S.doorCur);
    drone.setProps(S.propsCur);
    drone.setTilt(clamp((Math.abs(S.roll) + Math.abs(S.pitch)) * 1.7, 0, 1));
    drone.setCamber(S.camber);
    drone.setSpin(S.mode === 'ground' ? 0 : 0.35 + S.throttle * 0.9);
    drone.update(dt);
    updateDynamics(dt, now / 1000);

    const root = M4.compose(
      M4.T(S.pos[0], GY + S.alt, S.pos[2]),
      /* nose is at model -x, so the yaw root turns it through +π; the fuselage
         runs along x and the span along z, so pitch is about z (nose up = +)
         and roll is about x (banking right dips the screen-right wing) */
      M4.compose(M4.Ry(S.yaw + Math.PI), M4.compose(M4.Rz(-S.pitch), M4.Rx(-S.roll)))
    );
    for (const p of drone.parts) p.model = M4.mul(root, p.model);

    /* camera */
    const droneW = [S.pos[0], GY + S.alt, S.pos[2]];
    if (camMode === 'chase') {
      const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw);
      const back = 1.15 + S.alt * 0.35;
      const des = [droneW[0] - cs * back, droneW[1] + 0.42 + S.alt * 0.12, droneW[2] + sn * back];
      const k = clamp(4.5 * dt, 0, 1);
      cam.eye = [lerp(cam.eye[0], des[0], k), lerp(cam.eye[1], des[1], k), lerp(cam.eye[2], des[2], k)];
      cam.target = [lerp(cam.target[0], droneW[0], k), lerp(cam.target[1], droneW[1] + 0.03, k), lerp(cam.target[2], droneW[2], k)];
    } else {
      orbitCam.set({ target: droneW });
    }

    R.setLightDir(V3.norm([-0.35, 0.9, 0.4]));
    R.render(env.concat(dyn, drone.parts), cam, [0, 0, 0, 0]);
  }
  requestAnimationFrame(frame);
})();
