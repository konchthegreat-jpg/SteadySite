# Agent notes

- Source lives in `src/`; `python3 build.py --check` builds it into `public/` (the deployed folder) and verifies every link, image and anchor. Never edit `public/` by hand.
- Pages are `src/pages/*.html` with front matter; shared chrome is `src/partials/`. Static files (CSS, JS, images, PDFs) are in `src/static/`.
- `src/static/assets/js/data.js` is the single source of truth for grants, budget, timeline and sources. Never invent grants, amounts or dates; status is computed from dates.
- Accuracy rules: label renders as conceptual and the simulation as not test data; ISAS cap "$200 stated in description; confirm discrepancy with ISAS"; no AI-drafted application answers; no apply buttons on closed/unconfirmed grants; "Last reviewed" date in `data.js` + `proposals.html` is updated on every funding re-check; verify before applying.
- `site.js` loads first on every page (the builder adds it). Fonts: DM Serif Display + DM Sans.
- The engineering log page (`src/pages/log.html`) was generated once from the two PDFs in `src/static/docs/`; edit it directly now.

## 3D model (V10, current)

- The V10 display model is a single GLB with 34 root nodes (one per printed part, mm, x = length, y = span, z = up). `python3 tools/convert_glb.py src/static/assets/models/steady_v10.glb src/static/assets/models` regenerates the 34 per-part `.smb` files + `v10_parts.json`; commit them together.
- `models.js` (`SteadyModels.load`) fetches `.smb` files, maps axes (x = length, y = up, z = span right, mm → m), and chunks any mesh over ~62k verts (WebGL2 Uint16 limit is 65,535 per mesh).
- `v10.js` (`SteadyV10`) assembles the 34 parts in CAD positions, colors by group (nose/bay/tail/wing/morph/vtol/payload), and animates the systems:
  - morphing trailing edge: six strips hinged at x ≈ 0.213 m morph together up to 22° (`MORPH_MAX`); `setTilt(0..1)` adds asymmetric control deflection (right strips up / left down) for roll;
  - vectoring pods: `setProps(0..1)` + `setTilt(0..1)` rotate the four corner props in place about their disc centers, 0–83° (`TILT_MAX`), from hover lift to cruise thrust; `setSpin` + `update(dt)` spin the props and the tail pusher (`Rear_Pusher_Prop`, disc normal along x);
  - payload: `setDoors(0..1)` drops the belly door on its hinge and spins the quarter-turn latch button.
- Model loading is async everywhere: `SteadyV10.load().then(drone => ...)`. Never build synchronously.
- Geometry is centered at build time (`drone.center` / `drone.size` measured through raw world models, not the render model); `drone.groundY()` gives the ground offset and skips interior parts.
- The flight sim's WASD is camera-relative; Q/E yaw, R/Space up, F down, G toggles pods between hover and cruise, X payload drop. The Wing tab has the trailing-edge morph slider; cruise engages with airspeed and morph, and the pusher adds thrust in cruise.
- The film home page (`index.html`) loads `steady_v10.glb` directly through three.js (`film.js`), with progress anchors computed from the live `.panel` count — adding a sheet needs no JS edit.

## V3 model (retired)

- `src/static/assets/stl/` (19 STLs) + `drone.js` (NACA-2412 wings, 93° sweep-stow, rack-and-pinion drive, fold-away tilt arms) are kept for rollback only; no page loads them. Recompile with `python3 tools/convert_stl.py src/static/assets/stl src/static/assets/models` if ever touched.
