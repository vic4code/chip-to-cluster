# AI Infra / GPU Application Engineer (FAE) Interview Questions and Lab Map

This question bank is for people who "know AI and data science but have less experience with GPU systems and customer sites" and are preparing for roles like AI Field Application Engineer (HPC / AI, AMD Instinct and EPYC platforms).

- **How to answer**: read this document. Each question has what it tests, an answer outline, and follow-up questions.
- **Proof you have done it**: each question points to a matching [labs/](labs/) exercise. In an interview, numbers you measured yourself are more convincing than memorized specs.
- **Where to learn the concepts**: links to chapters of the [interactive course](https://vic4code.github.io/high-performance-computing/), [NVIDIA-AMD-AI-Stack-Notes.md](NVIDIA-AMD-AI-Stack-Notes.md) (hereafter "the notes"), and [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md) (hereafter "the learning map").

> Notes §8.2 already has 10 high-frequency questions (POC first week, HIPIFY pitfalls, NVFP4 vs MXFP4, 64K decode, parallelism topology, precision validation, MFU 25%, 1→8 node prediction, RFP peak comparison, missing fused operator). This document does not repeat those 10. It fills in the other categories and marks "see notes Q1–Q10" where relevant.

## Table of contents

1. [Job requirements → skills → evidence](#1-job-requirements--skills--evidence)
2. [A general framework for answering](#2-a-general-framework-for-answering)
3. [A. Hardware and systems](#a-hardware-and-systems)
4. [B. GPU programming and porting](#b-gpu-programming-and-porting)
5. [C. Training](#c-training)
6. [D. Inference](#d-inference)
7. [E. Clusters, networking, and MLOps](#e-clusters-networking-and-mlops)
8. [F. Benchmark methodology](#f-benchmark-methodology)
9. [G. Customer scenarios: POC, RFP, TCO, JIRA](#g-customer-scenarios-poc-rfp-tco-jira)
10. [H. Behavioral interview (STAR) and English self-introduction](#h-behavioral-interview-star-and-english-self-introduction)
11. [I. Whiteboard mental math](#i-whiteboard-mental-math)
12. [Questions to ask the interviewer](#questions-to-ask-the-interviewer)
13. [Two-week practice plan](#two-week-practice-plan)

---

## 1. Job requirements → skills → evidence

| Job requirement (summary) | How the interview tests it | Read first | Lab that proves it |
| --- | --- | --- | --- |
| RFP-driven POCs, getting AI workloads running on Instinct GPUs and EPYC CPUs | Scenario question: how to plan the first week, how to define success criteria | Notes Q1, §8.1 | [09 POC report](labs/09-poc-report/), [08 inference](labs/08-inference-bench/) |
| Run and tune training and inference with PyTorch / TensorFlow / JAX | Parallelism strategies, GPU memory estimates, profiling | Course [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism), [Training optimization](https://vic4code.github.io/high-performance-computing/#/training-optimization) | [01 memory](labs/01-memory-calculator/), [05 distributed](labs/05-distributed/), [07 profiling](labs/07-profiling/) |
| Benchmarks such as MLPerf and Hugging Face | Fair comparison, Offline vs Server, metric definitions | Notes §7.3 | [02 microbench](labs/02-microbench/), [08 inference](labs/08-inference-bench/) |
| Competitive comparisons, tuning guides, white papers, training sessions, presentations | "Explaining tech to customers," report structure | This doc, G and H | [09 POC report](labs/09-poc-report/) |
| Build TCO models with the bid desk | Cost per million tokens, goodput, power | Notes §8.1 | [09 tco.py](labs/09-poc-report/tco.py) |
| Track issues in JIRA and drive them to resolution | How to write a ticket engineers are willing to pick up | Notes Q10, this doc G4 | [07 trace](labs/07-profiling/) as an attachment |
| MLOps: KVM, Kubernetes, OpenStack, OpenShift | GPU Operator, passthrough, SR-IOV | Notes §7.3, this doc E | [06 Slurm](labs/06-slurm-docker/) (scheduling concepts carry over) |
| Linux administration and HPC middleware | Slurm, MPI, modules, driver versions | Learning map §4 | [06 Slurm](labs/06-slurm-docker/) |
| Impact of hardware (memory, interconnect, network) on performance | Roofline, HBM, xGMI vs NVLink, RDMA | Course [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links), notes §1.2 | [02 microbench](labs/02-microbench/), [05 all-reduce](labs/05-distributed/) |
| Impact of the software stack (frameworks, precision, compilers, libraries) on performance | ROCm stack layers, FP8 / MXFP4, hipBLASLt | Course [AI software stack](https://vic4code.github.io/high-performance-computing/#/ai-software-stack), notes §2 | [03 Triton](labs/03-triton-kernel/) |
| Plus: HIP / CUDA / C++ / Fortran / OpenMP | Porting, warp size, offload | Notes §3, learning map §1 | [04 HIPIFY](labs/04-hipify-port/) |
| Plus: performance prediction, cross-node networking, memory and cache hierarchy | 1→N node prediction, busbw | Notes Q8, learning map §5 | [05 all-reduce](labs/05-distributed/), [06 Slurm](labs/06-slurm-docker/) |
| English communication, 10–20% travel | English self-introduction, explaining a technical question in English | This doc H | Walk through any lab in English |

---

## 2. A general framework for answering

Any technical question fits this order, so you won't freeze even when you don't know the answer:

1. **Clarify the question**: How big is the model? Training or inference? What is the SLA? Which hardware generation? (An FAE's first instinct is to ask about requirements.)
2. **Give an estimate**: use formulas to get the order of magnitude (memory, bandwidth ceiling, time).
3. **Say how you'd measure it**: which tools validate the estimate (microbenchmarks, profiler, rccl-tests).
4. **Say how you'd fix it**: give 2–3 options based on the bottleneck, with the cost of each.
5. **Say how you'd report it**: conclusion, numbers, assumptions, next steps.

**When you don't know:** "I don't have direct experience with this. My reasoning is...; I'd validate it with...; in front of a customer I'd say I'll check and get back within 24 hours." Honesty plus your reasoning is much better than bluffing.

---

## A. Hardware and systems

**A1. What is the biggest design difference between a GPU and a CPU? What work suits a GPU?**
- Tests: throughput-oriented vs latency-oriented.
- Outline: a CPU has a few big cores, large caches, and branch prediction, aiming for single-thread latency. A GPU has many small cores and hides memory latency by rotating through many threads, aiming for throughput. It suits work with lots of identical, data-parallel operations (matrix multiply, convolution, attention). Branch-heavy work with strong data dependencies stays on the CPU.
- Course: [Watch work reach the GPU](https://vic4code.github.io/high-performance-computing/#/gpu).

**A2. Given a data center GPU spec sheet, which three numbers do you look at first?**
- Outline: HBM capacity (does it fit, how many cards), HBM bandwidth (ceiling for small-batch decode speed), matrix compute and supported precisions (training and prefill speed). Only then interconnect (scale-up domain size) and power.
- Notes §1.1, §1.2; Labs [01](labs/01-memory-calculator/), [02](labs/02-microbench/).

**A3. How can MI300X have 192 GB of HBM? How does the chiplet design affect software?**
- Outline: multiple compute chiplets (XCDs) and I/O dies are joined with 3D stacking and Infinity Fabric, surrounded by 8 stacks of HBM3 at 24 GB each. The benefits are large capacity and good yield. For software, memory access has NUMA characteristics and each XCD has its own L2. Libraries handle this in most cases, but you can use partition modes (SPX/CPX, NPS1/NPS4) to match the workload.
- Learning map §3.1; course [GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages).
- Follow-up: "When would you use CPX mode?" → Many small models or multi-tenant inference, splitting one card into several independent GPUs.

**A4. How are 8 GPUs connected inside a node? How do AMD and NVIDIA topologies differ?**
- Outline: NVIDIA uses NVSwitch, so any two cards get the full NVLink bandwidth. AMD 8-GPU platforms use a fully connected xGMI mesh with one direct link between each pair of cards. Point-to-point traffic uses only one link, and collectives rely on RCCL to use all 7 at once. So a two-card P2P benchmark makes AMD look worse, but 8-card all-reduce busbw is what TP actually uses.
- Notes §1.2 formula 4; learning map §3.2, self-check question 2; Lab [05](labs/05-distributed/).

**A5. Why do the CPU model and BIOS settings of a GPU server also affect AI performance?**
- Outline: the CPU handles data preprocessing, kernel launches, and the host side of communication. The number of PCIe lanes determines how many GPUs and NICs can attach directly. NUMA settings (NPS on EPYC) and core pinning determine whether each rank sits close to its own GPU and NIC. Get them wrong and you see idle GPUs, cross-socket traffic, and reduced network bandwidth.
- Learning map §5.1.
- Follow-up: "How do you check?" → `lscpu`, `numactl -H`, `lstopo`, and on the GPU side `amd-smi` / `rocm-smi --showtopo` or `nvidia-smi topo -m`.

**A6. What are the levels of the memory hierarchy from registers to HBM? Why care when writing kernels?**
- Outline: register → LDS / shared memory (per CU / SM) → L1 → L2 → (Infinity Cache on AMD) → HBM. The further out, the bigger and slower. A good kernel moves data into LDS for reuse (tiling) to reduce HBM accesses.
- Course [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision).

**A7. What is a roofline? How do you use it to find the bottleneck?**
- Outline: the x-axis is arithmetic intensity (FLOP/byte), the y-axis is achievable FLOPS. The slanted line is the bandwidth ceiling, the flat line is the compute ceiling, and they meet at the ridge point = peak compute / bandwidth. A kernel on the left is memory-bound (reduce data movement: fusion, lower precision, bigger batch); on the right it is compute-bound (use lower precision, better math libraries).
- Notes §1.2 formula 3, §7.2; Lab [02](labs/02-microbench/) draws one for real.

---

## B. GPU programming and porting

**B1. Explain thread, warp / wavefront, block, and grid.**
- Outline: a thread is the smallest unit. 32 of them (NVIDIA warp) or 64 (AMD CDNA wavefront) execute the same instruction together (SIMT). A block is a group of threads that share LDS / shared memory and can synchronize, and it is dispatched to one CU / SM. The grid is all the blocks of a kernel.
- Notes §3.1; Lab [04](labs/04-hipify-port/).

**B2. What is occupancy? Is higher always better?**
- Outline: the number of wavefronts live on a CU / SM at once as a fraction of the maximum, limited by register use, LDS use, and block size. High occupancy lets the hardware switch to other wavefronts while waiting on memory, hiding latency. But higher isn't always better: some kernels are faster using more registers in exchange for fewer memory accesses. Look at the actual bottleneck in the profiler.
- Follow-up: "What is register spill?" → When registers run out, values spill to slower memory; `rocprof-compute` / `ncu` will show it.

**B3. What is memory coalescing? What is an LDS bank conflict?**
- Outline: coalescing = adjacent threads in the same wavefront access adjacent addresses, so the hardware can merge them into a few large accesses; strided access wastes bandwidth. Bank conflict = multiple threads access different addresses in the same LDS bank at the same time and get serialized; common fixes are padding or changing the access order.

**B4. What is your process for moving a customer's CUDA project to ROCm?**
- Outline:
  1. Inventory: pure PyTorch / framework-level code (usually no changes), which CUDA libraries are used (cuBLAS → hipBLAS / hipBLASLt, cuDNN → MIOpen, NCCL → RCCL), custom kernels, inline PTX.
  2. Convert custom kernels with `hipify-perl` or `hipify-clang`, then compile.
  3. Compare against CPU or original-platform results on small test data.
  4. Look for hardware assumptions: warp size 32, shuffle / ballot masks, shared memory size.
  5. Profile and tune; if a library can do it (hipBLASLt, Composable Kernel, AITER), don't hand-write it.
- See notes Q2; Lab [04](labs/04-hipify-port/) walks through it end to end.

**B5. When do you use Triton, and when HIP / CUDA C++?**
- Outline: Triton is written per block, and the compiler handles thread mapping and memory coalescing; the same code runs on NVIDIA and AMD. It suits fusion, custom attention variants, and quick stopgaps. When you need peak performance, special instructions (for example using MFMA directly), or very irregular access, use HIP / C++ or Composable Kernel.
- Lab [03](labs/03-triton-kernel/); see notes Q10.

**B6. An HPC customer's code is Fortran + OpenMP. How do you get it onto GPUs?**
- Outline: three routes. ① OpenMP target offload (`!$omp target teams distribute parallel do`), with the AMD compiler targeting something like `--offload-arch=gfx942`; ② call GPU libraries (rocBLAS, rocFFT) for the hotspots; ③ rewrite hotspots as HIP kernels and call them from Fortran with `hipfort`. Profile first to find hotspots; don't rewrite the whole thing.
- AMD official resources in learning map §2.5.

**B7. Why does a GEMM get slower when a matrix dimension changes to 4095?**
- Outline: matrix cores (MFMA / Tensor Core) and library tiles are designed around multiples of 16, 32, 64, 128, and so on. Unaligned sizes need zero padding or take a slower path. Align model design and batch sizes where possible.
- Lab [02](labs/02-microbench/) extension exercise 2.

---

## C. Training

**C1. Roughly how much GPU memory does training an 8B model (for example Llama-3 8B) need?**
- Outline: mixed-precision Adam takes 16 B per parameter → 8B × 16 = 128 GB of model state, plus activations (proportional to seq, batch, and number of layers). If it doesn't fit on one card, shard model state with ZeRO / FSDP and cut activations with recompute.
- Lab [01](labs/01-memory-calculator/): `python3 mem_calc.py --model llama3-8b --mode train`.

**C2. What do DP, TP, PP, and FSDP each split? What does each communicate?**
- Outline:

| Strategy | What it splits | Main communication | Which network tier |
| --- | --- | --- | --- |
| DP | Data; each card holds the full model | Gradient all-reduce every step | Outermost |
| FSDP / ZeRO-3 | Data + 1/N of model state | All-gather weights and reduce-scatter gradients per layer | Inside or outside the node, hidden by overlap |
| TP | Each layer's matrices | Activation all-reduce per layer, large and frequent | Inside the node (xGMI / NVLink) |
| PP | Different layers on different cards | Activations between adjacent stages (point-to-point) | Can span nodes; keep the bubble small |

- See notes Q5; course [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism); Lab [05](labs/05-distributed/).

**C3. What is MFU? How is it calculated?**
- Outline: Model FLOPs Utilization = actual model FLOPs / hardware peak. Dense transformer training takes about 6N FLOPs per token (forward 2N, backward 4N). MFU = 6 × N × tokens/s ÷ (number of GPUs × per-card peak). Worked example in I3.
- See notes Q7.

**C4. What is activation recomputation (checkpointing)? What does it cost?**
- Outline: don't store intermediate activations in the forward pass; recompute them in the backward pass. It saves memory at the cost of roughly one extra forward pass of compute. Selective recompute only recomputes the parts of attention that are cheap but take a lot of space, a common compromise.
- Lab [01](labs/01-memory-calculator/): compare `--recompute none / selective / full`.

**C5. How do BF16, FP16, and FP8 training differ?**
- Outline: FP16 has a small range and needs loss scaling. BF16 has the same exponent bits as FP32, so it has a large range and usually needs no loss scaling; it is the mainstream choice today. FP8 needs per-tensor scales (for example delayed scaling), usually handled by Transformer Engine-style libraries; in exchange you get more compute and less data movement. Monitor whether the loss curve drifts from the BF16 baseline.
- Course [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision).

**C6. How often should large training runs save checkpoints? What happens after an interruption?**
- Outline: Young's formula: optimal interval ≈ √(2 × save time × mean time between failures). Use asynchronous / distributed checkpoints to cut save time. On the scheduler side, use `--requeue` and `--signal`: on the signal, save and requeue, and resume automatically after restart.
- Learning map §4.5; Lab [06](labs/06-slurm-docker/) actually does requeue and resume.

**C7. DDP training scaled to more cards doesn't speed up linearly. Possible causes?**
- Outline: communication isn't hidden (bucket size, insufficient network busbw), one card or node is slower (a straggler everyone waits for), the DataLoader can't keep up, or the learning rate needs retuning after the batch grows. Start by using a trace to break time into compute / communication / idle.
- Learning map §5.4, §5.5; Lab [07](labs/07-profiling/).

---

## D. Inference

**D1. How do prefill and decode differ? What bottlenecks each?**
- Outline: prefill processes the whole prompt at once with lots of matrix multiplies, usually compute-bound, and determines TTFT. Decode produces one token at a time; each step reads the weights and KV cache from HBM once, so it is memory-bound at small batch and determines TPOT.
- Course [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode).

**D2. What is the KV cache? How do you calculate its size? How do you save space?**
- Outline: it stores K and V for each token at each layer to avoid recomputation. Size = 2 × layers × KV heads × head_dim × tokens × batch × bytes. Ways to save: GQA / MQA (model design), FP8 KV, PagedAttention to reduce fragmentation, prefix sharing (prefix caching / RadixAttention), offloading KV to CPU memory or SSD.
- Lab [01](labs/01-memory-calculator/) (70B is 320 KiB per token); see notes Q4.

**D3. What problems do continuous batching and PagedAttention solve?**
- Outline: traditional static batching waits for the longest request in the batch to finish. Continuous batching lets new requests join and finished ones leave at every decode step, so the GPU stays fully loaded. PagedAttention splits the KV cache into fixed-size pages, like OS virtual memory, reducing fragmentation and waste so more concurrent requests fit.
- The fake server in Lab [08](labs/08-inference-bench/) simulates continuous batching.

**D4. Explain TTFT, TPOT, throughput, and goodput. When a customer just says "make it fast," what do you ask?**
- Outline: definitions are in the Lab 08 README. Ask: interactive or batch? Distribution of input and output lengths? p99 target? Peak concurrency? These decide whether to optimize TTFT or throughput.
- Lab [08](labs/08-inference-bench/).

**D5. What do quantization formats (FP8, INT4, MXFP4) do for inference, and what are the risks?**
- Outline: smaller weights → they fit, decode reads less, and you can use low-precision matrix cores. The risk is lower accuracy, so validate with public benchmarks plus the customer's own golden test set, and keep sensitive layers in higher precision.
- See notes Q3, Q6.

**D6. Why does speculative decoding speed things up? When doesn't it help?**
- Outline: a small model (or MTP head) guesses several tokens at once and the large model verifies them in one parallel pass, spreading "read the weights once" across multiple tokens. When the acceptance rate is low (hard-to-guess tasks, inaccurate draft model) or you're already at large-batch compute-bound, the benefit shrinks or it even gets slower.
- Notes §6.2.

**D7. A 70B model must serve 64 concurrent users. How do you decide the TP size?**
- Outline: first compute the memory needed for weights plus KV cache (Lab 01). If it fits on one card, prefer multiple TP=1 replicas (no TP communication, simple scaling). Only if it doesn't fit, or TPOT misses the SLA, go to TP=2, 4, 8, and keep TP inside the node. Finally, sweep concurrency with a benchmark to confirm goodput. Cards with large HBM have an advantage here because they can use a smaller TP.
- Labs [01](labs/01-memory-calculator/), [08](labs/08-inference-bench/).

---

## E. Clusters, networking, and MLOps

**E1. How is all-reduce implemented? How do ring and tree differ?**
- Outline: ring splits the data into N chunks and runs two phases, reduce-scatter then all-gather; each rank sends and receives about 2(N−1)/N times the data. It is bandwidth-optimal but latency grows with N. Tree has log N latency and suits small messages and large scale. NCCL / RCCL pick automatically based on message size and topology.
- Learning map §4.4; Lab [05](labs/05-distributed/).

**E2. busbw is only half of what you expected. What do you check, in order?**
- Outline: topology and affinity (is each rank close to its GPU and NIC) → which path is actually used (`NCCL_DEBUG=INFO`; is it mistakenly going over PCIe or TCP) → NIC and switch settings (PFC / ECN for RoCE, MTU) → driver and firmware versions → test a single node first, then two nodes, then all, bisecting to find the bad node or cable.
- Learning map §5.3 and self-check question 5.

**E3. How do InfiniBand and RoCEv2 differ?**
- Outline: both are RDMA, bypassing the CPU to read and write remote memory directly. InfiniBand is a dedicated network and natively lossless. RoCEv2 runs over Ethernet and needs PFC / ECN (for example DCQCN) to keep packet loss low; it is harder to configure but has cost and ecosystem advantages.
- Notes §4.4.

**E4. How does Slurm know how many GPUs each machine has? How do users request them?**
- Outline: in `slurm.conf` set `GresTypes=gpu` and the node's `Gres=gpu:8`; in `gres.conf` use `AutoDetect=rsmi` (AMD) or `nvml` (NVIDIA). Users pass `--gpus-per-node=8`, and Slurm sets `ROCR_VISIBLE_DEVICES` / `CUDA_VISIBLE_DEVICES`.
- Learning map §4.2; the `slurm.conf` comments in Lab [06](labs/06-slurm-docker/).

**E5. How do you let Pods use GPUs on Kubernetes?**
- Outline: install the GPU Operator (AMD and NVIDIA each have one). It includes the device plugin, driver management, node labels, and a monitoring exporter. A Pod requests `amd.com/gpu: 8` or `nvidia.com/gpu: 8` under resources. For multi-node training, add RDMA network plugins (Multus, SR-IOV) and a scheduler (Volcano, Kueue) for gang scheduling. OpenShift also installs it through an Operator.
- Notes §7.3.
- Follow-up: "How do you choose between Slurm and K8s?" → Slurm is good at batch HPC, large training runs, and queue fairness; K8s is good at inference as a service, elastic scaling, and existing cloud-native workflows. Many customers run both.

**E6. How do you give VMs GPUs in a virtualized environment (KVM, OpenStack)?**
- Outline: VFIO passthrough of a whole card to one VM gives near bare-metal performance. To split it across tenants, use SR-IOV virtual functions or hardware partitioning (AMD partition modes, NVIDIA MIG). Watch for IOMMU, NUMA alignment, and driver version compatibility.
- Notes §7.3.

**E7. One GPU in the cluster throws intermittent errors. How do you handle it without affecting others?**
- Outline: monitoring (`amd-smi`, DCGM, ECC errors) → if the automated health check fails, `scontrol update state=drain reason=...` → requeue jobs to other nodes → diagnose, replace, `resume`.
- Lab [06](labs/06-slurm-docker/) does drain / resume.

---

## F. Benchmark methodology

**F1. A customer asks you to compare GPUs from two vendors. How do you make it fair?**
- Outline: same model, same precision (or state the difference), same input and output length distribution, same SLA, the best configuration at the same level of software maturity (each using its officially recommended container), warm up both, run multiple times and take the median and p99, record all versions. State the assumptions clearly in the report so the other side can reproduce it.
- Labs [02](labs/02-microbench/), [08](labs/08-inference-bench/), [09 template](labs/09-poc-report/POC-Report-Template.md).

**F2. How do MLPerf's Closed / Open divisions and Offline / Server scenarios differ?**
- Outline: Closed locks the model and rules and compares systems; Open allows changes to the model and algorithms. Offline gives all requests at once and measures maximum throughput; Server sends requests with Poisson arrivals and must meet a latency limit, closer to an online service.
- Notes §7.3.
- Follow-up: "Can MLPerf results directly represent the customer's workload?" → No, it's a standardized reference; a POC must use the customer's own model and traffic.

**F3. Your measured numbers are far below the spec sheet and the customer questions it. How do you explain?**
- Outline: specs are theoretical peaks (keep dense and sparse separate); real results are affected by bandwidth, kernel efficiency, matrix sizes, power, and throttling. First use microbenchmarks to show what fraction of spec GEMM and HBM reach, proving the hardware is healthy, then explain the bottleneck in the workload itself.
- Lab [02](labs/02-microbench/).

**F4. Benchmark results differ on every run. What do you do?**
- Outline: warm up first; fix clock and power settings; make sure nothing else is running; run several times and report the median and distribution; check for thermal throttling; synchronize the GPU when timing (before and after). High variance is itself a finding to report.

---

## G. Customer scenarios: POC, RFP, TCO, JIRA

> Notes Q1 (POC first week), Q9 (competitor has a higher peak), and Q10 (missing fused operator 10 days before the deadline) all belong in this category. Read those three first.

**G1. The customer's request is vague: "We want to evaluate your GPUs." How do you start?**
- Outline: first ask about business goals (cut costs? expand capacity? data sovereignty?), workloads (training or inference, models, traffic), the current baseline and pain points, timeline and decision makers, and success criteria. Write the success criteria as a one-page document and get both sides to sign off before starting.
- Section 2 of the Lab [09 template](labs/09-poc-report/POC-Report-Template.md).

**G2. The POC result falls short: 15% slower than the competitor. How do you tell the customer?**
- Outline: present the numbers and the root cause honestly (profiling evidence). Separate "settings we can tune right away," "needs an engineering fix," and "inherent hardware differences." Give a fix plan and timeline. At the same time, bring the comparison back to the metrics the customer really cares about (goodput under the SLA, cost per token, the difference in machine count that comes from capacity). Never hide unfavorable results.

**G3. The bid desk asks you for technical input to the TCO. What do you give them?**
- Outline: measured goodput (under the SLA), power per server, number of servers needed (based on peak demand), rack power and cooling limits, software and operations assumptions. Write out the formulas and assumptions clearly so finance can adjust pricing and electricity rates for sensitivity analysis.
- Lab [09 tco.py](labs/09-poc-report/tco.py).

**G4. You found a ROCm bug and need to open a JIRA for the engineering team. What goes in the ticket?**
- Outline: a one-sentence problem description and impact (which customer, how big the deal is, deadline); a minimal reproducible example; expected vs actual results; the full environment (hardware, driver, ROCm, framework, container tag); trace or logs; workarounds already tried. Then follow up on progress proactively and keep the customer in sync.
- The trace from Lab [07](labs/07-profiling/) can serve as an example attachment.

**G5. Three customers come to you at once. How do you prioritize?**
- Outline: look at deal size and deadline, whether they're blocked (blocker), and whether someone else can help. Align priorities with your manager, set a clear response time for each customer, and don't quietly let things slide.

**G6. The customer's engineers know their model better than you and push back on your advice. How do you respond?**
- Outline: listen first and acknowledge their command of the model. Move the discussion to data (look at the profiler together, run experiments together); what you bring is expertise in the hardware and software stack. Let experimental results do the talking instead of arguing.

---

## H. Behavioral interview (STAR) and English self-introduction

### STAR format

**S**ituation (background) → **T**ask (your responsibility) → **A**ction (what you did; say "I," not "we") → **R**esult (the outcome, with numbers where possible, plus what you learned). Keep each story under 2 minutes.

### Prepare these 6 stories first

| Prompt | Material you can use |
| --- | --- |
| Tell me about a time you learned a new technology quickly | These labs: building a Slurm cluster from scratch, running DDP vs FSDP experiments |
| Tell me about a time you explained technical results to non-technical people | Past experience presenting model evaluation or data analysis results to business or management |
| Tell me about a time you disagreed with someone | A disagreement over a technical approach, and how you converged using data |
| Tell me about a failure or mistake | A problem found only after launch, how you handled it, and how you prevented it afterward |
| Tell me about a decision you made with incomplete information | Under schedule pressure, estimating first, then validating with experiments |
| Tell me about a time you went beyond your role | Spotting a process problem and solving it by writing a tool or documentation yourself |

**Call out the strengths of a data science background:** designing fair experiments, statistical variance, model evaluation (LLM-as-a-judge, benchmarks), and turning results into a story. These are exactly the skills POC and benchmark work need; the labs fill in the GPU systems knowledge.

### English self-introduction outline (60–90 seconds)

```text
Hi, I'm <name>. I'm currently a <role> at <company>, where I work on <one line: e.g. LLM evaluation and retrieval systems>.

In that role I <one concrete achievement with a number>.

Over the past months I've been going deeper into the infrastructure side: how models actually run on GPUs.
I built a set of hands-on labs: I measured GEMM throughput and memory bandwidth on a roofline,
compared DDP and FSDP memory per rank, ran multi-node PyTorch jobs on a Slurm cluster with checkpoint and requeue,
and benchmarked TTFT and TPOT for an inference server.

What attracts me to this role is the combination of hands-on performance work and working directly with customers.
I enjoy turning messy requirements into a clear experiment and a clear recommendation, and I think my background in
evaluation and statistics fits benchmarking and POC work well.
```

### Useful English phrases

- "Let me make sure I understand the requirement: ..."
- "My back-of-the-envelope estimate is ..., and I would validate it with ..."
- "The bottleneck here is memory bandwidth, not compute, because ..."
- "I don't have direct experience with that, but here is how I would approach it."
- "I'll follow up with the engineering team and get back to you by tomorrow."

---

## I. Whiteboard mental math

Interviewers often give you a number and ask you to work it out on the spot. The hardware numbers below come from notes §1.1 (official specs, dense); numbers marked "assume" are part of the question setup, not measurements.

**I1. Llama 70B inference in BF16: how big are the weights? How many H100s and MI300Xs?**
- 70B × 2 B = 140 GB. H100 80 GB needs at least 2 cards; 1 MI300X at 192 GB holds the weights, but you still need room for the KV cache.

**I2. Same model: what is the fastest batch=1 decode speed on MI300X in tok/s?**
- Ceiling ≈ bandwidth / bytes read per step ≈ 5,300 GB/s ÷ 140 GB ≈ 38 tok/s. Real numbers will be lower. Takeaway: small-batch decode depends on bandwidth, not TFLOPS.

**I3. Assume 8 MI300Xs training 70B, measuring 800 tokens per second per card. What is the MFU?**
- Per card 6 × 70e9 × 800 = 3.36e14 FLOP/s = 336 TFLOPS; 336 ÷ 1,307 (BF16 dense) ≈ 26%. This is the "MFU is only 25%" scenario from notes Q7.

**I4. Assume 64 MI300Xs at 40% MFU. How long to train an 8B model on 1T tokens?**
- Total FLOPs = 6 × 8e9 × 1e12 = 4.8e22. Cluster speed = 64 × 1,307e12 × 0.4 ≈ 3.35e16 FLOP/s. Time ≈ 1.43e6 seconds ≈ 16.6 days.

**I5. What is the MI300X BF16 ridge point? Where does batch=1 decode land?**
- 1,307 TFLOPS ÷ 5.3 TB/s ≈ 247 FLOP/byte. Batch=1 decode does only 2 FLOP for every 2 B of weights read, so intensity ≈ 1, far to the left (memory-bound).

**I6. Llama 70B, 32K context, batch 8: how big is the KV cache? (8 KV heads, head_dim 128, 80 layers, BF16)**
- Per token: 2 × 80 × 8 × 128 × 2 B = 320 KiB. Total 320 KiB × 32,768 × 8 ≈ 80 GiB (about 86 GB). You can verify with `mem_calc.py --mode infer --context 32768 --batch 8`.

**I7. Assume intra-node 8-card all-reduce busbw is 300 GB/s and each step syncs 14 GB of gradients (7B BF16). How long does communication take?**
- busbw = algbw × 2(N−1)/N, and algbw = data size ÷ time, so time = data size × 2(N−1)/N ÷ busbw = 14 GB × 1.75 ÷ 300 GB/s ≈ 82 ms. Whether this can hide behind the backward pass determines scaling efficiency.

**I8. A checkpoint takes 5 minutes to save and the cluster fails on average every 4 hours. How often should you save?**
- √(2 × 5 × 240) ≈ 49 minutes. (Learning map self-check question 6)

---

## Questions to ask the interviewer

Pick 2–3 that show you care about the work itself:

1. What types of customers does this role mainly support in Taiwan? HPC centers, cloud providers, enterprises, and roughly in what proportion?
2. How long does a typical POC take from start to finish? How many people usually work on one together?
3. What does success look like for a new hire in the first three months?
4. When an issue needs a fix from the engineering team, what is the process from the field to HQ engineering?
5. How does the team share tuning experience internally, for example an internal knowledge base or regular tech talks?

---

## Two-week practice plan

About 1.5–2 hours a day. Principle: **do the lab first, then practice the questions, and finally say it out loud (record yourself or use a mirror).**

| Day | Hands-on | Questions | Speaking practice |
| --- | --- | --- | --- |
| 1 | Lab 01 memory calculator | C1, D2, I1, I6 | Explain 16 B/parameter in 1 minute |
| 2 | Lab 02 microbench | A2, A7, F3, I2, I5 | Explain the roofline in English |
| 3 | Course GPU links, Model parallelism | A4, C2, notes Q5 | Draw which network tier TP / PP / DP go on |
| 4 | Lab 05 all-reduce and DDP / FSDP | E1, C3, I3, I7 | Explain DDP vs FSDP with the numbers you measured |
| 5 | Lab 07 profiling | C7, notes Q7 | Explain "how to investigate MFU 25%" |
| 6 | Lab 06 Slurm (first half: cluster and all-reduce) | E4, A5 | Explain how multi-node torchrun gets MASTER_ADDR |
| 7 | Lab 06 Slurm (second half: requeue and drain) | C6, E7, I8 | Tell a STAR story about checkpoint / requeue |
| 8 | Lab 08 inference benchmark (fake server) | D1, D3, D4 | Define TTFT, TPOT, goodput in English |
| 9 | Course Inference optimization, notes §6 | D5, D6, D7, notes Q3, Q4 | Explain "how to break down slow 64K decode" |
| 10 | Lab 09 POC report and TCO | G1, G3, notes Q9 | Present the conclusions of a POC report in 2 minutes |
| 11 | With a GPU: Lab 03 Triton, rerun Lab 02 | B2, B3, B5 | Explain kernel fusion |
| 12 | With a GPU: Lab 04 HIPIFY | B1, B4, notes Q2 | Explain the warp 32 vs 64 pitfall |
| 13 | Review: all of E, F, G | E2, E5, E6, F1, F2, G2, G4 | Prepare 6 STAR stories |
| 14 | Mock interview | 10 random questions + English self-introduction | Record the whole thing on video and see where you get stuck |

Days 1–10, 13, and 14 can be done without a GPU. For how to get GPU access, see [labs/README.md](labs/README.md#environment-setup).

---

## Related resources

- [labs/](labs/): 9 hands-on labs
- [NVIDIA-AMD-AI-Stack-Notes.md](NVIDIA-AMD-AI-Stack-Notes.md): specs, software stack, the 10 questions in notes §8.2
- [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md): CUDA / ROCm ecosystem, Slurm, multi-node optimization, Ultra-Scale Playbook
- [Interactive course](https://vic4code.github.io/high-performance-computing/)
