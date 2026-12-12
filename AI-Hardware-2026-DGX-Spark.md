# AI Hardware 2026: DGX Spark, Desktop AI Computers, and the Data Center Roadmap (2026-12)

These notes come in two halves:

- **First half: DGX Spark in depth**: what it is, how to read the specs, how large a model it can run, roughly how fast, how to connect several units, and what it is and isn't good for.
- **Second half: the hardware map at the end of 2026**: desktop and edge devices, data center GPUs / accelerators, TOP500.

Companion interactive lessons: [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1), [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1), [GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1), [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1).

> **Rules for numbers:** Specs come from official product pages, official docs, official press releases, or blogs (checked 2026-12-07). Product pages carry no date, so the check date applies. **[self-reported]** marks performance measured by the vendor itself and not independently reproduced; **illustrative** marks teaching estimates; **[unconfirmed]** marks items with no primary source found. Prices and availability change fast, so check the official page again before buying.

Related notes: [LLM serving state of the art](LLM-Serving-State-of-the-Art.md), [Rust and high-performance languages](Rust-and-HPC-Languages.md), [GPU fundamentals and industry map](GPU-Foundations-Bottlenecks-Industry.md), [NVIDIA vs AMD AI stack](NVIDIA-AMD-AI-Stack-Notes.md), [Full knowledge map](HPC-Knowledge-Map-2026.md).

---

## Contents

