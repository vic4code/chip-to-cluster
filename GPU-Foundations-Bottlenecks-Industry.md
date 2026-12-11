# GPU Fundamentals, Bottlenecks, Optimization Trade-offs, and the Industry Map

These notes go with 8 new lessons in the [interactive course](https://vic4code.github.io/high-performance-computing/):

| Topic | Interactive lesson | Section here |
| --- | --- | --- |
| How a GPU computes: SM / CU, warp, SIMT, divergence, matrix units | [Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) | [§1](#1-gpu-fundamentals-a-thousand-small-lanes) |
| GPU memory hierarchy and latency hiding | [GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) | [§2](#2-gpu-memory-hierarchy-and-latency-hiding) |
| Reading NVIDIA / AMD / Intel product names | [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1) | [§3](#3-how-to-read-product-names) |
| Where a GPU job gets stuck | [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) | [§4](#4-bottlenecks-along-the-compute-path) |
| How to pick an optimization, and the full trade-off list | [Choose an optimization](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1) | [§5](#5-optimization-techniques-and-trade-offs) |
| How Intel, AMD, and NVIDIA relate | [Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) | [§6](#6-how-intel-amd-and-nvidia-relate) |
| Benchmarks and leaderboards | [Read the scoreboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) | [§7](#7-benchmarks-and-leaderboards) |
| Real customer problems and how both vendors solve them | [Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1) | [§8](#8-real-customer-problems-how-nvidia-and-amd-solve-them) |

> **Number rules:** Spec numbers all link to official sources (checked 2026-12-06). Numbers marked "illustrative" are for teaching, not measurements. Products and benchmarks change fast, so recheck the official pages before giving a customer a quote or going into an interview.

---

## 1. GPU Fundamentals: A Thousand Small Lanes

### 1.1 Intuition: head chefs vs. a catering line

- A **CPU** is like a few top head chefs: each one is very adaptable (branch prediction, out-of-order execution, big caches) and cooks one complex dish fast, but there are only a few of them.
- A **GPU** is like a catering production line: thousands of cooks, each of whom only does the same motion on command, but they make thousands of portions at once. As long as the work is "do the same thing to lots of data" (matrix multiply, convolution, attention), the line's total output far beats the head chefs.
- So a CPU optimizes for **the latency of a single task**, and a GPU optimizes for **total throughput**.

### 1.2 Chip map: from the whole GPU down to one lane

| Level | NVIDIA H100 SXM5 | AMD MI300X |
| --- | --- | --- |
| Large block | GPC (Graphics Processing Cluster) | XCD (Accelerator Complex Die), 8 of them |
| Basic compute unit | SM (Streaming Multiprocessor), **132** | CU (Compute Unit), **304** (40 per XCD, 38 enabled) |
| Scalar lanes | 128 FP32 CUDA cores per SM, **16,896** total | **19,456** stream processors |
| Matrix units | 4 Tensor Cores per SM, **528** total | **1,216** Matrix Cores |
| Group of threads that execute together | warp = **32** threads | wavefront = **64** threads (CDNA; RDNA uses 32) |

Sources: [NVIDIA Hopper architecture in depth](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/), [AMD CDNA 3 white paper](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf), [ROCm MI300 architecture](https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi300.html), [ROCm GPU spec table](https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html). The H100 PCIe version has only 114 SMs.

### 1.3 How a kernel gets executed

1. **Launch:** `kernel<<<grid, block>>>()` submits a whole grid at once, containing many thread blocks.
2. **Dispatch:** The hardware assigns blocks to SMs / CUs. A block stays on the same SM / CU from start to finish, so threads in a block can share shared memory (AMD calls it LDS) and synchronize with each other.
3. **Grouping:** Every 32 (NVIDIA) or 64 (AMD CDNA) threads in a block form a warp / wavefront.
4. **SIMT:** All lanes of a warp execute the same instruction at the same time, just on different data (Single-Instruction Multiple-Threads). In the official wording: "groups of 32 threads called warps. A warp executes the kernel code in a Single-Instruction Multiple-Threads (SIMT) paradigm" ([CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html)).

### 1.4 Divergence: one warp taking different paths

- Code like `if (lane % 2) a(); else b();` sends half of a warp down `a` and half down `b`.
- The hardware can only execute one path at a time, so **the two paths run one after the other**, and lanes not on the current path are masked off. Official wording: "the warp executes each branch path taken, disabling threads that are not on that path" ([CUDA Programming Guide · advanced kernel programming](https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html)). AMD's wording: "ALUs still process the full warp, but the result for divergent threads is masked out" ([HIP programming model](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html)).
- In the example above, only half the lanes are working on each path, so lane utilization is about 50% (illustrative).
- **Rule for writing kernels:** keep threads in the same warp on the same path (for example, align branch conditions to warp boundaries).

### 1.5 Matrix units: Tensor Core / Matrix Core

- A regular lane does one multiply-add at a time; a Tensor Core / Matrix Core does a multiply-accumulate on a small matrix tile in a single instruction.
- The main computation in AI is GEMM (matrix multiply), so nearly all compute lands on the matrix units. The BF16 / FP8 / FP4 TFLOPS on a spec sheet refer to them.
- The lower the precision, the more elements fit in each instruction and the fewer bytes move from memory each time. That is why FP8 and MXFP4 / NVFP4 speed things up (the cost is accuracy, see §5).

### 1.6 Occupancy: how many warps an SM / CU can hold at once

- Each SM / CU has a fixed amount of registers and shared memory: an H100 SM has 256 KB of registers (64K 32-bit registers) and at most 64 warps (2,048 threads); an MI300X CU has 512 KiB of VGPRs and 64 KB of LDS.
- The more registers or shared memory a block uses, the fewer warps can be resident at the same time.
- Only with many resident warps are there "other warps to switch to" that hide memory latency (§2.4). But higher occupancy is not always better: some kernels run faster by using more registers in exchange for fewer memory accesses. Check the profiler.
- The maximum number of resident wavefronts per SIMD on AMD is inconsistent across official docs (8 or 10), so these notes do not hard-code it.

---

## 2. GPU Memory Hierarchy and Latency Hiding

### 2.1 Intuition: drawer, bookshelf, warehouse

Closer means smaller and faster; farther means larger and slower. A good kernel moves frequently used data somewhere close and reuses it.

| Level | Who can use it | H100 SXM5 | MI300X |
| --- | --- | --- | --- |
| Registers | A single thread | 256 KB / SM | 512 KiB VGPR / CU |
| Shared memory / LDS | The same block | L1 + shared up to 256 KB / SM combined, shared up to 228 KB | 64 KB / CU (160 KB on MI355X) |
| L2 | Whole GPU (per XCD on AMD) | 50 MB | 4 MB per XCD |
| Infinity Cache | Whole GPU | — | 256 MB |
| HBM | Whole GPU | 80 GB HBM3, 3.35 TB/s | 192 GB HBM3, 5.3 TB/s |

Sources: [Hopper Tuning Guide](https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html), [Hopper architecture in depth](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/), [CDNA 3 white paper](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf), [CDNA 4 white paper](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-4-architecture-whitepaper.pdf), [MI300X data sheet](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf).

### 2.2 Register spills

When there are not enough registers, variables get moved to slower memory and the kernel slows down noticeably. `ncu` / `rocprof-compute` show spills.

### 2.3 HBM: high bandwidth, but long latency

The CUDA Best Practices Guide says that when accessing uncached global memory, "there are hundreds of clock cycles of memory latency" ([source](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html)). The official docs give no exact cycle count, so these notes do not give a specific number.

### 2.4 Latency hiding: while one warp waits, another one works

- After a warp issues an HBM read, it has to wait hundreds of cycles.
- If that is the only warp on the SM, the lanes sit idle.
- If there are many resident warps, the scheduler immediately switches to a warp whose data has already arrived. Official wording: "the SM switches to execute another warp while memory operations complete", and "switching between warps incurs no cost" ([CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html)).
- This is how a GPU fights memory latency with "lots of threads" instead of "big caches", and it is why occupancy matters.
- Compare with the CPU: a CPU context switch has to save registers to memory (course chapter 01. Foundations, "What the operating system does"); on a GPU each warp's registers already stay on the SM, so switching moves nothing.

### 2.5 Coalescing: read adjacent addresses together

- When the 32 / 64 threads of a warp read **contiguous** addresses, the hardware merges them into a few large memory transactions.
- Strided reads need many transactions and waste bandwidth.
- In code: map `threadIdx.x` to the innermost, contiguous dimension.

### 2.6 Tiling: load once, use many times

- In a matrix multiply, load a small block (tile) of A and B into shared memory / LDS first, and have all threads in the block reuse it.
- Each byte read from HBM does more computation, so arithmetic intensity goes up and the kernel moves from memory-bound toward compute-bound (Roofline; see the course lesson Memory, bandwidth, and precision and labs/02).

---

## 3. How to Read Product Names

### 3.1 NVIDIA

| Name part | Meaning | Examples |
| --- | --- | --- |
| Letter | Architecture generation | A = Ampere (A100), H = Hopper (H100 / H200), B = Blackwell (B200), B300 = Blackwell Ultra, L40S = Ada Lovelace |
| Number | Tier / version within a generation | H100 → H200 (same architecture, bigger HBM); B200 → B300 |
| SXM / PCIe / NVL | Form factor and interconnect | H100 SXM: module, NVLink 900 GB/s; H100 NVL: dual-slot PCIe card, NVLink 600 GB/s |
| Leading G | Grace CPU + GPU superchip | GB200 = 1 Grace CPU + 2 Blackwell GPUs; GB300 = Grace + Blackwell Ultra |
| NVL72 | A rack with 72 GPUs in one NVLink domain | GB200 NVL72: 72 GPUs + 36 Grace CPUs; Vera Rubin NVL72: 72 Rubin GPUs + 36 Vera CPUs |
| DGX / HGX | NVIDIA's own complete system / 8-GPU baseboard for OEMs | DGX H100 uses 2 Intel Xeon 8480C; DGX B200 uses 2 Xeon Platinum 8570 |
| Compute capability | Hardware version the compiler sees | A100 = 8.0, L40S = 8.9, H100 = 9.0, B200 = 10.0, B300 = 10.3 |
| RTX PRO / GeForce | Workstation / consumer graphics cards | RTX PRO 6000 Blackwell: 96 GB GDDR7 (not HBM) |

Sources: [H100](https://www.nvidia.com/en-us/data-center/h100/), [GB200 NVL72](https://www.nvidia.com/en-us/data-center/gb200-nvl72/), [GB300 NVL72](https://www.nvidia.com/en-us/data-center/gb300-nvl72/), [Vera Rubin NVL72](https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/), [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/), [DGX H100 user guide](https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html), [CUDA GPUs](https://developer.nvidia.com/cuda-gpus), [RTX PRO 6000](https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/).

### 3.2 AMD

| Name part | Meaning | Examples |
| --- | --- | --- |
| Instinct / Radeon / EPYC | Data center accelerators (CDNA architecture) / graphics cards (RDNA) / server CPUs | CDNA targets HPC and ML; RDNA targets graphics and low-latency compute |
| MI + number | Generation | MI300 series = CDNA 3; MI350 series = CDNA 4; MI400 series = next generation |
| X / A | X = GPU only; A = APU (CPU + GPU in one package) | MI300X: GPU only; MI300A: 24 Zen 4 CPU cores + 6 XCDs, used in El Capitan |
| Middle digits | Version within a generation | MI325X: 256 GB HBM3E version of MI300X; MI350X (1000 W, air-cooled) vs MI355X (1400 W, direct liquid cooling) |
| MI400 family | Different positioning | MI455X / MI450X: frontier AI (72 per Helios rack); MI430X: sovereign AI and HPC, up to 288 TFLOPS FP64; MI440X: enterprise on-prem 8-GPU (specs not yet published) |
| gfx number | Compiler target (LLVM target) | gfx942 = MI300X / MI300A / MI325X; gfx950 = MI350X / MI355X |
| EPYC generation | Server CPUs | EPYC 9005 = 5th gen "Turin", Zen 5 / Zen 5c, up to 192 cores |

Sources: [CDNA 3 white paper](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf), [CDNA 4 white paper](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-4-architecture-whitepaper.pdf), [MI325X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi325x.html), [MI400 series](https://www.amd.com/en/products/accelerators/instinct/mi400.html), [MI430X](https://www.amd.com/en/products/accelerators/instinct/mi400/mi430x.html), [ROCm GPU spec table](https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html), [HIP hardware implementation](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html), [EPYC 9005](https://www.amd.com/en/products/processors/server/epyc/9005-series.html).

### 3.3 Intel

| Product | Meaning |
| --- | --- |
| Xeon 6 | Server CPUs in two kinds: P-core (Granite Rapids) and E-core (Sierra Forest) |
| Gaudi 3 | AI accelerator (from the Habana Labs acquisition): 128 GB HBM2e, 3.7 TB/s, 24 on-chip 200 Gbps RDMA network ports |
| Intel GPU D-series (formerly codenamed Crescent Island) | Inference GPU: Xe3P architecture, LPDDR5X (160 GB on Intel's own PCIe card, up to 480 GB on partner ODM cards), 1.5 TB/s memory bandwidth, 1.3 PFLOPS FP8, 350 W ([2026-10 OCP press release](https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era)) |
| Jaguar Shores | Intel's next-generation AI accelerator; Falcon Shores became an internal test chip and will not ship |

Sources: [Gaudi architecture docs](https://docs.habana.ai/en/latest/Gaudi_Overview/Gaudi_Architecture.html), [Intel Xeon 6 press release](https://www.intc.com/news-events/press-releases/detail/1697/intel-accelerates-ai-everywhere-at-computex-2024-redefines), [Intel FY2024 10-K](https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000009/intc-20241228.htm). For Intel GPU D-series (formerly Crescent Island) specs, see the [2026-10-12 OCP press release](https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era).

---

## 4. Bottlenecks Along the Compute Path

The data for an AI job starts on disk and passes through the CPU, PCIe, HBM, the compute units, the links between GPUs, and the network. **The slowest stage sets the overall speed.**

| Stage | Spec scale (official) | Symptom when stuck | What to check with | Training | Prefill | Decode |
| --- | --- | --- | --- | --- | --- | --- |
| Storage | Depends on the file system | GPU idles periodically, checkpoints take a long time | `iostat`, DataLoader timing | Medium | Low | Low |
| CPU host | — | Gaps between kernels, `.item()` syncs | `nsys` / `rocprof-sys` timeline | Medium | Medium | High (small batch) |
| PCIe | Gen5 x16 64 GB/s per direction; Gen6 x16 256 GB/s bidirectional | H2D / D2H copies take up time | memcpy on the timeline | Low | Low | Low |
| HBM | 3.35 TB/s (H100), 5.3 TB/s (MI300X), 8 TB/s (B200 / MI355X) | Bandwidth maxed out, compute idle | `ncu` / `rocprof-compute` Roofline | Medium | Low | **High** |
| Compute | BF16 dense: 989 TFLOPS (H100), 1,307 TFLOPS (MI300X) | Matrix units maxed out | Roofline, MFU | **High** | **High** | Low |
| Scale-up links | NVLink 4 900 GB/s per GPU, NVLink 5 1.8 TB/s; MI300X 7 × 128 GB/s Infinity Fabric links | TP all-reduce takes long | `nccl-tests` / `rccl-tests` busbw | High (TP) | Medium (TP) | Medium (TP) |
| Scale-out network | ConnectX-7 400 Gb/s, ConnectX-8 800 Gb/s, Pensando Pollara 400 Gb/s (about 50 / 100 GB/s per card) | Slow cross-node DP / PP, tail latency | busbw, switch counters | **High** (multi-node) | Low | Low (unless PD disaggregation) |
| Power and cooling | MI350X 1000 W air-cooled vs MI355X 1400 W liquid-cooled | Clocks drop, performance fluctuates | `nvidia-smi` / `amd-smi` power and clocks | Medium | Medium | Medium |

"Low / Medium / High" is a teaching judgment, not a measurement. PCIe number sources: [Hopper architecture in depth](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/) (Gen5), [Inside Blackwell Ultra](https://developer.nvidia.com/blog/inside-nvidia-blackwell-ultra-the-chip-powering-the-ai-factory-era/) (Gen6); NVLink: [NVLink page](https://www.nvidia.com/en-us/data-center/nvlink/); Infinity Fabric: [MI300X data sheet](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf); NICs: [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/), [ConnectX-8 SuperNIC](https://www.nvidia.com/en-us/networking/products/ethernet/supernic/), [Pollara 400 product brief](https://www.amd.com/en/products/network-interface-cards/pensando.html); for TFLOPS see [NVIDIA-AMD-AI-Stack-Notes.md §1.1](NVIDIA-AMD-AI-Stack-Notes.md#11-nvidia-vs-amd-data-center-gpu-generations-compared).

**How to remember it:** training depends on compute and network; prefill depends on compute; small-batch decode depends on HBM bandwidth (every generated token reads all the weights once).

---

## 5. Optimization Techniques and Trade-offs

### 5.1 Decision flow: measure first, then classify, then pick a technique

```mermaid
flowchart TD
  M[Record timeline + Roofline] --> Q1{GPU has idle gaps?}
  Q1 -- Yes --> H[Host / idle bottleneck]
  Q1 -- No --> Q2{High share of communication?}
  Q2 -- Yes --> C[Communication bottleneck]
  Q2 -- No --> Q3{HBM bandwidth maxed, compute idle?}
  Q3 -- Yes --> B[Memory bandwidth bottleneck]
  Q3 -- No --> Q4{Matrix units maxed?}
  Q4 -- Yes --> F[Compute bottleneck]
  Q4 -- No --> L[Latency / occupancy problem]
  M --> Q5{Does not fit?}
  Q5 -- Yes --> K[Capacity bottleneck]
```

### 5.2 Trade-off table

| Bottleneck | Technique | What you gain | What you pay | Good for |
| --- | --- | --- | --- | --- |
| Host / idle | CUDA Graph / HIP Graph | Removes per-kernel launch overhead | Shapes must be fixed, memory preallocated, harder to debug | Latency |
| | Asynchronous data loading, pinned memory | GPU does not wait for data | CPU memory and cores | Throughput |
| | Larger batch | More work per launch | GPU memory, longer per-request latency | Throughput, cost |
| Memory bandwidth | Kernel fusion (e.g. FlashAttention) | Fewer HBM reads and writes | Development cost, needs specialized kernels | Latency, throughput |
| | Lower-precision weights (FP8, INT4, MXFP4 / NVFP4) | Fewer bytes read per token | Accuracy risk, needs validation | Latency, cost |
| | FP8 KV cache | Long context reads less and fits more | Accuracy risk | Throughput, cost |
| | Continuous batching | One weight read serves more tokens | Worse TPOT per user | Throughput, cost |
| | Speculative decoding | Verify several tokens at once | Draft model cost; no benefit with low acceptance rates or large batches | Latency |
| Compute | FP8 / FP4 matrix math | More FLOPs per second | Accuracy, needs a scaling strategy | Throughput, cost |
| | Align matrix shapes (multiples of 64 / 128), use hipBLASLt / cuBLASLt | Get the fastest kernels | Constrains model or batch shapes | All |
| Communication | Overlap compute and communication (DDP buckets, FSDP prefetch) | Communication hidden behind compute | GPU memory, tuning | Throughput |
| | Keep TP inside a node, topology-aware scheduling | Use the fastest links | Limits parallelism strategy | All |
| | Larger batch / gradient accumulation | Fewer communication rounds | Changes convergence, learning rate needs tuning | Throughput |
| Capacity | ZeRO / FSDP | Model state split into 1/N | All-gather communication every layer | Getting it to run |
| | Activation recompute | Large drop in activation memory | About one extra forward pass of compute | Getting it to run |
| | Offload to CPU / NVMe | Fits a bigger model | Very slow, limited by PCIe | Getting it to run, cost |
| | PagedAttention, prefix sharing | No wasted KV cache, reusable | Implementation complexity | Throughput, cost |
| | Switch to cards with bigger HBM (192 / 288 GB) | Fewer cards, less TP, less cross-node traffic | Hardware purchase | Cost, latency |

Main sources: [FlashAttention](https://arxiv.org/abs/2205.14135), [ZeRO](https://arxiv.org/abs/1910.02054), [PagedAttention / vLLM](https://arxiv.org/abs/2309.06180), [Speculative decoding](https://arxiv.org/abs/2211.17192), [Reducing activation recomputation](https://arxiv.org/abs/2205.05198), [PyTorch CUDA semantics (CUDA Graphs)](https://docs.pytorch.org/docs/stable/notes/cuda.html), [PyTorch activation checkpointing](https://docs.pytorch.org/docs/stable/checkpoint.html).

### 5.3 Three trade-off rules

1. **Latency vs. throughput:** the bigger the batch, the higher the total throughput, but each request gets slower. Ask about the SLA first, then find the maximum throughput within it (goodput).
2. **Speed vs. accuracy:** every precision-lowering technique has to pass an accuracy gate: public benchmarks plus the customer's own golden test set, with sensitive layers kept at high precision.
3. **Performance vs. engineering cost:** use existing libraries and settings first (containers, flags), and only then consider hand-written kernels. The customer's schedule usually matters more than the last 5% of performance.

---

## 6. How Intel, AMD, and NVIDIA Relate

### 6.1 Who builds what, in one table

| Layer | Intel | AMD | NVIDIA |
| --- | --- | --- | --- |
| CPU | Xeon (x86) | EPYC (x86) | Grace (Arm Neoverse V2, 72 cores each; Grace CPU Superchip has two for 144 cores), Vera (Olympus cores, Arm-compatible) |
| GPU / accelerator | Gaudi 3; Crescent Island, Jaguar Shores | Instinct MI300 / MI350 / MI400 | H100 / H200, B200 / B300, Rubin |
| Networking | Ethernet E830 (up to 200GbE) | Pensando: Pollara 400 AI NIC, Salina DPU, Vulcano | Mellanox: InfiniBand Quantum, Spectrum-X Ethernet, ConnectX, BlueField |
| Manufacturing | Own fabs, opened to outside customers as Intel Foundry | TSMC (MI300X: 5nm + 6nm; MI355X: 3nm + 6nm) | TSMC (Blackwell: 4NP) |
| Software | — | ROCm / HIP | CUDA / CUDA-X |
| Scale-up standard | UALink member | UALink member | NVLink, NVLink Fusion |

### 6.2 Competition and cooperation at the same time

- **x86 is shared by Intel and AMD:** in 2009 the two settled and signed a new patent cross-license, with Intel paying AMD $1.25 billion. AMD's 10-K still lists this agreement and states that Intel controls the x86 instruction set.
- **NVIDIA servers often use Intel CPUs:** the host CPUs in both DGX H100 and DGX B200 are Intel Xeon.
- **NVIDIA invested in Intel:** the partnership was announced on 2025-09-18 (Intel builds x86 SoCs integrating NVIDIA RTX GPU chiplets, and custom x86 CPUs that support NVLink), and the $5 billion equity investment closed on 2025-12-26.
- **AMD and Intel are pushing UALink together** against NVIDIA's NVLink / NVLink Fusion; on the Ethernet side there is the Ultra Ethernet Consortium.
- **Everyone relies on TSMC** (Intel also has its own fabs).

### 6.3 Timeline of major deals

| Year | Event |
| --- | --- |
| 2006 | AMD completes its acquisition of ATI (about $5.4 billion) → AMD gets GPUs |
| 2009 | Intel and AMD settle and sign a cross-license |
| 2019 | Intel acquires Habana Labs (about $2 billion) → Gaudi |
| 2020 | NVIDIA completes its acquisition of Mellanox ($7 billion) → InfiniBand, NICs |
| 2022 | NVIDIA's acquisition of Arm is terminated over regulatory issues; AMD completes its acquisitions of Xilinx and Pensando (about $1.9 billion) |
| 2024 | AMD completes its acquisition of Silo AI (about $665 million); NVIDIA announces its acquisition of Run:ai |
| 2025 | AMD completes its acquisition of ZT Systems, then sells the manufacturing business to Sanmina; the US government invests $8.9 billion in Intel; SoftBank invests $2 billion in Intel; NVIDIA invests $5 billion in Intel |
| 2026 | NVIDIA open-sources the Run:ai platform; the UALink 2.0 specification is approved |

Sources: [AMD–Intel settlement press release](https://ir.amd.com/news-events/press-releases/detail/321/amd-and-intel-announce-settlement-of-all-antitrust-and-ip-disputes), [AMD FY2025 10-K](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000018/amd-20251227.htm), [AMD acquires ATI](https://ir.amd.com/financial-information/sec-filings/content/0001193125-06-217735/dex991.htm), [Xilinx](https://ir.amd.com/news-events/press-releases/detail/1047/amd-completes-acquisition-of-xilinx), [Pensando](https://ir.amd.com/news-events/press-releases/detail/1071/amd-expands-data-center-solutions-capabilities-with-acquisition-of-pensando), [Silo AI](https://ir.amd.com/news-events/press-releases/detail/1210/amd-completes-acquisition-of-silo-ai-to-accelerate-development-and-deployment-of-ai-models-on-amd-hardware), [ZT Systems](https://newsroom.amd.com/news/amd-completes-acquisition-of-zt-systems/), [Sanmina](https://ir.amd.com/news-events/press-releases/detail/1263/amd-completes-divestiture-of-zt-systems-data-center-infrastructuremanufacturing-business-to-sanmina), [Mellanox](https://nvidianews.nvidia.com/news/nvidia-completes-acquisition-of-mellanox-creating-major-force-driving-next-gen-data-centers), [Arm termination](https://nvidianews.nvidia.com/news/nvidia-and-softbank-group-announce-termination-of-nvidias-acquisition-of-arm-limited), [NVIDIA–Intel partnership](https://nvidianews.nvidia.com/news/nvidia-and-intel-to-develop-ai-infrastructure-and-personal-computing-products), [Intel 8-K (NVIDIA investment closed)](https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000204/intc-20251226.htm), [Habana](https://www.intc.com/news-events/press-releases/detail/30/intel-acquires-artificial-intelligence-chipmaker-habana-labs), [US government investment](https://www.intc.com/news-events/press-releases/detail/1748/intel-and-trump-administration-reach-historic-agreement-to), [SoftBank](https://group.softbank/en/news/press/20250819), [Run:ai](https://blogs.nvidia.com/blog/runai/), [Run:ai open source](https://developer.nvidia.com/blog/nvidia-runai-is-now-open-source-as-part-of-nvidia-dsx-ai-factory-platform/), [UALink 2.0](https://ualinkconsortium.org/wp-content/uploads/2026/04/UALink-2.0-Specification-PR_FINAL.pdf), [Blackwell (TSMC 4NP)](https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/), [MI355X](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html), [MI300X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html), [Grace](https://www.nvidia.com/en-us/data-center/grace-cpu/), [Vera](https://www.nvidia.com/en-us/data-center/vera-cpu/), [Pensando](https://www.amd.com/en/products/network-interface-cards/pensando.html), [Intel E830](https://www.intc.com/news-events/press-releases/detail/1728/intel-unveils-leadership-ai-and-networking-solutions-with), [Ultra Ethernet](https://ultraethernet.org/), [NVLink Fusion](https://www.nvidia.com/en-us/data-center/nvlink-fusion/).

---

## 7. Benchmarks and Leaderboards

| Name | Run by | What it measures | Latest confirmed version (2026-12-06) |
| --- | --- | --- | --- |
| MLPerf Training | MLCommons | Time to train to a target quality (time-to-train); two divisions, Closed / Open | v6.1 (2026-11): 24 organizations, including AMD and NVIDIA |
| MLPerf Inference | MLCommons | Offline, Server / Interactive (with TTFT / TPOT limits, e.g. 450 ms / 40 ms for Llama2-70B interactive), SingleStream, MultiStream | v6.1 (2026-09): 30 organizations, including AMD and Intel |
| InferenceX (formerly InferenceMAX) | SemiAnalysis, open source | Per-GPU throughput vs. per-user tok/s, cost per million tokens, tokens per MW; runs automatically every night | 2026-11 results cover B200, B300, GB200, MI355X |
| TOP500 | top500.org | HPL (solving a dense linear system) FP64 performance | 2026-11: #1 LineShine (CPU only, 2.198 EF/s), #2 El Capitan (AMD MI300A, 1.809 EF/s) |
| Green500 | top500.org | GFLOPS per watt | 2026-11: #1 KAIROS (NVIDIA GH200, 73.28 GF/W) |
| HPCG | hpcg-benchmark.org | Memory and communication behavior closer to real HPC applications than HPL | 2026-11: #1 LineShine (22.00 PF/s) |
| HPL-MxP | hpl-mxp.org | Mixed-precision (AI-style compute) HPL | 2026-11: #1 El Capitan (16.7 EF/s) |
| SPEC CPU 2017 / SPECpower | SPEC | CPU compute performance / server power efficiency | — |
| STREAM | U. Virginia | Sustainable memory bandwidth | — |
| Artificial Analysis | Independent company | Performance and price of AI models, API endpoints, and hardware systems | — |
| LMArena (Arena) | Independent platform | **Model quality**, not hardware | — |

### How to read them fairly

1. Only compare results with **the same model, the same precision, and the same software version**.
2. **Normalize:** per GPU, per watt, per dollar. Totals from 8 cards and 72 cards cannot be compared directly.
3. **Closed division** compares systems; the Open division allows changing the model.
4. **Check who submitted:** MLPerf results are submitted by each vendor, and everyone picks their best configuration; some vendors skip certain tests.
5. **Check the SLA:** for inference, look at goodput within the latency limit, not unconstrained maximum throughput.
6. **A benchmark is not the customer's workload:** a POC must always use the customer's model and traffic.

Sources: [MLPerf Inference rules](https://raw.githubusercontent.com/mlcommons/inference_policies/master/inference_rules.adoc), [MLPerf Training rules](https://raw.githubusercontent.com/mlcommons/training_policies/master/training_rules.adoc), [Inference v6.1](https://mlcommons.org/2026/09/mlperf-inference-v6-1-results/), [Training v6.1](https://mlcommons.org/2026/11/mlperf-training-v6-1-results/), [InferenceMAX launch post](https://newsletter.semianalysis.com/p/inferencemax-open-source-inference), [InferenceX repo](https://github.com/SemiAnalysisAI/InferenceX), [TOP500 2026-11](https://top500.org/lists/top500/2026/11/), [Green500 2026-11](https://top500.org/lists/green500/2026/11/), [HPL-MxP 2026-11](https://top500.org/lists/top500/2026/11/highs/), [HPL](https://top500.org/project/linpack/), [HPCG](https://www.hpcg-benchmark.org/), [HPL-MxP](https://hpl-mxp.org/), [SPEC CPU 2017](https://www.spec.org/cpu2017/Docs/overview.html), [SPECpower](https://www.spec.org/power_ssj2008/), [STREAM](https://www.cs.virginia.edu/stream/ref.html), [Artificial Analysis methodology](https://artificialanalysis.ai/methodology), [Arena](https://lmarena.ai/about).

---

## 8. Real Customer Problems: How NVIDIA and AMD Solve Them

| Customer problem | Root cause | NVIDIA's solution | AMD's solution | How the FAE proves it |
| --- | --- | --- | --- | --- |
| Code is locked into CUDA | Custom kernels, CUDA-only libraries | Stay on CUDA / CUDA-X | HIPIFY automatic conversion + ROCm; pure PyTorch usually needs no changes | POC: get it running, compare results, measure performance (labs/04) |
| Model or KV cache does not fit | Many parameters, long context | Quantization (TensorRT-LLM), Dynamo extends the KV cache to cheaper storage tiers | Large HBM (MI355X 288 GB), Quark quantization | GPU memory estimate (labs/01) + accuracy regression |
| Low GPU utilization | Poor scheduling, resources held but unused | Run:ai (now open source), Base Command Manager | AMD Resource Manager (quotas and redistribution of idle resources) | Utilization dashboard, queue times |
| Inference costs too much | Low goodput under the SLA | NIM microservices, Dynamo, TensorRT-LLM | AIMs in the Enterprise AI Suite (pre-tuned inference containers), AITER, vLLM / SGLang | Cost per million tokens (labs/08, 09) |
| Large-scale training | Parallelism strategy and stability | NeMo, DGX SuperPOD reference architecture | Primus, Helios rack reference design | MFU, time-to-train |
| GPU / node failures | At scale, things will break | DCGM health checks, Mission Control automatic recovery | ROCm Validation Suite, Device Metrics Exporter, GPU Operator | Failure detection and recovery time (labs/06) |
| Network congestion | Heavy all-reduce, multi-tenancy | Spectrum-X, InfiniBand, BlueField DPU | Pollara 400 (UEC-ready AI NIC), Vulcano | busbw, tail latency (labs/05) |
| Multi-tenant sharing / K8s | Giving a whole big card to a small job is wasteful | MIG partitioning, GPU Operator | Partition modes (CPX treats each XCD as one GPU, NPS memory partitioning), SR-IOV (MxGPU), AMD GPU Operator | Per-tenant isolation and utilization |
| Accuracy drops after quantization | Reduced-precision error | TensorRT-LLM / NVFP4 calibration | Quark (MXFP4, FP8) | Golden test set + LLM-as-a-judge |
| Power and cooling limits | Limited power per rack in the data center | Mission Control manages power and cooling | Two options: MI350X air-cooled 1000 W / MI355X liquid-cooled 1400 W | tok/s/kW per rack (labs/09) |

**The FAE's general process:** understand the problem → reproduce it in a POC environment → measure and find the bottleneck → propose a solution and its trade-offs → prove it with numbers and write it up as a report.

Sources: [NVIDIA AI Enterprise](https://www.nvidia.com/en-us/data-center/products/ai-enterprise/), [NIM](https://www.nvidia.com/en-us/ai-data-science/products/nim-microservices/), [Dynamo](https://www.nvidia.com/en-us/ai/dynamo/), [TensorRT-LLM](https://developer.nvidia.com/tensorrt-llm), [NeMo](https://www.nvidia.com/en-us/ai-data-science/products/nemo/), [Base Command Manager](https://www.nvidia.com/en-us/data-center/base-command-manager/), [Run:ai](https://www.nvidia.com/en-us/software/run-ai/), [Mission Control](https://www.nvidia.com/en-us/data-center/mission-control/), [DCGM](https://developer.nvidia.com/dcgm), [MIG](https://www.nvidia.com/en-us/technologies/multi-instance-gpu/), [Spectrum-X](https://www.nvidia.com/en-us/networking/spectrumx/), [BlueField](https://www.nvidia.com/en-us/networking/products/data-processing-unit/), [DGX SuperPOD](https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/index.html), [CUDA-X](https://developer.nvidia.com/gpu-accelerated-libraries), [ROCm](https://www.amd.com/en/products/software/rocm.html), [HIPIFY](https://rocm.docs.amd.com/projects/HIPIFY/en/latest/), [Enterprise AI Suite](https://www.amd.com/en/developer/resources/enterprise-ai-suite.html), [AMD Resource Manager](https://rocm.blogs.amd.com/software-tools-optimization/amd-resource-manager/README.html), [Quark](https://quark.docs.amd.com/latest/), [AITER](https://github.com/ROCm/aiter), [Primus](https://github.com/AMD-AGI/Primus), [AMD GPU Operator](https://instinct.docs.amd.com/projects/gpu-operator/en/latest/), [MI300X partitioning](https://instinct.docs.amd.com/projects/amdgpu-docs/en/latest/gpu-partitioning/mi300x/overview.html), [SR-IOV / MxGPU](https://instinct.docs.amd.com/projects/virt-drv/en/latest/), [RVS](https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/), [Device Metrics Exporter](https://instinct.docs.amd.com/projects/device-metrics-exporter/en/latest/), [Helios](https://www.amd.com/en/products/rackscale-solutions/helios.html).

---

## 9. Self-Check

1. An H100 SXM5 has 132 SMs with 128 FP32 cores each. How many FP32 cores is that in total? Why can't this number be converted directly into AI compute?
2. A warp hits an `if/else`, with half the lanes taking the if and half taking the else. What is the lane utilization, roughly? How would you rewrite it?
3. Why doesn't a GPU have to save registers when switching warps, the way a CPU context switch does?
4. MI355X and MI350X are both CDNA 4 and both have 288 GB. What is the difference? If the customer's data center only has air cooling, which one do you recommend?
5. Small-batch decode is slow. Which stage in §4 is it most likely stuck at? Give two techniques and the cost of each.
6. A customer points to the #1 system on TOP500 and asks "why isn't #1 a GPU system?" How do you answer? And what does the HPL-MxP result tell you?
