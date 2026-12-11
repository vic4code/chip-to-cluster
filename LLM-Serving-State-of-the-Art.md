# LLM Serving State of the Art: vLLM, SGLang, TensorRT-LLM, Dynamo, llm-d (2026-12)

These notes collect the current ways to "turn an LLM into an online service". They go with the inference chapters of the [interactive course](https://vic4code.github.io/high-performance-computing/):

| Topic | Interactive lesson | Section here |
| --- | --- | --- |
| Why prefill and decode differ | [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) | [§1](#1-build-intuition-first-a-very-busy-restaurant) |
| What the KV cache is and why it fills up | [KV cache](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) | [§2](#2-three-mental-math-formulas) |
| Inference optimization techniques | [Inference optimization](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) | [§4](#4-eight-core-techniques-2026-edition) |
| Quantization | [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1) | [§4.7](#47-low-precision-fp8-nvfp4-mxfp4-and-4-bit-kv-cache) |

> **Rules for numbers:** Versions and features come from official GitHub releases, official docs or official blogs (checked 2026-12-07; vLLM and llama.cpp / Ollama versions rechecked 2026-12-10). Numbers marked **[self-reported]** were measured by the project or vendor itself and have not been independently reproduced. Numbers marked **illustrative** are teaching estimates. This field changes every month, so check the release notes again before you quote anything.

Related notes: [NVIDIA vs AMD AI stack §6](NVIDIA-AMD-AI-Stack-Notes.md) (quantization format details), [Rust and high-performance languages](Rust-and-HPC-Languages.md), [AI hardware 2026 and DGX Spark](AI-Hardware-2026-DGX-Spark.md), [full knowledge map](HPC-Knowledge-Map-2026.md).

---

## Contents

1. [Build intuition first: a very busy restaurant](#1-build-intuition-first-a-very-busy-restaurant)
2. [Three mental-math formulas](#2-three-mental-math-formulas)
3. [The path a request takes through a serving system](#3-the-path-a-request-takes-through-a-serving-system)
4. [Eight core techniques (2026 edition)](#4-eight-core-techniques-2026-edition)
5. [Engine status: vLLM, SGLang, TensorRT-LLM and others](#5-engine-status-vllm-sglang-tensorrt-llm-and-others)
6. [Cluster layer: Dynamo, llm-d, Mooncake, LMCache](#6-cluster-layer-dynamo-llm-d-mooncake-lmcache)
7. [Metrics and benchmarks](#7-metrics-and-benchmarks)
8. [The 8 biggest changes in the second half of 2026](#8-the-8-biggest-changes-in-the-second-half-of-2026)
9. [How to choose and tune: decision flow](#9-how-to-choose-and-tune-decision-flow)
10. [How this connects to your work](#10-how-this-connects-to-your-work)
11. [Self-check](#11-self-check)
12. [Sources](#12-sources)

---

## 1. Build intuition first: a very busy restaurant

Think of the GPU as a restaurant kitchen:

- **Prefill (reading the order)**: the customer hands the whole order (the prompt) to the kitchen at once, and the kitchen can work on many dishes in parallel. This phase is limited by **compute** (compute-bound).
- **Decode (serving one dish at a time)**: after that, every output token requires carrying the whole cookbook (the model weights) and this customer's notes (the KV cache) from the storeroom to the stove once. This phase is limited by **carrying speed**, that is, memory bandwidth (memory-bound).
- **Batching (sharing tables)**: one trip from the storeroom prepares the next dish for many customers at once. One load of the weights serves N people, so the larger the batch, the cheaper each token.
- **KV cache (each table's notebook)**: you have to remember everything each customer ordered before, and it sits next to the stove (HBM). Stove space is limited, so once there are too many notebooks, new customers cannot get in.

Almost every serving technique is answering these four questions: **how to make the shared tables bigger, how to make notebooks take less space, how to avoid rewriting duplicate notes, and how to keep order-reading and dish-serving from blocking each other.**

---

## 2. Three mental-math formulas

### Formula 1: how big the KV cache is for one token

```
KV bytes / token = 2 (K and V) × layers × KV heads × head_dim × bytes per number
```

Example: Llama 3.1 8B (32 layers, 8 KV heads, head_dim 128, FP16 = 2 bytes)
→ 2 × 32 × 8 × 128 × 2 = 131,072 bytes ≈ **128 KiB / token**.
A 32K-token conversation ≈ 4 GiB. FP8 KV halves that, and NVFP4 KV roughly halves it again.

### Formula 2: upper bound on decode speed (batch = 1)

```
tokens/s upper bound ≈ memory bandwidth ÷ bytes read per token (≈ active parameters × bytes per parameter)
```

**Illustrative**: DGX Spark has 273 GB/s of bandwidth.
- 70B dense, 4-bit (about 35 GB) → upper bound about 7.8 tok/s.
- GPT-OSS-120B is MoE and activates only about 5.1B parameters per token, about 2.7 GB in MXFP4 (4.25 bits per weight: 4-bit values plus one shared 8-bit scale per 32 values) → upper bound about 100 tok/s. NVIDIA's published measurement is 55.4 tok/s (llama.cpp) [self-reported]. That is below the bound because the KV also has to be read, the active experts change, and kernels have extra overhead.

This is why **MoE + low precision** pays off so well on low-bandwidth machines.

### Formula 3: how large a batch has to be to go from "bandwidth-bound" to "compute-bound"

```
Per token per parameter: 2 FLOP of math (one multiply, one add), read "bytes per parameter" (weights shared by the whole batch)
At batch = B, every 1 byte of weights read supports 2B ÷ bytes per parameter FLOP
Critical batch B* ≈ (peak compute ÷ bandwidth) × bytes per parameter ÷ 2
```

**Illustrative**: one card with about 5 PFLOP/s dense FP8 and 8 TB/s of bandwidth has peak compute ÷ bandwidth ≈ 625 FLOP/byte. FP8 weights are 1 byte per parameter → B* ≈ 625 × 1 ÷ 2 ≈ 312. Below a batch of about 300 you are bandwidth-bound; above it you start to be compute-bound (this ignores KV cache reads, so the real crossover is higher).

Intuitive version: the larger a card's "compute ÷ bandwidth" ratio, the larger the batch you need to saturate its compute. Cards like Blackwell / Rubin have a very high ratio, so serving systems push hard for big batches, prefix sharing and speculative decoding. The goal is always the same: **do more work per load of the weights**.

---

## 3. The path a request takes through a serving system

```mermaid
flowchart LR
  C["Client<br/>OpenAI / Anthropic API"] --> G["Gateway / Router<br/>(mostly Rust)<br/>KV-aware, session affinity"]
  G --> F["Frontend<br/>tokenize, chat template"]
  F --> S["Scheduler<br/>continuous batching<br/>chunked prefill"]
  S --> P["Prefill workers<br/>compute KV"]
  P -- "KV transfer<br/>NIXL / Mooncake" --> D["Decode workers<br/>one token at a time<br/>+ speculative decoding"]
  D --> K[("Tiered KV cache<br/>HBM → DRAM → SSD → remote")]
  P --> K
  D --> F
```

1. **Gateway / Router**: decides which machine the request goes to. The 2026 focus is **KV-aware routing**: send the request to a machine that already holds the KV cache for this prefix, so it does not have to be recomputed. This layer is now almost always written in Rust (see the [Rust notes](Rust-and-HPC-Languages.md)).
2. **Frontend**: turns text into tokens, applies the chat template, and enforces grammar constraints for structured output. vLLM and SGLang are both experimenting with rewriting this layer in Rust.
3. **Scheduler**: decides at each step which requests run together.
4. **Prefill / Decode workers**: can live on the same machine or be split apart (P/D disaggregation).
5. **Tiered KV cache**: hot KV stays in HBM; cold KV moves out to CPU memory, SSD and remote storage.

---

## 4. Eight core techniques (2026 edition)

### 4.1 Continuous batching and chunked prefill

- **Continuous batching**: schedules one step at a time. As soon as a request produces its last token, a new request fills the slot on the next step, without waiting for the whole batch to finish.
- **Chunked prefill**: splits a long prompt into small chunks and runs them in the same step as other requests' decode, so one long prompt does not stall everyone.
- New in 2026 [official]: vLLM 0.31 added `--max-num-active-seqs` and an adaptive `--long-prefill-token-threshold`; 0.34 added optional cache-aware admission (deciding who to admit first based on cache hits).

### 4.2 Paged KV cache (the PagedAttention idea)

- Like virtual memory in an operating system: the KV cache is split into fixed-size blocks that do not need contiguous space, so fragmentation almost disappears.
- [Official] vLLM 0.34 changed the default block size from 16 to **64** (ROCm is still 16), turned on extensible KV cache by default, and set `gpu_memory_utilization` to 1.0 by default. The official example: MiniMax-M3 on H200 can hold 672K tokens instead of 433K, but TPOT gets 6–18% slower for some models [self-reported].
- Note: vLLM 0.25 already removed the "legacy PagedAttention kernel". The idea is still there; the implementation moved to the new attention backends.

### 4.3 Prefix caching (RadixAttention / automatic prefix caching)

- Many requests start the same way (system prompt, agent tool descriptions, RAG documents, multi-turn chat history). KV that has already been computed is reused directly, skipping the duplicate prefill.
- SGLang's RadixAttention manages shared prefixes with a radix tree. In 2026 the default is **UnifiedRadixTree**, one tree that manages full attention, sliding window and Mamba-style state [official]. Since 0.5.21, SGLang's prefix cache core uses a Rust implementation by default [official].
- This matters especially for agent workloads: the prefixes of multi-turn tool calls are almost identical.

### 4.4 Prefill / Decode disaggregation (P/D disaggregation)

- Put prefill and decode on different GPU pools: the prefill pool is compute-heavy, the decode pool is bandwidth-heavy, and each scales on its own. The KV computed by prefill is sent to the decode machines over a fast network (NVLink, RDMA).
- Classic papers: DistServe (optimizes for goodput) and Splitwise.
- Further steps in 2026:
  - vLLM supports **E/P/D** (the encoder is split out too, for multimodal) [official].
  - SGLang 0.5.21 can switch machines between prefill and decode roles without a restart [official].
  - **Attention / FFN disaggregation** (MegaScale-Infer, Step-3 AFD): puts attention and the MoE FFN on different nodes, an even finer split.

### 4.5 Wide Expert Parallelism (large-scale MoE expert parallelism)

- MoE models use only a few experts per token. Spread hundreds of experts across dozens of cards, with each card holding only a few experts, and the batch can get very large.
- Key components: DeepEP (DeepSeek's all-to-all communication library; V2 switched to an NCCL Gin backend, and V2.5 removed V1 and NVSHMEM), EPLB (expert load balancing), and Elastic EP (if one card fails, the deployment shrinks and keeps running).
- [Self-reported] On one GB300 NVL72 rack, vLLM ran DeepSeek-V4.1-Flash (AgentX workload) with P/D + Wide-EP and reported 954K tokens/s per GPU and P90 196 tok/s per user. It also claims decode throughput within 6% of DeepSeek's own engine DeepInfer across batch 8–256 (that comparison was measured on GB200). SGLang reports "on par or ahead" on DeepInfer's own benchmark: up to 1.04× on prefill with 4 GB300 / B300, and decode steps up to 7.4% shorter on 64 GB300 [self-reported]. AgentX counts tokens differently from ordinary chat benchmarks, so do not compare these numbers directly with others.
- vLLM's Elastic EP cut scale-down downtime from 100 seconds to 0.82 seconds [self-reported].

### 4.6 Speculative decoding

- First guess several tokens cheaply, then the main model verifies multiple tokens with a single read of the weights. This breaks straight through the "one token at a time" bandwidth wall. The output distribution is the same as without speculation (lossless), unless you pick a lossy method.
- Mainstream drafters in 2026:
  - **EAGLE-3**: a small draft head trained on features from multiple layers of the main model.
  - **MTP**: the model's own multi-token prediction heads (since DeepSeek-V3), used directly as the drafter.
  - **n-gram / suffix decoding**: no model at all; finds repeated spans in text that has already appeared. Very effective for code and agents. vLLM 0.34 moved suffix decoding onto the GPU, 1.05–1.33× faster than the old implementation [self-reported].
  - **DFlash (block diffusion drafter), DSpark (semi-autoregressive drafter + confidence-based verification scheduling)**: new methods in 2026, already supported by vLLM, SGLang and TensorRT-LLM [official].
- Removed: Medusa (dropped in both vLLM 0.33 and TensorRT-LLM 1.3) and vLLM's MLP speculator.
- Starting with MLPerf Inference v6.0, the DeepSeek-R1 interactive scenario **officially allows speculative decoding** [official].

### 4.7 Low precision: FP8, NVFP4, MXFP4 and 4-bit KV cache

- Weights: FP8 is now the baseline; from Blackwell on, NVFP4 / MXFP4 are mainstream (for format differences see [NVIDIA vs AMD notes §6.1](NVIDIA-AMD-AI-Stack-Notes.md)).
- KV cache: FP8 KV is widespread; in the second half of 2026 **NVFP4 KV** landed in vLLM (since 0.25, extended to more GPU generations in 0.32) and TensorRT-LLM (1.3) [official]. Halving the KV lets the same card hold longer conversations and bigger batches.
- vLLM's quantization entry points: LLM Compressor, NVIDIA ModelOpt, AMD Quark, GGUF. TorchAO is marked deprecated in the vLLM docs [official].
- **Validate quality**: low-precision KV is more sensitive on long context and reasoning tasks. Always run regression on a golden test set or with LLM-as-a-judge.

### 4.8 Kernels, compilation and CUDA Graph

- Attention kernels: FlashAttention-3 (Hopper), **FlashAttention-4 (Blackwell, 2026-03)**, FlashInfer (a customizable attention engine), FlashMLA (DeepSeek's MLA kernel; no longer supports Hopper as of 2026-09).
- Sparse attention: NSA → DeepSeek Sparse Attention (V3.2) → DeepSeek-V4's hybrid compressed sparse attention (1M context). Long-context cost goes from "read everything" to "read only the selected part".
- CUDA Graph: records the decode loop and replays it, saving Python and kernel launch overhead. vLLM 0.34 supports breakable CUDA graphs for Qwen3.5 without torch.compile, cutting ITL by 3.0–8.8% [self-reported].
- Structured output (JSON schema, grammar): backends are xgrammar, llguidance (Rust) and outlines.

---

## 5. Engine status: vLLM, SGLang, TensorRT-LLM and others

| Engine | Latest version (2026-12-07) | Second-half 2026 highlights | Best for |
| --- | --- | --- | --- |
| **vLLM** | 0.35.0 (2026-12-08); highlights from 0.34.0 (2026-11-16) | Model Runner V2 becomes the only execution core (V1 removed); default block 64; Rust frontend experimental; NVFP4 KV; DFlash / DSpark; Wide-EP, Elastic EP; TPU moves to the `vllm-torchtpu` plugin; CUDA 13.0 only | Most models, most hardware, biggest community; the default first choice |
| **SGLang** | 1.0.0 (2026-12-04) | 1.0 is about API stability: old flags removed, and startup fails with a hint showing the new name; `sgl-model-gateway` deleted and replaced by the slimmer Rust `sgl-router`; HiCache three-tier KV; UnifiedRadixTree; Rust HTTP frontend experimental | Heavy prefix reuse (agents, RAG), large-scale MoE, structured output |
| **TensorRT-LLM** | 1.3.0 (2026-11-20) | **TensorRT backend removed, only the PyTorch backend remains**, `trtllm-build` is gone; KV Cache Manager V2; NVFP4 KV; supports Anthropic `/v1/messages` | Maximum performance on NVIDIA hardware, teams using the full NVIDIA stack |
| **TGI (Hugging Face)** | 3.3.7, repo archived | Officially in maintenance mode; recommends vLLM or SGLang, and llama.cpp or MLX for local use | Not recommended for new projects |
| **llama.cpp / Ollama** | v1.1.1 / 0.40.21 | Runs locally, at the edge, on Apple Silicon and on DGX Spark | Single user on a local machine, laptops, offline |
| **mistral.rs** | 0.9.5 | Pure Rust inference engine with OpenAI / Anthropic compatible APIs | Embedding inference in Rust |

### vLLM renames and removals to remember

- `VLLM_USE_V2_MODEL_RUNNER=0` makes 0.34 fail at startup (the V1 runner has been deleted).
- 0.32 removed cascade attention, `bench throughput --dataset` and the sonnet dataset.
- 0.33 (the GitHub tag is `v0.33.0rc3`, PyPI has 0.33.0) removed Medusa; lm-format-enforcer is marked deprecated, and the docs say it will be removed in 0.35.
- 0.34 removed Marlin W4A8 and `fp_quant`.
- The Rust part: **vllm-frontend-rs** under the `rust/` directory is an OpenAI-API-compatible Rust frontend (axum) that talks to the Python EngineCore over ZMQ. Turn it on with `VLLM_USE_RUST_FRONTEND=1`. **It is still experimental.**
- Router: a separate repo, `vllm-project/router` (Rust, 0.1.18); its README says it is forked from SGLang Model Gateway.

### SGLang 1.0 upgrade notes

- `--enable-dp-attention` became `--attn-dp-size`; `--disable-cuda-graph` was split into two flags. The old flags cause an error in 1.0.
- Bad settings that used to be silently ignored are now rejected.
- The admin API requires `--admin-api-key`.
- Promise: during 1.x, no feature will be removed without a prior deprecation.
- The old `sgl-model-gateway` was deleted and replaced by the slimmer `sgl-router`. If you need full gateway features, there is a separate project, **Shepherd Model Gateway (SMG)**: an engine-agnostic Rust gateway that is not part of SGLang.


### Five tools that often get compared actually do different things (checked 2026-12-09)

The interactive version is the course lesson "Choosing a Runtime" (07. Serving Engines): <https://vic4code.github.io/high-performance-computing/#/inference-runtimes/1>. There is no speed ranking here, because none of these projects publishes a current comparison on "the same machine with the same model".

| Tool | What it is | Model files it reads | How it reaches the chip | When memory runs short | External interface | Latest version / license |
| --- | --- | --- | --- | --- | --- | --- |
| **llama.cpp** | Inference runtime (C/C++, built on ggml) | GGUF (convert with `convert_hf_to_gguf.py`, compress with `llama-quantize`) | Backend chosen at compile time: CPU, Metal (on by default on macOS), CUDA, HIP, Vulkan, SYCL | GGUF quantization; `--n-gpu-layers N` puts only N layers in VRAM and leaves the rest in RAM | Built-in OpenAI-compatible server (default port 9931), `-np` sets the slot count, continuous batching on by default | v1.1.1 (2026-12-04) / MIT |
| **CTranslate2** | Inference runtime (C++ plus Python), strongest at translation, speech and similar Transformers | Its own converted format (converters for Transformers, OpenNMT, Fairseq, Marian, OPUS-MT) | GPU requires CUDA 12.x, convolutional models also need cuDNN; CPU uses Intel MKL by default | `compute_type`: int8, int8_float16, float16, etc. | A library with no built-in server; `translate_batch`, `inter_threads` | v4.9.2 (2026-12-04) / MIT |
| **vLLM** | Inference server (Python, runs on PyTorch) | Reads Hugging Face models directly | Ships prebuilt C++ and CUDA binaries tied to specific CUDA and PyTorch versions; the docs recommend installing into a fresh environment | Quantization (FP8, INT4, AWQ, GPTQ, etc.); `--tensor-parallel-size` splits across GPUs; `gpu_memory_utilization` | `vllm serve`, OpenAI-compatible | v0.35.0 (2026-12-08) / Apache-2.0 |
| **DeepSpeed** | Mainly a training library (ZeRO etc.); inference is a side feature | Already-loaded PyTorch / Hugging Face models, no export needed | Sits on top of PyTorch; `replace_with_kernel_inject=True` swaps in its own kernels | ZeRO-Inference: weights spread across GPU, CPU and NVMe | DeepSpeed-MII (gRPC, last release v0.3.3, 2025-03-25) | v0.20.2 (2026-11-28) / Apache-2.0 |
| **LLaMA-Factory** | Fine-tuning tool (LoRA, QLoRA, full-parameter, etc.) | Hugging Face models plus LoRA adapters | Training runs on PyTorch; inference uses Hugging Face Transformers by default, or can be handed to vLLM or SGLang workers (`infer_backend`) | QLoRA: the README estimates 120 GB for full-parameter on a 7B model, 16 GB for LoRA, 6 GB for 4-bit QLoRA | `llamafactory-cli api` (OpenAI style, Transformers behind it by default, switchable to vLLM / SGLang) | v0.9.5 (2026-05-30) / Apache-2.0 |

**The role of CUDA here**: the tool decides "what to compute and what goes first"; CUDA (compiler, runtime, and libraries such as cuBLAS and cuDNN) makes those operations actually run on NVIDIA GPUs. The path is: tool → math layer (PyTorch or the tool's own kernels) → device libraries (CUDA / Metal / CPU math libraries) → driver → chip. When something will not install, it is usually because one layer in this chain has a mismatched version.

**One-line picks**: llama.cpp for a single user, a small machine or a Mac; CTranslate2 for translation, speech or CPU serving; vLLM for many concurrent users on data center GPUs; DeepSpeed for training very large models; LLaMA-Factory for fine-tuning, then hand the result to one of the engines above for production.

Sources (official READMEs and docs of each project): [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/README.md), [llama.cpp build](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md), [llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md), [CTranslate2](https://github.com/OpenNMT/CTranslate2/blob/master/README.md), [CTranslate2 installation](https://github.com/OpenNMT/CTranslate2/blob/master/docs/installation.md), [vLLM](https://github.com/vllm-project/vllm/blob/main/README.md), [vLLM GPU installation](https://github.com/vllm-project/vllm/blob/main/docs/getting_started/installation/gpu.cuda.inc.md), [DeepSpeed](https://github.com/deepspeedai/DeepSpeed/blob/master/README.md), [ZeRO-Inference](https://github.com/deepspeedai/DeepSpeedExamples/blob/master/inference/huggingface/zero_inference/README.md), [DeepSpeed-MII](https://github.com/deepspeedai/DeepSpeed-MII/blob/main/README.md), [LLaMA-Factory](https://github.com/hiyouga/LlamaFactory/blob/main/README.md).

---

## 6. Cluster layer: Dynamo, llm-d, Mooncake, LMCache

The engine handles "how things run inside one machine"; the cluster layer handles "how many machines divide the work".

| Project | Version | What it is | Second-half 2026 highlights |
| --- | --- | --- | --- |
| **NVIDIA Dynamo** | 1.7.1 (2026-12-04) | An orchestration layer on top of vLLM / SGLang / TensorRT-LLM. The README says "Rust for performance, Python for extensibility"; the router, runtime and frontend are Rust, the K8s operator is Go | KV-aware routing, SLA-driven Planner autoscaling, Global Router across multiple pools, deadline-ordered queues; **KVBM was marked deprecated in 1.5 and is no longer shipped from 1.7**, KV offloading now uses each engine's native features |
| **llm-d** | 1.1.0 (2026-12-07; 1.0.0 was 2026-10-20) | Kubernetes-native distributed inference (started by Red Hat, Google Cloud, IBM Research, CoreWeave, NVIDIA; CNCF Sandbox) | Prefix-cache-aware routing, P/D disaggregation + Wide-EP, tiered KV offloading, multi-tenant QoS, router high availability; 1.1 adds fairer flow control and cache-aware admission; the full Endpoint Picker from the Gateway API Inference Extension moved into llm-d |
| **Mooncake** | 0.3.14 | Kimi's (Moonshot AI) KV-cache-centric architecture, FAST'25 best paper | Transfer Engine (RDMA, NVLink, NVMe-oF, CXL, etc.), Mooncake Store; already integrated into vLLM, SGLang, TensorRT-LLM, LMDeploy, Dynamo |
| **LMCache** | 0.5.9 (2026-12-02) | A standalone KV cache layer whose lifetime is not tied to the engine | CPU RAM → local SSD → remote (Redis, S3, Mooncake, NIXL); can reuse non-prefix KV (CacheBlend) |
| **NIXL** | 1.5.2 | NVIDIA's inference data movement library, used to transfer KV in P/D disaggregation | Added NIXL EP (elastic expert parallel communication) and NIXL Store |

### Tiered KV cache (the common vocabulary of 2026)

| Tier | Location | Example |
| --- | --- | --- |
| G1 | GPU HBM | KV in active use |
| G2 | CPU memory | Recently used, may be used again |
| G3 | Local SSD | Colder conversations |
| G3.5 | Rack-level, Ethernet-attached flash | NVIDIA CMX (BlueField-4) [officially announced; I have not confirmed actual shipments] |
| G4 | Shared storage | Object storage, file systems |

Intuition: **recomputing a prefix costs GPU compute; bringing it back from a lower tier costs bandwidth.** As long as bringing it back is faster than recomputing, it is worth storing. Workloads with lots of repeated prefixes, such as long conversations, agents and RAG, benefit the most.

---

## 7. Metrics and benchmarks

| Metric | In plain words | Who cares |
| --- | --- | --- |
| **TTFT** (time to first token) | From pressing send to seeing the first word | Chat experience |
| **TPOT / ITL** (time per output token / inter-token latency) | How fast the words come out | Streaming experience |
| **Throughput** (tokens/s/GPU) | Total tokens one card generates per second | Cost |
| **Goodput** | Requests per second that meet the SLO (e.g., p99 TTFT ≤ 1.5 s) | Capacity you can actually sell |
| **$/million tokens** | Cost | Bosses, customers |

- **MLPerf Inference**: the latest round is **v6.1 (2026-09-17)**, with 30 submitters, new end-to-end RAG and Agentic Edge tests, and Vera Rubin's first appearance in the Preview category [official]. The latency limits for the DeepSeek-R1 interactive scenario are TTFT 1.5 s and TPOT 15 ms ([MLPerf inference rules](https://github.com/mlcommons/inference_policies/blob/master/inference_rules.adoc)).
- **InferenceX** (SemiAnalysis, formerly InferenceMAX): continuously runs many vendors' hardware and engines on public GitHub Actions; in 2026-08 it launched **AgentX** (an open multi-turn agent workload of more than 1M tokens).
- **Tools**: `vllm bench serve` (0.34 supports trace replay, BFCL, Responses API), GuideLLM.
- **Three traps when reading benchmarks**: (1) numbers from different workloads (chat, agent, long context) are not comparable; (2) look at throughput and per-user speed together, because you can inflate throughput by pushing per-user speed very low; (3) for vendor-measured numbers, look for a reproducible configuration.

---

## 8. The 8 biggest changes in the second half of 2026

1. **vLLM rewrote its execution core**: Model Runner V2 is now the only runner, and KV allocation defaults changed (block 64, extensible KV).
2. **Rust enters the serving hot path**: vLLM's Rust frontend and router, SGLang's Rust server, sgl-router and Rust radix core, Dynamo's Rust router.
3. **SGLang 1.0**: API stability first, with the gateway split out and renamed.
4. **TensorRT-LLM 1.3 has only the PyTorch backend**: the "build an engine first, then serve" workflow is over.
5. **Speculative decoding becomes standard**: new drafters such as DFlash and DSpark are supported by all three major engines; MLPerf officially allows it; Medusa was removed.
6. **Rack-scale serving matures**: P/D + Wide-EP on NVL72, Elastic EP with about 1 second of downtime, and open-source engines self-reporting that they caught up with DeepSeek's own engine.
7. **KV cache becomes multi-tier and shareable**: from HBM all the way to SSD and object storage; 4-bit KV becomes common; Dynamo stopped doing its own KV management and hands it to the engines and to LMCache and Mooncake.
8. **Workloads shift toward agents**: AgentX, the RAG / agentic tests in MLPerf v6.1, session affinity in Dynamo and llm-d.

---

## 9. How to choose and tune: decision flow

```mermaid
flowchart TD
  A["Measure first: TTFT, TPOT, tokens/s, GPU utilization, KV usage"] --> B{"Where is the bottleneck?"}
  B -- "High TTFT, long prompts" --> C["prefix caching, chunked prefill;<br/>P/D disaggregation for heavy traffic"]
  B -- "High TPOT, small batch" --> D["speculative decoding (MTP / EAGLE-3 / suffix);<br/>FP8 / NVFP4 weights"]
  B -- "KV full, queueing" --> E["FP8 / NVFP4 KV, offload KV to CPU / SSD,<br/>tune max-num-seqs"]
  B -- "Very large MoE" --> F["Wide-EP + EPLB; P/D disaggregation"]
  B -- "Many machines, low cache hit rate" --> G["KV-aware router<br/>(Dynamo / llm-d / sgl-router / vllm-router)"]
  C --> H["Regression check: quality (golden test set, LLM-as-a-judge) + cost"]
  D --> H
  E --> H
  F --> H
  G --> H
```

**Simple rules for picking an engine (my inference, not official advice):**
- Not sure what to pick: **vLLM**.
- Agents / RAG, lots of repeated prefixes, structured output: **SGLang** (vLLM + prefix caching also works; try both).
- All NVIDIA, squeezing out the last 10–20%: **TensorRT-LLM**, or Dynamo with any engine.
- Many models and many tenants on Kubernetes: **llm-d** or **Dynamo**.
- Single local machine: **llama.cpp / Ollama**; on DGX Spark, vLLM, SGLang and llama.cpp all have official playbooks.

---

## 10. How this connects to your work

- **LLM evaluation**: an evaluation pipeline is also a serving workload. Scoring thousands of items with the same rubric / system prompt means highly repeated prefixes, so turning on prefix caching (or using SGLang) usually saves a lot of prefill. If the judge model uses low-precision KV, first confirm the score distribution has not drifted.
- **RAG and rerankers**: RAG retrieves long documents, so prefill is heavy; LMCache's CacheBlend was designed for "same content, different document order". Rerankers have short outputs and big batches, and are usually compute-bound rather than bandwidth-bound.
- **AI agents**: multi-turn tool calls make the prefix keep growing, so TTFT depends mainly on the cache hit rate. This is also why 2026 benchmarks shifted toward AgentX.
- **Inference acceleration research**: when reading a paper, ask three things first: does it save prefill compute, decode bandwidth, or KV space? At what batch size was it measured? Did quality drop?

---

## 11. Self-check

1. Using Formula 1: a model with 64 layers, 8 KV heads, head_dim 128, FP8 KV. How many GB does a 100K-token conversation take?
2. Why is decode bandwidth-bound at batch = 1, and why does it become compute-bound as the batch grows?
3. What problem does P/D disaggregation solve? What new cost does it add?
4. Your judge pipeline has a 3K-token system prompt and a 500-token answer per item. Which part of the cost can prefix caching roughly save?
5. vLLM 0.34 made the default block size larger and set `gpu_memory_utilization` to 1.0 by default. What benefits and risks might that bring?
6. A vendor says "our tokens/s/GPU is 3× the competitor's". Which three things should you ask?

---

## 12. Sources

All checked on 2026-12-07.

**Engines**
- vLLM releases: <https://github.com/vllm-project/vllm/releases> · Docs: <https://docs.vllm.ai/en/latest/> · Rust frontend: <https://github.com/vllm-project/vllm/tree/main/rust> · router: <https://github.com/vllm-project/router>
- vLLM blog: Wide-EP on GB300 NVL72 <https://vllm.ai/blog/2026-10-23-deepseek-v41-flash-pd-wide-ep> · Elastic EP <https://vllm.ai/blog/2026-10-19-elastic-ep-near-zero-downtime> · Tiered KV offloading <https://vllm.ai/blog/2026-09-10-tiered-kv-offloading> · Suffix decoding <https://vllm.ai/blog/2026-11-30-suffix-decoding-mrv2>
- SGLang v1.0.0: <https://github.com/sgl-project/sglang/releases/tag/v1.0.0> · Shepherd Model Gateway: <https://github.com/smg-project/smg> · SGLang vs DeepInfer: <https://lmsys.org/blog/2026-10-24-dsv41-deepinfer>
- TensorRT-LLM releases: <https://github.com/NVIDIA/TensorRT-LLM/releases>
- TGI (archived): <https://github.com/huggingface/text-generation-inference>
- llama.cpp: <https://github.com/ggml-org/llama.cpp> · Ollama: <https://github.com/ollama/ollama> · mistral.rs: <https://github.com/EricLBuehler/mistral.rs>

**Cluster layer**
- NVIDIA Dynamo: <https://github.com/ai-dynamo/dynamo> · NIXL: <https://github.com/ai-dynamo/nixl>
- llm-d releases: <https://github.com/llm-d/llm-d/releases> · Gateway API Inference Extension: <https://github.com/kubernetes-sigs/gateway-api-inference-extension>
- Mooncake: <https://github.com/kvcache-ai/Mooncake> · Paper (FAST'25): <https://www.usenix.org/system/files/fast25-qin.pdf>
- LMCache: <https://github.com/LMCache/LMCache>
- NVIDIA CMX: <https://www.nvidia.com/en-us/data-center/ai-storage/cmx/>

**Papers**
- DistServe <https://arxiv.org/abs/2401.09670> · Splitwise <https://arxiv.org/abs/2311.18677> · MegaScale-Infer <https://arxiv.org/abs/2504.02263> · Step-3 AFD <https://arxiv.org/abs/2507.19427>
- EAGLE-3 <https://arxiv.org/abs/2503.01840> · DeepSeek-V3 (MTP) <https://arxiv.org/abs/2412.19437> · DFlash <https://arxiv.org/abs/2602.06036> · DSpark <https://arxiv.org/abs/2607.05147>
- FlashAttention-3 <https://arxiv.org/abs/2407.08608> · FlashAttention-4 <https://arxiv.org/abs/2603.05451> · FlashInfer <https://arxiv.org/abs/2501.01005> · FlashMLA <https://github.com/deepseek-ai/FlashMLA> · DeepEP <https://github.com/deepseek-ai/DeepEP>
- NSA <https://arxiv.org/abs/2502.11089> · DeepSeek-V3.2 (DSA) <https://arxiv.org/abs/2512.02556> · DeepSeek-V4 <https://arxiv.org/abs/2606.19348>
- NVFP4: <https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/>

**Benchmark**
- MLPerf Inference v6.1: <https://mlcommons.org/2026/09/chairs-mlperf-inference-v6-1/> · v6.0: <https://mlcommons.org/2026/04/mlperf-inference-v6-0-results/>
- InferenceX: <https://github.com/SemiAnalysisAI/InferenceX>