1. [What DGX Spark is: one sentence and one analogy](#1-what-dgx-spark-is-one-sentence-and-one-analogy)
2. [How to read the specs](#2-how-to-read-the-specs)
3. [How big and how fast: mental math and official numbers](#3-how-big-and-how-fast-mental-math-and-official-numbers)
4. [Software and clustering multiple units](#4-software-and-clustering-multiple-units)
5. [Prices and models](#5-prices-and-models)
6. [Good for / not good for](#6-good-for--not-good-for)
7. [Desktop and edge AI hardware compared](#7-desktop-and-edge-ai-hardware-compared)
8. [Data center roadmap (late 2026)](#8-data-center-roadmap-late-2026)
9. [TOP500: November 2026](#9-top500-november-2026)
10. [Hardware highlights of the second half of 2026](#10-hardware-highlights-of-the-second-half-of-2026)
11. [Self-check](#11-self-check)
12. [Sources](#12-sources)

---

## 1. What DGX Spark is: one sentence and one analogy

**One sentence:** DGX Spark is NVIDIA shrinking the data center Grace Blackwell architecture into a desktop computer 15 cm on a side. The CPU and GPU share 128 GB of memory, and the operating system and software stack (DGX OS, CUDA, NGC containers) are the same as on a data center DGX.

**Analogy:** A typical gaming GPU is a kitchen with a **very hot stove but a tiny fridge** (RTX cards have lots of compute but only 16–32 GB of VRAM). DGX Spark is a kitchen with a **big fridge, a medium stove, and an ordinary serving hallway**: 128 GB fits large models, compute is 1 PFLOP FP4 (sparse), but memory bandwidth is only 273 GB/s, so decode (emitting tokens one at a time) is not especially fast.

**Positioning:** It is a "shrunken data center" for developers: you write and tune the model, containers, and code on your desk, then move them unchanged to DGX Cloud or a GB300 rack. It is not meant to replace data center inference servers.

---

## 2. How to read the specs

| Item | Spec | What it means |
| --- | --- | --- |
| Chip | **GB10 Grace Blackwell Superchip** | CPU + GPU in the same package, connected by NVLink-C2C |
| GPU | Blackwell architecture, 5th-gen Tensor Cores (FP4 support), 6,144 CUDA cores | Same generation as data center Blackwell, supports NVFP4 |
| AI compute | Up to **1 PFLOP FP4 (with sparsity)**, about 1,000 TOPS | Officially only "with sparsity"; no dense number published; dense must be below 1 PFLOP |
| CPU | 20-core Arm (10 × Cortex-X925 + 10 × Cortex-A725) | Big.LITTLE; it is Arm, not x86, so some software needs an aarch64 build |
| Memory | **128 GB LPDDR5x unified memory**, 256-bit, **273 GB/s** | Shared by CPU and GPU, no copying between RAM and VRAM; bandwidth is the limit |
| Storage | 1 TB or 4 TB NVMe M.2 (self-encrypting) | |
| Networking | 10 GbE, **ConnectX-7 (2 × QSFP, 200 GbE)**, Wi-Fi 7 | ConnectX-7 is for connecting a second unit (or more) |
| Power | 240 W external power supply; GB10 SoC TDP 140 W | Works on a normal wall outlet |
| Size | 150 × 150 × 50.5 mm, 1.2 kg | |
| Official model limit | About 200B parameters on one unit; about 405B on two | Officially only "up to 200B parameters"; by the §3.1 mental math, it only fits with roughly 4-bit quantization (my inference) |

**Compared with a data center GPU (illustrative, numbers in §8):**

| | DGX Spark (GB10) | B200 / GB300-class single GPU |
| --- | --- | --- |
| Memory | 128 GB LPDDR5x | About 180–288 GB HBM3e |
| Bandwidth | 273 GB/s | On the order of 8 TB/s |
| Bandwidth ratio | 1× | About 25–30× |

So DGX Spark's decode speed is roughly a few tens of times slower than a data center GPU; its strengths are that the model **fits** and it runs **the same software**, not speed.

---

## 3. How big and how fast: mental math and official numbers

### 3.1 Does it fit (illustrative)

```
weight size ≈ parameter count × bytes per parameter   (BF16 = 2, FP8 = 1, FP4 ≈ 0.5)
```

- 70B, FP8 → 70 GB: fits, with about 50 GB left for KV cache and the system.
- 120B, FP4 → about 60 GB: fits.
- 200B, FP4 → about 100 GB: just fits, with very little room for KV cache (the official 200B limit is probably calculated this way; my inference).
- 405B, FP4 → about 200 GB: needs two units.

### 3.2 Decode speed ceiling (illustrative)

```
tokens/s ceiling at batch = 1 ≈ 273 GB/s ÷ weight bytes read per token
```

| Model | Weights read per token | Ceiling (illustrative) |
| --- | --- | --- |
| 8B dense, FP4 | About 4 GB | About 68 tok/s |
| 70B dense, FP4 | About 35 GB | About 7.8 tok/s |
| GPT-OSS-120B (MoE, about 5.1B active parameters), 4-bit | About 2.7 GB | About 100 tok/s |

**Takeaway: on DGX Spark, MoE models are much faster than dense models of the same size**, because each token only reads the active experts.

### 3.3 Measurements published by NVIDIA [self-reported]

NVIDIA developer blog (2025-10-24), setup: 2048 input tokens, 128 output tokens, batch 1.

| Model | Engine | Prefill tok/s | Decode tok/s |
| --- | --- | --- | --- |
| GPT-OSS-20B | llama.cpp | 3,670 | 82.7 |
| GPT-OSS-120B | llama.cpp | 1,725 | 55.4 |
| Llama 3.1 8B NVFP4 | TensorRT-LLM | 10,257 | 38.7 |
| Qwen3 14B NVFP4 | TensorRT-LLM | 5,929 | 22.7 |
| Qwen3 235B (two units connected) | TensorRT-LLM | 23,477 | 11.7 |

How to read it:

- **Prefill is fast** (compute-bound), **decode is slow** (bandwidth-bound), which is exactly the difference covered in the interactive lesson [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1). But prefill doesn't hit peak either: Llama 8B's 10,257 tok/s × about 2 × 8B FLOP per token ≈ 164 TFLOP/s, only about 16% of 1 PFLOP (sparse) (illustrative calculation; no official dense peak is published).
- GPT-OSS-120B's decode (55.4) is faster than the dense Qwen3 14B (22.7), matching the MoE takeaway in §3.2.
- Later software updates: NVIDIA says llama.cpp got about 35% faster on average (2026-01), and vLLM with NVFP4 + MTP made Qwen3.6-35B up to 2.6× faster (2026-06) [self-reported]. The product page says "up to 1.9×"; the two numbers were measured differently.

---

## 4. Software and clustering multiple units

### Software

- **DGX OS**: based on Ubuntu, updated roughly twice a year (February and August).
- **Official playbooks** (build.nvidia.com/spark): vLLM, vLLM clusters, SGLang, llama.cpp, Open WebUI (Ollama), LM Studio, NIM, NCCL, NVFP4 quantization, Unsloth, LLaMA-Factory, ComfyUI, connecting multiple units, and more, as step-by-step guides.
- Other: DGX Dashboard, NVIDIA Sync (connect remotely from your laptop), Nsight, NGC containers, a 90-day NVIDIA AI Enterprise license (official store page).
- Note: the CPU is **Arm (aarch64)**, so packages you build yourself or less common Python wheels may not have Arm builds.

### Clustering multiple units

- **Cable directly** between the ConnectX-7 QSFP ports, or run one 200 GbE link per unit to a switch.
- Setup tools: the Cluster Assistant in NVIDIA Sync, or manual setup following the playbook (requires DGX OS from April 2026 or later).
- Scale: the playbook says 2–4 units; on 2026-12-01 NVIDIA announced Sync supports clusters of **up to 8 units**.
- Once connected, you run **true distributed inference** (tensor / pipeline parallel over NCCL), so a large model that doesn't fit on one unit can be split across several.
- Another tool, **NVIDIA PAIR**, is different: it spreads **different requests** across machines and **does not pool memory**, so it can't run a model that doesn't fit on one unit.
- Think in terms of the interactive lesson [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1): 200 GbE ≈ 25 GB/s, an order of magnitude slower than the 273 GB/s inside one unit. So when clustering, pipeline parallel (only a small activation passes between layers) is usually a better deal than tensor parallel (communication at every layer) (my inference).

---

## 5. Prices and models

| Model | Memory | Price | Source |
| --- | --- | --- | --- |
| DGX Spark Founders Edition (4 TB) | 128 GB | **US$6,950** (official store page, 2026-12-07) | NVIDIA Marketplace |
| Price history | | $3,999 at launch → raised to $4,699 in 2026-02 (reason: tight global memory supply) → now $6,950 | The raise to $4,699 was announced on the NVIDIA developer forum; the date of the raise to $6,950 is **[unconfirmed]** |
| **DGX Spark 64 GB** (launched 2026-10-23) | 64 GB | **From US$4,999**, sold only through OEMs (Acer, ASUS, Dell, Gigabyte, HP, MSI) | NVIDIA blog 2026-10-02 |
| OEM GB10 systems | 128 GB | Priced by each vendor | ASUS Ascent GX10, Dell Pro Max with GB10, HP ZGX Nano, and others |
| RTX Spark (Windows on Arm) | 128 GB | Price not yet announced | NVIDIA product page |

- The 64 GB version is the same GB10 with the same DGX OS and software; one unit runs about 100B parameters, and two connected with one QSFP cable give 128 GB, about 200B.
- Rising memory prices are the big backdrop of 2026: data centers soak up HBM and LPDDR capacity, and desktop products get more expensive as a result (my inference).

---

## 6. Good for / not good for

**Good for:**
- Running 70B–200B (4-bit) models locally for development, prompt testing, and agent testing.
- Fine-tuning (LoRA / QLoRA) mid-size models: 128 GB holds much larger models and optimizer states than consumer graphics cards.
- Developing CUDA / NVFP4 / vLLM / SGLang code, then moving it unchanged to the data center (same architecture, same software).
- Cases where data can't leave the company: local inference.
- Using MoE models as a local agent or coding assistant.

**Not good for:**
- High-concurrency production inference: the 273 GB/s bandwidth is a hard limit.
- Large dense models where decode speed matters: 70B dense gets only single-digit tok/s.
- Pretraining from scratch: compute and bandwidth are both tens of times behind the data center.
- Running only small models (≤ 14B): a single RTX card is usually faster and cheaper (my inference).

**Connection to your work:** It's a good fit for running LLM-as-a-judge locally. Judging is prefill-heavy with short outputs (a score or a short rationale), which lands right on DGX Spark's strength in prefill, and the evaluation data doesn't have to go to the cloud. The downside is that throughput falls short for large evaluation runs, so official scoring still belongs in the cloud.

---

## 7. Desktop and edge AI hardware compared

| Machine | Memory | Bandwidth | Highlights | Status |
| --- | --- | --- | --- | --- |
| **NVIDIA DGX Spark** | 128 GB (64 GB version also available) | 273 GB/s | Full CUDA stack, FP4, cluster up to 8 units | On sale |
| **NVIDIA DGX Station (GB300)** | GPU 252 GB HBM3e (7.1 TB/s) + CPU 496 GB LPDDR5X (396 GB/s), 748 GB coherent memory total | 7.1 TB/s (GPU) | 1 Blackwell Ultra + 72-core Grace, up to 20 PF FP4, ConnectX-8 800 Gb/s | Shipping from ASUS, GIGABYTE, MSI, Supermicro (2026-05); NVIDIA has not announced a price |
| **AMD Ryzen AI Max+ 395 (Strix Halo)** | Up to 128 GB LPDDR5x-8000 | 256 GB/s | x86, ROCm; the new PRO 495 goes up to 192 GB | On sale |
| **Apple Mac Studio M5 Ultra** | Up to 512 GB unified memory | 1.2 TB/s | More than 4× Spark's bandwidth; MLX, llama.cpp; no CUDA | Shipped 2026-09-22 (512 GB option late October), from US$5,499 |
| **NVIDIA Jetson AGX Thor (T5000)** | 128 GB | 273 GB/s | For robotics and edge, 40–130 W, 2,070 TFLOPS FP4 (sparse) [self-reported] | On sale |

**How to choose (my inference):**
- You want the same CUDA / NVFP4 / NCCL as the data center: **DGX Spark**.
- You want the fastest decode and room for very large models, and don't need CUDA: **Mac Studio M5 Ultra** (1.2 TB/s bandwidth).
- You want x86 on a low budget: **Strix Halo**.
- You want close to data center single-GPU performance on a very high budget: **DGX Station**.
- DGX Station total memory: the 2026-01 blog said 775 GB, the product page now says 748 GB (HBM shrank from the original plan; my inference).

---

## 8. Data center roadmap (late 2026)

### NVIDIA

| Product | Status | Key specs (official) |
| --- | --- | --- |
| **GB300 NVL72** (Blackwell Ultra) | Available now | 72 GPU + 36 Grace; 20 TB HBM, up to 576 TB/s; NVLink 130 TB/s (about 1.8 TB/s per GPU); FP4 1,440 PF (sparse) / 1,080 PF (dense) |
| **Vera Rubin NVL72** | **Shipping and ramping production** (2026-11-17 earnings); live at CoreWeave, Google Cloud, Azure, OCI, Nebius | Per GPU: 288 GB HBM4, 19.2 TB/s, NVFP4 inference 50 PF (**sparse**) / training 35 PF (dense); per rack 20.7 TB HBM4, 1,400 TB/s, NVFP4 inference 3,600 PF (sparse) / training 2,520 PF (dense); 6th-gen NVLink 3 TB/s per GPU, 216 TB/s per rack |
| Vera Rubin Ultra | Roadmap | NVL72, NVL144 (Kyber rack), NVL576 |
| Feynman | Roadmap | Kyber NVL1152 |
| **Groq 3 LPX** | Full production (2026-08) | Decode-only LPU rack, 256 LPUs per rack; Nebius is the first adopter; supported from Dynamo 1.6 |
| Rubin CPX (long-context prefill) | **[unconfirmed]**: originally planned for late 2026, but not in the latest POD product list | |

Watch the name: it is now officially **Vera Rubin NVL72**, not the NVL144 of early roadmaps.

### AMD

| Product | Status | Key specs (official) |
| --- | --- | --- |
| **MI355X** (CDNA 4) | Available | 288 GB HBM3E, 8 TB/s, 10.1 PF MXFP4 |
| **MI455X** (MI450 series) | **Launched 2026 Q3** (AMD Q3 earnings: data center revenue growth came from the MI450 series launch) | 432 GB HBM4, 23.3 TB/s, 40.3 PF MXFP4, 3.6 TB/s scale-up over UALoE |
| **Helios rack** | Production announced 2026-07; AMD Q3 earnings: Anthropic, Meta, Microsoft, OpenAI, Oracle Cloud Infrastructure are already running models and workloads on the first Helios systems, with Helios production expanding in Q4 | 72 GPU, 2.9 EF dense FP4, 31 TB HBM4 (compare with Vera Rubin NVL72 dense to dense: 2,520 PF) |
| MI500 / MI600 | 2027 / 2028 | |

### Others

| Product | Status | Highlights |
| --- | --- | --- |
| **Google TPU Ironwood (7th gen)** | GA | 9,216 chips per pod, 42.5 EF |
| Google TPU 8th gen (8t, 8i, 8tx, 8i Max) | Official page still says "Coming soon" | 8i: 288 GB HBM + 384 MB on-chip SRAM |
| **AWS Trainium3 (Trn3 UltraServer)** | GA | Up to 144 chips; each 2.52 PF FP8, 144 GiB HBM3e, 4.9 TB/s |
| AWS Trainium3SR | Limited preview (2026-12-01) | Inference chip with very large SRAM |
| AWS Trainium4 | 2027 | Officially claimed at 10× the compute of Trainium3 [self-reported] |

**Hardware trends in 2026 (my inference):**
1. **Inference specialization**: Groq LPX, Trainium3SR, TPU 8i, and Rubin CPX all hand prefill and decode to different chips, the same idea as P/D disaggregation in software.
2. **The rack is the new "one computer"**: NVL72 and Helios are both 72 GPUs in one scale-up domain; Wide-EP in serving is designed for this kind of rack.
3. **Memory is both the bottleneck and the cost**: HBM4 per-GPU bandwidth reaches 19–23 TB/s (Rubin 19.2, MI455X 23.3), but tight memory supply is pushing desktop prices up.

---

### 8.1 Google TPU vs GPU, and inference on TPU with SGLang (course: 10. Industry · TPU vs GPU)

**Analogy**: A GPU is a big workshop with thousands of workers who can do anything, each going to the shelves for parts; a TPU is an assembly line that only does "matrix multiplication", with parts entering at one end and passing from station to station. Google's official architecture page puts it this way: a GPU is still a general-purpose processor and must read and write registers or shared memory for every calculation; the TPU's matrix unit needs no memory access during the multiplication.

| Aspect | TPU v6e (Trillium) | TPU7x (Ironwood) | GPU comparison (sources already in the course) |
|---|---|---|---|
| Inside the chip | 1 TensorCore, 2 SparseCores | 2 TensorCores, 4 SparseCores (two chiplets, seen by software as 2 devices) | NVIDIA SMs and AMD CUs, which contain Tensor Cores / Matrix Cores |
| Peak compute | 918 TFLOPs (BF16), 1,836 TOPs (Int8) | 2,307 TFLOPs (BF16), 4,614 TFLOPs (FP8) | This table doesn't rank speed: no official like-for-like comparison exists |
| HBM per chip | 32 GB | 192 GiB (96 GiB per chiplet) | B200 180 GB, MI355X 288 GB |
| HBM bandwidth (official table says GBps) | 1,638 | 7,380 (the same page also says about 7.37 TB/s) | |
| Chip interconnect (ICI) | 4 ports, 800 GBps per chip, 2D torus | 6 links of 200 GBps each, 1,200 GBps per chip, 3D torus | NVLink goes through switches; TPU7x connects chip to chip directly inside a cube (copper), and between cubes through optical links and optical circuit switches (OCS) |
| One pod | 256 chips | 9,216 chips (144 cubes of 4×4×4) | |

- **TensorCore**: matrix multiply unit (MXU, a 256×256 systolic array on v6e and TPU7x) + vector unit + scalar unit. Multiplies take bfloat16, accumulation is FP32.
- **Everything goes through the compiler**: TPU programs must be compiled to TPU machine code by XLA (a JIT compiler). The cost is a compile on first run and a recompile whenever tensor shapes change, so inference engines fix the shapes and cache the compiled results.
- **The PyTorch path**: the 2026-10-20 release notes state that TorchTPU replaces the deprecated PyTorch/XLA. TPU7x supports JAX and PyTorch, not TensorFlow.
- **Inference engines**: Google's inference docs list vLLM and SGLang, each with both a JAX and a PyTorch backend.
  - **SGLang-JAX** (SGL-JAX): for TPU v6e and v7. Install with `uv pip install "sglang-jax[tpu]"` and start with `python -m sgl_jax.launch_server --device=tpu --dtype=bfloat16 --tp-size=4 …`.
  - **SGLang-TorchTPU**: development and testing focus on TPU7x; start from the `lmsysorg/sglang:v0.1.0-tpu` image; one host has 4 chips and 8 TensorCores.
- **The most common pitfall**: SGLang-JAX needs `JAX_COMPILATION_CACHE_DIR` set. The project's Qwen3 guide says it is required; without it, the first request stalls for about 4 minutes recompiling.
- **How to read the numbers**: the same guide lists Qwen3-8B at 8,521 output tok/s on one 4-chip TPU7x host (ISL/OSL 1024, 128 concurrent requests, mean TTFT 943 ms). This is **measured by the project itself**, with no official source comparing it to GPUs under the same conditions, so don't use it as a ranking.
- **How to get one**: TPUs are offered through Google Cloud (Compute Engine, GKE, Vertex AI). Ironwood and Trillium are GA; the 8th gen still says "Coming soon".

Sources (checked 2026-12-09): [TPU architecture](https://docs.cloud.google.com/tpu/docs/system-architecture-tpu-vm), [Intro to Cloud TPU](https://docs.cloud.google.com/tpu/docs/intro-to-tpu), [TPU v6e](https://docs.cloud.google.com/tpu/docs/v6e), [TPU7x](https://docs.cloud.google.com/tpu/docs/tpu7x), [Inference on Cloud TPU](https://docs.cloud.google.com/tpu/docs/tpu-inference), [PyTorch on Cloud TPU](https://docs.cloud.google.com/tpu/docs/pytorch-on-tpu), [Release notes](https://docs.cloud.google.com/tpu/docs/release-notes), [SGLang TPU docs](https://docs.sglang.io/docs/hardware-platforms/tpu), [sglang-jax](https://github.com/sgl-project/sglang-jax), [sglang-jax Qwen3 guide](https://github.com/sgl-project/sglang-jax/blob/main/docs/cookbook/autoregressive/Qwen/Qwen3.md), [sglang-torchtpu](https://github.com/sgl-project/sglang-torchtpu).

**Quick question**: When you split a model across many chips with tensor parallelism, how do an NVL72 rack and a TPU pod differ in "how the chips are interconnected"?

## 9. TOP500: November 2026

| Rank | System | HPL | Notes |
| --- | --- | --- | --- |
| 1 | **LineShine** (National Supercomputing Center in Shenzhen, China) | 2.198 EF | Took first place on its debut in 2026-06; the first Chinese No. 1 since Sunway TaihuLight in 2017; 304-core LX2 CPU, LingQi interconnect |
| 2 | El Capitan | 1.809 EF | |
| 3 | Frontier | 1.353 EF | |
| 4 | Aurora | 1.012 EF | |
| 5 | JUPITER Booster | 1.000 EF | Europe's first exascale system |

This list has no new exascale systems, and the top 10 is the same as in June. Note: LineShine is a CPU system. HPL is FP64 double precision, which is a different thing from the FP4 / FP8 compute used for AI (see [GPU fundamentals notes §7](GPU-Foundations-Bottlenecks-Industry.md)).

---

## 10. Hardware highlights of the second half of 2026

1. Vera Rubin NVL72 began volume shipments in Q3.
2. AMD MI450 series (MI455X) launched in Q3, and Helios production expanded in Q4.
3. Groq 3 LPX entered full production (2026-08).
4. DGX Spark 64 GB launched from $4,999 (2026-10-23); the 128 GB Founders Edition is currently $6,950 on the official store.
5. DGX Spark clusters expanded to up to 8 units (2026-12-01).
6. Mac Studio M5 Ultra shipped (2026-09-22; 512 GB option late October), up to 512 GB, 1.2 TB/s.
7. Google added TPU 8tx and 8i Max (2026-11); the 8th gen is still marked "coming soon".
8. AWS announced Trainium3SR (2026-12-01).

---

## 11. Self-check

1. DGX Spark has high AI compute, so why is decode on a 70B dense model still slow? Work it out yourself with the §3.2 formula.
2. Why does GPT-OSS-120B decode faster than Qwen3 14B on DGX Spark?
3. With two DGX Sparks connected, is tensor parallel or pipeline parallel the better fit? Why?
4. You want to run a judge model locally to evaluate 10,000 records. What are the pros and cons of DGX Spark, Mac Studio M5 Ultra, and a single RTX card?
5. In the phrase "1 PFLOP FP4 (with sparsity)", which two parts need discounting before you can compare with other cards?
6. The TOP500 No. 1 is a CPU system. Does that say anything about what hardware AI training uses?

---

## 12. Sources

All checked 2026-12-07.

**DGX Spark**
- Hardware specs (official docs) <https://docs.nvidia.com/dgx/dgx-spark/hardware.html> · DGX OS <https://docs.nvidia.com/dgx/dgx-spark/dgx-os.html>
- Official store (price) <https://marketplace.nvidia.com/en-us/enterprise/personal-ai-supercomputers/dgx-spark/>
- Price change announcement (2026-02-25, forum) <https://forums.developer.nvidia.com/t/2-23-2026-price-change-announcement/361713>
- 64 GB version (2026-10-02) <https://blogs.nvidia.com/blog/local-ai-dgx-spark-64gb-sync/>
- Official performance numbers (2025-10-24) <https://developer.nvidia.com/blog/how-nvidia-dgx-sparks-performance-enables-intensive-ai-tasks/>
- llama.cpp speedup (2026-01-05) <https://blogs.nvidia.com/blog/dgx-spark-and-station-open-source-frontier-models/>
- vLLM + NVFP4 + MTP (2026-06-01) <https://developer.nvidia.com/blog/run-local-ai-agents-with-faster-models-and-multi-node-clustering-on-nvidia-dgx-spark/>
- Clusters of up to 8 units (2026-12-01) <https://blogs.nvidia.com/blog/local-ai-openshell-rtx-spark-gtc-dc/>
- Playbooks: connecting multiple units <https://build.nvidia.com/spark/connect-multiple-sparks> · PAIR <https://build.nvidia.com/spark/pair>
- OEM: ASUS Ascent GX10 <https://www.asus.com/networking-iot-servers/desktop-ai-supercomputer/ultra-small-ai-supercomputers/asus-ascent-gx10/> · Dell Pro Max with GB10 <https://www.dell.com/en-us/shop/desktop-computers/dell-pro-max-with-gb10/spd/dell-pro-max-fcm1253-micro> · HP ZGX Nano <https://www.hp.com/us-en/workstations/zgx-nano-ai-station.html>
- RTX Spark <https://www.nvidia.com/en-us/products/rtx-spark/>

**Desktop and edge**
- DGX Station <https://www.nvidia.com/en-us/products/workstations/dgx-station/> · Shipping (2026-05-31) <https://blogs.nvidia.com/blog/nvidia-gtc-taipei-computex-2026-news/>
- AMD Ryzen AI Max+ 395 <https://www.amd.com/en/products/processors/desktops/ryzen/ryzen-ai-halo/ryzen-ai-max-plus-395.html> · PRO 495 (2026-10-12) <https://www.amd.com/en/blogs/2026/meet-the-next-amd-ryzen-ai-halo.html>
- Apple Mac Studio M5 (2026-08-25) <https://www.apple.com/newsroom/2026/08/apple-introduces-new-mac-studio-with-m5-max-and-m5-ultra/>
- Jetson Thor <https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/>

**Data center**
- GB300 NVL72 <https://www.nvidia.com/en-us/data-center/gb300-nvl72/> · Vera Rubin NVL72 <https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/>
- NVIDIA Q3 FY27 earnings (2026-11-17) <https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027>
- Vera Rubin POD roadmap <https://developer.nvidia.com/blog/nvidia-vera-rubin-pod-seven-chips-five-rack-scale-systems-one-ai-supercomputer/>
- Groq 3 LPX (2026-08-24) <https://blogs.nvidia.com/blog/vera-rubin-lpx-spectrum-x-nvlink-fusion/>
- AMD MI355X <https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html> · MI455X <https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html> · Helios <https://www.amd.com/en/blogs/2026/amd-launches-helios-the-highest-performing-rackscale-ai-infrastructure-solution.html> · Roadmap press release (2026-07-23) <https://ir.amd.com/news-events/press-releases/detail/1294/> · Q3 2026 earnings <https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results>
- Google Cloud TPU <https://cloud.google.com/tpu> · Next '26 (2026-04-22) <https://cloud.google.com/blog/products/compute/ai-infrastructure-at-next26> · TPU 8i Max / 8tx (2026-11-09) <https://blog.google/innovation-and-ai/infrastructure-and-cloud/global-network/tpu-8i-max-and-8tx/>
- AWS Trn3 <https://aws.amazon.com/ec2/instance-types/trn3/> · Trainium3SR (2026-12-01) <https://www.aboutamazon.com/news/aws/aws-trainium3sr-ai-inference-chip>

**TOP500**
- November 2026 list <https://www.top500.org/lists/top500/2026/11/>
