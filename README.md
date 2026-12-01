# Systems Anatomy

An English-language interactive course and reusable learning cookbook.

**[Open the interactive course →](https://vic4code.github.io/systems-anatomy/)**

Each lesson is a step-by-step isometric scene: the steps move objects and data, a live state panel shows the numbers, and a short self-test checks understanding. Use ← and → to change steps.

### CPU and operating systems

1. [One desk, two workbooks](https://vic4code.github.io/systems-anatomy/#/cpu/1)
2. [What does the CPU save?](https://vic4code.github.io/systems-anatomy/#/context-switch/1)

### AI requests and drivers

3. [Follow one AI request](https://vic4code.github.io/systems-anatomy/#/openbot/1)
4. [Watch work reach the GPU](https://vic4code.github.io/systems-anatomy/#/gpu/1)
5. [CUDA, ROCm, and drivers](https://vic4code.github.io/systems-anatomy/#/stack/1) — one GPU job moves from the framework to the device: queued, running, completed

### GPU generations and technology

6. [NVIDIA and AMD generations](https://vic4code.github.io/systems-anatomy/#/products/1)
7. [Memory, bandwidth, and precision](https://vic4code.github.io/systems-anatomy/#/memory-precision/1) — does it fit, ideal transfer time, FP16 vs packed INT4
8. [Prefill and decode](https://vic4code.github.io/systems-anatomy/#/prefill-decode/1) — KV cache positions, time to first token, time between tokens
9. [Two GPUs, one job](https://vic4code.github.io/systems-anatomy/#/gpu-links/1) — local memory vs GPU-to-GPU link, all-reduce

### Security foundations (defensive)

One fictional document-sharing service, Paperlane, runs through all five lessons. All people, tenants and documents are invented.

10. [Where trust changes](https://vic4code.github.io/systems-anatomy/#/trust-boundaries/1)
11. [Sign-in and permission](https://vic4code.github.io/systems-anatomy/#/access-control/1)
12. [In transit, in use, at rest](https://vic4code.github.io/systems-anatomy/#/data-protection/1)
13. [From alert to recovery](https://vic4code.github.io/systems-anatomy/#/incident-response/1)
14. [Keep RAG answers inside permissions](https://vic4code.github.io/systems-anatomy/#/rag-isolation/1)

Older links keep working: the former lesson 07 address (`#/gpu-technologies/n`) now opens the matching step of lessons 07–09, and saved progress carries over.

Open `index.html` in a modern browser to study offline; keep the `assets` folder next to it. The page draws its own illustrations. All timings, sizes and board layouts are teaching examples unless a source is linked in the lesson.

- [Course notes](Systems%20Anatomy%20-%20CPU%20to%20GPU.md)
- [Learning Cookbook](Learning%20Cookbook.md) — Systems, GPU, and defensive security tracks
- [Learning Recipe Template](Learning%20Recipe%20Template.md) — Copy it for each new concept

### Check the course

```sh
npm install        # installs Playwright for the checks
npx playwright install chromium
npm test           # serves the folder and runs tests/course.e2e.mjs
```

Illustrations in lessons 01–04 use the [Anatomy toolkit](https://github.com/wheresryan22/anatomy). The MIT notice is embedded in the page. The chapter-based structure was inspired by [Algo Lab](https://byte-sized-algorithms.vercel.app/).
