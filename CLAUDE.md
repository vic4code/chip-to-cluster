# CLAUDE.md — High Performance Computing

## Project overview
- **Repository:** `vic4code/high-performance-computing`
- **Live site:** `https://vic4code.github.io/high-performance-computing/` (GitHub Pages serving the repo root directly; no build step).
- **Stack:** Vanilla HTML (`index.html`), classic JS scripts (`assets/lesson-meta.js` for chips, key ideas, the checklist and metric cards; `assets/scenes.js`, `assets/scene-floor.js`, `assets/lesson-traces.js`, `assets/lessons-gpu.js`, `assets/lessons-ai-stack.js`, `assets/lessons-cluster.js`, `assets/lessons-datacenter.js`, `assets/lessons-gpu-basics.js`, `assets/lessons-diagnose.js`, `assets/lessons-industry.js`), CSS (`assets/notebook.css`, `assets/scenes.css`), and Playwright E2E checks (`tests/course.e2e.mjs`, `tests/scene-floor.e2e.mjs`).
- **Companion notes:** Markdown study guides in the repo root (`High Performance Computing - CPU to GPU.md`, `NVIDIA-AMD-AI-Stack-Notes.md`, `GPU-Cluster-CUDA-Learning-Map.md` with diagram captures in `docs/img/`, `Learning Cookbook.md`, `AI-Infra-Interview-Prep.md`, `GPU-Foundations-Bottlenecks-Industry.md`).
- **Hands-on labs:** `labs/01-…` to `labs/09-…`, each with a Traditional Chinese README and runnable scripts (Python, CUDA/HIP, Slurm in Docker). Labs are not part of the site or `npm test`; sample outputs in READMEs must come from a real run, and anything not run in this repo is labelled as such.

## Conventions & invariants
- **Interactive site language:** `index.html` and `assets/*.js` must stay **100% English** (enforced by test `A8`). Companion Markdown notes may be Traditional Chinese or English.
- **No build step / offline support:** Keep `assets/*.js` as classic IIFE scripts so `index.html` works both over HTTP and `file://`.
- **Floor-grid alignment:** Every ground-level (`z === 0`) isometric block in interactive scenes must align on integer multiples of `floorTile` (default `40`) so `tests/scene-floor.e2e.mjs` passes at 1440, 390, and 667 widths.
- **Step change highlights:** Every step `n >= 2` in a scene lesson must change at least one keyed element's `sig` so `.sa-changed` fires and `sceneHash` differs between consecutive steps.
- **Labs:** keep scripts runnable on a laptop CPU where possible; `labs/06-slurm-docker/out/` is git-ignored; shut down the Docker cluster (`./cluster.sh down`) after testing.
- **No unverified claims:** Clearly label illustrative timings/sizes; link primary official documentation verified HTTP 200.

## Verification
```sh
npm test                                                         # runs course.e2e.mjs + scene-floor.e2e.mjs locally
node tests/course.e2e.mjs https://vic4code.github.io/high-performance-computing/       # verify live site
node tests/scene-floor.e2e.mjs https://vic4code.github.io/high-performance-computing/  # verify live floor contacts
```
