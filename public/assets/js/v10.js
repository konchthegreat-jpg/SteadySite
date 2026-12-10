/* STEADY V10 \u2014 the 34-part display-grade airframe, assembled from the GLB
   export converted to welded .smb meshes by tools/convert_glb.py.
   Axes: x from nose aft (front props reach x = -16 mm), y up, z span right.
   Units: metres. Overall 424 mm long, 609 mm span, 111 mm tall.
   Animations follow the V10 concept: the six trailing-edge strips morph the
   wing's curve, the four corner arms vector between hover and cruise, the
   pusher drives forward flight, and the ventral door drops its payload.
   Concept model \u2014 not a built, tested airframe. */
(function (global) {
  'use strict';
  const E = global.SteadyEngine;
  const { Geo, boxGeo, M4, lerp, clamp, smooth01 } = E;
  const mul = M4.mul;

  /* ---------- palette ---------- */
  const C = {
    nose: [0.13, 0.37, 0.80],       /* nose \u00b7 blue        */
    bay: [0.93, 0.48, 0.14],        /* electronics \u00b7 orange */
    tail: [0.50, 0.40, 0.82],       /* rear body \u00b7 violet  */
    vtail: [0.42, 0.66, 0.92],      /* tail + V-tail \u00b7 sky */
    wing: [0.78, 0.81, 0.86],       /* wing panels \u00b7 silver */
    morph: [0.17, 0.55, 0.33],      /* TE strips \u00b7 green    */
    arm: [0.22, 0.24, 0.27],        /* arms \u00b7 graphite     */
    prop: [0.12, 0.13, 0.15],       /* props \u00b7 dark        */
    pusher: [0.62, 0.66, 0.72],     /* pusher \u00b7 steel      */
    hatch: [0.86, 0.42, 0.12],
    door: [0.90, 0.46, 0.14],
    tray: [0.58, 0.61, 0.66],
    dark: [0.12, 0.13, 0.15],
    amber: [0.93, 0.68, 0.22]
  };

  /* ---------- registry: 34 printed parts + the crate ---------- */
  /* ex = explode offset (engine m), win = explode window [from, to] */
  const DEFS = [
    { id: 'N1_Nose', stl: 'N1_Nose', name: 'N1 nose cone', group: 'nose', color: 'nose',
      desc: 'Forward module, mated on a 0.15 mm joint band with a 45\u00b0 taper behind it. Prints support-free.', ex: [-0.07, 0, 0], win: [0, 0.20] },
    { id: 'N2_Electronics_Bay', stl: 'N2_Electronics_Bay', name: 'N2 electronics bay', group: 'bay', color: 'bay',
      desc: 'Central module housing the avionics trays under a top hatch; carries the wing carry-through.', ex: [0, 0.07, 0], win: [0.06, 0.30] },
    { id: 'R1_Rear_Body', stl: 'R1_Rear_Body', name: 'R1 rear body', group: 'tail', color: 'tail',
      desc: 'Rear body module, laps into the tail cone and carries the rear arm roots.', ex: [0.05, 0.03, 0], win: [0.08, 0.32] },
    { id: 'R2_Tail_VTail', stl: 'R2_Tail_VTail', name: 'R2 tail + V-tail', group: 'tail', color: 'vtail',
      desc: 'Tail cone, fairing and V-tail as one print; the pusher mounts off the nacelle tip.', ex: [0.09, 0.05, 0], win: [0.10, 0.34] },
    { id: 'Hatch_Lid', stl: 'Hatch_Lid', name: 'Hatch lid', group: 'bay', color: 'hatch',
      desc: 'Top hatch over the electronics bay \u2014 avionics access without disassembling the airframe.', ex: [0, 0.11, 0], win: [0.14, 0.36] },
    { id: 'Electronics_Tray_Uno', stl: 'Electronics_Tray_Uno', name: 'Electronics tray \u00b7 Uno', group: 'bay', color: 'tray',
      desc: 'Avionics tray carrying the Uno-class flight controller; slides into the N2 bay.', ex: [0, 0.05, 0], win: [0.16, 0.38] },
    { id: 'W_Wing_Center', stl: 'W_Wing_Center', name: 'W wing centre', group: 'wing', color: 'wing',
      desc: 'Carries the 4 mm carbon spar bore; the longest wing print and the spine of the morphing wing.', ex: [0, 0.08, 0], win: [0.20, 0.44] },
    { id: 'Right_Wing_Root', stl: 'Right_Wing_Root', name: 'Right wing root', group: 'wing', color: 'wing',
      desc: 'Spanwise wing section from the centre body out to the inner panel joint.', ex: [0, 0.01, 0.10], win: [0.24, 0.48] },
    { id: 'Left_Wing_Root', stl: 'Left_Wing_Root', name: 'Left wing root', group: 'wing', color: 'wing',
      desc: 'Mirror wing root; both roots key onto the wing centre module.', ex: [0, 0.01, -0.10], win: [0.24, 0.48] },
    { id: 'Right_Wing_Inner', stl: 'Right_Wing_Inner', name: 'Right wing inner', group: 'wing', color: 'wing',
      desc: 'Inner wing panel out to the mid joint; carries the inner trailing-edge strip.', ex: [0, 0.03, 0.14], win: [0.28, 0.52] },
    { id: 'Left_Wing_Inner', stl: 'Left_Wing_Inner', name: 'Left wing inner', group: 'wing', color: 'wing',
      desc: 'Mirror inner wing panel.', ex: [0, 0.03, -0.14], win: [0.28, 0.52] },
    { id: 'Right_Wing_Outer', stl: 'Right_Wing_Outer', name: 'Right wing outer', group: 'wing', color: 'wing',
      desc: 'Outer wing panel to the tip; carries the outer aileron strip.', ex: [0, 0.05, 0.18], win: [0.32, 0.56] },
    { id: 'Left_Wing_Outer', stl: 'Left_Wing_Outer', name: 'Left wing outer', group: 'wing', color: 'wing',
      desc: 'Mirror outer wing panel.', ex: [0, 0.05, -0.18], win: [0.32, 0.56] },
    { id: 'Right_Inner_TE', stl: 'Right_Inner_TE', name: 'Right TE strip \u00b7 inner', group: 'morph', color: 'morph',
      desc: 'Morphing trailing-edge strip \u2014 one of six that steer by changing the wing\u2019s curve, not by flapping.', ex: [0.02, 0.06, 0.12], win: [0.40, 0.64], anim: 'te' },
    { id: 'Left_Inner_TE', stl: 'Left_Inner_TE', name: 'Left TE strip \u00b7 inner', group: 'morph', color: 'morph',
      desc: 'Mirror inner trailing-edge strip.', ex: [0.02, 0.06, -0.12], win: [0.40, 0.64], anim: 'te' },
    { id: 'Right_Middle_TE', stl: 'Right_Middle_TE', name: 'Right TE strip \u00b7 middle', group: 'morph', color: 'morph',
      desc: 'Middle trailing-edge strip of the continuous hinge.', ex: [0.02, 0.06, 0.16], win: [0.42, 0.66], anim: 'te' },
    { id: 'Left_Middle_TE', stl: 'Left_Middle_TE', name: 'Left TE strip \u00b7 middle', group: 'morph', color: 'morph',
      desc: 'Mirror middle trailing-edge strip.', ex: [0.02, 0.06, -0.16], win: [0.42, 0.66], anim: 'te' },
    { id: 'Right_Outer_Aileron', stl: 'Right_Outer_Aileron', name: 'Right outer aileron', group: 'morph', color: 'morph',
      desc: 'Outermost strip of the continuous trailing-edge hinge, 5.1 mm thin.', ex: [0.02, 0.06, 0.20], win: [0.44, 0.68], anim: 'te' },
    { id: 'Left_Outer_Aileron', stl: 'Left_Outer_Aileron', name: 'Left outer aileron', group: 'morph', color: 'morph',
      desc: 'Mirror outer aileron strip.', ex: [0.02, 0.06, -0.20], win: [0.44, 0.68], anim: 'te' },
    { id: 'Front_Right_Arm_Upper', stl: 'Front_Right_Arm_Upper', name: 'Front right arm \u00b7 upper', group: 'vtol', color: 'arm',
      desc: 'Half of the front-right vectoring arm; splits at its mid-plane with the vectoring pod built in.', ex: [0, 0.04, 0.12], win: [0.50, 0.74], anim: 'armFR' },
    { id: 'Front_Right_Arm_Lower', stl: 'Front_Right_Arm_Lower', name: 'Front right arm \u00b7 lower', group: 'vtol', color: 'arm',
      desc: 'Lower half of the front-right vectoring arm; the diamond wire channel runs inside.', ex: [0, 0.04, 0.12], win: [0.50, 0.74], anim: 'armFR' },
    { id: 'Front_Left_Arm_Upper', stl: 'Front_Left_Arm_Upper', name: 'Front left arm \u00b7 upper', group: 'vtol', color: 'arm',
      desc: 'Mirror upper arm half, port side.', ex: [0, 0.04, -0.12], win: [0.50, 0.74], anim: 'armFL' },
    { id: 'Front_Left_Arm_Lower', stl: 'Front_Left_Arm_Lower', name: 'Front left arm \u00b7 lower', group: 'vtol', color: 'arm',
      desc: 'Mirror lower arm half, port side.', ex: [0, 0.04, -0.12], win: [0.50, 0.74], anim: 'armFL' },
    { id: 'Rear_Right_Arm_Upper', stl: 'Rear_Right_Arm_Upper', name: 'Rear right arm \u00b7 upper', group: 'vtol', color: 'arm',
      desc: 'Rear-right vectoring arm, upper half \u2014 pods tilt between hover lift and cruise thrust.', ex: [0, 0.04, 0.12], win: [0.52, 0.76], anim: 'armRR' },
    { id: 'Rear_Right_Arm_Lower', stl: 'Rear_Right_Arm_Lower', name: 'Rear right arm \u00b7 lower', group: 'vtol', color: 'arm',
      desc: 'Rear-right vectoring arm, lower half.', ex: [0, 0.04, 0.12], win: [0.52, 0.76], anim: 'armRR' },
    { id: 'Rear_Left_Arm_Upper', stl: 'Rear_Left_Arm_Upper', name: 'Rear left arm \u00b7 upper', group: 'vtol', color: 'arm',
      desc: 'Rear-left vectoring arm, upper half.', ex: [0, 0.04, -0.12], win: [0.52, 0.76], anim: 'armRL' },
    { id: 'Rear_Left_Arm_Lower', stl: 'Rear_Left_Arm_Lower', name: 'Rear left arm \u00b7 lower', group: 'vtol', color: 'arm',
      desc: 'Rear-left vectoring arm, lower half.', ex: [0, 0.04, -0.12], win: [0.52, 0.76], anim: 'armRL' },
    { id: 'Front_Right_Prop', stl: 'Front_Right_Prop', name: 'Front right prop', group: 'vtol', color: 'prop',
      desc: 'Lift propeller on a vectoring pod \u2014 disc horizontal for hover, tilting aft for cruise. Concept geometry.', ex: [0, 0.10, 0.12], win: [0.58, 0.80], anim: 'propFR' },
    { id: 'Front_Left_Prop', stl: 'Front_Left_Prop', name: 'Front left prop', group: 'vtol', color: 'prop',
      desc: 'Mirror lift propeller, port front.', ex: [0, 0.10, -0.12], win: [0.58, 0.80], anim: 'propFL' },
    { id: 'Rear_Right_Prop', stl: 'Rear_Right_Prop', name: 'Rear right prop', group: 'vtol', color: 'prop',
      desc: 'Rear-right lift propeller on its vectoring pod.', ex: [0, 0.10, 0.12], win: [0.58, 0.80], anim: 'propRR' },
    { id: 'Rear_Left_Prop', stl: 'Rear_Left_Prop', name: 'Rear left prop', group: 'vtol', color: 'prop',
      desc: 'Rear-left lift propeller on its vectoring pod.', ex: [0, 0.10, -0.12], win: [0.58, 0.80], anim: 'propRL' },
    { id: 'Rear_Pusher_Prop', stl: 'Rear_Pusher_Prop', name: 'Rear pusher prop', group: 'vtol', color: 'pusher',
      desc: 'A printed mock-up in the V10 pack \u2014 cruise thrust comes from behind. Flight hardware is its own pass.', ex: [0.10, 0, 0], win: [0.64, 0.88], anim: 'pusher' },
    { id: 'Payload_Door', stl: 'Payload_Door', name: 'Payload drop door', group: 'payload', color: 'door',
      desc: 'Ventral door, turn-button latch, hinge knuckles sized to print unsupported.', ex: [0, -0.07, 0], win: [0.70, 0.92], anim: 'door' },
    { id: 'Door_Turn_Button', stl: 'Door_Turn_Button', name: 'Quarter-turn latch', group: 'payload', color: 'dark',
      desc: 'Quarter-turn latch button that locks the payload door.', ex: [0, -0.09, 0], win: [0.72, 0.94], anim: 'button' }
  ];

  /* morph range: TE strip deflection, 0 .. 22 deg (concept authority) */
  const MORPH_MAX = 22 * Math.PI / 180;
  /* pod vectoring: 0 (hover, discs horizontal) .. 1.45 rad (~83 deg, cruise) */
  const TILT_MAX = 1.45;

  /* per-arm vectoring pivots + prop disc centres (engine m, from the GLB bounds) */
  const ARM_PIVOT = {
    F: { x: 0.033, y: -0.002 },
    R: { x: 0.268, y: -0.002 }
  };
  const PROP_C = {
    FR: [0.042, 0.0125, 0.138], FL: [0.042, 0.0125, -0.138],
    RR: [0.330, 0.0125, 0.138], RL: [0.330, 0.0125, -0.138]
  };
  const PUSHER_C = [0.4035, -0.0002, 0];
  /* TE strip hinge x (leading edge of each strip, engine m) */
  const TE_HINGE = 0.213;

  /* small pictogram crate for the flight-lab payload drop */
  function crateGeo() {
    const g = new Geo();
    g.merge(boxGeo(0.050, 0.030, 0.036, 0, 0, 0));
    g.merge(boxGeo(0.016, 0.006, 0.038, -0.012, 0.014, 0));
    g.merge(boxGeo(0.016, 0.006, 0.038, 0.012, 0.014, 0));
    return g;
  }

  function buildV10() {
    const parts = [];
    const meta = {};
    let pickSeq = 0;

    function addPart(def, geo, opts) {
      opts = opts || {};
      const part = {
        id: def.id, name: def.name, group: def.group,
        desc: def.desc || '', dims: def.dims || '',
        anchor: def.anchor || [0, 0, 0],
        ex: def.ex || [0, 0, 0], win: def.win || [0, 1],
        color: opts.color, geo: geo || null,
        visible: true, pickId: opts.pick === false ? undefined : ++pickSeq,
        interior: !!opts.interior, isSub: false
      };
      parts.push(part);
      meta[part.id] = part;
      return part;
    }

    for (const def of DEFS) addPart(def, null, { color: C[def.color] });

    const crate = addPart({
      id: 'Crate', name: 'Ration pack', group: 'payload',
      desc: 'Illustrative emergency-ration pack for the payload drop \u2014 not a tested system.',
      dims: '50 \u00d7 36 \u00d7 30 mm',
      ex: [0, -0.16, 0], win: [0.74, 0.96]
    }, crateGeo(), { color: C.amber, interior: true });

    /* ---------- attach the loaded CAD geometry ---------- */
    function setGeometry(meshes) {
      for (const def of DEFS) {
        const set = meshes[def.stl];
        if (set && set.length) {
          meta[def.id].geo = set[0];
          meta[def.id].geoExtra = set.slice(1);
          if (!meta[def.id].dims) {
            const b = set[0].bounds();
            const f = (v) => (Math.abs(v * 1000) < 0.05 ? 0 : Math.round(Math.abs(v) * 1000 * 10) / 10);
            meta[def.id].dims = f(b.max[0] - b.min[0]) + ' \u00d7 ' + f(b.max[2] - b.min[2]) + ' \u00d7 ' + f(b.max[1] - b.min[1]) + ' mm';
          }
        }
      }
      apply();
      computeCenter();
    }

    function partWorldBounds(p) {
      const b = p.geo.bounds();
      const m = p.wmodel || p.model;
      const xf = E.V3.xform;
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (let i = 0; i < 8; i++) {
        const w = xf(m, [i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]]);
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], w[k]);
          mx[k] = Math.max(mx[k], w[k]);
        }
      }
      return { min: mn, max: mx };
    }

    function computeCenter() {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of parts) {
        if (!p.geo || p.isSub) continue;
        const b = partWorldBounds(p);
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], b.min[k]);
          mx[k] = Math.max(mx[k], b.max[k]);
        }
      }
      api.center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
      api.size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
    }

    /* ---------- state + animation ---------- */
    const state = { explode: 0, morph: 0.5, tilt: 0, doors: 0, xray: false, spin: 0, spinAngle: 0, props: 0 };

    const teStrips = DEFS.filter((d) => d.anim === 'te').map((d) => meta[d.id]);
    const armParts = {
      FR: ['Front_Right_Arm_Upper', 'Front_Right_Arm_Lower'],
      FL: ['Front_Left_Arm_Upper', 'Front_Left_Arm_Lower'],
      RR: ['Rear_Right_Arm_Upper', 'Rear_Right_Arm_Lower'],
      RL: ['Rear_Left_Arm_Upper', 'Rear_Left_Arm_Lower']
    };
    const propParts = { FR: 'Front_Right_Prop', FL: 'Front_Left_Prop', RR: 'Rear_Right_Prop', RL: 'Rear_Left_Prop' };
    const armPivotOf = {
      FR: [ARM_PIVOT.F.x, ARM_PIVOT.F.y], FL: [ARM_PIVOT.F.x, ARM_PIVOT.F.y],
      RR: [ARM_PIVOT.R.x, ARM_PIVOT.R.y], RL: [ARM_PIVOT.R.x, ARM_PIVOT.R.y]
    };
    const door = meta['Payload_Door'], latch = meta['Door_Turn_Button'];

    /* hinge line along the span (z) through (x0, y0): flaperon-style deflection */
    function teRot(x0, y0, a) {
      return mul(M4.T(x0, y0, 0), mul(M4.Rz(a), M4.T(-x0, -y0, 0)));
    }
    /* quarter-turn latch spins about the vertical (y) axis */
    function spinY(c, a) {
      return mul(M4.T(c[0], c[1], c[2]), mul(M4.Ry(a), M4.T(-c[0], -c[1], -c[2])));
    }
    function spinX(c, a) {
      return mul(M4.T(c[0], c[1], c[2]), mul(M4.Rx(a), M4.T(-c[0], -c[1], -c[2])));
    }
    function spinZ(c, a) {
      return mul(M4.T(c[0], c[1], c[2]), mul(M4.Rz(a), M4.T(-c[0], -c[1], -c[2])));
    }

    function apply() {
      const c = api.center;
      const centerM = M4.T(-c[0], -c[1], -c[2]);
      const doorA = -1.75 * state.doors;
      const morphA = -MORPH_MAX * smooth01(state.morph);
      /* control deflection (flight sim): right strips rise, left fall for a
         right roll, on top of the shared morph angle */
      const ctlA = 0.30 * (state.morphCtl || 0);

      for (const p of parts) {
        if (p.isSub) continue;
        const def = p.def;
        if (p === crate || !def) {
          const t = smooth01((state.explode - p.win[0]) / Math.max(p.win[1] - p.win[0], 0.001));
          p.localT = t;
          p.visible = !p.interior || t > 0.04 || state.xray;
          let m = M4.T(p.ex[0] * t, p.ex[1] * t, p.ex[2] * t);
          p.wmodel = m;
          p.model = mul(centerM, m);
          continue;
        }
        const t = smooth01((state.explode - def.win[0]) / Math.max(def.win[1] - def.win[0], 0.001));
        p.localT = t;
        p.visible = !p.interior || t > 0.04 || state.xray;
        let m = M4.T(p.ex[0] * t, p.ex[1] * t, p.ex[2] * t);
        const anim = def.anim;
        if (anim === 'te') {
          const side = def.id.indexOf('Right') === 0 ? 1 : (def.id.indexOf('Left') === 0 ? -1 : 0);
          m = mul(m, teRot(TE_HINGE, 0, morphA + side * ctlA));
        } else if (anim && anim.indexOf('prop') === 0) {
          /* the pod's disc vectors in place: hover (normal up) to cruise */
          const key = anim.slice(4);
          m = mul(m, spinZ(PROP_C[key], -TILT_MAX * smooth01(state.tilt)));
          m = mul(m, spinY(PROP_C[key], state.spinAngle));
        } else if (anim === 'pusher') {
          m = mul(m, spinX(PUSHER_C, state.spinAngle));
        } else if (anim === 'door') {
          m = mul(m, mul(M4.T(0.133, -0.0331, 0), mul(M4.Rz(doorA), M4.T(-0.133, 0.0331, 0))));
        } else if (anim === 'button') {
          m = mul(m, spinY([0.135, -0.0356, 0.0123], state.doors * Math.PI / 2));
        }
        p.wmodel = m;
        p.model = mul(centerM, m);
      }
      /* chunked sub-meshes follow their parent part */
      for (const p of parts) {
        if (p.extraMeshes) for (const s of p.extraMeshes) {
          s.model = p.model; s.wmodel = p.wmodel; s.visible = p.visible;
        }
      }
      void teStrips; void armParts; void propParts; void door; void latch;
    }

    const api = {
      parts, meta, state,
      center: [0.196, 0.018, 0], size: [0.424, 0.111, 0.609],
      D: { morphMax: MORPH_MAX, tiltMax: TILT_MAX },
      setGeometry,
      setExplode(t) { state.explode = clamp(t, 0, 1); apply(); },
      setSweep(s) { state.tilt = clamp(s, 0, 1); apply(); },   /* pods: hover \u2192 cruise */
      setStow(s) { api.setSweep(s); },
      setDoors(d) { state.doors = clamp(d, 0, 1); apply(); },
      setXray(x) { state.xray = !!x; apply(); },
      setCamber(c) { state.morph = clamp(c || 0, 0, 1); apply(); },
      setMorph(c) { api.setCamber(c); },
      setProps(p) { state.props = clamp(p, 0, 1); apply(); },
      setTilt(t) { state.morphCtl = clamp(t || 0, 0, 1); apply(); },
      setSpin(w) { state.spin = w; },
      setDeploy(p) { api.setProps(p); },
      update(dt) {
        /* props turn whenever the sim drives them, or the Props toggle is on */
        const w = Math.max(state.spin || 0, state.props > 0.05 ? 0.55 : 0);
        if (dt && w) {
          state.spinAngle += w * (0.4 + state.props * 0.6) * dt * 38;
          if (state.spinAngle > Math.PI * 2) state.spinAngle -= Math.PI * 2;
        }
        apply();
      },
      ensureMeshes(renderer) {
        api._R = renderer;
        for (const p of parts) {
          if (p.isSub) continue;
          if (!p.mesh && p.geo) p.mesh = renderer.mesh(p.geo);
          if (p.geoExtra && p.geoExtra.length && !p.extraMeshes) {
            p.extraMeshes = p.geoExtra.map((g) => {
              const sub = Object.assign({}, p, { geo: null, mesh: renderer.mesh(g), pickId: undefined, isSub: true });
              parts.push(sub);
              return sub;
            });
            p.geoExtra = null;
          }
        }
      },
      refreshMeshes() {},
      info(id) {
        const p = meta[id];
        return p ? { name: p.name, group: p.group, desc: p.desc, dims: p.dims } : null;
      },
      crateGeo,
      groundY() {
        let minY = 1e9;
        for (const p of parts) {
          if (!p.geo || p.isSub || p.interior) continue;
          const b = partWorldBounds(p);
          if (b.min[1] < minY) minY = b.min[1];
        }
        return minY - api.center[1];
      }
    };
    for (const p of parts) p.def = DEFS.find((d) => d.id === p.id) || null;
    apply();
    return api;
  }

  /* load the converted GLB meshes, then build (async) */
  function load(onProgress) {
    const names = DEFS.map((d) => d.stl);
    return global.SteadyModels.load(names, onProgress).then((meshes) => {
      const v10 = buildV10();
      v10.setGeometry(meshes);
      return v10;
    });
  }

  /* control-surface readouts for the flight-lab HUD (thin-airfoil estimates,
     driven by TE morph \u2014 concept values, not wind-tunnel data) */
  function aero(morph) {
    const v = clamp(morph || 0, 0, 1);
    return {
      cl0: 0.09 + v * 0.55,
      clMax: 1.20 + v * 0.85,
      stallDeg: 14 + v * 9,
      trim: v * MORPH_MAX * 180 / Math.PI
    };
  }

  global.SteadyV10 = {
    load, buildV10, aero, colors: C,
    dims: { morphMax: MORPH_MAX, tiltMax: TILT_MAX, sweepMax: TILT_MAX, camberMin: 0, camberMax: 1, propR: 0.045, parts: 34 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
