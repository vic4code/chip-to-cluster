# Systems Anatomy

An interactive computing course and companion notes covering CPU, OS, GPU hardware, HPC parallel computing, and the NVIDIA CUDA vs AMD ROCm AI software stack.

**[Open the interactive course →](https://vic4code.github.io/systems-anatomy/)**

Each lesson is a step-by-step isometric scene. Metric cards above the diagram show the live numbers, the step card explains what happened with a key idea and a "what changed" list, a "You'll learn" checklist ticks off as you go, and a short self-test checks understanding. Keys: ← → step · R replay · Space pause.

## Course Chapter Architecture (16 Interactive Lessons)

### Chapter 1 · CPU and operating systems

1. [One desk, two workbooks](https://vic4code.github.io/systems-anatomy/#/cpu/1)
2. [What does the CPU save?](https://vic4code.github.io/systems-anatomy/#/context-switch/1)

### Chapter 2 · AI requests and drivers

3. [Follow one AI request](https://vic4code.github.io/systems-anatomy/#/openbot/1)
4. [Watch work reach the GPU](https://vic4code.github.io/systems-anatomy/#/gpu/1)
5. [CUDA, ROCm, and drivers](https://vic4code.github.io/systems-anatomy/#/stack/1) — one GPU job moves from the framework to the device: queued, running, completed

### Chapter 3 · GPU generations and technology

6. [NVIDIA and AMD generations](https://vic4code.github.io/systems-anatomy/#/products/1)
7. [Memory, bandwidth, and precision](https://vic4code.github.io/systems-anatomy/#/memory-precision/1) — does it fit, ideal transfer time, FP16 vs packed INT4
8. [Prefill and decode](https://vic4code.github.io/systems-anatomy/#/prefill-decode/1) — KV cache positions, time to first token, time between tokens
9. [Two GPUs, one job](https://vic4code.github.io/systems-anatomy/#/gpu-links/1) — local memory vs GPU-to-GPU link, all-reduce

### Chapter 4 · AI stack, parallelism, and optimization

10. [AI software stack: CUDA vs ROCm](https://vic4code.github.io/systems-anatomy/#/ai-software-stack/1) — PyTorch down to silicon: CUTLASS/TE vs Composable Kernel/AITER, cuBLASLt/NCCL vs hipBLASLt/RCCL
11. [Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/systems-anatomy/#/model-parallelism/1) — DDP vs ZeRO-3/FSDP, intra-node Tensor Parallelism, cross-node Pipeline Parallelism, Context Parallelism, and MoE Expert Parallelism
12. [Training at scale: NeMo vs Primus](https://vic4code.github.io/systems-anatomy/#/training-optimization/1) — end-to-end distributed training suites, FP8/FP4 scaled GEMMs with FP32 master weights, and RL / fault-tolerant orchestration
13. [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/systems-anatomy/#/inference-optimization/1) — NVFP4 vs MXFP4 quantization, fused engines, continuous batching, disaggregated Prefill–Decode, and KV-aware routing

### Chapter 5 · Clusters at scale

14. [Inside the package: NVIDIA vs AMD](https://vic4code.github.io/systems-anatomy/#/gpu-packages/1) — H100 vs MI300X, B200 vs MI355X, NVSwitch vs xGMI mesh, GB200 NVL72 vs Helios (drawn schematics)
15. [Deploy a training job on a Slurm GPU cluster](https://vic4code.github.io/systems-anatomy/#/slurm-cluster/1) — sbatch, GRES and topology, srun ranks, NCCL/RCCL over the fabric, health checks and requeue
16. [Optimize a multi-node GPU job](https://vic4code.github.io/systems-anatomy/#/cluster-optimization/1) — CPU/GPU/NIC affinity, rail-optimized fabric, nccl-tests/rccl-tests busbw, compute–communication overlap, stragglers and checkpoint interval

Older links keep working: the former lesson 07 address (`#/gpu-technologies/n`) opens the matching step of lessons 07–09, links to the retired Security lessons open lesson 01, and saved progress carries over.

Open `index.html` in a modern browser to study offline; keep the `assets` folder next to it. The page draws its own illustrations. All timings, sizes and board layouts are teaching examples unless a source is linked in the lesson.

## Companion Study Notes

- [Course notes — CPU to GPU](Systems%20Anatomy%20-%20CPU%20to%20GPU.md)
- [Detailed study notes — NVIDIA vs AMD GPU Products, HPC Parallel Computing, AI Stack, Training & Inference Optimization (繁體中文)](NVIDIA-AMD-AI-Stack-Notes.md) — product specs, 4 back-of-the-envelope formulas, CUDA vs ROCm 7, HPC collectives & scaling, Model/Tensor/Pipeline/FSDP/CP/EP parallelism, NeMo vs Primus, TRT-LLM/Dynamo vs Quark/AITER/vLLM/SGLang, profiling, TCO and interview prep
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

Illustrations in lessons 01–04 use the [Anatomy toolkit](https://github.com/wheresryan22/anatomy). The MIT notice is embedded in the page. The chapter-based structure was inspired by [Algo Lab](https://byte-sized-algorithms.vercel.app/).
