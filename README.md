<h1 align="center">High Performance Computing</h1>

<p align="center"><b>See how AI runs on real hardware.</b><br>
A free interactive course that follows one prompt from a CPU core to a 72-GPU rack.</p>

<p align="center">
  <a href="https://vic4code.github.io/high-performance-computing/"><b>Open the course →</b></a>
  &nbsp;·&nbsp; 38 lessons &nbsp;·&nbsp; 11 chapters &nbsp;·&nbsp; NVIDIA, AMD and Google TPU side by side &nbsp;·&nbsp; no sign-up, no build step
</p>

<p align="center">
  <a href="https://vic4code.github.io/high-performance-computing/"><img src="docs/img/home.png" alt="Home page: a CPU, a GPU and a Google TPU side by side, each filling in the same matrix result" width="900"></a>
</p>

If it helps you, a ⭐ helps the next person find it.

## Why this course

- **You watch it happen.** Every lesson is a small isometric machine you step through. Packets move, meters slide, and each step says what changed.
- **NVIDIA and AMD together, Google TPU next to them.** Flip one switch to compare CUDA with ROCm, warps with wavefronts, NVL72 with Helios; the home page puts CPU, GPU and TPU side by side.
- **Numbers have sources.** Specs link to official vendor pages; anything illustrative is labelled as such.
- **From one core to a data hall.** CPU, OS, GPU, memory, training, inference, serving engines, Slurm clusters, and the 2026 hardware map.

<p align="center">
  <a href="https://vic4code.github.io/high-performance-computing/#/serving-engines/1"><img src="docs/img/lesson.png" alt="A lesson: step card, metric cards and an isometric scene" width="900"></a>
</p>

## Start here

