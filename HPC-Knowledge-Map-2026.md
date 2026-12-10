# The Complete High Performance Computing Knowledge Map (2026-12)

This is the **master index** for the whole course and all the notes: from a single CPU core to an entire data center, it splits what you need to know about high performance computing (HPC) and AI infrastructure into 14 layers. Each layer covers:

- **Core concepts:** the few things you must understand.
- **Latest in 2026:** the newest technology as of 2026-12.
- **One formula or rule of thumb:** to give you an immediate feel for the numbers.
- **Where to learn it:** the matching interactive lessons and note sections.

> **Number rule:** Versions and specs under "Latest in 2026" were checked against official sources (checked on 2026-12-07); details and links are in each in-depth note. Anything marked **illustrative** is a teaching estimate.

**Four new notes from 2026-12:**
- [Latest LLM serving technology: vLLM, SGLang, TensorRT-LLM, Dynamo, llm-d](LLM-Serving-State-of-the-Art.md)
- [Rust and HPC languages: from inference routers to GPU kernels](Rust-and-HPC-Languages.md)
- [AI hardware 2026: DGX Spark, desktop AI computers, and the data center roadmap](AI-Hardware-2026-DGX-Spark.md)
- This note: the complete knowledge map

**Existing notes:**
- [High Performance Computing — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [GPU fundamentals, bottlenecks, optimization trade-offs, and the industry map](GPU-Foundations-Bottlenecks-Industry.md)
- [NVIDIA vs AMD AI stack: complete notes](NVIDIA-AMD-AI-Stack-Notes.md)
- [GPU clusters and CUDA / ROCm learning map](GPU-Cluster-CUDA-Learning-Map.md)
- [AI Infra / FAE interview question bank](AI-Infra-Interview-Prep.md)
- [Learning Cookbook](Learning%20Cookbook.md)

---

## The whole picture in one diagram

```mermaid
flowchart TB
  subgraph L1["Hardware: small to large"]
    A1["1 CPU and memory hierarchy"] --> A3["3 GPU architecture"]
    A3 --> A5["5 Interconnect: NVLink, InfiniBand, Ethernet"]
    A5 --> A6["6 Nodes, racks, data centers"]
  end
  subgraph L2["Software: keeping the hardware busy"]
    B2["2 Parallel programming models"] --> B4["4 Numeric precision"]
    B4 --> B7["7 Software stack and kernel languages"]
  end
  subgraph L3["Workloads"]
    C8["8 Large-scale training"]
    C9["9 Inference and serving"]
  end
  subgraph L4["Engineering and operations"]
    D10["10 Performance analysis"]
    D11["11 Cluster scheduling and operations"]
    D12["12 Storage and data pipelines"]
    D13["13 Benchmarks"]
    D14["14 Industry map"]
  end
  L1 --> L2 --> L3 --> L4
```

**The theme in one sentence:** High performance computing means **keeping the most expensive part busy all the time**. In the CPU era that meant cores not waiting on memory; in the GPU era, tensor cores not waiting on HBM; in the rack era, 72 GPUs not waiting on the network; in the serving era, serving as many tokens as possible per weight load.

---

## 1. CPU and memory hierarchy

- **Core concepts:** process / thread / logical CPU, context switch, cache (L1 / L2 / L3) and cache lines, TLB and virtual memory, NUMA (which CPU the memory is close to), SIMD vector instructions (AVX-512, Arm SVE / SME), branch prediction and pipelining.
- **Latest in 2026:** Arm has entered the data center and desktop AI machines (NVIDIA Grace, Vera; DGX Spark uses 10 × Cortex-X925 + 10 × Cortex-A725). The CPU's job in AI systems has become "feeding the GPU": tokenizing, scheduling, data preprocessing, and the G2 tier of the KV cache.
- **Formula:** average access time = hit time + miss rate × miss penalty. One DRAM access takes somewhat over a hundred ns, while one CPU cycle is under 1 ns (illustrative), so a single cache miss wastes hundreds of cycles.
- **Where to learn it:** interactive lessons [Inside the machine](https://vic4code.github.io/high-performance-computing/#/machine/1), [CPU core](https://vic4code.github.io/high-performance-computing/#/cpu-core/1), [OS basics](https://vic4code.github.io/high-performance-computing/#/os-basics/1); notes [CPU to GPU §1](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md).

## 2. Parallel programming models

- **Core concepts:**
  - Four ways to split work: data parallelism, task parallelism, pipeline parallelism, model parallelism.
  - **Amdahl's law:** max speedup = 1 ÷ (serial part + parallel part ÷ N).
  - **Gustafson's law:** when the problem grows with the machine, scalability is more optimistic than Amdahl suggests.
  - Strong scaling (fixed problem, add machines) vs weak scaling (fixed work per machine).
  - Shared memory (threads, OpenMP) vs message passing (MPI) vs SIMT on GPUs.
  - Synchronization: locks, atomics, barriers; common bugs are data races and false sharing.
- **Latest in 2026:** OpenMP 6.1, MPI 5.0; C++26 adds `std::execution` and `std::simd` (official ISO publication still not complete); the GPU programming model is shifting from threads to **tiles** (cuTile, CuTe DSL, Triton).
- **Formula:** with a 5% serial part, the max speedup on infinitely many cores is 20×.
- **Where to learn it:** [Rust and HPC languages §6](Rust-and-HPC-Languages.md); [NVIDIA vs AMD notes §4.3](NVIDIA-AMD-AI-Stack-Notes.md) (strong / weak scaling).

## 3. GPU architecture

- **Core concepts:** SM / CU, warp (32 lanes) / wavefront (64), SIMT and divergence, occupancy, tensor cores / matrix cores, memory hierarchy (registers → shared memory / L1 → L2 → HBM), coalescing, tiling, latency hiding.
- **Latest in 2026:** Blackwell Ultra (GB300) is in full supply; **Vera Rubin** (288 GB HBM4 and 19.2 TB/s per GPU) is shipping; AMD **MI455X** (432 GB HBM4, 23.3 TB/s) is on the market; FP4 tensor cores are now standard.
- **Formula (Roofline):** attainable performance = min(peak compute, bandwidth × arithmetic intensity). If arithmetic intensity (FLOP/byte) is below "peak compute ÷ bandwidth", you are bandwidth-bound.
- **Where to learn it:** interactive lessons [Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1), [Inside an SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1), [GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1); notes [GPU fundamentals §1–2](GPU-Foundations-Bottlenecks-Industry.md).

## 4. Numeric precision

- **Core concepts:** FP64 (scientific computing) → FP32 → TF32 → BF16 / FP16 → FP8 (E4M3 / E5M2) → FP4 (E2M1); microscaling: a small group of numbers shares one scale (every 16 for NVFP4, every 32 for MXFP4); quantization methods (PTQ, QAT, AWQ, GPTQ, SmoothQuant, rotation); the trade-off between precision and quality.
- **Latest in 2026:** NVFP4 / MXFP4 weights are mainstream; **4-bit KV cache (NVFP4 KV)** has landed in vLLM and TensorRT-LLM; quantization tools: NVIDIA ModelOpt, AMD Quark, LLM Compressor.
- **Formula:** weight bytes ≈ parameter count × bytes per parameter (BF16 = 2, FP8 = 1, FP4 ≈ 0.5, plus roughly 3–12% for scales, illustrative).
- **Where to learn it:** interactive lessons [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1), [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1); notes [NVIDIA vs AMD §6.1](NVIDIA-AMD-AI-Stack-Notes.md).

## 5. Interconnect

- **Core concepts:** PCIe (CPU ↔ GPU), NVLink / NVSwitch / Infinity Fabric (scale-up within a rack), InfiniBand / RoCE / Ultra Ethernet (scale-out between racks), RDMA, GPUDirect, topology (fat-tree, rail-optimized), collective communication (all-reduce, all-gather, reduce-scatter, all-to-all).
- **Latest in 2026:** 6th-generation NVLink at 3 TB/s per GPU (Vera Rubin); AMD MI455X reaches 3.6 TB/s scale-up over UALoE; DeepEP, the all-to-all communication library for MoE, adopted the NCCL Gin backend starting in V2, and V2.5 removed NVSHMEM; KV cache transfer uses NIXL and Mooncake Transfer Engine.
- **Formula:** in a ring all-reduce each GPU sends about 2 × (N − 1) / N × data size. With one-way bandwidth B, time ≈ 2 × data size ÷ B (for large N).
- **Where to learn it:** interactive lessons [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1), [GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1); notes [NVIDIA vs AMD §4](NVIDIA-AMD-AI-Stack-Notes.md), [GPU cluster learning map §3](GPU-Cluster-CUDA-Learning-Map.md).

## 6. Nodes, racks, data centers

- **Core concepts:** 8-GPU servers (HGX / DGX), rack-scale scale-up domains (72 GPUs), power (kW per rack), liquid cooling, PUE, failure rates and availability.
- **Latest in 2026:** GB300 NVL72 and Vera Rubin NVL72, AMD Helios (72 GPUs); the roadmap heads to NVL144 (Kyber), NVL576, NVL1152; inference-only racks (Groq 3 LPX); "shrunken data centers" on the desk: DGX Spark (128 GB, 273 GB/s, up to 8 units linked), DGX Station (GB300, 748 GB coherent memory).
- **Formula:** usable token/s per rack ÷ kW per rack = token throughput per kW, the efficiency metric data centers compare most often in 2026.
- **Where to learn it:** interactive lesson [Data center](https://vic4code.github.io/high-performance-computing/#/datacenter/1); notes [AI hardware 2026 and DGX Spark](AI-Hardware-2026-DGX-Spark.md).

## 7. Software stack and kernel languages

- **Core concepts:** driver → runtime (CUDA, ROCm / HIP) → math and communication libraries (cuBLAS, cuDNN, NCCL / rocBLAS, RCCL) → compilers (`torch.compile`, XLA, MLIR) → frameworks (PyTorch, JAX) → training / inference frameworks.
- **Latest in 2026:** CUDA 13.5 (adds CUDA Tile), ROCm 10.2 (now built with TheRock); kernel DSLs: CuTe DSL (CUTLASS 4.9), cuTile, Triton 3.9 / Gluon, TileLang, ThunderKittens 2.0, Mojo (compiler now open source), JAX Pallas; Rust is spreading fast on hot paths outside the GPU (tokenizers, routers, front ends).
- **Rule of thumb:** start with `torch.compile`; if that is not enough, write Triton; only if that is still not enough, go down to CuTe DSL / CUDA C++.
- **Where to learn it:** interactive lesson [AI software stack](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1); notes [Rust and HPC languages](Rust-and-HPC-Languages.md), [NVIDIA vs AMD §2–3](NVIDIA-AMD-AI-Stack-Notes.md).

## 8. Large-scale training

- **Core concepts:** 5D parallelism: DP (DDP, ZeRO / FSDP), TP, PP (GPipe, 1F1B, interleaved, Zero Bubble, DualPipe), CP (long context), EP (MoE); activation checkpointing; mixed precision; MFU; checkpointing and fault tolerance.
- **Latest in 2026:** FP8 / FP4 training is common on new hardware; MoE and very long context are mainstream, so EP and CP are now required knowledge; at ten-thousand-GPU scale failures are routine, so elastic training and automatic recovery are baseline features.
- **Formula:** training FLOPs ≈ 6 × parameter count × token count; MFU = actual FLOP/s ÷ peak FLOP/s. GPipe idle fraction = (p − 1) / (m + p − 1); the (p − 1) / m often quoted in the Megatron paper is "the extra fraction over the ideal time" (p is the number of pipeline stages, m is the number of micro-batches).
- **Where to learn it:** interactive lessons [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1), [Pipeline bubbles](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1), [Training optimization](https://vic4code.github.io/high-performance-computing/#/training-optimization/1); notes [NVIDIA vs AMD §5](NVIDIA-AMD-AI-Stack-Notes.md).

## 9. Inference and serving

- **Core concepts:** prefill vs decode, KV cache, continuous batching, chunked prefill, paged KV, prefix caching, P/D disaggregation, Wide-EP, speculative decoding, quantization, KV cache tiering, KV-aware routing.
- **Latest in 2026:** vLLM 0.34 (Model Runner V2 is the only runner), SGLang 1.0, TensorRT-LLM 1.3 (only the PyTorch backend remains), Dynamo 1.7, llm-d 1.1; new drafters such as DFlash / DSpark; 4-bit KV; Rust front ends and routers; workloads shifting toward agents (InferenceX AgentX, MLPerf v6.1).
- **Formula:** KV bytes / token = 2 × layers × KV heads × head_dim × bytes; batch-1 decode ceiling ≈ bandwidth ÷ bytes read per token.
- **Where to learn it:** interactive lessons [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1), [Inference optimization](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1), [KV cache](https://vic4code.github.io/high-performance-computing/#/kv-cache/1); notes [Latest LLM serving technology](LLM-Serving-State-of-the-Art.md).

## 10. Performance analysis

- **Core concepts:** measure before you change anything; use the roofline to sort problems into compute-bound, bandwidth-bound, latency / overhead-bound, and communication-bound; profilers: Nsight Systems (timeline), Nsight Compute (single kernel), rocprof, PyTorch Profiler; end-to-end metrics: TTFT, TPOT, tokens/s/GPU, MFU, goodput.
- **Latest in 2026:** the focus of inference performance analysis has moved from "how fast is one kernel" to "the whole request path": routing hit rate, KV movement, CPU-side overhead (which is also why people are switching to Rust front ends).
- **Rule of thumb:** high GPU utilization does not mean efficiency; look at the fraction of time SMs are actually computing and at tensor core utilization.
- **Where to learn it:** interactive lessons [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1), [Choose an optimization](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1); notes [GPU fundamentals §4–5](GPU-Foundations-Bottlenecks-Industry.md), [NVIDIA vs AMD §7](NVIDIA-AMD-AI-Stack-Notes.md).

## 11. Cluster scheduling and operations

- **Core concepts:** Slurm (partition, gres, gang scheduling, requeue), Kubernetes (GPU Operator, device plugin, gang scheduling), containers (Enroot / Pyxis, Apptainer), monitoring (DCGM, Prometheus), health checks and automatic recovery, multi-tenancy (MIG, partitioning).
- **Latest in 2026:** inference is going Kubernetes-native: llm-d 1.1, Dynamo's Grove (NVL72 topology-aware gang scheduling) and Planner (SLA-driven autoscaling), Gateway API Inference Extension.
- **Rule of thumb:** training mostly uses Slurm (long jobs, large blocks of resources); inference mostly uses Kubernetes (elastic scaling, many services).
- **Where to learn it:** interactive lessons [Slurm cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1), [Cluster optimization](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1); notes [GPU cluster learning map §4](GPU-Cluster-CUDA-Learning-Map.md); labs/06 (Slurm in Docker).

## 12. Storage and data pipelines

- **Core concepts:** parallel file systems, object storage, data loading that never makes the GPU wait (prefetch, multiple workers), checkpoint write bandwidth, GPUDirect Storage.
- **Latest in 2026:** inference now has a dedicated **KV cache storage tier**: NVIDIA's G3.5 tier (CMX, rack-scale flash driven by BlueField-4; I have not confirmed it actually ships), LMCache, Mooncake Store, vLLM's tiered KV offload (DRAM → file system → object storage).
- **Rule of thumb:** if loading KV back from storage takes less time than recomputing prefill, it is worth storing.
- **Where to learn it:** notes [LLM Serving §6](LLM-Serving-State-of-the-Art.md).

## 13. Benchmarks

- **Core concepts:** HPL (FP64, TOP500), HPL-MxP (mixed precision), MLPerf Training / Inference, InferenceX; conditions for a fair comparison: same model, precision, workload, latency limit, system size.
- **Latest in 2026:** on the TOP500 (2026-11), number one is China's LineShine (2.198 EF, a CPU system), and JUPITER is Europe's first exascale machine; MLPerf Inference v6.1 adds end-to-end RAG and Agentic Edge; InferenceX launched the AgentX workload; MLPerf allows speculative decoding.
- **Rule of thumb:** when reading a benchmark, look at both throughput and per-user speed (for example tok/s/GPU and P90 tok/s/user).
- **Where to learn it:** interactive lesson [Read the scoreboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1); notes [GPU fundamentals §7](GPU-Foundations-Bottlenecks-Industry.md), [AI hardware 2026 §9](AI-Hardware-2026-DGX-Spark.md), [LLM Serving §7](LLM-Serving-State-of-the-Art.md).

## 14. Industry map

- **Core concepts:** chips (NVIDIA, AMD, Intel, Google TPU, AWS Trainium, Groq LPU), clouds and neoclouds, OEMs, the open-source inference community (vLLM, SGLang, llm-d), and how FAEs / SAs help customers solve problems.
- **Latest in 2026:** Vera Rubin starts shipping in the second half of 2026 and the AMD MI450 series reaches the market; more inference-only chips (Groq 3 LPX, Trainium3SR, TPU 8i); Google and AWS both push their own chips and get vLLM / SGLang to support TPU (TorchTPU plugin); tight memory supply is pushing hardware prices up (DGX Spark went from $3,999 to $6,950).
- **Where to learn it:** interactive lessons [Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1), [Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1); notes [GPU fundamentals §6, §8](GPU-Foundations-Bottlenecks-Industry.md), [AI Infra interview question bank](AI-Infra-Interview-Prep.md).

---

## Suggested learning order

| Stage | Layers | Goal | Rough time |
| --- | --- | --- | --- |
| 1. Foundations | 1, 2, 3 | Explain why GPUs are fast and when you are memory-bound | 2 weeks |
| 2. Number sense | 4, 5, 10 | Do model size, decode ceiling, and communication time in your head | 1 week |
| 3. Workloads | 9 → 8 | Serving first (closest to your job), then training | 3 weeks |
| 4. Tools | 7 + Rust | Write a Triton kernel and read a Rust router | 6 weeks |
| 5. Systems | 6, 11, 12 | Design an inference cluster and explain the trade-offs | 2 weeks |
| 6. Perspective | 13, 14 | Read benchmarks and talk industry with customers or interviewers | Ongoing |

---

## How to stay current (primary sources to follow weekly)

| Source | What to track |
| --- | --- |
| [vLLM releases](https://github.com/vllm-project/vllm/releases), [vLLM blog](https://vllm.ai/blog) | Engine features, removals, and default changes |
| [SGLang releases](https://github.com/sgl-project/sglang/releases), [LMSYS blog](https://lmsys.org/blog/) | SGLang and large-scale deployment |
| [NVIDIA Technical Blog](https://developer.nvidia.com/blog/) | New hardware, TensorRT-LLM, Dynamo, DGX Spark playbooks |
| [AMD ROCm Blogs](https://rocm.blogs.amd.com/) | ROCm, MI-series optimization |
| [Dynamo releases](https://github.com/ai-dynamo/dynamo/releases), [llm-d releases](https://github.com/llm-d/llm-d/releases) | Cluster layer |
| [InferenceX](https://github.com/SemiAnalysisAI/InferenceX), [MLCommons](https://mlcommons.org/) | Public benchmarks |
| [arXiv cs.DC](https://arxiv.org/list/cs.DC/recent), [arXiv cs.LG](https://arxiv.org/list/cs.LG/recent) | New papers |
| [TOP500](https://www.top500.org/) | The supercomputer list, every June and November |
| [Rust blog](https://blog.rust-lang.org/) | Rust releases |

The Monday, Wednesday, and Friday AI research digests also pick out inference acceleration and systems papers.

---

## Self-check: one question per layer

1. Why does a single cache miss cost hundreds of cycles?
2. For a program with a 10% serial part, what is the max speedup on 100 cores?
3. On a roofline chart, does decode fall on the left or the right? Why?
4. How many GB does a 70B model need in FP8 and in NVFP4?
5. In a ring all-reduce across 8 GPUs, roughly how many times the data size does each GPU send?
6. Why did "one computer" become an entire rack in 2026?
7. When should you go down from `torch.compile` to writing Triton?
8. For GPipe with 4 pipeline stages and 16 micro-batches, what are the idle fraction and the "extra fraction over the ideal"?
9. What does P/D disaggregation solve? What cost does it add?
10. GPU utilization is 100% but it is still slow. What could be the cause?
11. Why is training usually run on Slurm and inference on Kubernetes?
12. When is the KV cache worth storing on SSD?
13. The TOP500 number one is a CPU system. Does that mean AI does not need GPUs?
14. How do inference-only chips (LPU, Trainium3SR) relate to P/D disaggregation in software?
