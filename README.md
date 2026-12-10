# STEADY · student research portal

Website for STEADY, a student-led morphing-wing VTOL UAV research concept at Metea Valley High School (faculty sponsor: Ms. Mezo). Seven pages, no framework, no runtime dependencies. A custom WebGL2 engine renders the 3D model.

| Page | File | What it shows |
|---|---|---|
| Home | `index.html` | V10 scroll film: a scroll-locked three.js walk through the display-grade V10 general arrangement (own GLB model + `film.css`/`film.js`/`film-boot.js`; site nav hidden, HUD link row instead) |
| Research | `research.html` | The one testable question, hypothesis, fixed-PID baseline, variables, staged method with safety gates, limitations, ISEF readiness (66 to 82) |
| Engineering log | `log.html` | First-round ISEF brainstorm (5 concepts), all 7 scored concepts with schematics and assessments, the VTOL architecture, all 9 whiteboards |
| Anatomy | `anatomy.html` | Exploded 3D CAD model built from the 19 printed STL parts, colored by module: morphing wings (camber + 93° sweep drive), fold-away tilt rotors, payload doors, trays, axles |
| Flight lab | `flight.html` | In-browser simulation of the CAD model: camera-relative WASD, tilt-rotor VTOL, wing deploy/stow, a Wing-morphing tab with live camber control, payload drop (not test data) |
| Proposals | `proposals.html` | Grants with live open / upcoming / closed status, editable $650 budget, timeline, sponsor checklist, official sources |
| 404 | `404.html` | Not-found page (GitHub Pages serves it automatically) |

## Folder layout

```
build.py              builder + link checker + local server (Python 3.8+, standard library only)
tools/convert_stl.py  compiles the binary STLs into welded .smb meshes (run after changing any STL)
src/
  partials/           head.html, nav.html, footer.html (shared chrome, edit once)
  pages/              one file per page: front matter + page body
  static/
    assets/stl/       19 source CAD parts (binary STL, mm, x = nose-to-tail)
    assets/models/    welded .smb meshes generated from the STLs (committed)
    assets/img/cad/   the 6 CAD reference drawings
    assets/js/        engine.js (WebGL2), models.js (STL loader), drone.js (assembly), page scripts
    img/log, docs/    log images and the source PDFs
public/               BUILT SITE. This is what gets deployed. Do not edit by hand.
```

### 3D model pipeline

The 19 STL parts are converted once with `python3 tools/convert_stl.py src/static/assets/stl src/static/assets/models` (welded, axes mapped so x = length, y = up, z = span right, scaled mm → m). `models.js` fetches the `.smb` files and chunks any mesh above the 65,535-vertex WebGL limit; `drone.js` assembles the parts in their CAD positions, colors them by module, and adds the procedural systems: the morphing wing (600 mm span, true NACA-2412 section with the camber morph limited to a ±0.8%-of-chord band around the 2412's 2% design point, 93° sweep about the vertical pivot axles in M3) and four fold-away tilt arms with compact 72 mm two-blade rotors that act as the VTOL — arms stow flat to the deck without overlapping the wing grooves, pods tilt 0–83° between hover and forward cruise.

Edit files in `src/`, never in `public/`. The build overwrites `public/`.

## Build and preview

```
python3 build.py              # build src/ into public/
python3 build.py --check      # build, then fail if any link, image, script or #anchor is broken
python3 build.py --serve      # build, then open http://localhost:8000
python3 build.py --standalone # also write dist-standalone/: single-file pages with CSS and JS inlined
```

Open the pages through `--serve` (or any static server), not by double-clicking the HTML, so the scripts and images load the same way they will online.

## Deploy

**GitHub Pages (configured in this repo).** `.github/workflows/deploy.yml` builds the site, runs the link check (`python3 build.py --check`), and publishes `public/` to GitHub Pages on every push to `main`. The live site is at `https://konchthegreat-jpg.github.io/SteadySite/`.

**Any other static host** (Cloudflare Pages, Vercel, a school server): upload the contents of `public/`. Build command `python3 build.py`, output directory `public`. The site uses relative paths, so it also works from a subfolder; only `404.html` assumes it is served from the domain root.

## Editing content

- **Grants, budget, timeline, sources:** `src/static/assets/js/data.js` is the single source of truth. Status (open, upcoming, closed) is computed from the dates in the visitor's browser. Never add a grant, amount or date that is not on an official page.
- **A page's text:** `src/pages/<page>.html`, below the front matter.
- **Nav or footer on every page:** `src/partials/nav.html` or `footer.html`.
- **3D model parts and descriptions:** `src/static/assets/js/drone.js` (colors, anchors, animations) and `models.js` (loading).

Front matter keys: `title`, `description`, `active` (nav item to highlight), `layout` (`page` or `app` for full-screen 3D pages), `scripts` (files in `assets/js`, loaded after `site.js`), `nav_right`, `body_class`, `extra_head`.

## Accuracy rules

- Label 3D renders as conceptual and the flight lab as a simulation, not test data.
- ISAS cap: "$200 stated in description; confirm discrepancy with ISAS".
- No AI-drafted application answers. No apply buttons on closed or unconfirmed grants.
- Keep "Last reviewed: December 3, 2026 · Verify before applying" current when facts are rechecked.

## Sources inside the site

- `docs/steady-concept-evaluation.pdf`: the 38-page engineering log (concepts 01 to 07, project, methodology, whiteboards).
- `docs/isef-research-brainstorming.pdf`: the 12-page first-round brainstorm (5 concepts and the final research commitment).
