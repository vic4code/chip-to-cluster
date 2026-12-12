---
type: learning
status: active
created: 2026-12-05
updated: 2026-12-05
target_role: "GPU / AI field application engineering (AMD FAE – AI roles)"
tags:
  - learning
  - gpu
  - hpc
  - parallel-computing
  - nvidia
  - amd
  - rocm
  - cuda
  - llm-training
  - llm-inference
  - interview-prep
---

# NVIDIA vs AMD: Complete Notes on GPU Products, HPC Parallel Computing, AI Software Stacks, and Training and Inference Optimization

> **Matching interactive course (High Performance Computing online)**
> - 01. Foundations: [What is inside a computer](https://vic4code.github.io/high-performance-computing/#/machine/1) · [Inside a CPU](https://vic4code.github.io/high-performance-computing/#/cpu-core/1) · [What the operating system does](https://vic4code.github.io/high-performance-computing/#/os-basics/1)
> - 02. GPU Basics: [Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) · [Inside one SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) · [GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) (GPU fundamentals; see [GPU-Foundations-Bottlenecks-Industry.md](GPU-Foundations-Bottlenecks-Industry.md))
> - 03. Request Path: [CUDA, ROCm, and drivers](https://vic4code.github.io/high-performance-computing/#/stack/1)
> - 04. Reading Hardware: [NVIDIA and AMD generations](https://vic4code.github.io/high-performance-computing/#/products/1) · [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1)
> - 02. GPU Basics · 05. Multi-GPU Training · 04. Reading Hardware: [Memory & precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1) · [Two GPUs, one job](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) · [Inside the package](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1)
> - 03. Request Path: [AI software stack: CUDA vs ROCm](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1)
> - 05. Multi-GPU Training: [Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1)
> - 05. Multi-GPU Training: [Pipeline bubbles, from GPipe to DualPipe](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1)
> - 05. Multi-GPU Training: [Training at scale: NeMo vs Primus](https://vic4code.github.io/high-performance-computing/#/training-optimization/1)
> - 06. LLM Inference: [Prefill & decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) · [KV cache engineering](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) · [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1)
> - 07. Serving Engines: [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1)
> - 09. Find & Fix: [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) · [Choose an optimization: the trade-off map](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1)
> - 08. Clusters: [From data center to one GPU lane](https://vic4code.github.io/high-performance-computing/#/datacenter/1) and Clusters & data centers (see [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md))
> - 10. Industry · 09. Find & Fix: [Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) · [Benchmarks](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) · [Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1)
>
> **Goal**: build engineering intuition for AMD and NVIDIA products and their numbers, master large-scale HPC, parallel computing, and the training and inference software stacks, and prepare for roles like **AMD Field Application Engineer – AI (HPC Centre of Excellence)** as well as cloud AI infra / SA interviews.
>
> **Facts checked on**: 2026-12-05 (all official primary links are at the end; every worked example and ratio in the text is marked with its source or labeled as illustrative).

---

## Chapter Architecture Map

```mermaid
flowchart LR
  C1["Ch 1<br/>Product lines and number intuition<br/>GB · TB/s · TFLOPS mental math"] --> C2["Ch 2<br/>AI software stack 1:1 comparison<br/>CUDA vs ROCm 7"]
  C2 --> C3["Ch 3<br/>Microarchitecture and migration<br/>Warp 32 vs Wave 64 · HIPIFY"]
  C3 --> C4["Ch 4<br/>Large-Scale HPC<br/>Parallel computing · networking · fault tolerance"]
  C4 --> C5["Ch 5<br/>Large-scale training optimization<br/>NeMo/Megatron vs Primus"]
  C4 --> C6["Ch 6<br/>Inference optimization and quantization<br/>TRT-LLM/Dynamo vs Quark/AITER"]
  C5 & C6 --> C7["Ch 7<br/>Profiling · Roofline<br/>MLPerf · MLOps"]
  C7 --> C8["Ch 8<br/>Competitive positioning · TCO modeling<br/>10 FAE-AI interview questions"]
```

| Chapter | Topic | What you will know after reading |
| --- | --- | --- |
| [**Ch 1**](#1-product-lines-and-4-mental-math-formulas-that-make-performance-numbers-click) | Product lines and number intuition | Tell H100/H200/B200/B300/Rubin vs MI300X/MI325X/MI355X/MI455X apart instantly, and use 4 mental-math formulas to turn GB, TB/s, and TFLOPS into real-world speed. |
| [**Ch 2**](#2-full-stack-ai-software-comparison-nvidia-cuda-vs-amd-rocm-7) | Full-stack software comparison | One architecture diagram plus a 1:1 comparison table, from the driver all the way up to training and inference orchestration. |
| [**Ch 3**](#3-microarchitecture-compilers-and-cuda--rocm-migration-in-practice) | Microarchitecture and CUDA→ROCm | Understand SM/CU, Warp 32 vs Wavefront 64, LDS, Triton/XLA, and the 5 big pitfalls of a POC migration. |
| [**Ch 4**](#4-large-scale-hpc-and-parallel-computing-fundamentals) | Large-scale HPC parallel computing | Understand scale-up vs scale-out, collective primitives, Ring/Tree All-Reduce, strong/weak scaling, RDMA/RoCEv2, and fault tolerance at 10,000-GPU scale. |
| [**Ch 5**](#5-large-scale-training-optimization-nemo--megatron-vs-primus) | Large-scale training optimization | The single-GPU OOM memory ledger, 5D parallelism (TP/PP/DP/CP/EP), FP8/FP4 training, the MFU formula, NeMo vs ROCm Primus. |
| [**Ch 6**](#6-inference-optimization-tensorrt-llm--dynamo-vs-quark--aiter--vllm--sglang) | Inference optimization and quantization | The math details of **NVFP4 vs MXFP4**, fused engines, continuous batching, Paged/Radix KV, PD disaggregation (NIXL/Mooncake), and speculative decoding. |
| [**Ch 7**](#7-profiling-roofline-mlperf-and-mlops-on-real-clusters) | Profiling, MLPerf, and MLOps | `nsys/ncu` vs `rocprof-sys/rocprof-compute`, a Roofline diagnosis SOP, MLPerf Offline/Server, K8s/OpenShift/Slurm. |
| [**Ch 8**](#8-competitive-positioning-tco-modeling-and-10-amd-fae-ai-interview-questions) | Competitive positioning, TCO, and interviews | How the HBM advantage turns into TCO numbers, entry points for the finance vertical, and answer outlines for 10 frequent FAE-AI interview questions. |
| [**Ch 9**](#9-official-primary-sources) | Official primary sources | Official docs and GitHub projects, all confirmed to return HTTP 200 on 2026-12-05. |

---

## 1. Product Lines and 4 Mental-Math Formulas That Make Performance Numbers Click

Many people memorize pages of GPU spec sheets and still have no feel for them, because they never map **three numbers** to three real questions:
1. **HBM capacity (GB)** → decides "**does the model plus KV cache fit, and how many GPUs do I need**".
2. **HBM bandwidth (TB/s)** → decides "**the maximum number of tokens small-batch decode can produce in 1 second**".
3. **Matrix compute (TFLOPS / PFLOPS)** → decides "**training speed, prefill TTFT, and the ceiling for large-batch inference**".

### 1.1 NVIDIA vs AMD Data Center GPU Generations Compared

> Note: all compute figures are **dense theoretical peak**; with 2:4 structured sparsity the paper numbers are multiplied by 2 again. Specs can differ slightly across server OEMs and air-cooled vs liquid-cooled versions, so always check the latest official datasheet before quoting an RFP.

| Model | Architecture generation | HBM capacity | HBM bandwidth | BF16 / FP16 (Dense) | FP8 (Dense) | FP4 (Dense) | Intra-node interconnect | Typical positioning and one-line memory hook |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **NVIDIA H100 SXM** | Hopper | **80 GB** HBM3 | 3.35 TB/s | 989 TFLOPS | 1,979 TFLOPS | — | NVLink 4 (900 GB/s) | The previous-generation gold standard; 70B BF16 does not fit on one GPU (needs 2). |
| **NVIDIA H200 SXM** | Hopper | **141 GB** HBM3e | 4.8 TB/s | 989 TFLOPS | 1,979 TFLOPS | — | NVLink 4 (900 GB/s) | Same compute as H100; it simply makes HBM bigger and wider to help inference. |
| **NVIDIA B200 / GB200** | Blackwell | **180–192 GB** HBM3e | 8.0 TB/s | 2,250 TFLOPS | 4,500 TFLOPS | **9.0 PFLOPS** (NVFP4/MXFP4) | NVLink 5 (1.8 TB/s, NVL72) | Introduces native FP4 and a single 72-GPU NVLink rack-scale domain. |
| **NVIDIA B300 / GB300** | Blackwell Ultra | **~288 GB** HBM3e | 8.0 TB/s | 2,250–2,500 TFLOPS | 4.5–5.0 PFLOPS | **13.5–15 PFLOPS** | NVLink 5 (1.8 TB/s) | Pushes FP4 compute and HBM to the limit for long-chain reasoning models. Range = HGX B300 (low) to GB300 NVL72 (high), per GPU from NVIDIA's [HGX](https://www.nvidia.com/en-us/data-center/hgx/) and [GB300 NVL72](https://www.nvidia.com/en-us/data-center/gb300-nvl72/) pages (checked 2026-12-10). |
| **NVIDIA Rubin (Vera Rubin)** | Rubin | **288 GB** HBM4 | **19.2 TB/s** | — | — | **35 PF training (dense) / 50 PF inference (sparse)** (NVFP4) | NVLink 6 (3 TB/s) | Next-generation rack-scale platform aimed at very large MoE and agentic inference. |
| **AMD MI300X** | CDNA 3 | **192 GB** HBM3 | **5.3 TB/s** | 1,307 TFLOPS | 2,615 TFLOPS | — | Infinity Fabric (xGMI) | Capacity leader of its generation: one GPU holds 70B BF16 or several small models outright. |
| **AMD MI325X** | CDNA 3 | **256 GB** HBM3e | **6.0 TB/s** | 1,307 TFLOPS | 2,615 TFLOPS | — | Infinity Fabric (xGMI) | HBM3e capacity upgrade of MI300X, aimed at H200 for large-memory inference. |
| **AMD MI355X** | CDNA 4 | **288 GB** HBM3e | **8.0 TB/s** | 2,516 TFLOPS | **5,033 TFLOPS** | **10.1 PFLOPS** (MXFP4) | Infinity Fabric (xGMI) | Officially adds native OCP **MXFP4 / MXFP6**; 8 TB/s bandwidth aimed at Blackwell Ultra. |
| **AMD MI455X / Helios** | CDNA 5 | **432 GB** HBM4 | HBM4 class | — | — | **Up to ~40 PF** (family level) | **UALink** (AMD's spec page says UALink over Ethernet; Helios 72-GPU rack) | Next generation aimed at Rubin: an open-standard UALink 72-GPU scale-up domain. |

> **Remember the CPU too (the JD explicitly lists EPYC)**: AMD server platforms pair **AMD EPYC** with Instinct GPUs (for example, a single 8× MI300X/MI355X node with dual-socket EPYC), which gives plenty of PCIe lanes and lets multiple 400G/800G RDMA NICs attach directly; NVIDIA's rack-scale products use its own Arm CPUs (Grace / Vera), tightly coupled to the GPUs over NVLink-C2C.

### 1.2 4 Mental-Math Formulas That Make Performance Numbers "Click" (Back-of-the-Envelope)

At an interview whiteboard or in a customer meeting, **being able to do these 4 calculations on the spot instantly shows you know your stuff**:

#### Formula 1: Does the model fit? (Inference vs Training)
- **Inference weight size** $\approx \text{parameters } P \times \text{bytes per parameter}$ (BF16 = `2 B`, FP8 = `1 B`, FP4 = `0.5 B`; leave another 20–40% for KV cache and system overhead).
  - **70B model**: BF16 = `140 GB` (H100 80 GB needs **2 GPUs**; MI300X 192 GB **fits on 1**); FP8 = `70 GB`; MXFP4/NVFP4 = `~35–40 GB`.
  - **DeepSeek 671B MoE**: FP8 = `~671 GB` (8 H100 80 GB GPUs give only 640 GB, so it **does not fit** and has to span 2 nodes! Meanwhile 8× MI300X has **1,536 GB** and 8× MI355X has **2,304 GB**, so **a single 8-GPU node fits it easily with plenty of room left for KV cache!**).
- **Training static memory (BF16 + AdamW)** $\approx 16 \times P\text{ bytes}$ (activations not included):
  - **70B training**: weights + gradients + FP32 master + Adam alone take **`1,120 GB` (1.12 TB)**; add activations and you need at least a full 8× 192GB+ node, or sharding across multiple nodes.

#### Formula 2: How many tokens can decode produce in 1 second at most? (Memory Bandwidth Ceiling)
At batch = 1, every time 1 token is generated, the full set of weights has to move from HBM into the compute units once:
$$\text{Ideal max decode speed (tok/s)} \approx \frac{\text{HBM bandwidth (GB/s)}}{\text{model weights (GB)} + \text{KV cache read per step (GB)}}$$
- **Concrete examples**:
  - `Llama 70B (BF16 = 140 GB)` on **MI300X (`5,300 GB/s`)**: theoretical limit $\approx 5300 / 140 \approx \mathbf{38\text{ tok/s}}$ (this is a ceiling; after KV cache reads and kernel efficiency the real number is clearly lower, so trust measurements).
  - The same model compressed to **MXFP4 (`~38 GB` including scales)** on **MI355X (`8,000 GB/s`)**: the theoretical limit jumps to $8000 / 38 \approx \mathbf{210\text{ tok/s}}$!
  - **Intuitive takeaway**: if single-user interaction feels slow → **shrink the weights (quantize)** or **buy more HBM bandwidth (TB/s)**; piling on TFLOPS alone cannot rescue batch=1 decode!

#### Formula 3: When do you go from "bandwidth-bound" to "compute-bound"? (Roofline Ridge Point)
$$\text{Hardware ridge point (arithmetic intensity threshold)} = \frac{\text{peak compute (TFLOPS)}}{\text{HBM bandwidth (TB/s)}}\quad (\text{unit: FLOPs / Byte})$$
- **Concrete example (MI355X or B200 FP8)**:
  - Peak FP8 compute is about `~4,500–5,000 TFLOPS` and HBM bandwidth is `8.0 TB/s` → ridge point $\approx \mathbf{560\text{–}625\text{ FLOPs/Byte}}$!
  - In FP8 each weight takes `1 Byte`, and one multiply-add (FMA) counts as `2 FLOPs`:
    - **Batch = 1 decode**: read `1 Byte` of weight and do only `2 FLOPs` → arithmetic intensity = **`2`** (far below `600`, so **more than 99% of GPU compute sits idle!**)
    - **Batch = 256 decode** (or a prefill that takes 512 prompt tokens at once): the same 1 weight is read only once but multiplied by 256 tokens → arithmetic intensity $\approx \mathbf{512}$, approaching the ridge point and really lighting up the Tensor/Matrix Cores!
  - **Intuitive takeaway**: this is why inference systems work so hard on **continuous batching** and **speculative decoding**: **amortize "reading the weights once" over more tokens!**

#### Formula 4: How slow is cross-GPU communication? (Turning bandwidth into time)
Take sending a **1 GB** tensor as the example (ideal one-way transfer time, excluding protocol and latency overhead):

| Transfer path | Typical bandwidth (approx. one-way) | Ideal time for 1 GB | Which parallelism strategy belongs here? |
| --- | --- | --- | --- |
| **On-GPU HBM** | 5,000 – 8,000 GB/s | **~0.13 – 0.2 ms** | Single-GPU matrix compute and KV reads |
| **Intra-node NVLink + NVSwitch** (H100 / B200) | 450 / 900 GB/s one-way per GPU (0.9 / 1.8 TB/s bidirectional); through NVSwitch, **any two GPUs get full bandwidth** | **~1 – 2 ms** | **Tensor parallelism (TP)**, intra-node EP |
| **Intra-node xGMI / Infinity Fabric** (MI300X / MI355X 8 GPUs) | **Fully connected mesh**: each GPU pair has only 1 direct link; on MI300X each link is about 64 GB/s one-way (AMD spec: 128 GB/s bidirectional; 7 links total 896 GB/s bidirectional); on MI355X each link is 144 GB/s (AMD's spec page does not state the direction, treated as bidirectional like MI300X; checked 2026-12-05) | MI300X point-to-point between a single pair **~16 ms** (MI355X about 14 ms); collectives using all 7 links at once take about **~2 ms** | TP (relies on RCCL driving all links at once), intra-node EP |
| **Inter-node 400G/800G RDMA (IB / RoCEv2)** | 50 – 100 GB/s (single port) | **~10 – 20 ms** | **Pipeline parallelism (PP)**, **DP/FSDP**, KV transfer for PD disaggregation |
| **Plain PCIe Gen5 x16** | ~64 GB/s (often ~50 GB/s measured) | **~20 ms** | Host ↔ GPU data movement (never let TP fall back to PCIe by mistake!) |

> **The one-glance version**: on-GPU HBM is **50–100×** faster than the inter-node network, and intra-node NVLink (or xGMI collectives using all links) is **~10×** faster than a single-port inter-node network. That is the physical law behind every large distributed architecture. **A detail AMD interviews always test**: xGMI is a mesh, not a switch, so point-to-point traffic can only use one link; TP/EP performance therefore depends on whether RCCL can drive all 7 links at once.

---

## 2. Full-Stack AI Software Comparison: NVIDIA CUDA vs AMD ROCm 7

From calling a Transformer block in Python to the matrix units on the GPU die producing the result, both vendors follow the same layered approach, but **their integration strategies differ**:
- **NVIDIA**: highly vertically integrated, from hardware (Blackwell / Rubin) and proprietary formats (NVFP4) to training (NeMo + Megatron-Core), inference (TensorRT-LLM), and cluster orchestration (Dynamo).
- **AMD (ROCm 7 era)**: open drivers at the bottom (upstream Linux `amdgpu`) and open standards (OCP MXFP4, HIP, UALink / Ultra Ethernet), plus official deep-optimization layers (**AITER**, **Composable Kernel**, **Quark**, **Primus**), tightly integrated with the mainstream open-source engines (**PyTorch / vLLM / SGLang / Mooncake**).

```mermaid
flowchart TB
  subgraph Top["Shared upper layer (High-Level Entry)"]
    App["PyTorch / JAX / TensorFlow / Hugging Face / Triton"]
  end

  subgraph NV["NVIDIA CUDA ecosystem"]
    NV_Train["Training suite: NeMo + Megatron-Core + NeMo-RL"]
    NV_Inf["Inference and orchestration: Model Optimizer → TensorRT-LLM → NVIDIA Dynamo (+ NIXL)"]
    NV_Ops["Kernels and fused ops: CUTLASS · Transformer Engine · FlashAttention"]
    NV_Lib["Math and communication libraries: cuBLASLt · cuDNN · NCCL · NVSHMEM"]
    NV_RT["Runtime and driver: CUDA Runtime · libcuda · nvidia.ko"]
    NV_HW["Hardware: Tensor Cores · HBM3e/HBM4 · NVLink / NVSwitch · InfiniBand / Spectrum-X"]
  end

  subgraph AMD["AMD ROCm 7 ecosystem"]
    AMD_Train["Training suite: ROCm Primus (Primus-LM · Primus-Turbo · Primus-SaFE)"]
    AMD_Inf["Inference and orchestration: AMD Quark → vLLM / SGLang (+ AITER) → NIXL / Mooncake / MoRI"]
    AMD_Ops["Kernels and fused ops: Composable Kernel (CK) · AITER · ROCm Transformer Engine"]
    AMD_Lib["Math and communication libraries: hipBLASLt · MIOpen · RCCL · rocSHMEM"]
    AMD_RT["Runtime and driver: HIP Runtime · ROCr · amdgpu (Linux Upstream)"]
    AMD_HW["Hardware: Matrix Cores · HBM3e/HBM4 · Infinity Fabric (xGMI) / UALink · RoCEv2 / UEC / IB"]
  end

  App --> NV_Train & NV_Inf
  App --> AMD_Train & AMD_Inf
  NV_Train & NV_Inf --> NV_Ops --> NV_Lib --> NV_RT --> NV_HW
  AMD_Train & AMD_Inf --> AMD_Ops --> AMD_Lib --> AMD_RT --> AMD_HW
```

### 2.1 Full-Stack 1:1 Component Comparison

| Layer | Responsibility | NVIDIA | AMD ROCm | Key line for a customer POC / interview |
| --- | --- | --- | --- | --- |
| **Linux kernel driver** | Device management, memory mapping, command queues | `nvidia.ko` (including open-gpu-kernel-modules) | **`amdgpu`** (merged directly into the upstream mainline Linux kernel) | The driver sets up queues and mappings; it does not run the matrix multiplies. |
| **Runtime and low-level API** | Asynchronous stream scheduling, GPU execution environment | **CUDA Runtime (`libcudart`) + `libcuda`** | **HIP Runtime + ROCr (HSA Runtime)** | Kernel launches are asynchronous to the host; returning does not mean the work is done. |
| **Compilers and cross-platform languages** | Compile kernels to machine code | `nvcc` → PTX → SASS; **Triton** / `torch.compile` / XLA | `hipcc` (LLVM-AMDGPU) → CDNA ISA; **Triton** / `torch.compile` / XLA | Using PyTorch + Triton greatly lowers cross-platform porting cost. |
| **Lightweight GEMM library** | Mixed-precision matrix multiply (with fused epilogues) | **cuBLASLt** | **hipBLASLt** | The foundation under the heaviest operators in LLM prefill/decode. |
| **Deep learning primitives library** | Conv, Norm, Softmax, Attention | **cuDNN** (including cuDNN Graph) | **MIOpen** | Hardware-tuned implementations of common neural network layers. |
| **Kernel template library** | C++ templates for custom high-performance fused operators | **CUTLASS** (including CuTe) | **Composable Kernel (CK)** | The low-level tool for writing custom GEMM / FlashAttention / quantization operators. |
| **GenAI fused-operator engine** | Pre-fused fast modules for LLM / MoE | **Transformer Engine** + TensorRT-LLM kernels | **AITER** (AI Tensor Engine for ROCm) + ROCm TE | Fuses RMSNorm, RoPE, Attention, and MoE to save HBM round trips. |
| **Collective communication library** | All-Reduce, All-Gather, Reduce-Scatter, All-to-All | **NCCL** | **RCCL** | Highly compatible APIs; underneath, Ring / Tree algorithms are chosen by topology. |
| **Fine-grained remote memory (PGAS)** | GPU-initiated cross-GPU reads/writes that bypass the CPU | **NVSHMEM** (supports DeepEP) | **rocSHMEM** | The core of low-latency sparse MoE expert routing (All-to-All). |
| **Large-scale training framework** | 5D parallelism, fault tolerance, pretraining through RL alignment | **NeMo Framework** + **Megatron-Core** + **NeMo-RL** | **ROCm Primus** (`Primus-LM` / `Primus-Turbo` / `Primus-SaFE`) | Packages distributed parallelism, low-precision operators, and cluster fault tolerance into reproducible recipes. |
| **Model quantization tools** | PTQ / QAT compression to FP8 / FP4 | **TensorRT Model Optimizer (ModelOpt)** | **AMD Quark** | Compresses weights and calibrates scaling factors; Quark also supports dynamic requantization at load time. |
| **Inference engine** | Maximum tok/s and low latency on a single node / single instance | **TensorRT-LLM** (vLLM / SGLang also supported) | **vLLM / SGLang** (deeply integrated with **AITER + CK + QuickReduce**) | Continuous batching, Paged/Radix KV, CUDA/HIP Graph. |
| **Cluster inference orchestration and KV transfer** | PD disaggregation, KV-aware routing, multi-tier caching | **NVIDIA Dynamo** + **NIXL** | **NIXL / Mooncake / MoRI** (MoRI is AMD's RDMA communication / transfer library) + SGLang HiCache / vLLM Connector | Splits prefill and decode into separate pools and moves the KV cache quickly across nodes. |
| **Profiler** | System timeline and kernel hardware counters | **Nsight Systems (`nsys`)** + **Nsight Compute (`ncu`)** | **ROCm Systems Profiler (`rocprof-sys`)** + **`rocprofv3`** + **`rocprof-compute` (Omniperf)** | Check occupancy, HBM bandwidth, L2/LDS hit rates, and the Roofline. |
| **Cluster and MLOps middleware** | Container scheduling, GPU exposure, health monitoring | NVIDIA GPU Operator + DCGM + Slurm | AMD GPU Operator / `k8s-device-plugin` + `amd-smi` + Slurm | Required for bringing up enterprise K8s / OpenShift / HPC clusters. |

---

## 3. Microarchitecture, Compilers, and CUDA → ROCm Migration in Practice

### 3.1 Differences in the Hardware Execution Model (Must-Know for Writing Kernels or Reading Profilers)

| Concept | NVIDIA (Hopper / Blackwell / Rubin) | AMD Instinct (CDNA 3 / CDNA 4) | Practical impact |
| --- | --- | --- | --- |
| **Core compute unit** | **SM** (Streaming Multiprocessor) | **CU** (Compute Unit) | The basic unit for scheduling and occupancy analysis. |
| **Smallest SIMT lockstep group** | **Warp = 32 threads** | **Wavefront = 64 threads** (CDNA) | **The number one migration pitfall!** Warp shuffle / ballot bitmasks hard-coded to `32` or `0xffffffff` give wrong results on AMD; use `warpSize` and a `uint64_t` mask. |
| **Matrix acceleration engine** | **Tensor Core** | **Matrix Core (MFMA)** | Determines peak BF16 / FP8 / FP4 TFLOPS. |
| **On-chip shared fast memory** | **Shared Memory** (configurable, shared with L1) | **LDS** (Local Data Share) | FlashAttention and GEMM tiling both depend on it to keep data on chip and cut HBM traffic; bank conflicts and capacity limits differ, so tile sizes need retuning. |
| **Register file** | Dedicated register file per SM | **VGPR (vector) + SGPR (scalar) + AGPR (matrix accumulation)** | CDNA additionally separates SGPRs (scalar registers: all 64 lanes of a wavefront share one value, and each wavefront has its own copy) and AGPRs (MFMA accumulation); too much register pressure lowers occupancy or causes register spills. |

### 3.2 Compiler and Framework Execution Paths

1. **PyTorch Eager → `torch.compile` (TorchInductor) → Triton**:
   - High-level operators go through `TorchInductor`, which automatically fuses elementwise / reduction ops and generates **Triton** kernels; the Triton backend then lowers them to **PTX (NVIDIA)** or **LLVM AMDGPU ISA (AMD)**.
   - The fastest GEMM / MLA / MoE operators still call `cuBLASLt`/`CUTLASS` or `hipBLASLt`/`CK`/`AITER`.
2. **JAX / TensorFlow → OpenXLA**:
   - **XLA** does whole-graph compilation and operator fusion; AMD also supports MaxText (JAX) and TorchTitan (PyTorch) in **Primus-LM** and the official ROCm stack.

### 3.3 Customer POC: Three CUDA → ROCm Migration Paths and 5 Big Pitfalls

1. **Path 1 — zero-code-change framework-level migration (top priority; most standard PyTorch / vLLM / SGLang models take this path)**: switch to the official ROCm containers (`rocm/pytorch`, `rocm/vllm`, `rocm/sglang`); model weights and Python scripts barely change.
2. **Path 2 — Triton / PyTorch custom op migration**: check tile size, `num_warps` (because Wavefront=64, the same thread count maps to half as many wavefronts as NVIDIA warps), and the LDS limit.
3. **Path 3 — source-level migration (`HIPIFY`)**: use `hipify-perl` / `hipify-clang` to convert `.cu` to `.hip` (`cudaMalloc` → `hipMalloc`).
   - **5 pitfalls to check**: ① **warp size hard-coded to 32**; ② **inline PTX assembly** (rewrite with CK / hipBLASLt / MFMA); ③ **proprietary NVFP4 checkpoints** (MI355X's native format is MXFP4; no official documentation has been found yet for the claim "SGLang + Quark converts NVFP4 online", still to be verified); ④ **leftover NCCL / NUMA / RoCEv2 settings**; ⑤ **HIP Graph capture broken by dynamic shapes or host syncs**.

---

## 4. Large-Scale HPC and Parallel Computing Fundamentals

> Maps to the JD's **HPC Centre of Excellence (HPC CoE)**: on large clusters (hundreds to tens of thousands of GPUs), **computing fast is only the entry ticket; the real bar is coordinating thousands of GPUs into one "supercomputer"**.

### 4.1 Scale-Up vs Scale-Out: Two Topology Tiers

```mermaid
flowchart TB
  subgraph Rack["Scale-up domain (8 GPUs per node / 72 GPUs per rack)"]
    G0["GPU 0"] <-->|"NVLink / xGMI / UALink<br/>High bandwidth · ultra-low latency"| G1["GPU 1"]
    G1 <--> G2["GPU 2 ... GPU 7 / 71"]
  end
  subgraph Cluster["Scale-out domain (across nodes / racks: hundreds to tens of thousands of GPUs)"]
    N0["Node / Rack A"] <-->|"InfiniBand / RoCEv2 / Ultra Ethernet<br/>GPU-Direct RDMA (multiple 400G/800G NICs)"| N1["Node / Rack B"]
  end
  Rack -.-> Cluster
```

- **Scale-up**: put more GPUs into the same ultra-fast memory interconnect domain (such as a single 8× MI355X node over Infinity Fabric, or a 72-GPU rack-scale NVIDIA NVL72 / AMD Helios UALink). Inside the domain you can run **TP (tensor parallelism)** and frequent fine-grained synchronization directly.
- **Scale-out**: high-speed network switches (fat-tree / rail-optimized topologies) connect tens to thousands of nodes to run **DP/FSDP, PP, cross-node EP**, and KV movement for distributed inference.

### 4.2 The 5 HPC Collective Primitives You Must Know (NCCL / RCCL / MPI)

| Primitive | What it does, in plain words | Where it shows up in LLM training / inference |
| --- | --- | --- |
| **`All-Reduce`** | Each GPU has its own partial result; everything is summed (or averaged) and **every GPU gets the exact same final total**. | DDP gradient sync, **per-layer TP output sync**. |
| **`Reduce-Scatter`** | Sum first, but send each GPU back only its own shard (each GPU ends up with $1/N$). | **ZeRO-2/3 / FSDP gradient sharding**, sequence parallelism. |
| **`All-Gather`** | Each GPU contributes its $1/N$ shard, and every GPU assembles the full tensor. | **FSDP gathering full weights for the forward pass**, sequence parallelism. |
| **`All-to-All`** | Each GPU sends different data chunks to different target GPUs (a personalized big shuffle). | Token dispatch and combine in **MoE expert parallelism (EP)**, Ulysses CP. |
| **`Broadcast` / `P2P Send-Recv`** | One-to-many broadcast of initial weights, or point-to-point to the next stage. | Passing activations across stages in **pipeline parallelism (PP)**, **KV transfer in PD disaggregation**. |

> **Ring vs Tree All-Reduce: which one?**
> - **Ring**: each GPU sends only to the next one, giving **bandwidth utilization closest to the theoretical limit** (traffic $2\frac{N-1}{N} \cdot \text{Size}$); best for **large tensors (> several MB)**; the downside is latency that grows linearly with the GPU count $N$.
> - **Tree**: latency grows only with $\log N$, so it suits latency-sensitive communication with **small tensors and very high GPU counts**. NCCL / RCCL switch algorithms automatically based on message size and node count.

### 4.3 Strong Scaling vs Weak Scaling (Essential for Customer Performance Projections)

- **Strong scaling (Amdahl's Law)**: **total work is fixed** (for example, global batch size stays the same); going from 8 to 64 GPUs, you hope wall-clock time drops to $1/8$.
  - **Real bottleneck**: each GPU gets less compute, but communication and sync overhead does not shrink proportionally → scaling efficiency drops as the GPU count rises (with a per-GPU batch that is too small, compute is not even saturated).
- **Weak scaling (Gustafson's Law)**: **work per GPU is fixed**; with 8× the GPUs the global batch also grows 8×, and you check whether total throughput (tokens/sec) gets close to 8×.
  - **Real bottleneck**: inter-node network bandwidth, collective latency, and tail latency (stragglers: if just 1 out of 1,000 GPUs throttles or drops packets, the other 999 all wait for it at the barrier!).

### 4.4 Low-Level Network and System Tuning: RDMA, NUMA, and Fault Tolerance at 10,000-GPU Scale

1. **GPU-Direct RDMA (InfiniBand vs RoCEv2 / Ultra Ethernet)**:
   - Lets the NIC read and write GPU HBM directly and put the data on the wire, **completely bypassing the host CPU and main-memory copies** (AMD supports this through Linux `amdgpu` DMA-BUF).
   - **RoCEv2 (RDMA over Converged Ethernet) pitfall in practice**: Ethernet drops packets by default, and RDMA is extremely sensitive to packet loss! When deploying a multi-node ROCm cluster, switches and NICs must be correctly configured with **PFC (Priority Flow Control) + ECN (Explicit Congestion Notification) + DCQCN**, or cross-node `rccl-tests` bandwidth will collapse.
2. **NUMA and PCIe affinity (critical on EPYC systems!)**:
   - A dual-socket EPYC server has multiple NUMA nodes (at least one per socket; the NPS setting can subdivide further). If GPU 0 sits on socket 0's PCIe switch but a CPU thread on socket 1 feeds it data, or RDMA goes through socket 1's NIC, traffic has to cross the inter-CPU link and latency spikes. Before going live, always pin affinity correctly with `numactl` / `amd-smi topology` (the older `rocm-smi --showtopo` is being phased out) / `nvidia-smi topo -m`.
3. **Fault tolerance and checkpointing at 10,000-GPU scale (a real HPC CoE pain point)**:
   - With 99.9% per-GPU health, multiplied across 4,000 GPUs, you may hit an HBM ECC error, optical module flapping, or a node crash every few hours on average.
   - Modern large-scale training frameworks (such as AMD **Primus-SaFE** and NVIDIA Resiliency) must support **asynchronous checkpointing (write to local CPU DRAM / NVMe first, then flush to object storage in the background)**, **automatic health pre-checks**, and **fast takeover by hot-spare nodes** to protect goodput (the fraction of time spent on useful training).

---

## 5. Large-Scale Training Optimization: NeMo / Megatron vs Primus

### 5.1 NVIDIA and AMD Training Stacks in Depth

| Layer | NVIDIA training stack | AMD training stack | Core function |
| --- | --- | --- | --- |
| **End-to-end suite** | **NVIDIA NeMo Framework** | **ROCm Primus** | Packages recipes for data preprocessing, pretraining, SFT, evaluation, and alignment. |
| **Distributed engine layer** | **Megatron-Core** (the Megatron-LM core library) | **Primus-LM** (integrates Megatron-LM, TorchTitan, MaxText) | Implements 5D parallelism, communication overlap, and efficient scheduling. |
| **Low-precision and acceleration operator layer** | **Transformer Engine (TE)** + FlashAttention | **Primus-Turbo** + **AITER** + **ROCm Transformer Engine** | FP8 / FP4 dynamically scaled GEMM, fused Attention / Norm / MoE. |
| **Post-training and alignment (RL)** | **NeMo-RL** (supports GRPO, DPO, PPO, and more) | **Primus-LM** + community / AMD RL frameworks (such as `vime`, verl on ROCm) | Handles the closed loop of rollout generation and policy updates for reasoning models. |
| **Cluster fault tolerance and scheduling** | Base Command / Run:ai / Slurm + Resiliency | **Primus-SaFE** (topology-aware scheduling + fault tolerance) | Detects bad GPUs during long 10,000-GPU runs and recovers quickly from checkpoints. |

### 5.2 Model Parallelism vs Data Parallelism in Depth (How Are the Matrices Split, and How Much Memory Is Saved?)

> Further reading: Hugging Face's [The Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook) uses interactive diagrams and more than 4,100 experiments (up to 512 H100s) to walk through DP, ZeRO, TP, SP, CP, PP, and EP, and gives a three-step configuration method: "fit in memory first → reach the target batch size → raise throughput". See the summary in [GPU cluster learning map §2.6](GPU-Cluster-CUDA-Learning-Map.md#26-the-ultra-scale-playbook-hugging-face-nanotron-team).

Beginners in distributed training most often mix up **data parallel** and **model parallel**. The one-line distinction:
- **Data parallel (DP / DDP / ZeRO / FSDP)**: **split the data (the batch)**. Each GPU computes different input samples, then gradients are synchronized.
- **Model parallel (TP / PP / EP)**: **split the model itself (weight matrices, layers, experts)**. Required when the model does not fit on one GPU or when you want to cut per-request latency.

#### ① Evolution of Data Parallel: DDP vs ZeRO-1 / 2 / 3 (FSDP)
Take $N$ GPUs with mixed-precision AdamW (static state $16\Phi = 2\Phi\text{ weights} + 2\Phi\text{ gradients} + 12\Phi\text{ FP32 optimizer}$) as the example:

| Strategy | What each GPU stores | Static memory per GPU | Extra communication cost |
| --- | --- | --- | --- |
| **DDP (classic data parallel)** | Full weights + gradients + optimizer | $16\Phi$ (no savings) | 1× gradient `All-Reduce` |
| **ZeRO-1** | Optimizer split $1/N$, everything else full | $4\Phi + 12\Phi/N$ | About the same as DDP |
| **ZeRO-2** | Optimizer + gradients both split $1/N$ | $2\Phi + 14\Phi/N$ | Gradient `Reduce-Scatter` + `All-Gather` of updated weights |
| **ZeRO-3 / PyTorch FSDP** | **Weights, gradients, and optimizer all split $1/N$** | **$16\Phi / N$** (8 GPUs save 8× outright!) | 1 extra weight `All-Gather` each in forward and backward (can be hidden by overlapping with compute) |

#### ② Tensor Parallelism (TP, Intra-Layer Model Parallelism: the Classic Megatron-LM Split)
Why does the Megatron-LM two-layer MLP ($Y = \text{GeLU}(XA) \cdot B$) need only **1 `All-Reduce`** instead of 2?

```mermaid
flowchart LR
  X["Input X (replicated on GPU 0 & 1)"] --> A0["GPU 0: Column-Parallel A0<br/>compute Y0 = GeLU(X·A0)"]
  X --> A1["GPU 1: Column-Parallel A1<br/>compute Y1 = GeLU(X·A1)"]
  A0 --> B0["GPU 0: Row-Parallel B0<br/>compute Z0 = Y0·B0"]
  A1 --> B1["GPU 1: Row-Parallel B1<br/>compute Z1 = Y1·B1"]
  B0 & B1 --> AR["1 All-Reduce (NVLink / xGMI)<br/>Z = Z0 + Z1"]
```

- **The first layer (column-parallel) splits by columns, $A = [A_0 \mid A_1]$**: because GeLU is elementwise, the two GPUs compute $Y_0, Y_1$ independently, **with no communication at all**!
- **The second layer (row-parallel) splits by rows, $B = \begin{bmatrix} B_0 \\ B_1 \end{bmatrix}$**: after each GPU computes its partial product $Z_0, Z_1$, **1 `All-Reduce`** sums them into the full $Z$!
- **Attention layers work the same way**: split the multi-head attention heads evenly across GPUs (for example, 64 heads over 8 GPUs, 8 heads each), then do 1 `All-Reduce` after the output projection.
- **Limitation**: each layer (Attention + MLP) needs 2 frequent `All-Reduce`s in total, so **TP must stay inside the fast NVLink / xGMI domain of a single node**.

#### ③ Pipeline Parallelism (PP, Inter-Layer Model Parallelism) and the 1F1B Bubble
- Split an 80-layer model into 4 stages (GPU 0 handles L1–20, GPU 1 handles L21–40…), **sending activations with P2P `Send/Recv` only at stage boundaries**; communication volume is very low, so it is the best fit across nodes.
- **Pain point (pipeline bubble)**: with a single batch, stage 1 has to wait until stage 0 finishes, and the other GPUs all sit idle.
- **Fix**: split a batch into $M$ micro-batches (such as $M \ge 4 \times \text{Stages}$); the bubble fraction is about $(P-1)/M$ ($P$ is the number of stages), so the larger $M$, the smaller the bubble. **1F1B (One Forward One Backward)** has the same $(P-1)/M$ bubble as GPipe; what it saves is activation memory (fewer micro-batches in flight at once). To cut the bubble further you need **Interleaved 1F1B** (each GPU holds $v$ virtual stages, cutting the bubble to about $1/v$) or **Zero-Bubble** scheduling.

#### ④ 5D Parallelism Overview Matrix

| Parallel dimension | What it splits | Main communication primitive | Recommended placement | Core trade-off |
| --- | --- | --- | --- | --- |
| **DP / ZeRO / FSDP** (data parallel) | Splits the batch; ZeRO-1/2/3 and FSDP further shard optimizer, grads, and weights | `All-Reduce` or `Reduce-Scatter` + `All-Gather` | Outermost tier, across nodes | Scales best; ZeRO-3 / full-shard FSDP saves memory but adds a weight All-Gather that must overlap with compute. |
| **TP + SP** (tensor + sequence parallel) | Splits single-layer matrices (MLP / attention heads); SP splits the sequence dimension of LayerNorm/Dropout | Frequent `All-Reduce` before and after each layer (SP uses `All-Gather` + `Reduce-Scatter` instead) | **Strictly within a single node / scale-up domain** (NVLink / xGMI) | Reduces per-GPU weights and activations, but TP across nodes gets dragged down by network latency. |
| **PP** (pipeline parallel) | Splits layers into multiple stages | Activations passed only at stage boundaries (P2P `Send/Recv`) | Across nodes | Very low communication, but has the **pipeline bubble (idle time)**; reduce it with **1F1B / Interleaved / Zero-Bubble**. |
| **CP** (context parallel) | Splits along long sequences (such as 128K–1M context) | Ring Attention (P2P KV rotation) or DeepSpeed Ulysses (`All-to-All`) | Within a node or across high-bandwidth nodes | Solves activation blowup on very long sequences and lets attention KV transfer overlap with compute. |
| **EP** (expert parallel, MoE only) | Distributes different experts across different GPUs | Sparse token routing **`All-to-All`** (**DeepEP / NVSHMEM** vs **RCCL / rocSHMEM**) | Within a node or a fast RDMA domain | Sets the MoE (such as DeepSeek) throughput ceiling; the biggest risks are **load imbalance (hot experts getting congested)** and communication latency. |

### 5.3 Core Training Performance Tuning and the MFU Formula

1. **Low-precision training (BF16 → FP8 → NVFP4 / MXFP4)**: use **Transformer Engine** or **Primus-Turbo** for low-precision GEMM + dynamic scaling, keeping **FP32 master weights** to ensure convergence.
2. **Selective activation checkpointing**: recompute only layers that are cheap to compute but take a lot of memory (such as Attention/Norm), and keep the expensive GEMM outputs.
3. **Compute–communication overlap**: chunk TP / FSDP / EP communication and overlap it with matrix multiplies on different streams.
4. **MFU (Model FLOPs Utilization)**:
   $$\text{MFU} = \frac{\text{measured useful model FLOPs per second (excluding recomputation)}}{\text{GPU theoretical peak FLOPs at that precision}}$$
   - A dense Transformer needs about $6N$ FLOPs per token for training ($N$ is the active parameter count; for long sequences add the attention term $12 L H S$). Public reference: Meta reported a BF16 MFU of about **38–43%** training Llama 3 405B (up to 16K H100s) ([The Llama 3 Herd of Models](https://arxiv.org/abs/2407.21783)). MFU varies a lot with model, sequence length, precision, and cluster size; if yours is clearly below comparable public numbers, check communication, bubbles, or data IO first.

---

## 6. Inference Optimization: TensorRT-LLM / Dynamo vs Quark / AITER / vLLM / SGLang

```mermaid
flowchart LR
  M["Original weights (BF16/FP8)"] --> Q["1. Quantization<br/>NV: ModelOpt (NVFP4/FP8)<br/>AMD: Quark (MXFP4/FP8)"]
  Q --> E["2. Fused engine and graph capture<br/>NV: TensorRT-LLM (CUDA Graph)<br/>AMD: vLLM/SGLang + AITER + CK (HIP Graph)"]
  E --> B["3. Dynamic scheduling and KV reuse<br/>In-Flight Batching<br/>Paged / Radix Attention"]
  B --> PD["4. Disaggregated PD serving<br/>Prefill pool ──(NIXL / Mooncake)──▶ Decode pool"]
  PD --> R["5. Cluster routing and speculative decoding<br/>NV: Dynamo + EAGLE-3<br/>AMD: SGLang Router / HiCache + MTP"]
```

### 6.1 The Deep-Dive Comparison: NVFP4 vs MXFP4 (a Must-Know Inference Question in 2026!)

Both use 4-bit floating-point `E2M1` elements ($\pm\{0, 0.5, 1, 1.5, 2, 3, 4, 6\}$); the key difference is the **microscaling granularity and scale format**:

| Spec item | **NVFP4** (NVIDIA proprietary design) | **MXFP4** (OCP Open Compute open standard) |
| --- | --- | --- |
| **Block size** | **16 elements** share 1 scale | **32 elements** share 1 scale |
| **Block scale format** | **FP8 (`E4M3`)** (3-bit mantissa, allows non-power-of-2 fine adjustment) | **`E8M0`** (exponent only, no mantissa, **strictly locked to $2^n$**) |
| **Global tensor scale** | **Yes (FP32)**, 1 per tensor | **No** (handled entirely by block scales) |
| **Effective bits per element** | **~4.5 bits / element** | **4.25 bits / element** (8 extra bits per 32 elements) |
| **Outlier robustness** | Better: half the block size plus a finely adjustable `E4M3` scale gives lower MSE | More sensitive to outliers; in practice often paired with rotation / SmoothQuant / AutoRound calibration |
| **Native hardware support** | **NVIDIA Blackwell / Rubin** (natively supports both NVFP4 and MXFP4) | **AMD Instinct MI355X (CDNA 4)** and **NVIDIA Blackwell / Rubin** |
| **Cross-platform compatibility approach** | NVIDIA-ecosystem checkpoints (ModelOpt) mostly output NVFP4 by default | AMD ROCm uses **SGLang + AMD Quark** to quantize to MI355X's native **MXFP4** (no official documentation has been found yet for the claim "NVFP4 is converted to MXFP4 online at load time", still to be verified) |

### 6.2 Five Inference Acceleration Techniques Broken Down

1. **Operator fusion and CUDA / HIP Graph**: `TensorRT-LLM` or `vLLM / SGLang + AITER + CK` fuse RMSNorm, RoPE, QKV, FlashAttention/MLA, and MoE GEMM, and use graphs to record the decode loop, eliminating Python launch overhead.
2. **In-flight / continuous batching**: scheduling granularity is a single token iteration; as soon as a request emits EOS, a new request is inserted on the next step.
3. **PagedAttention vs RadixAttention**: PagedAttention eliminates memory fragmentation from contiguous KV; **RadixAttention (SGLang)** caches shared prefixes in a radix tree (agent system prompts, multi-turn history, RAG documents), and a hit skips the repeated prefill.
4. **Disaggregated prefill–decode (PD) architecture**: separate the compute-heavy **prefill pool** from the bandwidth-heavy **decode pool** so long inputs do not block live streaming users (head-of-line blocking); once prefill computes the KV, it is written quickly to decode nodes via **NIXL / Mooncake / MoRI** (NVLink / RoCEv2 RDMA).
5. **KV-aware routing, multi-tier KV offload, and speculative decoding**: **NVIDIA Dynamo** or **SGLang Router** sends follow-up requests to nodes that already hold hot KV, and cold KV is offloaded to CPU DRAM / NVMe SSD; **EAGLE-3 / Multi-Token Prediction** first guesses several draft tokens so the main model reads the weights once to verify multiple tokens, breaking straight through the decode bandwidth wall.

---

## 7. Profiling, Roofline, MLPerf, and MLOps on Real Clusters

### 7.1 Profiler Toolchains 1:1

| Analysis level | Problems to catch | NVIDIA tools | AMD ROCm tools |
| --- | --- | --- | --- |
| **System-level timeline (trace)** | CPU launch bubbles, DataLoader stalls, NCCL/RCCL sync waits, H2D transfers | **Nsight Systems (`nsys`)** + PyTorch Profiler | **ROCm Systems Profiler (`rocprof-sys`)** + **`rocprofv3`** + PyTorch Profiler |
| **Deep hardware profiling of a single kernel** | Roofline (compute vs HBM bandwidth), L1/L2/Shared(LDS) hit rates, occupancy, register spills, bank conflicts | **Nsight Compute (`ncu`)** | **`rocprof-compute` (formerly Omniperf)** |
| **Real-time hardware health and power monitoring** | GPU utilization, memory, temperature, power, PCIe/link errors, ECC | `nvidia-smi` + **DCGM** | **`amd-smi`** + AMD Device Metrics Exporter |

### 7.2 Roofline Bottleneck Diagnosis SOP (a 4-Step Method for FAE Customer Sites)

1. **Check the timeline (`rocprof-sys` / `nsys`)**: gaps between kernels → **CPU / launch overhead** (enable HIP/CUDA Graph, remove `.item()` syncs); long stretches stuck in RCCL/NCCL → **communication bottleneck** (check PCIe vs xGMI, RoCEv2 PFC/ECN, compute–communication overlap).
2. **Check the Roofline slope region (memory-bandwidth-bound)**: HBM bandwidth saturated but compute low → **operator fusion (AITER / CK / TE)**, **lower precision (FP8 / MXFP4)**, **bigger batches / speculative decoding**.
3. **Check the Roofline flat region (compute-bound)**: Matrix/Tensor Cores saturated → confirm that lower precision and the best math libraries (`hipBLASLt` / `cuBLASLt`) are enabled.
4. **Neither saturated (latency / occupancy-bound)**: check **VGPR/AGPR register spills**, **LDS bank conflicts**, and misaligned matrix dimensions (not aligned to 64/128/256).

### 7.3 MLPerf Benchmarking and MLOps (K8s / OpenShift / Slurm / KVM)

- **MLPerf Training**: look at **time-to-train** (the Closed Division locks architecture and hyperparameters to compare pure system capability; the Open Division allows algorithmic innovation).
- **MLPerf Inference**: **Offline** (pure maximum throughput) vs **Server** (Poisson dynamic arrivals + strict p99 TTFT / TPOT SLAs → shows real **goodput**).
- **K8s / OpenShift**: use the **AMD GPU Operator** (`k8s-device-plugin` + NFD + KMM + Metric Exporter) or the **NVIDIA GPU Operator** to manage drivers, GPUs, and RDMA (Multus / SR-IOV) automatically.
- **Slurm / KVM / OpenStack**: Slurm binds EPYC NUMA + GPU GRES correctly; multi-tenant VM isolation uses VFIO passthrough or hardware partitioning (NVIDIA **MIG** vs AMD **SPX/CPX/DPX partitions + SR-IOV**).

---

## 8. Competitive Positioning, TCO Modeling, and 10 AMD FAE-AI Interview Questions

### 8.1 Competitive Positioning and the TCO Model (Talking to Customers and the Bid Desk)

1. **HBM capacity advantage → fewer GPUs, less cross-node traffic, less communication and power**: for example, a 671B FP8 model fits on a single 8× MI300X (1.5 TB) or 8× MI355X (2.3 TB) node, removing cross-node network overhead and extra servers.
2. **Core TCO formula**:
   $$\text{Cost per 1M Output Tokens} = \frac{\text{hardware CapEx amortization (3–5 years)} + \text{rack power and cooling OpEx}}{\text{goodput within SLA (tok/s)} \times \text{average utilization} \times \text{time (seconds)}} \times 10^6$$
   - Always pull the comparison back from "paper peak TFLOPS" to: **goodput within SLA**, **tokens / dollar**, **tokens / watt (tok/s/kW)**.
3. **Open ecosystem advantage**: ROCm / HIP / OCP MXFP4 / PyTorch / vLLM / SGLang / RoCEv2-UEC / UALink reduce single-vendor lock-in risk.
4. **Entry points for finance / enterprise verticals**: on-prem deployment and data sovereignty, business-accuracy regression validation after quantization (golden test sets + LLM-as-a-judge), and cost optimization for RAG and long multi-turn agent prefixes (RadixAttention).

### 8.2 10 Frequent AMD FAE-AI Interview Questions and Answer Outlines

1. **Q1: A customer's PyTorch + vLLM service runs on H100 and they want an MI300X/MI355X POC. How do you plan the first week?**
   - Clarify the workload (model, context distribution, TTFT/TPOT SLA, custom ops) → get a baseline and accuracy regression running on the official ROCm container (`rocm/vllm` or `rocm/sglang` + AITER) → handle NVFP4 checkpoints (requantize to MXFP4 with Quark; online conversion is not officially documented yet, see §6.1) or custom ops → tune with `rocprof-sys` / `rocprof-compute` (use the large HBM to lower TP, HIP Graph) → deliver a comparison report covering goodput, perf/watt, and TCO.
2. **Q2: A hand-written CUDA kernel was moved to AMD with HIPIFY. It compiles but gives wrong results or runs at half speed. What are the three most likely pitfalls?**
   - ① **Warp 32 vs Wavefront 64** (shuffle / ballot masks); ② **LDS / VGPR / AGPR allocation and register spills** lowering occupancy; ③ **shapes not aligned to MFMA**, or accidentally taking a fallback path instead of `hipBLASLt` / `CK` / `AITER`.
3. **Q3: Explain the difference between NVFP4 and MXFP4. Why does it matter for MI355X deployments?**
   - 16-element `E4M3` + FP32 tensor scale (~4.5 b/elem) vs OCP 32-element `E8M0` powers of 2 (4.25 b/elem). MI355X runs MXFP4 natively; an NVIDIA NVFP4 checkpoint has to be requantized to MXFP4 with Quark and checked for business accuracy (the online-conversion claim still needs verification).
4. **Q4: With long context (64K), decode is sluggish (TPOT is spiking). How do you break it down?**
   - Separate "prefill stealing resources (head-of-line blocking)" from "KV cache so large it saturates bandwidth" → for the former, enable chunked prefill or **disaggregated PD (NIXL / Mooncake)**; for the latter, enable FP8 KV, **RadixAttention prefix reuse**, and multi-tier KV offload (DRAM/SSD).
5. **Q5: When training a 70B dense model or a 600B+ MoE, how do you map TP / PP / DP-FSDP / CP / EP to the network topology?**
   - TP inside a single node (xGMI / NVLink) → PP across nodes (more micro-batches, Interleaved 1F1B to shrink the bubble) → DP/FSDP at the outermost tier with compute–communication overlap → add CP for long sequences → add EP for MoE (RCCL + rocSHMEM / DeepEP + NVSHMEM) and monitor load imbalance.
6. **Q6: How do you prove to a finance customer that BF16 → FP8 / MXFP4 does not hurt accuracy?**
   - Layered validation: public benchmarks + the customer's domain golden test set (RAG citation faithfulness, tool-call JSON validity rate) + LLM-as-a-judge / blind human evaluation; keep sensitive layers at higher precision with Quark.
7. **Q7: A training job's MFU is only 25%. How do you find the root cause?**
   - Use `rocprof-sys` to split time into compute / comm / idle first: if idle is high, check the DataLoader / checkpointing; if comm is high, check RCCL, RoCEv2 PFC/ECN, NUMA, and compute–communication overlap; if compute is high but MFU is low, use `rocprof-compute` to check the Roofline and MFMA utilization.
8. **Q8: Scaling from 1 node to 8 nodes, how do you make a reliable performance projection?**
   - Break it down as $T_{\text{step}} = T_{\text{compute}} + T_{\text{exposed\_comm}} + T_{\text{bubble}}$; estimate exposed communication from single-node measurements plus `rccl-tests` (BusBW and latency), clearly separate weak vs strong scaling, and state the network and batch assumptions.
9. **Q9: In an RFP, the competitor has higher per-GPU peak TFLOPS. How do you win the customer over with engineering and TCO?**
   - Pull the focus from peak TFLOPS back to "**goodput per dollar and per watt within SLA**": measure with the customer's real traffic, quantify the rack-level savings from large HBM (fewer GPUs, less cross-node traffic), and emphasize that the open ecosystem lowers lock-in risk.
10. **Q10: During a POC, a new model turns out to be 30% slower on ROCm because of a missing fused operator, and the RFP deadline is 10 days away. What do you do?**
    - Within 1–2 days, stop the bleeding with an AITER/CK/Triton alternative path or a parallelism configuration change; at the same time, prepare a minimal repro + `rocprofv3` trace + environment versions and open a JIRA to push engineering; be transparent with the customer about current measurements, bottleneck attribution, and the expected timeline after the fix.

---

## 9. Official Primary Sources

> All links below were confirmed to open (HTTP 200) on **2026-12-05**.

### NVIDIA Official Docs and Open-Source Projects
- [CUDA Programming Guide — CUDA Platform](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html)
- [NVIDIA cuDNN Documentation](https://docs.nvidia.com/deeplearning/cudnn/latest/)
- [NVIDIA CUTLASS (GitHub)](https://github.com/NVIDIA/cutlass)
- [NVIDIA Transformer Engine (GitHub)](https://github.com/NVIDIA/TransformerEngine)
- [NVIDIA NCCL User Guide](https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/index.html)
- [NVIDIA NVSHMEM Documentation](https://docs.nvidia.com/nvshmem/api/index.html)
- [NVIDIA NeMo Framework User Guide](https://docs.nvidia.com/nemo-framework/user-guide/latest/index.html)
- [NVIDIA Megatron-LM / Megatron-Core (GitHub)](https://github.com/NVIDIA/Megatron-LM)
- [NVIDIA Model Optimizer (GitHub)](https://github.com/NVIDIA/Model-Optimizer)
- [NVIDIA TensorRT-LLM (GitHub)](https://github.com/NVIDIA/TensorRT-LLM)
- [NVIDIA Dynamo Distributed Inference (GitHub)](https://github.com/ai-dynamo/dynamo)
- [NIXL — Inference Transfer Library (GitHub)](https://github.com/ai-dynamo/nixl)

### AMD ROCm Official Docs and Open-Source Projects
- [AMD ROCm Documentation — What is ROCm?](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html)
- [AMD hipBLASLt Documentation](https://rocm.docs.amd.com/projects/hipBLASLt/en/latest/)
- [AMD MIOpen Documentation](https://rocm.docs.amd.com/projects/MIOpen/en/latest/)
- [AMD Composable Kernel (CK) Documentation](https://rocm.docs.amd.com/projects/composable_kernel/en/latest/)
- [AMD AITER — AI Tensor Engine for ROCm (GitHub)](https://github.com/ROCm/aiter)
- [AMD RCCL Documentation](https://rocm.docs.amd.com/projects/rccl/en/latest/)
- [AMD rocSHMEM Documentation](https://rocm.docs.amd.com/projects/rocSHMEM/en/latest/)
- [AMD ROCm Primus Training Framework (GitHub)](https://github.com/AMD-AGI/Primus)
- [AMD Quark Quantization Documentation](https://quark.docs.amd.com/latest/)

### Cross-Platform Open-Source Inference and KV Transfer Engines
- [vLLM Documentation](https://docs.vllm.ai/en/latest/)
- [SGLang Documentation](https://docs.sglang.io/)
- [Mooncake — KV-Cache Transfer Engine (GitHub)](https://github.com/kvcache-ai/Mooncake)

### Further Reading (Related Notes in This Repo and External Material)
- [The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook) (Hugging Face nanotron team)
- [GPU cluster and CUDA / ROCm ecosystem learning map](GPU-Cluster-CUDA-Learning-Map.md)
- [High Performance Computing — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [Learning Cookbook](Learning%20Cookbook.md)
