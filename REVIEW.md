# REVIEW.md — High Performance Computing

## What counts as a failure (blocks merge)
1. Any failure in `npm test` (`tests/course.e2e.mjs` or `tests/scene-floor.e2e.mjs`).
2. Non-English text inside the rendered interactive site (`index.html` / `assets/*.js`).
3. Rendered diagram labels `< 11px`, clipped captions, overflowing viewports, overlapping markers/labels, or misaligned floor contacts at 320 / 390 / 667 / 844 / 1024 / 1440 / 1920 widths.
4. Missing or mismatched `lessonTraces` for any step or toggle variant.
5. Broken external links (non-200) or fabricated hardware/benchmark claims without labelling illustrative numbers.
6. Breaking existing deep links (`#/gpu-technologies/*`, `#cpu`, `#stack`, etc.) or saved `localStorage` completion counts.

## Low-risk vs medium-risk vs high-risk paths
- **Low:** Markdown notes (`*.md`), copy fixes, tests.
- **Medium:** New lessons (`assets/lessons-*.js`, `assets/lesson-traces.js`), layout/CSS adjustments, `index.html` lesson wiring.
- **High:** Routing/storage migrations, `.nojekyll` / deployment config, third-party script inclusions (forbidden without review).

## Review checklist for single-maintainer workflow
- Self-verify with `npm test` + visual screenshots (desktop 1440/1920 + phone 390) before opening a PR.
- Run a fresh-context subagent review categorizing findings as **Important** (must fix), **Nit**, or **Pre-existing**.
- After merging to `main`, verify the live GitHub Pages site (`https://vic4code.github.io/high-performance-computing/`) with `course.e2e.mjs` and `scene-floor.e2e.mjs`.
