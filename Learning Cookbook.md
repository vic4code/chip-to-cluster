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
- [High Performance Computing — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [NVIDIA vs AMD AI Stack, HPC, Training & Inference Optimization (繁體中文)](NVIDIA-AMD-AI-Stack-Notes.md)
- [GPU foundations, bottlenecks, optimization trade-offs and industry map (繁體中文)](GPU-Foundations-Bottlenecks-Industry.md)

## Interactive course order

Work through the [interactive course](https://vic4code.github.io/high-performance-computing/) in this order. Each lesson has steps, live numbers, a key idea per step, a "You'll learn" checklist, a self-test and primary sources.

| Order | Lesson | Chapter |
| --- | --- | --- |
| 01 | [What is inside a computer](https://vic4code.github.io/high-performance-computing/#/machine/1) | Foundations: inside the machine |
| 02 | [Inside a CPU](https://vic4code.github.io/high-performance-computing/#/cpu-core/1) | Foundations: inside the machine |
| 03 | [What the operating system does](https://vic4code.github.io/high-performance-computing/#/os-basics/1) | Foundations: inside the machine |
| 04 | [Inside a GPU: thousands of small lanes](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) | GPU fundamentals |
| 05 | [Inside one SM: how warps get issued](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) | GPU fundamentals |
| 06 | [GPU memory: hiding the wait](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) | GPU fundamentals |
| 07 | [Follow one AI request](https://vic4code.github.io/high-performance-computing/#/openbot/1) | From a prompt to the GPU |
| 08 | [Watch work reach the GPU](https://vic4code.github.io/high-performance-computing/#/gpu/1) | From a prompt to the GPU |
| 09 | [CUDA, ROCm, and drivers](https://vic4code.github.io/high-performance-computing/#/stack/1) | From a prompt to the GPU |
| 10 | [NVIDIA and AMD generations](https://vic4code.github.io/high-performance-computing/#/products/1) | Reading GPU hardware |
| 11 | [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1) | Reading GPU hardware |
| 12 | [Memory, bandwidth, and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1) | Reading GPU hardware |
| 13 | [Two GPUs, one job](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) | Reading GPU hardware |
| 14 | [Inside the package: NVIDIA vs AMD](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1) | Reading GPU hardware |
| 15 | [AI software stack: CUDA vs ROCm](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1) | AI software & training at scale |
| 16 | [Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1) | AI software & training at scale |
| 17 | [Pipeline bubbles, from GPipe to DualPipe](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1) | AI software & training at scale |
| 18 | [Training at scale: NeMo vs Primus](https://vic4code.github.io/high-performance-computing/#/training-optimization/1) | AI software & training at scale |
| 19 | [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) | LLM inference engineering |
| 20 | [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) | LLM inference engineering |
| 21 | [KV cache engineering](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) | LLM inference engineering |
| 22 | [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1) | LLM inference engineering |
| 23 | [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) | Find & fix bottlenecks |
| 24 | [Choose an optimization: the trade-off map](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1) | Find & fix bottlenecks |
| 25 | [From data center to one GPU lane](https://vic4code.github.io/high-performance-computing/#/datacenter/1) | Clusters & data centers |
| 26 | [Deploy a training job on a Slurm GPU cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1) | Clusters & data centers |
| 27 | [Optimize a multi-node GPU job](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1) | Clusters & data centers |
| 28 | [Intel, AMD and NVIDIA: who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) | Industry, benchmarks & customers |
| 29 | [Read the scoreboards: benchmarks and leaderboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) | Industry, benchmarks & customers |
| 30 | [Real customer problems, NVIDIA and AMD answers](https://vic4code.github.io/high-performance-computing/#/customer-problems/1) | Industry, benchmarks & customers |

## Track 1 · CPU and operating systems

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | What is inside a computer, inside a CPU core, and what the OS does: process, thread, scheduler, context switch (lessons 01–03) | Explain the desk example and predict when a waiting thread can resume. |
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

## Track 4 · CUDA / ROCm ecosystem and GPU clusters

Full notes: [GPU cluster & CUDA/ROCm learning map](GPU-Cluster-CUDA-Learning-Map.md).

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | CUDA vs ROCm ecosystem layers, PMPP and hello-gpu kernels, GPU Gems 2 ch. 35 principles | Write vector add and reduction, measure effective bandwidth, and place the kernel on a roofline. |
| 2 | GPU packages, 8-GPU nodes and 72-GPU racks (H100/B200 vs MI300X/MI355X, NVL72 vs Helios) | Explain HBM capacity as stacks × size and why a full mesh needs collectives to use all links. |
| 3 | Slurm GPU clusters: GRES, topology, srun ranks, containers, health checks, requeue | Write a 2-node sbatch for torchrun and the gres.conf line for NVIDIA or AMD. |
| 4 | Multi-node optimization: affinity, rails, busbw, overlap, stragglers, checkpoint interval | Run nccl-tests or rccl-tests, compare busbw with link speed, and compute a Young checkpoint interval. |

## Track 6 · GPU internals, bottlenecks and the industry

Full notes: [GPU foundations, bottlenecks and industry](GPU-Foundations-Bottlenecks-Industry.md).

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | SMs vs CUs, warps vs wavefronts, SIMT, divergence, occupancy, memory hierarchy (lessons 04–06) | Explain latency hiding without notes and rewrite a divergent branch so a warp stays together. |
| 2 | Product names and the data path from storage to network (lessons 11, 23) | Decode three product names and name the bottleneck for training, prefill and small-batch decode. |
| 3 | Optimization trade-offs (lesson 24) | For one bottleneck, list two fixes with what each gains and costs. |
| 4 | Industry map, benchmarks and customer problems (lessons 28–30) | Read one MLPerf or InferenceX result fairly and map a customer problem to an NVIDIA and an AMD answer. |

## Track 5 · Hands-on labs and interview practice

Question bank: [AI infra / FAE interview prep](AI-Infra-Interview-Prep.md). Labs: [labs/](labs/).

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | Memory estimates and roofline (labs 01, 02) | Explain 16 B per parameter and place two kernels on your own measured roofline. |
| 2 | Collectives, DDP vs FSDP, profiling (labs 05, 07) | Quote busbw and memory per rank from your run; show the all-reduce calls in a trace. |
| 3 | Slurm operations (lab 06) | Run a 2-node job, requeue it from a checkpoint, drain and resume a node. |
| 4 | Inference metrics, POC and TCO (labs 08, 09) | Pick the goodput point under an SLA and fill in the one-page POC report. |
| 5 | GPU-only labs (03, 04) on Colab or AMD Developer Cloud | Measure a fused Triton kernel and fix a warp-size bug after HIPIFY. |

## First review

1. Can you explain what changes when a thread waits?
2. Can you locate the GPU driver and kernel libraries in both a CUDA and a ROCm stack?
3. Can you estimate whether a 70B model fits on one GPU and its ideal single-user decode tok/s from HBM bandwidth?
4. Can you explain when to use Tensor Parallelism vs Pipeline Parallelism vs FSDP?

Materials and published official links checked on 2026-12-05.
