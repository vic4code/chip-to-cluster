# High Performance Computing

An interactive computing course and companion notes covering CPU, OS, GPU hardware, HPC parallel computing, and the NVIDIA CUDA vs AMD ROCm AI software stack.

**[Open the interactive course →](https://vic4code.github.io/high-performance-computing/)**

Each lesson is a step-by-step isometric scene. Metric cards above the diagram show the live numbers, the step card explains what happened with a key idea and a "what changed" list, a "You'll learn" checklist ticks off as you go, and a short self-test checks understanding. Keys: ← → step · R replay · Space pause.

## Course Chapter Architecture (25 Interactive Lessons)

### Chapter 1 · CPU, GPU and operating systems

1. [One desk, two workbooks](https://vic4code.github.io/high-performance-computing/#/cpu/1)
2. [What does the CPU save?](https://vic4code.github.io/high-performance-computing/#/context-switch/1)
3. [Inside a GPU: thousands of small lanes](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) — SMs vs CUs, warps of 32 vs wavefronts of 64, SIMT, branch divergence, Tensor/Matrix Cores, occupancy
4. [GPU memory: hiding the wait](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) — registers, shared memory/LDS, caches, HBM, latency hiding, coalescing and tiling

### Chapter 2 · AI requests and drivers

5. [Follow one AI request](https://vic4code.github.io/high-performance-computing/#/openbot/1)
6. [Watch work reach the GPU](https://vic4code.github.io/high-performance-computing/#/gpu/1)
7. [CUDA, ROCm, and drivers](https://vic4code.github.io/high-performance-computing/#/stack/1) — one GPU job moves from the framework to the device: queued, running, completed

### Chapter 3 · GPU generations and technology

8. [NVIDIA and AMD generations](https://vic4code.github.io/high-performance-computing/#/products/1)
9. [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1) — NVIDIA, AMD and Intel naming: architecture, suffix, memory, superchips, racks and compiler targets
10. [Memory, bandwidth, and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1) — does it fit, ideal transfer time, FP16 vs packed INT4
11. [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) — KV cache positions, time to first token, time between tokens
12. [Two GPUs, one job](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) — local memory vs GPU-to-GPU link, all-reduce
13. [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) — storage, CPU, PCIe, HBM, compute, scale-up links, network, power: which one bites for training, prefill and decode

### Chapter 4 · AI stack, parallelism, and optimization

14. [AI software stack: CUDA vs ROCm](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1) — PyTorch down to silicon: CUTLASS/TE vs Composable Kernel/AITER, cuBLASLt/NCCL vs hipBLASLt/RCCL
15. [Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1) — DDP vs ZeRO-3/FSDP, intra-node Tensor Parallelism, cross-node Pipeline Parallelism, Context Parallelism, and MoE Expert Parallelism
16. [Training at scale: NeMo vs Primus](https://vic4code.github.io/high-performance-computing/#/training-optimization/1) — end-to-end distributed training suites, FP8/FP4 scaled GEMMs with FP32 master weights, and RL / fault-tolerant orchestration
17. [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) — NVFP4 vs MXFP4 quantization, fused engines, continuous batching, disaggregated Prefill–Decode, and KV-aware routing
18. [Choose an optimization: the trade-off map](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1) — measure first, then pick fixes for host, memory, compute, communication and capacity limits, with the cost of each

### Chapter 5 · Clusters at scale

19. [From data center to one GPU lane](https://vic4code.github.io/high-performance-computing/#/datacenter/1) — zoom from a data hall to a rack (GB200 NVL72 vs Helios), a compute tray, a GPU package and one SM/CU; click an object to zoom in
20. [Inside the package: NVIDIA vs AMD](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1) — H100 vs MI300X, B200 vs MI355X, NVSwitch vs xGMI mesh, GB200 NVL72 vs Helios (drawn schematics)
21. [Deploy a training job on a Slurm GPU cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1) — sbatch, GRES and topology, srun ranks, NCCL/RCCL over the fabric, health checks and requeue
22. [Optimize a multi-node GPU job](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1) — CPU/GPU/NIC affinity, rail-optimized fabric, nccl-tests/rccl-tests busbw, compute–communication overlap, stragglers and checkpoint interval

### Chapter 6 · Industry, benchmarks and customers

23. [Intel, AMD and NVIDIA: who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) — CPUs, GPUs, networking, foundry, deals and open standards, where they compete and cooperate
24. [Read the scoreboards: benchmarks and leaderboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) — MLPerf, InferenceX, TOP500/Green500/HPCG/HPL-MxP, SPEC and STREAM, and how to read them fairly
25. [Real customer problems, NVIDIA and AMD answers](https://vic4code.github.io/high-performance-computing/#/customer-problems/1) — porting, capacity, utilization, inference cost, failures, network, sharing: each vendor's solution and how to prove it

Older links keep working: the former lesson 07 address (`#/gpu-technologies/n`) opens the matching step of lessons 10–12, links to the retired Security lessons open lesson 01, and saved progress carries over.

Open `index.html` in a modern browser to study offline; keep the `assets` folder next to it. The page draws its own illustrations. All timings, sizes and board layouts are teaching examples unless a source is linked in the lesson.

## Companion Study Notes

- [Course notes — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [Detailed study notes — NVIDIA vs AMD GPU Products, HPC Parallel Computing, AI Stack, Training & Inference Optimization (繁體中文)](NVIDIA-AMD-AI-Stack-Notes.md) — product specs, 4 back-of-the-envelope formulas, CUDA vs ROCm 7, HPC collectives & scaling, Model/Tensor/Pipeline/FSDP/CP/EP parallelism, NeMo vs Primus, TRT-LLM/Dynamo vs Quark/AITER/vLLM/SGLang, profiling, TCO and interview prep
- [GPU foundations, bottlenecks, optimization trade-offs and industry map (繁體中文)](GPU-Foundations-Bottlenecks-Industry.md) — SMs/CUs and warps, memory hierarchy, product naming, bottleneck table, optimization trade-off table, Intel/AMD/NVIDIA relationships, benchmarks, customer problems and vendor solutions
- [GPU cluster & CUDA/ROCm learning map (繁體中文)](GPU-Cluster-CUDA-Learning-Map.md) — CUDA vs ROCm ecosystem, book and tutorial path, illustrated product comparisons, Slurm configs and sbatch scripts, multi-node optimization checklist
- [AI infra / FAE interview prep (繁體中文)](AI-Infra-Interview-Prep.md) — job requirements mapped to skills, ~50 questions with answer outlines in 9 categories, whiteboard math, STAR and English self-intro, a two-week practice plan
- [Learning Cookbook](Learning%20Cookbook.md) — CPU, GPU, HPC, and AI infrastructure study tracks
- [Learning Recipe Template](Learning%20Recipe%20Template.md) — Copy it for each new concept

## Hands-on Labs

[`labs/`](labs/) holds 9 runnable exercises that back the interview answers with your own measurements (READMEs in 繁體中文):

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
npm test           # serves the folder and runs tests/course.e2e.mjs
```

Illustrations in lessons 01, 02, 05 and 06 use the [Anatomy toolkit](https://github.com/wheresryan22/anatomy). The MIT notice is embedded in the page. The chapter-based structure was inspired by [Algo Lab](https://byte-sized-algorithms.vercel.app/).
