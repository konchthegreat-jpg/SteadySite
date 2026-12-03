# STEADY · student research portal

Website for STEADY, a student-led morphing-wing VTOL UAV research concept at Metea Valley High School (faculty sponsor: Ms. Mezo). Seven pages, no framework, no runtime dependencies. A custom WebGL2 engine renders the 3D model.

| Page | File | What it shows |
|---|---|---|
| Home | `index.html` | Live 3D hero, purpose, origins, honest project status, next funding dates |
| Research | `research.html` | The one testable question, hypothesis, fixed-PID baseline, variables, staged method with safety gates, limitations, ISEF readiness (66 to 82) |
| Engineering log | `log.html` | First-round ISEF brainstorm (5 concepts), all 7 scored concepts with schematics and assessments, the VTOL architecture, all 9 whiteboards |
| Anatomy | `anatomy.html` | 35-part exploded 3D concept model: stow sequence, payload doors, avionics bay, morphing NACA-2412 wing with live camber |
| Flight lab | `flight.html` | In-browser simulation: takeoff, hover, manual, patrol, payload drop, landing, synthesized motor sound (not test data) |
| Proposals | `proposals.html` | Grants with live open / upcoming / closed status, editable $650 budget, timeline, sponsor checklist, official sources |
| 404 | `404.html` | Not-found page (GitHub Pages serves it automatically) |

## Folder layout

```
build.py              builder + link checker + local server (Python 3.8+, standard library only)
src/
  partials/           head.html, nav.html, footer.html (shared chrome, edit once)
  pages/              one file per page: front matter + page body
  static/             copied as-is: assets/css, assets/js, img/log, docs (PDFs)
public/               BUILT SITE. This is what gets deployed. Do not edit by hand.
```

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
- **3D model parts and descriptions:** `src/static/assets/js/drone.js`.

Front matter keys: `title`, `description`, `active` (nav item to highlight), `layout` (`page` or `app` for full-screen 3D pages), `scripts` (files in `assets/js`, loaded after `site.js`), `nav_right`, `body_class`, `extra_head`.

## Accuracy rules

- Label 3D renders as conceptual and the flight lab as a simulation, not test data.
- ISAS cap: "$200 stated in description; confirm discrepancy with ISAS".
- No AI-drafted application answers. No apply buttons on closed or unconfirmed grants.
- Keep "Last reviewed: December 3, 2026 · Verify before applying" current when facts are rechecked.

## Sources inside the site

- `docs/steady-concept-evaluation.pdf`: the 38-page engineering log (concepts 01 to 07, project, methodology, whiteboards).
- `docs/isef-research-brainstorming.pdf`: the 12-page first-round brainstorm (5 concepts and the final research commitment).
