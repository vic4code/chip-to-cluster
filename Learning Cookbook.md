---
type: learning
status: active
created: 2026-11-30
updated: 2026-12-05
tags:
  - learning
  - systems
  - gpu
  - hpc
  - ai-infrastructure
---

# Learning Cookbook

Start with one question. Read one primary source, watch one mechanism, predict what happens in one new case, and answer one checkpoint without opening the answer. Add each finished recipe to the relevant track.

Use the [Learning Recipe Template](Learning%20Recipe%20Template.md). Worked examples and full guides:
- [Systems Anatomy — CPU to GPU](Systems%20Anatomy%20-%20CPU%20to%20GPU.md)
- [NVIDIA vs AMD AI Stack, HPC, Training & Inference Optimization (繁體中文)](NVIDIA-AMD-AI-Stack-Notes.md)

## Track 1 · CPU and operating systems

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | Process, thread, scheduler, context switch | Explain the desk example and predict when A can resume. |
| 2 | Address space, stack, RAM, files and I/O | Draw where one thread's state lives before and after a switch. |
| 3 | Linux operations | Explain what a process and resource snapshot can tell you and what needs a trace. |

Read the free chapters in [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) in this order: processes and CPU scheduling, address spaces, then threads. Use [Nand to Tetris](https://www.nand2tetris.org/) for digital logic and CPU construction. The [Linux Foundation Certified System Administrator blueprint](https://training.linuxfoundation.org/certification/linux-foundation-certified-sysadmin-lfcs/) is an optional Linux administration milestone.

## Track 2 · GPU hardware and mechanics

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | Host CPU, kernel driver, runtime, GPU and VRAM | Map one request to the right layer and locate nvdriver vs amdgpu. |
| 2 | Model generations, HBM, matrix cores, precision and interconnects | Compare exact NVIDIA and AMD models (capacity, TB/s, TFLOPS) for one workload. |
| 3 | Prefill, decode, KV cache and multi-GPU collectives | Estimate ideal decode tok/s from HBM bandwidth and verify an all-reduce trace. |

Use the [NVIDIA NCA-AIIO exam blueprint](https://www.nvidia.com/en-gb/learn/certification/ai-infrastructure-operations-associate/) and the [AMD ROCm Associate curriculum](https://www.amd.com/en/developer/resources/technical-articles/2026/announcing-the-rocm-certification-program.html). Consult the [CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html) and the [ROCm documentation](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html) while working through the diagrams.

## Track 3 · AI stack, HPC parallelism, training & inference optimization

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | CUDA vs ROCm 7 full software stack (CUTLASS/TE vs CK/AITER, cuBLASLt/NCCL vs hipBLASLt/RCCL) | Map a PyTorch Transformer block down to silicon on both vendors and list 3 CUDA→ROCm porting pitfalls (including Warp 32 vs Wavefront 64). |
| 2 | Model & data parallelism (DDP, ZeRO-3/FSDP, TP, PP, SP/CP, MoE EP) | Explain why TP stays inside a node (NVLink / xGMI) while PP/DP cross nodes, and compute static AdamW training memory for a 70B model. |
| 3 | Large-scale training suites (NeMo + Megatron-Core vs ROCm Primus) | Diagnose a low-MFU run using Nsight (`nsys`/`ncu`) or ROCm profilers (`rocprof-sys`/`rocprof-compute`). |
| 4 | Inference optimization (ModelOpt / TRT-LLM / Dynamo vs Quark / AITER / vLLM / SGLang) | Contrast NVFP4 (16-elem E4M3) with OCP MXFP4 (32-elem E8M0), and design a disaggregated Prefill–Decode pool using NIXL or Mooncake. |

## First review

1. Can you explain what changes when a thread waits?
2. Can you locate the GPU driver and kernel libraries in both a CUDA and a ROCm stack?
3. Can you estimate whether a 70B model fits on one GPU and its ideal single-user decode tok/s from HBM bandwidth?
4. Can you explain when to use Tensor Parallelism vs Pipeline Parallelism vs FSDP?

Materials and published official links checked on 2026-12-05.
