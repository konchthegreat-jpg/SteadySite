/* STEADY drone — procedural model, part registry, sweep/slide/morph state.
   Axes: x forward (nose +x), y up, z right (span). Units: metres.
   Fuselage 400×140×96 mm · deployed span 556 · rotor envelope 447 (pods ±195.5
   from centreline) · V-tail envelope 300 · stowed envelope 400×300.
   Wings pivot on the fuselage side (variable sweep, full retract along the
   hull). Motor pods slide on lateral booms between the stowed (±122 mm) and
   deployed (±195.5 mm) envelopes, independent of the wings. */
(function (global) {
  'use strict';
  const E = global.SteadyEngine;
  const { Geo, boxGeo, cylGeo, latheGeo, loftGeo, tubeGeo, M4, V3, lerp, clamp, smooth01 } = E;
  const mul = M4.mul;

  /* ------- palette (matches the dimensioned model board) ------- */
  const C = {
    hullTop: [0.72, 0.74, 0.78],
    hullSide: [0.52, 0.55, 0.60],
    dark: [0.09, 0.10, 0.12],
    graphite: [0.20, 0.22, 0.25],
    steel: [0.56, 0.60, 0.66],
    wing: [0.66, 0.69, 0.73],
    orange: [0.95, 0.48, 0.14],
    blueDeep: [0.10, 0.32, 0.74],
    blueStilt: [0.16, 0.38, 0.72],
    blueAnod: [0.12, 0.38, 0.78],
    board: [0.17, 0.46, 0.34],
    violet: [0.46, 0.36, 0.86],
    amber: [0.92, 0.66, 0.24],
    white: [0.90, 0.91, 0.93],
    rubber: [0.12, 0.13, 0.15],
    disc: [0.55, 0.74, 1.00]
  };

  /* ------- dimensions (metres, from the reference sheet) ------- */
  const D = {
    fusL: 0.400, fusW: 0.140, fusH: 0.096,
    span: 0.556, wingHalf: 0.208,
    chordRoot: 0.140, chordTip: 0.096, nacaThick: 0.12, nacaBase: 0.02,
    wingY: 0.064, pivotX: 0.030, rootZ: 0.070, rootZTuck: 0.006, sweepMax: 88 * Math.PI / 180,
    podXf: 0.100, podXr: -0.060, podY: 0.104, podR: 0.028,
    podZdeployed: 0.1955, podZstowed: 0.122, shoulderZ: 0.058,
    propY: 0.136, propR: 0.052,
    vtailBaseY: 0.080, vtailBaseZ: 0.006, vtailX: -0.172, vtailLen: 0.192, vtailCant: Math.PI / 4,
    stiltH: 0.108, groundY: -0.156
  };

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
        emissive: opts.emissive,
        twoSided: !!opts.twoSided,
        model: M4.identity(),
        pickId: opts.noPick ? undefined : ++pickSeq,
        anchor: def.anchor || [0, 0, 0],
        ex: def.ex || [0, 0, 0],
        win: def.win || [0, 1],
        interior: !!opts.interior,
        visible: true,
        rebuild: opts.rebuild || null,
        localT: 0
      };
      meta[def.id] = part;
      parts.push(part);
      return part;
    }

    /* ================= HULL ================= */
    function hullSection(x, w, h, yOff) {
      const hw = w / 2, hh = h / 2, ch = Math.min(hw, hh) * 0.45;
      return { x, pts: [
        [-hw + ch, hh + yOff], [0, hh + yOff * 0.4], [hw - ch, hh + yOff],
        [hw, hh - ch + yOff], [hw, -hh + ch + yOff], [hw - ch, -hh + yOff],
        [0, -hh + yOff * 0.4], [-hw + ch, -hh + yOff],
        [-hw, -hh + ch + yOff], [-hw, hh - ch + yOff]
      ] };
    }
    addPart({
      id: 'hull', name: 'Faceted fuselage shell', group: 'airframe',
      desc: 'Lofted light-grey fuselage — the 400 × 140 × 96 mm structural envelope every subsystem packages into.',
      dims: '400 × 140 × 96 mm', anchor: [0, 0, 0], ex: [0, 0, 0], win: [0, 0]
    }, loftGeo([
      hullSection(-0.200, 0.072, 0.054, 0.004),
      hullSection(-0.150, 0.106, 0.080, 0.004),
      hullSection(-0.080, 0.131, 0.093, 0.002),
      hullSection(0.000, 0.140, 0.096, 0.000),
      hullSection(0.080, 0.131, 0.091, -0.002),
      hullSection(0.150, 0.101, 0.071, -0.004),
      hullSection(0.200, 0.054, 0.044, -0.006)
    ], true, true), { color: C.hullSide });

    addPart({
      id: 'belly', name: 'Graphite belly armor', group: 'airframe',
      desc: 'Abrasion belly skin for rubble landings on the stilts; carries the supply-bay cutout.',
      dims: '340 × 126 mm', anchor: [0, 0, 0], ex: [0, -0.10, 0], win: [0.56, 0.68]
    }, boxGeo(0.340, 0.010, 0.126, 0, -0.043, 0), { color: C.graphite });

    /* wing cassette rails — the wings retract against these */
    addPart({
      id: 'cassette', name: 'Wing cassette rails', group: 'airframe',
      desc: 'Upper fuselage cassette: twin rails the wing roots ride on when sweeping and retracting.',
      dims: '300 × 120 mm pair', anchor: [0, 0, 0], ex: [0, 0.05, 0], win: [0.02, 0.14]
    }, (function () {
      const g = new Geo();
      g.merge(boxGeo(0.300, 0.012, 0.030, -0.01, 0.052, 0.052));
      g.merge(boxGeo(0.300, 0.012, 0.030, -0.01, 0.052, -0.052));
      g.merge(boxGeo(0.060, 0.010, 0.120, -0.16, 0.051, 0));
      g.merge(boxGeo(0.060, 0.010, 0.120, 0.14, 0.051, 0));
      g.merge(boxGeo(0.070, 0.024, 0.030, D.vtailX, 0.068, 0));
      return g;
    })(), { color: C.graphite });

    /* ================= MORPHING PIVOT WINGS ================= */
    /* geometry is local: root hinge at origin, span along +z, chord along x,
       y = 0 on the wing centreline. Placed by matrices so camber rebuilds and
       sweep rotation share one code path. */
    function chordAt(z) { return lerp(D.chordRoot, D.chordTip, clamp(z / D.wingHalf, 0, 1)); }

    function wingSectionGeo(z0, z1, camber, nSeg) {
      const g = new Geo();
      const af = E.naca4(camber, 0.4, D.nacaThick, 16);
      const CH = 16;
      const rows = [];
      for (let i = 0; i <= nSeg; i++) {
        const z = lerp(z0, z1, i / nSeg);
        const c = chordAt(z);
        const up = [], lo = [];
        for (let j = 0; j <= CH; j++) {
          up.push([af.up[j][0] * c, af.up[j][1] * c, z]);
          lo.push([af.lo[j][0] * c, af.lo[j][1] * c, z]);
        }
        rows.push({ up, lo });
      }
      for (let i = 0; i < nSeg; i++) {
        const A = rows[i], B = rows[i + 1];
        for (let j = 0; j < CH; j++) {
          g.quad(A.up[j], A.up[j + 1], B.up[j + 1], B.up[j]);
          g.quad(A.lo[j], B.lo[j], B.lo[j + 1], A.lo[j + 1]);
        }
      }
      /* end caps (root face + staged section cut faces) */
      for (const R of [rows[0], rows[nSeg]]) {
        for (let j = 0; j < CH - 1; j++) {
          g.quad(R.up[j], R.up[j + 1], R.lo[j + 1], R.lo[j]);
        }
      }
      return g;
    }

    function wingPanelGeo(camber) {
      const g = new Geo();
      /* three staged sections with 1.5 mm reveals — telescoping read.
         Compliant read: deflection amplitude grows outboard (tip 1.35×, root 0.8×). */
      const segs = [[0.000, 0.0665], [0.0680, 0.1360], [0.1375, D.wingHalf]];
      for (const [z0, z1] of segs) {
        const scale = 0.8 + 0.55 * ((z0 + z1) * 0.5 / D.wingHalf);
        g.merge(wingSectionGeo(z0, z1, camber * scale, 4));
      }
      /* root hinge knuckle */
      g.merge(cylGeo(0.009, 0.009, 0.016, 14, true, true), M4.Rx(Math.PI / 2));
      /* root fairing into the cassette */
      g.merge(boxGeo(0.036, 0.014, 0.050, 0.004, -0.006, 0.014));
      return g;
    }

    const wingR = addPart({
      id: 'wingR', name: 'Morphing wing · starboard', group: 'airframe',
      desc: 'Compliant-lattice panel on a fuselage-side pivot — sweeps for stow and bends camber ± with no flap gaps.',
      dims: 'half-span 208 mm · NACA-2412', anchor: [0.02, 0, 0.12], ex: [0, 0.10, 0.14], win: [0.24, 0.40]
    }, null, { color: C.wing, twoSided: true, rebuild: 'wing' });
    const wingL = addPart({
      id: 'wingL', name: 'Morphing wing · port', group: 'airframe',
      desc: 'Mirror of the starboard panel; shares one camber and sweep state.',
      dims: 'half-span 208 mm · NACA-2412', anchor: [0.02, 0, -0.12], ex: [0, 0.10, -0.14], win: [0.24, 0.40]
    }, null, { color: C.wing, twoSided: true, rebuild: 'wing' });

    const tipR = addPart({
      id: 'tipR', name: 'Wingtip cap · starboard', group: 'airframe',
      desc: 'Orange tip cap with the nav-light window; rides the outer wing section.',
      dims: '30 × 18 mm', anchor: [0, 0, 0], ex: [0, 0.10, 0.20], win: [0.28, 0.44]
    }, boxGeo(0.030, 0.016, 0.010, 0, 0, 0), { color: C.orange });
    const tipL = addPart({
      id: 'tipL', name: 'Wingtip cap · port', group: 'airframe',
      desc: 'Orange tip cap with the nav-light window; rides the outer wing section.',
      dims: '30 × 18 mm', anchor: [0, 0, 0], ex: [0, 0.10, -0.20], win: [0.28, 0.44]
    }, boxGeo(0.030, 0.016, 0.010, 0, 0, 0), { color: C.orange });

    /* ================= V-TAIL ================= */
    const vpanelGeo = E.wingGeo(D.vtailLen, 0.078, 0.046, 0, 0.08, 6, 10).geo;
    addPart({
      id: 'vtailR', name: 'V-tail panel · starboard', group: 'airframe',
      desc: 'Canted 45° V-plane on a dorsal spine; yaw and pitch authority. 300 mm outer envelope.',
      dims: 'panel 192 mm', anchor: [0, 0, 0.09], ex: [-0.03, 0.12, 0.05], win: [0.08, 0.22]
    }, vpanelGeo, { color: C.hullSide, twoSided: true, rebuild: 'vtail' });
    addPart({
      id: 'vtailL', name: 'V-tail panel · port', group: 'airframe',
      desc: 'Canted 45° V-plane on a dorsal spine; yaw and pitch authority. 300 mm outer envelope.',
      dims: 'panel 192 mm', anchor: [0, 0, -0.09], ex: [-0.03, 0.12, -0.05], win: [0.08, 0.22]
    }, vpanelGeo, { color: C.hullSide, twoSided: true, rebuild: 'vtail' });

    addPart({
      id: 'vtipR', name: 'V-tail tip · starboard', group: 'airframe',
      desc: 'Orange identification cap on the starboard V-plane.',
      dims: '34 × 20 mm', anchor: [0, 0, 0], ex: [-0.03, 0.18, 0.08], win: [0.12, 0.26]
    }, boxGeo(0.034, 0.012, 0.020, 0, 0, 0), { color: C.orange, rebuild: 'vtail' });
    addPart({
      id: 'vtipL', name: 'V-tail tip · port', group: 'airframe',
      desc: 'Orange identification cap on the port V-plane.',
      dims: '34 × 20 mm', anchor: [0, 0, 0], ex: [-0.03, 0.18, -0.08], win: [0.12, 0.26]
    }, boxGeo(0.034, 0.012, 0.020, 0, 0, 0), { color: C.orange, rebuild: 'vtail' });

    /* ================= SENSING ================= */
    const mastGeo = new Geo();
    mastGeo.merge(boxGeo(0.050, 0.008, 0.100, 0.10, 0.056, 0));
    mastGeo.merge(boxGeo(0.020, 0.016, 0.030, 0.10, 0.068, 0));
    mastGeo.merge(latheGeo([[0.0, 0.010], [0.008, 0.006], [0.010, -0.002], [0.006, -0.007], [0.0, -0.008]], 20), M4.T(0.10, 0.076, 0));
    addPart({
      id: 'mast', name: 'Dorsal sensor mast', group: 'avionics',
      desc: 'GNSS + air-data mast; pressure ports sample along the wing cassette.',
      dims: 'Ø20 × 26 mm', anchor: [0, 0, 0], ex: [0, 0.10, 0], win: [0.46, 0.60]
    }, mastGeo, { color: C.graphite });

    const gimbalGeo = new Geo();
    gimbalGeo.merge(latheGeo([[0.0, -0.020], [0.016, -0.016], [0.021, -0.002], [0.021, 0.010], [0.014, 0.016], [0.0, 0.018]], 24));
    gimbalGeo.merge(cylGeo(0.010, 0.010, 0.006, 18, false, true), mul(M4.T(0.024, 0.0, 0), M4.Rz(Math.PI / 2)));
    addPart({
      id: 'gimbal', name: 'Nose SAR / EO gimbal', group: 'avionics',
      desc: 'Concept two-axis sensor gimbal behind the nose glass — placeholder for the search camera; sensor not yet selected.',
      dims: 'Ø42 × 38 mm', anchor: [0.192, 0.005, 0], ex: [0.12, 0, 0], win: [0.50, 0.64]
    }, gimbalGeo, { color: C.dark });

    /* ================= SLIDING PODS + BOOMS + PROPS ================= */
    const corner = {
      FL: { x: D.podXf, side: -1, shoulder: [0.125, 0.018, -D.shoulderZ] },
      FR: { x: D.podXf, side: 1, shoulder: [0.125, 0.018, D.shoulderZ] },
      RL: { x: D.podXr, side: -1, shoulder: [-0.115, 0.018, -D.shoulderZ] },
      RR: { x: D.podXr, side: 1, shoulder: [-0.115, 0.018, D.shoulderZ] }
    };
    function podPos(k, out) {
      const cor = corner[k], s = smooth01(state.deploy);
      out[0] = cor.x;
      out[1] = D.podY;
      out[2] = cor.side * lerp(D.podZdeployed, D.podZstowed, s);
      return out;
    }
    function boomGeo(cor, pod) {
      const g = new Geo();
      const a = cor.shoulder, b = [pod[0], pod[1] - 0.024, pod[2]];
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.014, (a[2] + b[2]) / 2];
      g.merge(tubeGeo([a, mid, b], 0.0045, 8));
      g.merge(cylGeo(0.010, 0.010, 0.012, 14, true, true), M4.T(a[0], a[1], a[2]));
      return g;
    }
    [['FL'], ['FR'], ['RL'], ['RR']].forEach(([k]) => {
      const cor = corner[k];
      addPart({
        id: 'boom' + k, name: 'Slide boom · ' + k, group: 'propulsion',
        desc: 'Lateral slide rail from the hull shoulder; carries the pod between the 122 mm stowed and 195.5 mm deployed envelopes.',
        dims: 'stroke 147 mm', anchor: cor.shoulder,
        ex: [cor.side * 0.03, 0.10, cor.side * 0.06], win: [0.30, 0.46]
      }, boomGeo(cor, [cor.x, D.podY, cor.side * D.podZdeployed]), { color: C.graphite, rebuild: 'boom' });
    });

    function podGeo() {
      const g = new Geo();
      g.merge(latheGeo([[0.0, -0.026], [0.019, -0.024], [0.026, -0.012], [0.026, 0.012], [0.021, 0.020], [0.013, 0.024], [0.0, 0.026]], 22));
      for (let i = 0; i < 4; i++) {
        g.merge(cylGeo(0.0265, 0.0265, 0.0035, 22, false, false), M4.T(0, -0.016 + i * 0.009, 0));
      }
      g.merge(cylGeo(0.009, 0.009, 0.014, 12, true, true), M4.T(0, -0.032, 0));
      return g;
    }
    [['FL'], ['FR'], ['RL'], ['RR']].forEach(([k]) => {
      const cor = corner[k];
      addPart({
        id: 'pod' + k, name: 'Motor pod · ' + k, group: 'propulsion',
        desc: 'Ø56 orange outrunner pod with a thrust-vector servo at the boom head.',
        dims: 'Ø56 × 52 mm', anchor: [cor.x, D.podY, cor.side * D.podZdeployed],
        ex: [cor.side * 0.05, 0.20, cor.side * 0.10], win: [0.36, 0.54]
      }, podGeo(), { color: C.orange });
    });

    function propGeo(fold) {
      const g = new Geo();
      g.merge(latheGeo([[0.0, -0.008], [0.007, -0.006], [0.008, 0.002], [0.005, 0.005], [0.0, 0.006]], 16));
      const pitch = lerp(24, 86, fold) * Math.PI / 180;
      for (let b = 0; b < 3; b++) {
        const blade = new Geo();
        const segs = 6, len = D.propR - 0.008;
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs, t1 = (i + 1) / segs;
          const r0 = 0.008 + t0 * len, r1 = 0.008 + t1 * len;
          const c0 = 0.012 * (1 - t0 * 0.55), c1 = 0.012 * (1 - t1 * 0.55);
          const twist = t0 * 0.35;
          const q = function (r, c, tw) {
            const cp = Math.cos(pitch + tw), sp = Math.sin(pitch + tw);
            return [[r, (c / 2) * cp, (c / 2) * sp], [r, -(c / 2) * cp, -(c / 2) * sp]];
          };
          const a0 = q(r0, c0, twist), a1 = q(r1, c1, twist);
          blade.quad(a0[0], a1[0], a1[1], a0[1]);
        }
        const az = lerp(b / 3 * Math.PI * 2, Math.PI, fold);
        g.merge(blade, M4.Ry(az));
      }
      return g;
    }
    const propParts = {}, discParts = {};
    [['FL'], ['FR'], ['RL'], ['RR']].forEach(([k]) => {
      const cor = corner[k];
      propParts['prop' + k] = addPart({
        id: 'prop' + k, name: 'Prop assembly · ' + k, group: 'propulsion',
        desc: 'Folding 3-blade prop; blades feather flat inside the 447 mm rotor envelope.',
        dims: 'Ø104 mm · 3 blades', anchor: [cor.x, D.propY, cor.side * D.podZdeployed],
        ex: [cor.side * 0.05, 0.30, cor.side * 0.14], win: [0.42, 0.60]
      }, propGeo(0), { color: C.blueDeep, twoSided: true, rebuild: 'prop' });
      discParts['disc' + k] = addPart({
        id: 'disc' + k, name: 'Prop disc · ' + k, group: 'propulsion',
        desc: 'Rotor wash disc — appears only while the motor spins.',
        dims: 'Ø104 mm', anchor: [cor.x, D.propY, cor.side * D.podZdeployed],
        ex: [cor.side * 0.05, 0.30, cor.side * 0.14], win: [0.42, 0.60]
      }, latheGeo([[0.018, 0], [D.propR, 0]], 40), { color: C.disc, opacity: 0.13, twoSided: true, noPick: true });
    });

    /* ================= PAYLOAD ================= */
    addPart({
      id: 'supplyTray', name: 'Supply bay tray', group: 'payload',
      desc: 'Open-top 66 × 96 × 39 bay under the belly; the split doors close flush over it.',
      dims: '66 × 96 × 39 mm', anchor: [0.050, -0.026, 0], ex: [0, -0.05, 0], win: [0.62, 0.74]
    }, (function () {
      const g = new Geo();
      g.merge(boxGeo(0.066, 0.004, 0.096, 0, -0.018, 0));
      g.merge(boxGeo(0.066, 0.036, 0.005, 0, 0, 0.046));
      g.merge(boxGeo(0.066, 0.036, 0.005, 0, 0, -0.046));
      g.merge(boxGeo(0.005, 0.036, 0.096, 0.030, 0, 0));
      g.merge(boxGeo(0.005, 0.036, 0.096, -0.030, 0, 0));
      return g;
    })(), { color: C.amber, interior: true });

    const doorGeo = new Geo();
    doorGeo.merge(boxGeo(0.080, 0.005, 0.048, 0, 0, 0));
    doorGeo.merge(boxGeo(0.086, 0.003, 0.006, 0, -0.002, 0.021));
    addPart({
      id: 'doorR', name: 'Payload door · starboard', group: 'payload',
      desc: 'Split belly door hinged at the outer edge; drops open for the supply release.',
      dims: '80 × 48 mm', anchor: [0.050, -0.052, 0.048], ex: [0, -0.08, 0.10], win: [0.64, 0.78]
    }, doorGeo, { color: C.hullSide, rebuild: 'doorR' });
    addPart({
      id: 'doorL', name: 'Payload door · port', group: 'payload',
      desc: 'Split belly door hinged at the outer edge; drops open for the supply release.',
      dims: '80 × 48 mm', anchor: [0.050, -0.052, -0.048], ex: [0, -0.08, -0.10], win: [0.64, 0.78]
    }, doorGeo, { color: C.hullSide, rebuild: 'doorL' });

    const crateGeo = new Geo();
    crateGeo.merge(boxGeo(0.058, 0.036, 0.088, 0, 0, 0));
    crateGeo.merge(boxGeo(0.020, 0.008, 0.090, -0.016, 0.016, 0));
    crateGeo.merge(boxGeo(0.020, 0.008, 0.090, 0.016, 0.016, 0));
    addPart({
      id: 'crate', name: 'Relief cargo pack', group: 'payload',
      desc: 'Illustrative emergency-ration pack sized to the 66 × 96 × 39 concept bay — contents not yet specified.',
      dims: '58 × 88 × 36 mm', anchor: [0.050, -0.026, 0], ex: [0, -0.20, 0], win: [0.68, 0.84]
    }, crateGeo, { color: C.amber, interior: true });

    const batteryGeo = new Geo();
    batteryGeo.merge(boxGeo(0.105, 0.025, 0.034, 0, 0, 0));
    batteryGeo.merge(boxGeo(0.012, 0.008, 0.010, 0.052, 0.012, 0));
    addPart({
      id: 'battery', name: 'LiPo battery pack', group: 'payload',
      desc: 'Belly-mounted 105 × 34 × 25 pack behind its own hatch.',
      dims: '105 × 34 × 25 mm', anchor: [-0.060, -0.030, 0], ex: [0, -0.14, 0], win: [0.58, 0.72]
    }, batteryGeo, { color: C.violet, interior: true });

    /* ================= AVIONICS ================= */
    addPart({
      id: 'hatch', name: 'Avionics hatch', group: 'avionics',
      desc: 'Top access panel between the cassette rails, over the flight computer.',
      dims: '84 × 74 mm', anchor: [0, 0, 0], ex: [0, 0.18, 0], win: [0.50, 0.64]
    }, boxGeo(0.084, 0.005, 0.070, -0.02, 0.050, 0), { color: C.hullTop });

    addPart({
      id: 'avTray', name: 'Avionics tray', group: 'avionics',
      desc: 'Open-top 68 × 76 × 43 tray holding the autonomy stack.',
      dims: '68 × 76 × 43 mm', anchor: [-0.06, 0.010, 0], ex: [0, 0.08, 0], win: [0.48, 0.62]
    }, (function () {
      const g = new Geo();
      g.merge(boxGeo(0.068, 0.004, 0.076, 0, -0.018, 0));
      g.merge(boxGeo(0.068, 0.034, 0.004, 0, 0, 0.036));
      g.merge(boxGeo(0.068, 0.034, 0.004, 0, 0, -0.036));
      g.merge(boxGeo(0.004, 0.034, 0.076, 0.032, 0, 0));
      g.merge(boxGeo(0.004, 0.034, 0.076, -0.032, 0, 0));
      return g;
    })(), { color: C.graphite, interior: true });

    const pcbGeo = new Geo();
    pcbGeo.merge(boxGeo(0.062, 0.004, 0.070, 0, 0, 0));
    pcbGeo.merge(boxGeo(0.016, 0.006, 0.016, -0.018, 0.005, -0.020));
    pcbGeo.merge(boxGeo(0.012, 0.005, 0.030, 0.014, 0.0045, 0.012));
    pcbGeo.merge(boxGeo(0.008, 0.005, 0.008, 0.024, 0.0045, -0.026));
    addPart({
      id: 'pcb', name: 'Flight computer', group: 'avionics',
      desc: 'Planned dynamic-PID + redundant-sensing stack — the research focus drawn from concept 06. Not yet built.',
      dims: '62 × 70 mm board', anchor: [-0.06, 0.024, 0], ex: [0, 0.13, 0], win: [0.52, 0.66]
    }, pcbGeo, { color: C.board, interior: true });

    function fractalPlate() {
      const g = new Geo();
      g.merge(boxGeo(0.052, 0.004, 0.040, 0, 0, 0));
      const yTop = 0.0025;
      function branch(x0, z0, x1, z1, r, depth) {
        g.merge(tubeGeo([[x0, yTop, z0], [x1, yTop, z1]], r, 6));
        if (depth <= 0) return;
        const dx = (x1 - x0) * 0.55, dz = (z1 - z0) * 0.55;
        const sp = 0.008 * Math.pow(0.6, 2 - depth);
        branch(x1, z1, x1 + dx + sp, z1 + dz, r * 0.72, depth - 1);
        branch(x1, z1, x1 + dx - sp, z1 - dz, r * 0.72, depth - 1);
      }
      branch(-0.020, 0, 0.002, 0, 0.0034, 2);
      return g;
    }
    addPart({
      id: 'cooling', name: 'Fractal cooling plate', group: 'avionics',
      desc: 'Candidate constructal 1→2→4 channel plate under the FC — one option for cooling, which the engineering log lists as unresolved.',
      dims: '52 × 40 mm plate', anchor: [-0.06, 0.008, 0], ex: [0, 0.05, 0], win: [0.56, 0.70]
    }, fractalPlate(), { color: C.blueAnod, interior: true });

    addPart({
      id: 'esc', name: '4-in-1 ESC', group: 'avionics',
      desc: 'Single stack drives all four pods; 34 × 28 × 8 mm illustrative envelope.',
      dims: '34 × 28 × 8 mm', anchor: [0.030, 0.014, 0], ex: [-0.08, 0.10, 0], win: [0.60, 0.74]
    }, (function () {
      const g = new Geo();
      g.merge(boxGeo(0.034, 0.008, 0.028, 0, 0, 0));
      g.merge(boxGeo(0.032, 0.002, 0.026, 0, 0.005, 0));
      return g;
    })(), { color: C.white, interior: true });

    /* ================= TRIPOD STILTS (×4, blue) ================= */
    function stiltGeo(splay) {
      const g = new Geo();
      g.merge(tubeGeo([[0, 0.010, 0], [splay[0] * 0.5, -D.stiltH * 0.55, splay[2] * 0.5], [splay[0], -D.stiltH, splay[2]]], 0.0045, 8));
      g.merge(latheGeo([[0.0, -0.004], [0.018, -0.004], [0.019, 0.0], [0.012, 0.004], [0.0, 0.004]], 18), M4.T(splay[0], -D.stiltH - 0.002, splay[2]));
      g.merge(cylGeo(0.009, 0.009, 0.008, 12, true, true), M4.T(0, 0.008, 0));
      return g;
    }
    [
      ['stiltFL', 'Stilt · front port', [0.135, -0.041, -0.048], [0.016, 0, -0.026]],
      ['stiltFR', 'Stilt · front starboard', [0.135, -0.041, 0.048], [0.016, 0, 0.026]],
      ['stiltRL', 'Stilt · rear port', [-0.140, -0.041, -0.048], [-0.014, 0, -0.026]],
      ['stiltRR', 'Stilt · rear starboard', [-0.140, -0.041, 0.048], [-0.014, 0, 0.026]]
    ].forEach(([id, name, base, splay]) => {
      addPart({
        id, name, group: 'airframe',
        desc: 'Splayed blue stilt with a wide foot pad — tripod-style stance on rubble, no wheels to snag.',
        dims: '108 mm · pad Ø38', anchor: base, ex: [splay[0] * 2.5, -0.04, splay[2] * 2.5], win: [0.16, 0.32]
      }, stiltGeo(splay), { color: C.blueStilt });
    });

    /* ================= state ================= */
    const state = {
      explode: 0, sweep: 0, deploy: 0, camber: D.nacaBase,
      doors: 0, spin: 0, spinAngle: 0, xray: false, lastFold: 0
    };
    let wingsDirty = true, foldDirty = true, slideDirty = true;
    const dirty = new Set();

    function rebuildWings(camber) {
      const g = wingPanelGeo(camber);
      wingR.geo = g; wingL.geo = g;
      dirty.add(wingR); dirty.add(wingL);
    }

    function wingBase(side) {
      const s = smooth01(state.sweep);
      const ang = D.sweepMax * s;
      const rootZ = lerp(D.rootZ, D.rootZTuck, s);
      const base = mul(M4.T(D.pivotX, D.wingY, rootZ), M4.Ry(-ang));
      return side < 0 ? mul(M4.S(1, 1, -1), base) : base;
    }

    function vtailBase(side) {
      const b = mul(M4.T(D.vtailX, D.vtailBaseY, D.vtailBaseZ), M4.Rx(-D.vtailCant));
      return side < 0 ? mul(M4.S(1, 1, -1), b) : b;
    }

    function apply() {
      const t = state.explode;
      for (const p of parts) {
        const local = smooth01((t - p.win[0]) / Math.max(p.win[1] - p.win[0], 0.001));
        p.localT = local;
        if (p.rebuild) continue;
        p.model = M4.T(p.anchor[0] + p.ex[0] * local, p.anchor[1] + p.ex[1] * local, p.anchor[2] + p.ex[2] * local);
        p.visible = !p.interior || local > 0.04 || state.xray;
      }
      /* wings + tip caps */
      {
        const lR = wingR.localT, lL = wingL.localT;
        const baseR = wingBase(1), baseL = wingBase(-1);
        wingR.model = mul(M4.T(wingR.ex[0] * lR, wingR.ex[1] * lR, wingR.ex[2] * lR), baseR);
        wingL.model = mul(M4.T(wingL.ex[0] * lL, wingL.ex[1] * lL, wingL.ex[2] * lL), baseL);
        wingR.visible = true; wingL.visible = true;
        const lT = tipR.localT;
        tipR.model = mul(M4.T(tipR.ex[0] * lT, tipR.ex[1] * lT, tipR.ex[2] * lT), mul(baseR, M4.T(0, 0, D.wingHalf - 0.005)));
        tipL.model = mul(M4.S(1, 1, -1), mul(M4.T(tipR.ex[0] * lT, tipR.ex[1] * lT, -tipR.ex[2] * lT), mul(baseR, M4.T(0, 0, D.wingHalf - 0.005))));
        tipR.visible = true; tipL.visible = true;
      }
      /* V-tails (canted panels + tips) */
      {
        const lV = meta.vtailR.localT, lP = meta.vtipR.localT;
        const baseV = vtailBase(1);
        meta.vtailR.model = mul(M4.T(meta.vtailR.ex[0] * lV, meta.vtailR.ex[1] * lV, meta.vtailR.ex[2] * lV), baseV);
        meta.vtailL.model = mul(M4.T(meta.vtailL.ex[0] * lV, meta.vtailL.ex[1] * lV, -meta.vtailL.ex[2] * lV), vtailBase(-1));
        meta.vtipR.model = mul(M4.T(meta.vtipR.ex[0] * lP, meta.vtipR.ex[1] * lP, meta.vtipR.ex[2] * lP), mul(baseV, M4.T(0, 0, D.vtailLen - 0.006)));
        meta.vtipL.model = mul(M4.S(1, 1, -1), mul(M4.T(meta.vtipR.ex[0] * lP, meta.vtipR.ex[1] * lP, -meta.vtipR.ex[2] * lP), mul(baseV, M4.T(0, 0, D.vtailLen - 0.006))));
        meta.vtailR.visible = true; meta.vtailL.visible = true;
        meta.vtipR.visible = true; meta.vtipL.visible = true;
      }
      /* booms, pods, props, discs */
      const np = [0, 0, 0];
      [['FL'], ['FR'], ['RL'], ['RR']].forEach(([k]) => {
        const cor = corner[k];
        const boom = meta['boom' + k], pod = meta['pod' + k];
        const prop = propParts['prop' + k], disc = discParts['disc' + k];
        podPos(k, np);
        const lb = boom.localT, lp = pod.localT, lpr = prop.localT;
        boom.model = M4.T(boom.ex[0] * lb, boom.ex[1] * lb, boom.ex[2] * lb);
        pod.model = M4.T(pod.ex[0] * lp + np[0], pod.ex[1] * lp + np[1], pod.ex[2] * lp + np[2]);
        const px = prop.ex[0] * lpr + np[0], py = prop.ex[1] * lpr + D.propY - D.podY + np[1], pz = prop.ex[2] * lpr + np[2];
        prop.model = mul(M4.T(px, py, pz), M4.Ry(state.spinAngle));
        disc.model = M4.T(px, py, pz);
        disc.visible = Math.abs(state.spin) > 8 && prop.visible;
        boom.visible = true; pod.visible = true; prop.visible = true;
      });
      /* doors */
      {
        const openA = 75 * Math.PI / 180 * state.doors;
        const dr = meta.doorR, dl = meta.doorL;
        dr.model = mul(M4.T(dr.ex[0] * dr.localT, dr.ex[1] * dr.localT, dr.ex[2] * dr.localT),
          mul(M4.T(0.050, -0.052, 0.048), mul(M4.Rx(openA), M4.T(0, 0, -0.024))));
        dl.model = mul(M4.T(dl.ex[0] * dl.localT, dl.ex[1] * dl.localT, dl.ex[2] * dl.localT),
          mul(M4.T(0.050, -0.052, -0.048), mul(M4.Rx(-openA), M4.T(0, 0, 0.024))));
        dr.visible = true; dl.visible = true;
      }
      /* prop feather follows whichever stow motion is active */
      const fold = Math.max(state.sweep, state.deploy);
      if (fold !== state.lastFold) { state.lastFold = fold; foldDirty = true; }
    }

    const api = {
      parts, meta, state, D, dirty,
      setExplode(t) { state.explode = clamp(t, 0, 1); apply(); },
      setSweep(s) { state.sweep = clamp(s, 0, 1); apply(); },
      setDeploy(s) { state.deploy = clamp(s, 0, 1); slideDirty = true; apply(); },
      setStow(s) { api.setSweep(s); api.setDeploy(s); },
      setDoors(d) { state.doors = clamp(d, 0, 1); apply(); },
      setCamber(m) { state.camber = clamp(m, -0.04, 0.06); wingsDirty = true; },
      setXray(x) { state.xray = !!x; apply(); },
      setSpin(w) { state.spin = w; },
      update(dt) {
        state.spinAngle += state.spin * dt;
        if (wingsDirty) { rebuildWings(state.camber); wingsDirty = false; }
        if (foldDirty) {
          const f = Math.max(state.sweep, state.deploy);
          for (const id in propParts) { propParts[id].geo = propGeo(f); dirty.add(propParts[id]); }
          foldDirty = false;
        }
        if (slideDirty) {
          const np = [0, 0, 0];
          [['FL'], ['FR'], ['RL'], ['RR']].forEach(([k]) => {
            podPos(k, np);
            const boom = meta['boom' + k];
            boom.geo = boomGeo(corner[k], np);
            dirty.add(boom);
          });
          slideDirty = false;
        }
        apply();
      },
      ensureMeshes(renderer) {
        for (const p of parts) {
          if (p.geo && !p.mesh) p.mesh = renderer.mesh(p.geo);
        }
      },
      refreshMeshes(renderer) {
        for (const p of dirty) {
          if (p.mesh) renderer.disposeMesh(p.mesh);
          p.mesh = p.geo ? renderer.mesh(p.geo) : null;
        }
        dirty.clear();
      },
      info(id) {
        const p = meta[id];
        return p ? { name: p.name, group: p.group, desc: p.desc, dims: p.dims } : null;
      }
    };
    apply();
    return api;
  }

  /* aero readouts for the camber control — bends both directions */
  function aero(camber) {
    return {
      cl0: 2 * Math.PI * camber,
      clMax: 1.15 + camber * 6.5,
      stallDeg: 14 + camber * 55,
      trim: camber * 100
    };
  }

  global.SteadyDrone = { buildDrone, aero, colors: C, dims: D };
})(typeof window !== 'undefined' ? window : globalThis);
