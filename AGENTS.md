# Agent notes

- Source lives in `src/`; `python3 build.py --check` builds it into `public/` (the deployed folder) and verifies every link, image and anchor. Never edit `public/` by hand.
- Pages are `src/pages/*.html` with front matter; shared chrome is `src/partials/`. Static files (CSS, JS, images, PDFs) are in `src/static/`.
- `src/static/assets/js/data.js` is the single source of truth for grants, budget, timeline and sources. Never invent grants, amounts or dates; status is computed from dates.
- Accuracy rules: label renders as conceptual and the simulation as not test data; ISAS cap "$200 stated in description; confirm discrepancy with ISAS"; no AI-drafted application answers; no apply buttons on closed/unconfirmed grants; "Last reviewed: December 3, 2026 · Verify before applying".
- `site.js` loads first on every page (the builder adds it). Fonts: DM Serif Display + DM Sans.
- The engineering log page (`src/pages/log.html`) was generated once from the two PDFs in `src/static/docs/`; edit it directly now.