| If you want to… | Open |
| --- | --- |
| Begin at the beginning | [Lesson 01 · What is inside a computer](https://vic4code.github.io/high-performance-computing/#/machine/1) |
| Understand LLM inference | [Lesson 19 · Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) |
| See how vLLM and SGLang work | [Lesson 22 · Inside a serving engine](https://vic4code.github.io/high-performance-computing/#/serving-engines/1) |
| Find a bottleneck | [Lesson 28 · Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) |
| Compare a GPU with a Google TPU | [Lesson 38 · Google TPU next to GPUs](https://vic4code.github.io/high-performance-computing/#/tpu/1) |
| Look up a term | [Glossary](https://vic4code.github.io/high-performance-computing/#/glossary) |

Keys inside a lesson: ← → step · R replay · Space pause. Works on a phone. To study offline, open `index.html` in a browser and keep the `assets` folder next to it.

## All 38 lessons in 11 chapters

### Chapter 1 · Foundations: inside the machine

1. [What is inside a computer](https://vic4code.github.io/high-performance-computing/#/machine/1) — CPU, RAM, SSD, NIC and the GPU over PCIe, and the operating system that runs them
2. [Inside a CPU](https://vic4code.github.io/high-performance-computing/#/cpu-core/1) — cores, pipeline, ALU/SIMD units, registers, L1/L2/L3 caches and SMT; Intel Xeon 6 vs AMD EPYC 9005
3. [What the operating system does](https://vic4code.github.io/high-performance-computing/#/os-basics/1) — processes and threads, system calls, the scheduler, context switches, interrupts and virtual memory

### Chapter 2 · GPU fundamentals

4. [Inside a GPU: thousands of small lanes](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) — SMs vs CUs, warps of 32 vs wavefronts of 64, SIMT, branch divergence, Tensor/Matrix Cores, occupancy
5. [Inside one SM: how warps get issued](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) — the four partitions of a streaming multiprocessor (AMD: compute unit), warp schedulers, eligible and stalled warps, register file and Tensor Core issue
6. [GPU memory: hiding the wait](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) — registers, shared memory/LDS, caches, HBM, latency hiding, coalescing and tiling

### Chapter 3 · From a prompt to the GPU

7. [Follow one AI request](https://vic4code.github.io/high-performance-computing/#/openbot/1)
8. [Watch work reach the GPU](https://vic4code.github.io/high-performance-computing/#/gpu/1)
9. [CUDA, ROCm, and drivers](https://vic4code.github.io/high-performance-computing/#/stack/1) — one GPU job moves from the framework to the device: queued, running, completed

### Chapter 4 · Reading GPU hardware

10. [NVIDIA and AMD generations](https://vic4code.github.io/high-performance-computing/#/products/1)
11. [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1) — NVIDIA, AMD and Intel naming: architecture, suffix, memory, superchips, racks and compiler targets
12. [Memory, bandwidth, and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1) — does it fit, ideal transfer time, FP16 vs packed INT4
13. [Two GPUs, one job](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) — local memory vs GPU-to-GPU link, all-reduce
14. [Inside the package: NVIDIA vs AMD](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1) — H100 vs MI300X, B200 vs MI355X, NVSwitch vs xGMI mesh, GB200 NVL72 vs Helios (drawn schematics)

### Chapter 5 · AI software & training at scale

15. [AI software stack: CUDA vs ROCm](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1) — PyTorch down to silicon: CUTLASS/TE vs Composable Kernel/AITER, cuBLASLt/NCCL vs hipBLASLt/RCCL
16. [Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1) — DDP vs ZeRO-3/FSDP, intra-node Tensor Parallelism, cross-node Pipeline Parallelism, Context Parallelism, and MoE Expert Parallelism
17. [Pipeline bubbles, from GPipe to DualPipe](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1) — why pipeline parallelism idles GPUs, and how 1F1B, Zero Bubble and DeepSeek-V3 DualPipe shrink the bubble
18. [Training at scale: NeMo vs Primus](https://vic4code.github.io/high-performance-computing/#/training-optimization/1) — end-to-end distributed training suites, FP8/FP4 scaled GEMMs with FP32 master weights, and RL / fault-tolerant orchestration

### Chapter 6 · LLM inference engineering

19. [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) — KV cache positions, time to first token, time between tokens
20. [KV cache engineering](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) — KV cache size, paging, prefix reuse, offload and quantized caches
21. [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1) — what to quantize (weights, activations, KV cache), scaling granularity, FP8/FP4 formats and accuracy checks

### Chapter 7 · LLM serving engines

22. [Inside a serving engine: vLLM, SGLang, TensorRT-LLM](https://vic4code.github.io/high-performance-computing/#/serving-engines/1)
23. [Serving at rack scale: P/D split, wide EP and KV tiers](https://vic4code.github.io/high-performance-computing/#/disaggregated-serving/1)
24. [Speculative decoding: guess cheaply, verify in one pass](https://vic4code.github.io/high-performance-computing/#/speculative-decoding/1)
25. [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) — NVFP4 vs MXFP4 quantization, fused engines, continuous batching, disaggregated Prefill–Decode, and KV-aware routing
26. [Choosing an inference tool: llama.cpp, vLLM and three look-alikes](https://vic4code.github.io/high-performance-computing/#/inference-runtimes/1)
27. [Rust in the serving path: routers, tokenizers and frontends](https://vic4code.github.io/high-performance-computing/#/rust-serving/1)

### Chapter 8 · Find & fix bottlenecks

28. [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) — storage, CPU, PCIe, HBM, compute, scale-up links, network, power: which one bites for training, prefill and decode
29. [Choose an optimization: the trade-off map](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1) — measure first, then pick fixes for host, memory, compute, communication and capacity limits, with the cost of each

### Chapter 9 · Clusters & data centers

30. [From data center to one GPU lane](https://vic4code.github.io/high-performance-computing/#/datacenter/1) — zoom from a data hall to a rack (GB200 NVL72 vs Helios), a compute tray, a GPU package and one SM/CU; click an object to zoom in
31. [Deploy a training job on a Slurm GPU cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1) — sbatch, GRES and topology, srun ranks, NCCL/RCCL over the fabric, health checks and requeue
32. [Optimize a multi-node GPU job](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1) — CPU/GPU/NIC affinity, rail-optimized fabric, nccl-tests/rccl-tests busbw, compute–communication overlap, stragglers and checkpoint interval

### Chapter 10 · Industry, benchmarks & customers

33. [Intel, AMD and NVIDIA: who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) — CPUs, GPUs, networking, foundry, deals and open standards, where they compete and cooperate
34. [Read the scoreboards: benchmarks and leaderboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) — MLPerf, InferenceX, TOP500/Green500/HPCG/HPL-MxP, SPEC and STREAM, and how to read them fairly
35. [Real customer problems, NVIDIA and AMD answers](https://vic4code.github.io/high-performance-computing/#/customer-problems/1) — porting, capacity, utilization, inference cost, failures, network, sharing: each vendor's solution and how to prove it

### Chapter 11 · Hardware in 2026: desk, rack & TPU

36. [DGX Spark: a data center on your desk](https://vic4code.github.io/high-performance-computing/#/dgx-spark/1)
37. [AI hardware in 2026: racks, HBM4 and inference chips](https://vic4code.github.io/high-performance-computing/#/ai-hardware-2026/1)
38. [Google TPU next to GPUs: the chip, the pod and SGLang](https://vic4code.github.io/high-performance-computing/#/tpu/1) — TensorCores and matrix units, HBM, the XLA compiler, the torus between chips, and SGLang's JAX and PyTorch backends

Older links keep working: the former lesson 07 address (`#/gpu-technologies/n`) opens the matching step of lessons 12, 13 and 19, the retired hand-drawn CPU lessons (`#/cpu`, `#/context-switch`) open lesson 03 "What the operating system does", links to the retired Security lessons open lesson 01, and saved progress carries over.

The page draws its own illustrations. All timings, sizes and board layouts are teaching examples unless a source is linked in the lesson.

## Companion Study Notes

- [Course notes — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [Detailed study notes — NVIDIA vs AMD GPU Products, HPC Parallel Computing, AI Stack, Training & Inference Optimization (Traditional Chinese)](NVIDIA-AMD-AI-Stack-Notes.md) — product specs, 4 back-of-the-envelope formulas, CUDA vs ROCm 7, HPC collectives & scaling, Model/Tensor/Pipeline/FSDP/CP/EP parallelism, NeMo vs Primus, TRT-LLM/Dynamo vs Quark/AITER/vLLM/SGLang, profiling, TCO and interview prep
- [GPU foundations, bottlenecks, optimization trade-offs and industry map (Traditional Chinese)](GPU-Foundations-Bottlenecks-Industry.md) — SMs/CUs and warps, memory hierarchy, product naming, bottleneck table, optimization trade-off table, Intel/AMD/NVIDIA relationships, benchmarks, customer problems and vendor solutions
- [GPU cluster & CUDA/ROCm learning map (Traditional Chinese)](GPU-Cluster-CUDA-Learning-Map.md) — CUDA vs ROCm ecosystem, book and tutorial path, illustrated product comparisons, Slurm configs and sbatch scripts, multi-node optimization checklist
- [AI infra / FAE interview prep (Traditional Chinese)](AI-Infra-Interview-Prep.md) — job requirements mapped to skills, ~50 questions with answer outlines in 9 categories, whiteboard math, STAR and English self-intro, a two-week practice plan
- [HPC knowledge map 2026 (Traditional Chinese)](HPC-Knowledge-Map-2026.md) — the full map in 14 layers, from one CPU core to a data hall, each with core ideas, the state of the art as of 2026-12, one formula, and links to lessons and notes
- [LLM serving state of the art (Traditional Chinese)](LLM-Serving-State-of-the-Art.md) — vLLM 0.34, SGLang 1.0, TensorRT-LLM 1.3, Dynamo, llm-d, Mooncake, LMCache; P/D disaggregation, wide EP, speculative decoding, 4-bit KV, KV tiering, metrics and benchmarks
- [Rust and HPC languages (Traditional Chinese)](Rust-and-HPC-Languages.md) — where Rust sits in the inference stack (tokenizers, routers, frontends), PyO3/maturin/tokio, GPU kernel languages and DSLs, OpenMP/MPI/C++26, a Rust learning path
- [AI hardware 2026 and DGX Spark (Traditional Chinese)](AI-Hardware-2026-DGX-Spark.md) — DGX Spark specs, sizing and speed math, clustering, pricing; desktop AI machines; NVIDIA, AMD, Google and AWS roadmaps; TOP500 November 2026
- [Learning Cookbook](Learning%20Cookbook.md) — CPU, GPU, HPC, and AI infrastructure study tracks
- [Learning Recipe Template](Learning%20Recipe%20Template.md) — Copy it for each new concept

## Hands-on Labs

[`labs/`](labs/) holds 9 runnable exercises that back the interview answers with your own measurements (READMEs in Traditional Chinese):

| Lab | What you do | Runs on |
| --- | --- | --- |
| [01 Memory calculator](labs/01-memory-calculator/) | Training (ZeRO) and inference (KV cache) memory per GPU | Any Python 3.9+ |
| [02 Microbenchmark](labs/02-microbench/) | Achieved GEMM TFLOPS and memory GB/s on a roofline | PyTorch: CPU, MPS, CUDA, ROCm |
| [03 Triton softmax](labs/03-triton-kernel/) | Fused kernel vs eager, effective bandwidth | GPU (not run in this repo) |
| [04 CUDA → HIP port](labs/04-hipify-port/) | HIPIFY output vs a wavefront-64-safe fix | GPU (not compiled in this repo) |
| [05 Distributed](labs/05-distributed/) | All-reduce algbw/busbw, DDP vs FSDP memory per rank | PyTorch on CPU or GPU |
| [06 Slurm in Docker](labs/06-slurm-docker/) | 2-node sbatch, torchrun, checkpoint + requeue, drain/resume | Docker |
| [07 Profiling](labs/07-profiling/) | Read a PyTorch profiler trace, DDP bucket size vs all-reduce calls | PyTorch on CPU or GPU |
| [08 Inference benchmark](labs/08-inference-bench/) | TTFT, TPOT, throughput vs concurrency | Fake server (CPU) or vLLM (GPU) |
| [09 POC report and TCO](labs/09-poc-report/) | One-page POC template, cost per 1M tokens | Any Python 3.9+ |

### Check the course

```sh
npm install        # installs Playwright for the checks
npx playwright install chromium
npm test           # serves the folder and runs both test suites (about 40 minutes)
```

Illustrations in lessons 07 and 08 use the [Anatomy toolkit](https://github.com/wheresryan22/anatomy). The MIT notice is embedded in the page. The chapter-based structure was inspired by [Algo Lab](https://byte-sized-algorithms.vercel.app/).

## License

[MIT](LICENSE)
