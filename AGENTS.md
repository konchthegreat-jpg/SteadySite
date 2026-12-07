# Agent notes

- Source lives in `src/`; `python3 build.py --check` builds it into `public/` (the deployed folder) and verifies every link, image and anchor. Never edit `public/` by hand.
- Pages are `src/pages/*.html` with front matter; shared chrome is `src/partials/`. Static files (CSS, JS, images, PDFs) are in `src/static/`.
- `src/static/assets/js/data.js` is the single source of truth for grants, budget, timeline and sources. Never invent grants, amounts or dates; status is computed from dates.
- Accuracy rules: label renders as conceptual and the simulation as not test data; ISAS cap "$200 stated in description; confirm discrepancy with ISAS"; no AI-drafted application answers; no apply buttons on closed/unconfirmed grants; "Last reviewed: December 3, 2026 · Verify before applying".
- `site.js` loads first on every page (the builder adds it). Fonts: DM Serif Display + DM Sans.
- The engineering log page (`src/pages/log.html`) was generated once from the two PDFs in `src/static/docs/`; edit it directly now.

## 3D model (CAD-based)

- 19 binary STLs in `src/static/assets/stl/`; compile edits with `python3 tools/convert_stl.py src/static/assets/stl src/static/assets/models` and commit the regenerated `.smb` files. Reference drawings in `src/static/assets/img/cad/`.
- `models.js` (`SteadyModels.load`) fetches `.smb` files, maps axes (x = length, y = up, z = span right, mm → m), and chunks any mesh over ~62k verts (WebGL2 Uint16 limit is 65,535 per mesh).
- `drone.js` assembles the parts in CAD world positions (`worldSpace: true` — anchors do not translate them), colors by module (M1 blue → M5 tan), and adds procedural systems:
  - the morphing wing: 600 mm span, root at the M3 pivot axles (x = 202 mm, y = ±23 mm, vertical), sweeping 93° (`SWEEP_MAX`) about the z-axis so the tips stow alongside the tail; the section is a true NACA-2412 (12% thick, cosine-spaced, closed trailing edge) and `setCamber(0..1)` rebuilds the loft with the camber line eased in a narrow band around the 2412's 2% design camber (`CAMBER_MIN`/`CAMBER_MAX` = 1.2–2.8% of chord; mesh swap, cheap — geometry is ~2k verts);
  - four fold-away tilt arms with two-blade rotors: `setProps(0..1)` folds the arms flat to the deck (front pair swings aft, rear pair forward on a slightly raised deck — never overlapping the wing grooves), `setTilt(0..1)` pitches the pods 0–83° from vertical lift to forward thrust, `setSpin` + `update(dt)` spins the blades.
- Model loading is async everywhere: `SteadyDrone.load().then(drone => ...)`. Never call the drone constructor synchronously. Sub-meshes follow their parent part's model each frame.
- Drone geometry is centered at build time (`drone.center` / `drone.size`, measured through each part's raw world model — not the render model, which also carries the centering translation); `drone.groundY()` gives the ground offset used by the flight sim and skips interior parts.
- The flight sim's WASD is camera-relative (forward = camera view direction projected on the ground plane); Q/E yaw, R/Space up, F down, G wing sweep, X payload drop. The Wing-morphing tab has the camber slider; rotors auto-deploy airborne and tilt with airspeed.
