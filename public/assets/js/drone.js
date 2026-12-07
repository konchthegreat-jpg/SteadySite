/* STEADY drone \u2014 the real CAD assembly (welded STL meshes) + reconstructed
   wing, part registry, explode / stow state.
   Axes: x forward (nose +x), y up, z right (span). Units: metres.
   Airframe: five printed modules M1..M5 (400 mm body) + bolt-on V-tail.
   Wings pivot on 6 mm axles at x=202, y=\u00b123 and rotate about the vertical
   (z) axis through 93\u00b0, stowing chord-flat inside the hull grooves; a servo
   drives a 14.5 mm rack stroke through two 14T pinions for a mirror sweep.
   Deployed span 600 mm \u00b7 stowed length \u2248 480 mm \u00b7 wing root section 40\u00d720 mm.
   CAD meshes load in world assembly position; procedural parts (wings, crate)
   are built around their own pivot and placed by matrices. */
(function (global) {
  'use strict';
  const E = global.SteadyEngine;
  const { Geo, boxGeo, M4, lerp, clamp, smooth01 } = E;
  const mul = M4.mul;

  /* ---------- palette (matches the dimensioned CAD drawings) ---------- */
  const C = {
    m1: [0.13, 0.37, 0.80],      /* nose module \u00b7 blue      */
    m2: [0.93, 0.48, 0.14],      /* electronics \u00b7 orange   */
    m3: [0.17, 0.55, 0.33],      /* wing pivot \u00b7 green     */
    m4: [0.50, 0.40, 0.82],      /* rear mid \u00b7 violet      */
    m5: [0.68, 0.50, 0.32],      /* tail \u00b7 tan             */
    vtail: [0.42, 0.66, 0.92],   /* V-tail \u00b7 light blue    */
    hatch: [0.86, 0.42, 0.12],   /* hatch lid \u00b7 orange     */
    door: [0.90, 0.46, 0.14],
    graphite: [0.22, 0.24, 0.27],
    dark: [0.12, 0.13, 0.15],
    steel: [0.62, 0.66, 0.72],
    tray: [0.58, 0.61, 0.66],
    trayAlt: [0.45, 0.48, 0.54],
    wing: [0.78, 0.81, 0.86],
    amber: [0.93, 0.68, 0.22]
  };

  /* ---------- registry: the 19 printed CAD parts + reconstructed wing ----------
     stl:  mesh key (world-space, metres after load)
     anchor: label/hotspot world position
     ex / win: explode offset + window over the explode timeline
     anim: mechanical linkage driven by the stow/doors state */
  const DEFS = [
    { id: 'M1', stl: 'M1_Nose_tip_assembled', name: 'M1 \u00b7 Nose tip', group: 'airframe',
      desc: 'Printed nose module (blue). Impact profile of the 400 mm fuselage; laps into M2 with the standard 1.2 mm lip.', dims: '60 \u00d7 53 \u00d7 44 mm',
      anchor: [0.03, 0.01, 0], ex: [-0.15, 0.01, 0], win: [0.04, 0.28], color: 'm1' },
    { id: 'M2', stl: 'M2_Electronics_bay_assembled', name: 'M2 \u00b7 Electronics bay', group: 'airframe',
      desc: 'Main electronics bay (orange) \u2014 carries the Uno / 2\u00d7ESP32 tray, the 18650 cell and the top hatch.', dims: '100 \u00d7 85 \u00d7 73 mm',
      anchor: [0.10, 0.02, 0], ex: [-0.05, 0.02, 0], win: [0.10, 0.34], color: 'm2' },
    { id: 'M3', stl: 'M3_Wing_pivot_assembled', name: 'M3 \u00b7 Wing pivot', group: 'airframe',
      desc: 'Wing pivot module (green) \u2014 hosts the 6 mm axles at x=202, y=\u00b123, the 14T pinions and the wing root grooves.', dims: '90 \u00d7 85 \u00d7 71 mm',
      anchor: [0.19, 0.02, 0], ex: [0.00, 0.03, 0], win: [0.16, 0.40], color: 'm3' },
    { id: 'M4', stl: 'M4_Rear_mid_assembled', name: 'M4 \u00b7 Rear mid', group: 'airframe',
      desc: 'Rear mid module (purple) \u2014 carries the 15 mm-deep wing stow grooves and laps into M5.', dims: '79 \u00d7 78 \u00d7 65 mm',
      anchor: [0.27, 0.01, 0], ex: [0.06, 0.02, 0], win: [0.22, 0.46], color: 'm4' },
    { id: 'M5', stl: 'M5_Tail_assembled', name: 'M5 \u00b7 Tail', group: 'airframe',
      desc: 'Tail module (tan) \u2014 tapering stern section with the V-tail dovetail.', dims: '83 \u00d7 64 \u00d7 54 mm',
      anchor: [0.34, 0.0, 0], ex: [0.16, 0.01, 0], win: [0.28, 0.52], color: 'm5' },
    { id: 'V_tail', stl: 'V_tail_assembled', name: 'V-tail panel', group: 'airframe',
      desc: 'Bolt-on V-tail (light blue) on the stern dovetail \u2014 yaw and pitch authority.', dims: '55 \u00d7 144 \u00d7 71 mm',
      anchor: [0.37, 0.05, 0], ex: [0.10, 0.11, 0], win: [0.32, 0.56], color: 'vtail' },
    { id: 'Hatch', stl: 'Hatch_lid_assembled', name: 'Avionics hatch', group: 'avionics',
      desc: 'Top hatch over the electronics bay \u2014 quick access to the tray and cell.', dims: '80 \u00d7 64 \u00d7 29 mm',
      anchor: [0.10, 0.035, 0], ex: [0, 0.11, 0], win: [0.38, 0.60], color: 'hatch' },
    { id: 'Tray_Uno', stl: 'Tray_Uno_assembled', name: 'Tray \u00b7 Arduino Uno R3', group: 'avionics',
      desc: 'Electronics tray sized for the Arduino Uno R3 \u2014 the autonomy stack bench board.', dims: '69 \u00d7 56 \u00d7 6 mm',
      anchor: [0.11, 0.0, 0], ex: [0, 0.07, 0], win: [0.42, 0.64], color: 'tray' },
    { id: 'Tray_ESP', stl: 'Tray_2xESP32_assembled', name: 'Tray \u00b7 2\u00d7 ESP32', group: 'avionics',
      desc: 'Alternate thin tray for two ESP32 boards \u2014 the redundant-sensing flight configuration.', dims: '69 \u00d7 56 \u00d7 2 mm',
      anchor: [0.11, -0.005, 0], ex: [0, 0.10, 0.02], win: [0.44, 0.66], color: 'trayAlt' },
    { id: 'Wing_hub_R', stl: 'Wing_hub_right_assembled', name: 'Wing hub \u00b7 starboard', group: 'drive',
      desc: 'Clevis hub clamping the starboard wing root to the 6 mm pivot axle.', dims: '54 \u00d7 32 \u00d7 25 mm',
      anchor: [0.18, 0.0, 0.032], ex: [0.02, 0.05, 0.09], win: [0.18, 0.42], color: 'graphite' },
    { id: 'Wing_hub_L', stl: 'Wing_hub_left_assembled', name: 'Wing hub \u00b7 port', group: 'drive',
      desc: 'Mirror clevis hub on the port pivot axle.', dims: '54 \u00d7 32 \u00d7 25 mm',
      anchor: [0.18, 0.0, -0.032], ex: [0.02, 0.05, -0.09], win: [0.18, 0.42], color: 'graphite' },
    { id: 'Axle_R', stl: 'Axle_right_assembled', name: 'Pivot axle \u00b7 starboard', group: 'drive',
      desc: '6 mm vertical wing axle at x=202, y=+23 \u2014 the vertical (z) axis the wing sweeps around.', dims: '\u00d86 \u00d7 58 mm',
      anchor: [0.20, -0.005, 0.023], ex: [0, -0.05, 0.05], win: [0.24, 0.48], color: 'steel' },
    { id: 'Axle_L', stl: 'Axle_left_assembled', name: 'Pivot axle \u00b7 port', group: 'drive',
      desc: 'Mirror 6 mm vertical wing axle at y=\u221223.', dims: '\u00d86 \u00d7 58 mm',
      anchor: [0.20, -0.005, -0.023], ex: [0, -0.05, -0.05], win: [0.24, 0.48], color: 'steel' },
    { id: 'Pinion_R', stl: 'Pinion_right_assembled', name: 'Pinion \u00b7 starboard', group: 'drive',
      desc: '14T, module-1.25 pinion on the starboard axle \u2014 couples the rack stroke to the wing sweep.', dims: '\u00d820 \u00d7 10 mm',
      anchor: [0.20, -0.016, 0.023], ex: [0, -0.08, 0.07], win: [0.28, 0.52], color: 'steel', anim: 'pinionR' },
    { id: 'Pinion_L', stl: 'Pinion_left_assembled', name: 'Pinion \u00b7 port', group: 'drive',
      desc: 'Mirror 14T pinion driving the port wing.', dims: '\u00d820 \u00d7 10 mm',
      anchor: [0.20, -0.016, -0.023], ex: [0, -0.08, -0.07], win: [0.28, 0.52], color: 'steel', anim: 'pinionL' },
    { id: 'Rack', stl: 'Rack_sled_assembled', name: 'Rack sled', group: 'drive',
      desc: 'Double-sided rack sled \u2014 a 14.5 mm servo stroke sweeps both wings mirror-symmetric.', dims: '33 \u00d7 30 \u00d7 30 mm',
      anchor: [0.21, -0.02, 0], ex: [0, -0.10, 0], win: [0.30, 0.54], color: 'graphite', anim: 'sled' },
    { id: 'Pushrod', stl: 'Pushrod_link_assembled', name: 'Pushrod link', group: 'drive',
      desc: 'Servo-horn-to-sled pushrod link.', dims: '29 \u00d7 8 \u00d7 2.5 mm',
      anchor: [0.185, -0.005, 0], ex: [0, -0.12, 0], win: [0.32, 0.56], color: 'steel', anim: 'sled' },
    { id: 'Door', stl: 'Payload_door_assembled', name: 'Payload door', group: 'payload',
      desc: 'Belly payload door on the forward bay \u2014 drops open on its hinge for the ration release.', dims: '16 \u00d7 22 \u00d7 5 mm',
      anchor: [0.133, -0.035, 0], ex: [0, -0.09, 0], win: [0.38, 0.60], color: 'door', anim: 'door' },
    { id: 'Button', stl: 'Door_turn_button_assembled', name: 'Quarter-turn latch', group: 'payload',
      desc: 'Quarter-turn latch button that locks the payload door.', dims: '6 \u00d7 12 \u00d7 2 mm',
      anchor: [0.135, -0.035, -0.012], ex: [0, -0.07, -0.05], win: [0.42, 0.64], color: 'dark', anim: 'button' }
  ];

  const PIVOT = [0.202, 0.0, 0.023];      /* wing pivot axle, engine m, starboard */
  const SWEEP_MAX = 93 * Math.PI / 180;   /* z-axis rotation into the hull grooves */
  const ROOT_R = 0.023;                   /* wing root begins at the pivot radius */
  const TIP_R = 0.300;                    /* tip radius from the centreline: 600 mm span */
  const CHORD = 0.040, CHORD_TIP = 0.032, THICK = 0.020;

  /* reconstructed wing: rounded 40\u00d720 section lofted spanwise from the pivot */
  function wingGeoLocal() {
    const g = new Geo();
    const N = 20, SEGS = 8;
    const outline = (hc) => {
      const pts = [];
      const k = 0.45;
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pts.push([hc * Math.sign(ca) * Math.pow(Math.abs(ca), k), THICK / 2 * Math.sign(sa) * Math.pow(Math.abs(sa), k)]);
      }
      return pts;
    };
    const rows = [];
    for (let s = 0; s <= SEGS; s++) {
      const t = s / SEGS;
      const r = lerp(ROOT_R, TIP_R, t);
      const hc = lerp(CHORD, CHORD_TIP, t) / 2;
      rows.push({ r, pts: outline(hc) });
    }
    for (let s = 0; s < SEGS; s++) {
      const A = rows[s], B = rows[s + 1];
      for (let j = 0; j < N; j++) {
        const j2 = (j + 1) % N;
        g.quad(
          [A.pts[j][0], A.pts[j][1], A.r], [A.pts[j2][0], A.pts[j2][1], A.r],
          [B.pts[j2][0], B.pts[j2][1], B.r], [B.pts[j][0], B.pts[j][1], B.r]
        );
      }
    }
    const T = rows[SEGS];
    for (let j = 1; j < N - 1; j++) {
      g.tri([T.pts[0][0], T.pts[0][1], T.r], [T.pts[j + 1][0], T.pts[j + 1][1], T.r], [T.pts[j][0], T.pts[j][1], T.r]);
    }
    return g;
  }

  /* small pictogram crate for the flight-lab payload drop */
  function crateGeo() {
    const g = new Geo();
    g.merge(boxGeo(0.050, 0.030, 0.036, 0, 0, 0));
    g.merge(boxGeo(0.016, 0.006, 0.038, -0.012, 0.014, 0));
    g.merge(boxGeo(0.016, 0.006, 0.038, 0.012, 0.014, 0));
    return g;
  }

  function buildDrone() {
    const parts = [];
    const meta = {};
    let pickSeq = 0;

    function addPart(def, geo, opts) {
      opts = opts || {};
      const part = {
        id: def.id, name: def.name, group: def.group,
        desc: def.desc || '', dims: def.dims || '',
        mesh: null, geo,
        color: opts.color || C.steel,
        opacity: opts.opacity,
        twoSided: !!opts.twoSided,
        model: M4.identity(),
        pickId: opts.noPick ? undefined : ++pickSeq,
        anchor: def.anchor || [0, 0, 0],
        ex: def.ex || [0, 0, 0],
        win: def.win || [0, 1],
        interior: !!opts.interior,
        visible: true,
        worldSpace: !!def.stl,      /* CAD mesh: already in assembly position */
        anim: def.anim || null,
        localT: 0
      };
      meta[def.id] = part;
      parts.push(part);
      return part;
    }

    for (const def of DEFS) addPart(def, null, { color: C[def.color] });

    /* reconstructed wings (geometry local: pivot at origin, span along +z) */
    const wingR = addPart({
      id: 'WingR', name: 'Wing panel \u00b7 starboard', group: 'airframe',
      desc: 'Reconstructed wing panel \u2014 40\u00d720 mm root section, 600 mm deployed span. Rotates 93\u00b0 about the vertical pivot axle and stows chord-flat inside the hull grooves.',
      dims: '254 mm panel \u00b7 40\u00d720 root',
      anchor: [PIVOT[0], PIVOT[1], PIVOT[2]],
      ex: [0.04, 0.07, 0.15], win: [0.14, 0.38]
    }, wingGeoLocal(), { color: C.wing, twoSided: true });
    const wingL = addPart({
      id: 'WingL', name: 'Wing panel \u00b7 port', group: 'airframe',
      desc: 'Mirror wing panel; shares one sweep state and the single rack drive.',
      dims: '254 mm panel \u00b7 40\u00d720 root',
      anchor: [PIVOT[0], PIVOT[1], -PIVOT[2]],
      ex: [0.04, 0.07, -0.15], win: [0.14, 0.38]
    }, wingGeoLocal(), { color: C.wing, twoSided: true });

    const crate = addPart({
      id: 'Crate', name: 'Ration pack', group: 'payload',
      desc: 'Illustrative emergency-ration pack for the payload drop \u2014 not a tested system.',
      dims: '50 \u00d7 36 \u00d7 30 mm',
      anchor: [0.133, -0.05, 0], ex: [0, -0.16, 0], win: [0.46, 0.66]
    }, crateGeo(), { color: C.amber, interior: true });

    /* ---------- attach the loaded CAD geometry ---------- */
    function setGeometry(meshes) {
      for (const def of DEFS) {
        const set = meshes[def.stl];
        if (set && set.length) {
          meta[def.id].geo = set[0];
          meta[def.id].geoExtra = set.slice(1);
        }
      }
      computeCenter();
    }

    function computeCenter() {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of parts) {
        if (!p.geo || p.isSub) continue;
        const b = p.geo.bounds();
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], b.min[k]);
          mx[k] = Math.max(mx[k], b.max[k]);
        }
      }
      api.center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
      api.size = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
    }

    /* ---------- state ---------- */
    const state = { explode: 0, sweep: 0, doors: 0, xray: false, spin: 0, spinAngle: 0 };

    function sweepAngle() { return SWEEP_MAX * smooth01(state.sweep); }

    /* rotate about a vertical axis through a world point (x, \u00b7, z) */
    function pivotRot(x, z, a) {
      return mul(M4.T(x, 0, z), mul(M4.Ry(a), M4.T(-x, 0, -z)));
    }
    /* drop rotation about a hinge line along x at (y, z) */
    function hingeDrop(y, z, a) {
      return mul(M4.T(0, y, z), mul(M4.Rx(a), M4.T(0, -y, -z)));
    }

    function apply() {
      const ang = sweepAngle();
      const slide = -0.0145 * smooth01(state.sweep);   /* rack stroke: aft -> forward */
      const doorA = -1.83 * state.doors;               /* payload door drop (rad) */
      const c = api.center;
      const centerM = M4.T(-c[0], -c[1], -c[2]);       /* models render centred on origin */
      for (const p of parts) {
        if (p.isSub) continue;
        const t = smooth01((state.explode - p.win[0]) / Math.max(p.win[1] - p.win[0], 0.001));
        p.localT = t;
        p.visible = !p.interior || t > 0.04 || state.xray;
        let m = M4.T(p.ex[0] * t, p.ex[1] * t, p.ex[2] * t);
        if (p.anim === 'sled') m = mul(m, M4.T(slide, 0, 0));
        else if (p.anim === 'pinionR') m = mul(m, pivotRot(PIVOT[0], PIVOT[2], ang));
        else if (p.anim === 'pinionL') m = mul(m, pivotRot(PIVOT[0], -PIVOT[2], -ang));
        else if (p.anim === 'button') m = mul(m, pivotRot(0.135, -0.012, state.doors * Math.PI / 2));
        else if (p.anim === 'door') m = mul(m, hingeDrop(-0.033, 0.011, doorA));
        if (!p.worldSpace) m = mul(m, M4.T(p.anchor[0], p.anchor[1], p.anchor[2]));
        p.model = mul(centerM, m);
      }
      /* wings: rotate about the vertical pivot axle \u2014 the z-axis stow.
         starboard: T(pivot) \u00b7 Ry(+ang); port mirrors span and sweep. */
      for (const [w, side] of [[wingR, 1], [wingL, -1]]) {
        const l = w.localT;
        let m = M4.T(w.ex[0] * l, w.ex[1] * l, w.ex[2] * l);
        m = mul(m, M4.T(PIVOT[0], PIVOT[1], side * PIVOT[2]));
        m = mul(m, M4.Ry(side * ang));
        if (side < 0) m = mul(m, M4.S(1, 1, -1));
        w.model = mul(centerM, m);
        w.visible = true;
      }
      /* chunked sub-meshes follow their parent part */
      for (const p of parts) {
        if (p.extraMeshes) for (const s of p.extraMeshes) {
          s.model = p.model; s.visible = p.visible;
        }
      }
    }

    const api = {
      parts, meta, state,
      center: [0.2, 0.02, 0], size: [0.48, 0.13, 0.15],
      D: { sweepMax: SWEEP_MAX, pivot: PIVOT, rootR: ROOT_R, tipR: TIP_R },
      setGeometry,
      setExplode(t) { state.explode = clamp(t, 0, 1); apply(); },
      setSweep(s) { state.sweep = clamp(s, 0, 1); apply(); },
      setStow(s) { api.setSweep(s); },
      setDoors(d) { state.doors = clamp(d, 0, 1); apply(); },
      setXray(x) { state.xray = !!x; apply(); },
      setCamber() {},               /* retired with the old wing \u2014 kept as a no-op */
      setSpin(w) { state.spin = w; },
      setDeploy() {},
      update() { apply(); },
      ensureMeshes(renderer) {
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
        /* lowest assembled point (belly) relative to model centre */
        let minY = 1e9;
        for (const p of parts) {
          if (!p.geo || p.isSub) continue;
          const b = p.geo.bounds();
          if (b.min[1] < minY) minY = b.min[1];
        }
        return minY - api.center[1];
      }
    };
    apply();
    return api;
  }

  /* load the CAD meshes, then build the drone (async) */
  function load(onProgress) {
    const names = DEFS.map((d) => d.stl);
    return global.SteadyModels.load(names, onProgress).then((meshes) => {
      const drone = buildDrone();
      drone.setGeometry(meshes);
      return drone;
    });
  }

  /* thin-airfoil readouts kept for the research page references */
  function aero(camber) {
    return {
      cl0: 2 * Math.PI * camber,
      clMax: 1.15 + camber * 6.5,
      stallDeg: 14 + camber * 55,
      trim: camber * 100
    };
  }

  global.SteadyDrone = { load, buildDrone, aero, colors: C, dims: { sweepMax: SWEEP_MAX, pivot: PIVOT } };
})(typeof window !== 'undefined' ? window : globalThis);
