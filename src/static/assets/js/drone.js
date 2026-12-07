/* STEADY drone \u2014 the real CAD assembly (welded STL meshes) + reconstructed
   morphing wing and quad tilt-rotor VTOL, part registry, explode / stow state.
   Axes: x from nose (x=0) aft, y up, z right (span). Units: metres.
   Airframe: five printed modules M1..M5 (400 mm body) + bolt-on V-tail.
   Wings pivot on 6 mm axles at x=202, y=\u00b123 and rotate about the vertical
   (z) axis through 93\u00b0, stowing chord-flat inside the hull grooves; a servo
   drives a 14.5 mm rack stroke through two 14T pinions for a mirror sweep.
   The wing section is a NACA-2412 (12% thick, max camber at 40% chord);
   morphing rebuilds the loft with the camber line eased in a narrow band
   around the 2412's nominal 2% of chord. Four fold-away arms carry tilt
   rotors: arms fold flat to the deck (front pair aft, rear pair forward
   over them), pods tilt 0\u201383\u00b0 from vertical lift to forward thrust;
   discs always clear the wing grooves.
   Deployed span 600 mm \u00b7 stowed length \u2248 480 mm \u00b7 root section NACA-2412, 40 mm chord.
   CAD meshes load in world assembly position; procedural parts (wings, arms,
   rotors, crate) are built around their own pivot and placed by matrices. */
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
  const CHORD = 0.040, CHORD_TIP = 0.032;
  /* NACA-2412: 4-digit series \u2014 t = 12% chord (max thickness at 30% chord),
     design camber m = 2% of chord with its peak at p = 40% chord. Morphing
     eases m in a narrow band around that design point. */
  const NACA_T = 0.12, NACA_P = 0.4;
  const CAMBER_MIN = 0.012, CAMBER_MAX = 0.028;   /* fraction of chord */

  /* one closed NACA 4-digit section ring, ordered TE -> upper -> LE -> lower
     -> TE, x in 0..1 (0 = leading edge), y in fractions of chord. Cosine
     spacing clusters points at the leading edge.
     Thickness: yt = 5t(0.2969\u221ax \u2212 0.1260x \u2212 0.3516x\u00b2 + 0.2843x\u00b3 \u2212 0.1036x\u2074),
     the \u22120.1036 coefficient closing the trailing edge. Camber line: two
     parabolic arcs joined at x = p, with the standard surface construction
     xu = x \u2212 yt\u00b7sin\u03b8, yu = yc + yt\u00b7cos\u03b8 (\u03b8 = arctan dyc/dx). */
  function nacaSection(m, t, p, n) {
    const pt = (j, upper) => {
      const x = (1 - Math.cos(Math.PI * j / n)) / 2;
      const x2 = x * x, x3 = x2 * x, x4 = x3 * x;
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.1260 * x - 0.3516 * x2 + 0.2843 * x3 - 0.1036 * x4);
      const yc = x < p
        ? m / (p * p) * (2 * p * x - x2)
        : m / ((1 - p) * (1 - p)) * ((1 - 2 * p) + 2 * p * x - x2);
      const dy = x < p
        ? 2 * m / (p * p) * (p - x)
        : 2 * m / ((1 - p) * (1 - p)) * (p - x);
      const th = Math.atan(dy);
      const off = yt * Math.sin(th);
      return [x + (upper ? -off : off), yc + (upper ? 1 : -1) * yt * Math.cos(th)];
    };
    const ring = [];
    for (let j = n; j >= 0; j--) ring.push(pt(j, true));   /* TE -> LE, upper */
    for (let j = 1; j <= n; j++) ring.push(pt(j, false));  /* LE -> TE, lower */
    return ring;   /* ring[0] == ring[2n] at the closed trailing edge */
  }

  /* reconstructed wing: NACA-2412 section lofted spanwise from the pivot.
     LE faces the nose (-x); camber (0..1) maps to m in the narrow
     [CAMBER_MIN, CAMBER_MAX] band around the 2412's 2% design camber. */
  function wingGeoLocal(camber) {
    const g = new Geo();
    const N = 16, SEGS = 10;
    const m = lerp(CAMBER_MIN, CAMBER_MAX, clamp(camber || 0, 0, 1));
    const rows = [];
    for (let s = 0; s <= SEGS; s++) {
      const t = s / SEGS;
      const r = lerp(ROOT_R, TIP_R, t);
      const hc = lerp(CHORD, CHORD_TIP, t) / 2;   /* half chord, LE at -hc */
      rows.push({
        r,
        pts: nacaSection(m, NACA_T, NACA_P, N).map(([u, y]) => [hc * (2 * u - 1), y * 2 * hc])
      });
    }
    for (let s = 0; s < SEGS; s++) {
      const A = rows[s], B = rows[s + 1];
      for (let j = 0; j < 2 * N; j++) {
        const j2 = (j + 1) % (2 * N);
        g.quad(
          [A.pts[j][0], A.pts[j][1], A.r], [A.pts[j2][0], A.pts[j2][1], A.r],
          [B.pts[j2][0], B.pts[j2][1], B.r], [B.pts[j][0], B.pts[j][1], B.r]
        );
      }
    }
    const T = rows[SEGS];
    for (let j = 1; j < 2 * N - 1; j++) {
      g.tri([T.pts[0][0], T.pts[0][1], T.r], [T.pts[j + 1][0], T.pts[j + 1][1], T.r], [T.pts[j][0], T.pts[j][1], T.r]);
    }
    return g;
  }

  /* ---------- quad VTOL: fold-away tilt arms + rotors ----------
     Local frame per arm: origin at the hull-deck hinge, boom along +z,
     rotor disc centred at (0, 0, POD_Z). Four corners: front pair hinges at
     x = 0.075 (M2 deck), rear pair at x = 0.305 (M4 deck, slightly raised so
     the folded booms pass over the front pair). Folding swings the boom flat
     along the deck (front pair aft, rear pair forward) \u2014 the stowed props
     never enter the wing grooves at mid-hull height. */
  const ARM_HINGE_Y_F = 0.040, ARM_HINGE_Y_R = 0.052;
  const ARM_HINGE_Z = 0.026, ARM_X_F = 0.075, ARM_X_R = 0.310;
  const POD_Z = 0.110, PROP_R = 0.036;   /* 72 mm prop disc */

  /* one tapered, twisted prop blade along ±x: chord shrinks toward the tip
     and the section twists about the long axis (more pitch at the root). */
  function bladeGeo(sign, r0, r1, c0, c1, th, tw0, tw1, y) {
    const g = new Geo();
    const station = (r, c, tw) => {
      const hz = c / 2, hy = th / 2;
      return [[-hz, -hy], [hz, -hy], [hz, hy], [-hz, hy]].map(([z, yy]) => [
        sign * r,
        y + yy * Math.cos(tw) - z * Math.sin(tw),
        yy * Math.sin(tw) + z * Math.cos(tw)
      ]);
    };
    const A = station(r0, c0, tw0), B = station(r1, c1, tw1);
    for (let i = 0; i < 4; i++) {
      const i2 = (i + 1) % 4;
      g.quad(A[i], A[i2], B[i2], B[i]);
    }
    g.quad(B[0], B[3], B[2], B[1]);   /* tip cap */
    g.quad(A[0], A[1], A[2], A[3]);   /* root cap */
    return g;
  }

  function armGeo(pylon) {
    const g = new Geo();
    g.merge(boxGeo(0.014, pylon, 0.020, 0, -pylon / 2, 0.016));   /* deck pylon */
    g.merge(boxGeo(0.019, 0.015, 0.022, 0, 0.002, 0.020));        /* hinge clevis */
    g.merge(boxGeo(0.013, 0.010, 0.100, 0, 0, 0.066));            /* boom */
    return g;
  }

  function rotorGeo() {
    const g = new Geo();
    g.merge(boxGeo(0.014, 0.012, 0.014, 0, 0, 0));         /* slim nacelle pod */
    g.merge(boxGeo(0.009, 0.006, 0.009, 0, 0.008, 0));     /* motor can */
    g.merge(boxGeo(0.007, 0.003, 0.007, 0, 0.0122, 0));    /* hub */
    g.merge(bladeGeo(1, 0.008, PROP_R, 0.0105, 0.005, 0.0020, 0.36, 0.10, 0.0135));
    g.merge(bladeGeo(-1, 0.008, PROP_R, 0.0105, 0.005, 0.0020, 0.36, 0.10, 0.0135));
    g.merge(boxGeo(0.0045, 0.004, 0.0045, 0, 0.017, 0));   /* spinner base */
    g.merge(boxGeo(0.0025, 0.0025, 0.0025, 0, 0.0202, 0)); /* spinner tip */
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
        manual: !!def.manual,       /* model computed explicitly in apply() */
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
      desc: 'Reconstructed wing panel \u2014 NACA-2412 section, 40 mm root chord (12% thick), 600 mm deployed span. Rotates 93\u00b0 about the vertical pivot axle and stows chord-flat inside the hull grooves.',
      dims: '254 mm panel \u00b7 NACA-2412 root',
      anchor: [PIVOT[0], PIVOT[1], PIVOT[2]],
      ex: [0.04, 0.07, 0.15], win: [0.14, 0.38]
    }, wingGeoLocal(0.5), { color: C.wing, twoSided: true });
    const wingL = addPart({
      id: 'WingL', name: 'Wing panel \u00b7 port', group: 'airframe',
      desc: 'Mirror wing panel; shares one sweep state and the single rack drive.',
      dims: '254 mm panel \u00b7 NACA-2412 root',
      anchor: [PIVOT[0], PIVOT[1], -PIVOT[2]],
      ex: [0.04, 0.07, -0.15], win: [0.14, 0.38]
    }, wingGeoLocal(0.5), { color: C.wing, twoSided: true });

    /* quad VTOL: four fold-away tilt arms carrying two-blade rotors.
       Arms fold flat to the deck (front pair swings aft, rear pair forward,
       rear deck slightly raised) so the stowed package never overlaps the
       wing grooves; pods tilt 0–83° from vertical lift to forward thrust. */
    const propCorners = [
      { id: 'FR', side: 1, front: true }, { id: 'FL', side: -1, front: true },
      { id: 'RR', side: 1, front: false }, { id: 'RL', side: -1, front: false }
    ];
    const propArms = [], propRotors = [];
    for (const c of propCorners) {
      const hy = c.front ? ARM_HINGE_Y_F : ARM_HINGE_Y_R;
      const hx = c.front ? ARM_X_F : ARM_X_R;
      const posName = (c.front ? 'front ' : 'rear ') + (c.side > 0 ? 'starboard' : 'port');
      const arm = addPart({
        id: 'Arm' + c.id, name: 'Tilt arm · ' + posName, group: 'vtol',
        desc: 'Folding UAV arm carrying one tilt rotor. Swings flat against the deck for stow, so the rotor discs clear the wing grooves.',
        dims: '110 mm boom · folds flat to the deck',
        anchor: [hx, hy, c.side * ARM_HINGE_Z],
        ex: [0, 0.10, c.side * 0.12], win: c.front ? [0.30, 0.52] : [0.34, 0.56],
        manual: true
      }, armGeo(hy - 0.037), { color: C.graphite });
      const rotor = addPart({
        id: 'Rotor' + c.id, name: 'Tilt rotor · ' + posName, group: 'vtol',
        desc: 'Two-blade rotor on a slim tilting pod — discs horizontal for VTOL hover, pitching forward to drive wing-borne cruise. Concept geometry.',
        dims: '72 mm disc · tilt 0–83°',
        anchor: [0, 0, 0], ex: [0, 0, 0], win: [0, 0],
        manual: true
      }, rotorGeo(), { color: C.graphite });
      rotor.corner = c; rotor.arm = arm;
      propArms.push(arm); propRotors.push(rotor);
    }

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
      apply();          /* models must exist before world bounds are measured */
      computeCenter();
    }

    /* world-space bounds of a part (its geometry pushed through its raw
       world model — NOT the render model, which also carries the centering
       translation and would feed back into the measured centre) */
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

    /* ---------- state ---------- */
    const state = { explode: 0, sweep: 0, doors: 0, xray: false, spin: 0, spinAngle: 0, props: 0, tilt: 0, camber: 0.5 };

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
        if (p.isSub || p.manual) continue;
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
        p.wmodel = m;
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
        w.wmodel = m;
        w.model = mul(centerM, m);
        w.visible = true;
      }
      /* quad VTOL: arms fold flat to the deck, rotors ride the arm tips and
         tilt about the boom axis between vertical lift and forward thrust. */
      const deploy = smooth01(state.props);
      const fold = (1 - deploy) * Math.PI / 2;
      const tiltA = state.tilt * deploy * 1.45;      /* 0 .. ~83 deg */
      for (const r of propRotors) {
        const arm = r.arm, c = r.corner, t = arm.localT;
        const foldSign = c.front ? c.side : -c.side;
        let am = M4.T(arm.ex[0] * t, arm.ex[1] * t, arm.ex[2] * t);
        am = mul(am, M4.T(arm.anchor[0], arm.anchor[1], arm.anchor[2]));
        am = mul(am, M4.Ry(foldSign * fold));
        am = mul(am, M4.S(1, 1, c.side));
        arm.model = mul(centerM, am);
        arm.wmodel = am;
        arm.visible = true;
        r.localT = t;
        let rm = mul(am, M4.T(0, 0, POD_Z));
        rm = mul(rm, M4.Rz(tiltA));
        rm = mul(rm, M4.Ry(state.spinAngle));
        r.model = mul(centerM, rm);
        r.wmodel = rm;
        r.visible = true;
      }
      /* chunked sub-meshes follow their parent part */
      for (const p of parts) {
        if (p.extraMeshes) for (const s of p.extraMeshes) {
          s.model = p.model; s.wmodel = p.wmodel; s.visible = p.visible;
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
      setCamber(c) {
        const v = clamp(c || 0, 0, 1);
        if (Math.abs(v - state.camber) < 0.002) { state.camber = v; return; }
        state.camber = v;
        const R = api._R;
        for (const w of [wingR, wingL]) {
          w.geo = wingGeoLocal(v);
          if (R && w.mesh) { R.disposeMesh(w.mesh); w.mesh = R.mesh(w.geo); }
        }
      },
      setProps(p) { state.props = clamp(p, 0, 1); apply(); },
      setTilt(t) { state.tilt = clamp(t, 0, 1); apply(); },
      setSpin(w) { state.spin = w; },
      setDeploy(p) { api.setProps(p); },
      update(dt) {
        if (dt && state.spin) state.spinAngle += state.spin * dt * 38;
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
        /* lowest assembled point (belly) relative to model centre.
           interior parts (the crate inside the bay) don't define the belly. */
        let minY = 1e9;
        for (const p of parts) {
          if (!p.geo || p.isSub || p.interior) continue;
          const b = partWorldBounds(p);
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

  global.SteadyDrone = {
    load, buildDrone, aero, colors: C,
    dims: { sweepMax: SWEEP_MAX, pivot: PIVOT, camberMin: CAMBER_MIN, camberMax: CAMBER_MAX, camberNominal: 0.5, propR: PROP_R, tiltMax: 1.45 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
