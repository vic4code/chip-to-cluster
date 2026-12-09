# CLAUDE.md — High Performance Computing

## Project overview
- **Repository:** `vic4code/high-performance-computing`
- **Home page:** `#/home` (also an empty hash) renders a landing page: headline, "Start/Continue" (localStorage `hpc.lastLesson`) and "Star on GitHub" buttons, one decorative engine scene (`homeHeroArt()`, mounted with `plain: true` so it keeps its own layout and labels on phones), the scale ladder, topic questions and a star band; `docs/img/home.png` and `docs/img/lesson.png` are the README screenshots, retake them when the home page changes; the catalog (chapters, study paths, companion notes) lives in the left rail from `index.html`; unknown routes still open lesson 01.
- **Live site:** `https://vic4code.github.io/high-performance-computing/` (GitHub Pages serving the repo root directly; no build step).
- **Stack:** Vanilla HTML (`index.html`), classic JS scripts (`assets/lesson-meta.js` for chips, key ideas, the checklist and metric cards; `assets/scenes.js`, `assets/scene-floor.js`, `assets/lesson-traces.js`, `assets/lessons-gpu.js`, `assets/lessons-ai-stack.js`, `assets/lessons-cluster.js`, `assets/lessons-datacenter.js`, `assets/lessons-machine.js`, `assets/lessons-cpu.js`, `assets/lessons-os.js` (chapter 1 foundations), `assets/lessons-gpu-basics.js`, `assets/lessons-sm.js`, `assets/lessons-kvcache.js`, `assets/lessons-quant.js`, `assets/lessons-pipeline.js`, `assets/glossary.js` + `assets/glossary-ui.js` (glossary page and inline term popovers), `assets/lessons-diagnose.js`, `assets/lessons-industry.js`, `assets/lessons-serving.js`, `assets/lessons-runtimes.js`, `assets/lessons-local-ai.js` and `assets/lessons-tpu.js` (chapter 10, serving and hardware in 2026); `p.sprite()` in `assets/scenes.js` draws illustrated objects (kinds in `SPRITES`) on a base footprint that obeys the floor grid), CSS (`assets/notebook.css`, `assets/scenes.css`), and Playwright E2E checks (`tests/course.e2e.mjs`, `tests/scene-floor.e2e.mjs`).
- **Companion notes:** Markdown study guides in the repo root (`High Performance Computing - CPU to GPU.md`, `NVIDIA-AMD-AI-Stack-Notes.md`, `GPU-Cluster-CUDA-Learning-Map.md` with diagram captures in `docs/img/`, `Learning Cookbook.md`, `AI-Infra-Interview-Prep.md`, `GPU-Foundations-Bottlenecks-Industry.md`, and the 2026-12 set `HPC-Knowledge-Map-2026.md`, `LLM-Serving-State-of-the-Art.md`, `Rust-and-HPC-Languages.md`, `AI-Hardware-2026-DGX-Spark.md`). The left rail lists each one under Reference.
- **Hands-on labs:** `labs/01-…` to `labs/09-…`, each with a Traditional Chinese README and runnable scripts (Python, CUDA/HIP, Slurm in Docker). Labs are not part of the site or `npm test`; sample outputs in READMEs must come from a real run, and anything not run in this repo is labelled as such.

## Conventions & invariants
- **Interactive site language:** `index.html` and `assets/*.js` must stay **100% English** (enforced by test `A8`). Companion Markdown notes may be Traditional Chinese or English.
- **No build step / offline support:** Keep `assets/*.js` as classic IIFE scripts so `index.html` works both over HTTP and `file://`.
- **Floor-grid alignment:** Every ground-level (`z === 0`) isometric block in interactive scenes must align on integer multiples of `floorTile` (default `40`) so `tests/scene-floor.e2e.mjs` passes at 1440, 390, and 667 widths.
- **Step change highlights:** Every step `n >= 2` in a scene lesson must change at least one keyed element's `sig` so `.sa-changed` fires and `sceneHash` differs between consecutive steps.
- **Labs:** keep scripts runnable on a laptop CPU where possible; `labs/06-slurm-docker/out/` is git-ignored; shut down the Docker cluster (`./cluster.sh down`) after testing.
- **Default motion:** every scene step moves on its own. If a step defines no `p.flow`, `assets/scenes.js` loops each `travel` path and every live wire (`state: "flow"`/`"kv"`) with ambient packets and arrival rings, and gauges slide between steps; reduced motion turns all of it off.
- **Loading cover and asset versions:** an inline script in `<head>` adds `booting` to `<html>`, which hides `.layout` and shows "Loading the course…" until the last inline script removes it; a failed asset script shows a reload note (`boot-failed`). Without JavaScript the static lessons stay visible. Every `assets/*.js` and `assets/*.css` tag in `index.html` carries the same `?v=…`; change it in every tag whenever an asset changes, so a phone never mixes old and new files (GitHub Pages caches for 10 minutes).
- **Assembled look:** in `machine` the parts sit in holders, not loose on a slab: `mainboard` (circuit board with traces and mounting holes), `socket` under each CPU, DIMM latches or a flat SO-DIMM slot, the M.2 slot and screw in `nvme`, `u2` drives, and `nic` (port cage, heatsink). Board traces follow scene coordinates (`a.at`), so they do not jump when the board grows between steps.
- **Course structure:** 38 lessons in 10 chapters (`groups` in `index.html`); the old hand-drawn `cpu` / `context-switch` routes redirect to `os-basics`.
- **No unverified claims:** Clearly label illustrative timings/sizes; link primary official documentation verified HTTP 200.

## Verification
```sh
npm test                                                         # runs course.e2e.mjs + scene-floor.e2e.mjs locally
node tests/course.e2e.mjs https://vic4code.github.io/high-performance-computing/       # verify live site
node tests/scene-floor.e2e.mjs https://vic4code.github.io/high-performance-computing/  # verify live floor contacts
```
