# Rust and HPC Languages: From Inference Routers to GPU Kernels (2026-12)

This note answers three questions:

1. Why are AI serving systems in 2026 rewriting more and more of their code in Rust?
2. What languages and DSLs are there for writing GPU kernels today, and what is each one good for?
3. What versions are CPU-side parallel programming standards (OpenMP, MPI, C++) at now?

> **Number rule:** All versions were checked against official GitHub releases, official docs, or official blogs (checked on 2026-12-07). For "why Rust", I quote each project's own words where possible; anything marked **(my inference)** is my own synthesis, not an official statement.

Related notes: [Latest LLM serving technology](LLM-Serving-State-of-the-Art.md), [AI hardware 2026 and DGX Spark](AI-Hardware-2026-DGX-Spark.md), [GPU clusters and CUDA/ROCm learning map](GPU-Cluster-CUDA-Learning-Map.md), [Complete knowledge map](HPC-Knowledge-Map-2026.md).

---

## Contents

1. [Intuition: Python is the conductor, Rust is the orchestra's metronome](#1-intuition-python-is-the-conductor-rust-is-the-orchestras-metronome)
2. [Where Rust sits in the AI inference stack](#2-where-rust-sits-in-the-ai-inference-stack)
3. [How Rust and Python connect: PyO3, maturin, tokio](#3-how-rust-and-python-connect-pyo3-maturin-tokio)
4. [Current Rust version and language essentials](#4-current-rust-version-and-language-essentials)
5. [Map of GPU kernel languages and DSLs](#5-map-of-gpu-kernel-languages-and-dsls)
6. [CPU-side parallel programming: OpenMP, MPI, C++26](#6-cpu-side-parallel-programming-openmp-mpi-c26)
7. [Learning path: from zero to reading an inference router](#7-learning-path-from-zero-to-reading-an-inference-router)
8. [Self-check](#8-self-check)
9. [Sources](#9-sources)

---

## 1. Intuition: Python is the conductor, Rust is the orchestra's metronome

An LLM service does two kinds of work:

- **Heavy lifting on the GPU:** matrix multiplication, attention. This runs in CUDA / Triton kernels and has nothing to do with whether Python is slow.
- **Chores on the CPU:** receiving HTTP requests, tokenizing, applying the chat template, deciding which machine to send a request to, constraining JSON output format, streaming tokens back. At tens of thousands of requests per second, these chores become the bottleneck.

Standard CPython has the GIL (only one thread can run Python code at a time; newer CPython has an optional free-threaded build, but the ecosystem is still transitioning) plus interpreter overhead. As GPUs get faster, **the CPU chores start making the GPU wait**. Rust has no GC and no GIL, compiles to machine code, and uses its type system to block most memory errors and data races at compile time, so it is being used to rewrite these "chores on the hot path".

The projects give almost the same reasons (my inference, summarized from each README): no GIL or Python overhead on the hot path, memory safety, deployment as one small binary, and tokio + axum handle high-concurrency I/O well.

---

## 2. Where Rust sits in the AI inference stack

| Layer | Component | Version (2026-12-07) | What Rust does | What the project says |
| --- | --- | --- | --- | --- |
| Tokenize | **HF tokenizers** | 0.23.3 stable; 1.0.0-rc.5 | The core is Rust; Python / Node / WASM are wrappers | Large inputs are "encoded in parallel across threads in Rust" |
| Weight format | **safetensors** | 0.8.0 | Safe, zero-copy tensor file format | "Safe (unlike pickle)" and "fast (zero-copy)" |
| Structured output | **llguidance** | 1.9.1 | Restricts the model to emitting only tokens that match a grammar / JSON schema | About 50 μs of CPU time per token; already integrated into vLLM, SGLang, llama.cpp |
| Front end | **vLLM vllm-frontend-rs** | Ships with vLLM 0.34.0 | OpenAI API-compatible Rust front end that talks to the Python engine over ZMQ | "Rebuild the northbound serving layer in Rust"; **experimental feature**, `VLLM_USE_RUST_FRONTEND=1` |
| Front end | **SGLang sglang-server** | Ships with SGLang 1.0.0 | Rust HTTP front end | "Move latency-sensitive work out of Python"; experimental, off by default |
| Router | **sgl-router** | 0.1.0 | Lean KV-aware router | Replaces the removed sgl-model-gateway |
| Router | **vllm-project/router** | 0.1.18 | KV-aware, cache-aware load balancing, P/D routing | README says it is forked from SGLang Model Gateway |
| Gateway | **Shepherd Model Gateway (SMG)** | 1.15.0 | Engine-agnostic LLM gateway (independent project, not part of SGLang) | "Engine-agnostic LLM gateway in Rust" |
| Cluster orchestration | **NVIDIA Dynamo** | 1.7.1 | Runtime, router, frontend, KV index | "Built in Rust for performance, Python for extensibility"; the repo is about 47% Rust |
| KV transfer | **Mooncake** | 0.3.14 | Rust bindings for Transfer Engine, Rust version of Store | No heap allocation on the hot path |
| Inference engine | **mistral.rs** | 0.9.5 | The entire engine is Rust | "Fast, flexible LLM inference" |
| ML framework | **candle** (HF) | 0.11.0 | Minimalist Rust ML framework | The goal is to "remove Python from production" |
| ML framework | **Burn** | 0.22.1 | Same code for training and inference; GPU backend is CubeCL | "The code you train with is the code that runs in production" |
| Archived | **TGI** | 3.3.7 | The router and launcher are Rust | Archived in 2026; officially recommends switching to vLLM, SGLang |

**One-sentence summary (my inference):** What Rust won in 2026 is "the hot path outside the GPU": tokenizers, routers, gateways, front ends, KV transfer. GPU kernels themselves still belong to CUDA C++, Triton, and the various tile DSLs.

---

## 3. How Rust and Python connect: PyO3, maturin, tokio

### PyO3 + maturin: a Rust core hidden inside a Python package

```
Your Rust function  ──(PyO3 #[pyfunction])──▶  Python module
          │
       maturin build  ──▶  wheel (usable with pip install)
```

- **PyO3** (0.30.1): turns Rust functions into functions Python can import. Requires Rust 1.85+ and CPython 3.9+.
- **maturin** (1.16.0): packages a PyO3 project as a Python wheel, configured in `pyproject.toml`.
- Projects that use this route (my inference): tokenizers, safetensors, Dynamo, vllm-router, mistral.rs. So when you `pip install` a package, you are often actually installing a Rust-compiled binary.

Minimal example (illustrative):

```rust
use pyo3::prelude::*;

#[pyfunction]
fn count_tokens(text: &str) -> usize {
    text.split_whitespace().count()
}

#[pymodule]
fn fasttok(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(count_tokens, m)?)?;
    Ok(())
}
```

```python
import fasttok
fasttok.count_tokens("hello rust world")  # 3
```

### tokio + axum: one machine handling tens of thousands of connections

- **tokio** (1.54.1): Rust's async runtime. A handful of OS threads can manage tens of thousands of waiting connections: whoever's data arrives gets handled, and connections still waiting do not occupy a thread.
- **axum**: an HTTP framework built on tokio.
- Dynamo, vLLM's Rust front end, sgl-router, SMG, vllm-router, and mistral.rs all use tokio + axum.
- Link to the interactive lesson [OS basics](https://vic4code.github.io/high-performance-computing/#/os-basics/1): a router spends most of its time **waiting on the network**, not computing. A few threads plus async saves a large number of context switches compared with one thread per request.

---

## 4. Current Rust version and language essentials

- **Latest stable: Rust 1.100.1** (2026-11-27). 1.100.0 stabilized the never type `!` and the allocator API in core.
- **Edition 2024:** stable since Rust 1.85.0; projects such as Dynamo and sglang-server already use it. The Rust Book now targets 1.98+ and edition 2024.
- Five concepts to learn first (essential for reading an inference router):
  1. **Ownership and borrowing:** every value has exactly one owner; borrows are either read-only (`&T`) or mutable (`&mut T`), and the compiler guarantees no one writes while someone else reads. This is where "no data races" comes from.
  2. **`Result` / `Option`:** errors and "might be absent" are types and cannot be ignored.
  3. **Traits:** interfaces. A router's load-balancing policy is usually one trait with several implementations (round-robin, cache-aware).
  4. **`Arc<T>` + `Mutex` / `RwLock`:** state shared across threads, for example "which KV prefixes each worker currently holds".
  5. **async / await:** asynchronous code on tokio.

---

## 5. Map of GPU kernel languages and DSLs

From "closest to the hardware" to "most abstract":

| Language / DSL | Version (2026-12-07) | Abstraction level | Good for | In one sentence |
| --- | --- | --- | --- | --- |
| **CUDA C++** | CUDA Toolkit 13.5 | thread / warp | When you need full control | The fundamentals; CUDA Tile added starting in 13.x |
| **CUTLASS 4 / CuTe DSL** | 4.9.0 | tile + layout algebra | High-performance GEMM, attention | CuTe DSL lets you write CUTLASS-grade kernels in Python |
| **cuTile / CUDA Tile IR** | cuTile Python 1.8.1; Tile IR 13.5.1 | tile | Tensor cores from Blackwell onward | NVIDIA's official tile programming model; Tile IR is built on MLIR |
| **Triton** | 3.9.0 | block / tile | PyTorch ecosystem, quickly writing fused kernels | `torch.compile` generates Triton |
| **Gluon** | Experimental inside Triton | One level below Triton | Control that Triton cannot give you | Shares the compiler with Triton |
| **TileLang** | 0.1.16 | tile (Python, built on TVM) | Across CUDA / ROCm / Metal / Ascend | |
| **ThunderKittens** | 2.0 | Tile primitives embedded in CUDA | Research, hand-written high-performance kernels | The AMD version is called HipKittens |
| **JAX Pallas** | JAX 0.12.1 | kernel language | TPU and GPU | Writing kernels in the JAX ecosystem |
| **Mojo / MAX** | Mojo 1.2.0, MAX 26.7 | systems language | Python syntax + systems-language performance | Mojo compiler open source since 2026-08 (Apache 2.0 + LLVM exception) |
| **AMD HIP / Composable Kernel** | ROCm 10.2.0 | thread / tile | AMD GPUs | Built with TheRock starting in ROCm 7.14; CK moved to rocm-libraries |
| **Rust: NVIDIA cuda-rust** | cuda-oxide 0.5.0 | thread / tile | Writing kernels in Rust | Official NVIDIA, but calls itself an "early research project"; includes cuda-oxide (a rustc backend) and cutile-rs |
| **Rust: cudarc** | 0.19.10 | host-side API | Calling the CUDA driver, cuBLAS, NCCL from Rust | Supports CUDA 11.4–13.4 |
| **Rust: CubeCL (Burn)** | Ships with Burn 0.22 | kernel | One Rust kernel compiled to CUDA, ROCm, Metal, Vulkan, WebGPU | |
| **Rust: Rust-CUDA / Rust GPU** | Early / 0.11.0 | | | Both are labeled "not yet production-ready" |

**The big trend in 2026 (my inference): a shift from "what does one thread do" to "what does one tile do".** Tensor cores from Blackwell onward consume a large block of data at once, which is more natural to describe with tiles than with threads, so NVIDIA (cuTile, CuTe DSL), OpenAI (Triton / Gluon), and academia (TileLang, ThunderKittens) are all building tile abstractions. The interactive lesson [Inside an SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) covers where tiles land on the hardware.

**How to choose (my inference):**
- Data scientist who wants to speed up one PyTorch operation: **Triton** (or try `torch.compile` first).
- Writing SOTA attention / GEMM: **CuTe DSL** or **ThunderKittens**, and below that CUDA C++.
- Cross-vendor: **TileLang** or **Triton** (which also supports AMD).
- Writing kernels in Rust: everything is still early, so keep it out of production for now.

---

## 6. CPU-side parallel programming: OpenMP, MPI, C++26

| Standard | Latest version | Use | Status |
| --- | --- | --- | --- |
| **OpenMP** | 6.1 (2026-11) | Single machine, multiple cores; add `#pragma omp parallel for` and it runs in parallel; can also offload to GPUs | Current |
| **MPI** | 5.0 (approved 2025-06-05) | Message passing between machines and processes; a fundamental skill for HPC clusters | Still the latest; "MPI Next" has no finalized features yet |
| **C++26 std::execution** | Already in C++26 | Senders / receivers, the standard way to write async and parallel code | C++26 failed its first ballot (mainly comments on contracts); technical work was completed again on 2026-11-21 and it went to a second ballot; **official ISO publication still not complete** |
| **C++26 std::simd** | Merged into the C++26 draft | Portable SIMD vectorization | Same as above |

Connection to AI: collective communication in NCCL / RCCL (all-reduce and so on) is the GPU version of MPI concepts; CPU parallelism for data preprocessing and tokenization uses OpenMP / thread concepts. Interactive lessons: [Inside the machine](https://vic4code.github.io/high-performance-computing/#/machine/1), [CPU core](https://vic4code.github.io/high-performance-computing/#/cpu-core/1).

---

## 7. Learning path: from zero to reading an inference router

The order is my suggestion; all links are official resources. At 5–6 hours a week, it takes about 6 weeks.

| Week | Content | Resources | Proof of completion |
| --- | --- | --- | --- |
| 1–2 | The Rust Book chapters 1–10, 13, 15, 16; do Rustlings alongside | [The Rust Book](https://doc.rust-lang.org/book/), [Rustlings](https://github.com/rust-lang/rustlings) | You can explain ownership, borrowing, traits, `Arc<Mutex<T>>` |
| 3 | Async Book, then the Tokio tutorial (build a mini-redis) | [Async Book](https://rust-lang.github.io/async-book/), [Tokio tutorial](https://tokio.rs/tokio/tutorial) | mini-redis runs |
| 4 | PyO3 + maturin: rewrite a hot Python function as a Rust extension | [PyO3 guide](https://pyo3.rs), [maturin](https://www.maturin.rs) | `pip install` your own wheel and measure the speedup |
| 5 | Read tokenizers: the Rust core first, then the Python bindings | [tokenizers](https://github.com/huggingface/tokenizers) | Draw the path from a piece of text to token ids |
| 6 | Read routers: sgl-router (the leanest) → vllm-router (axum handlers and load-balancing policies) → `vllm/rust` (vllm-text, vllm-server) | [SGLang sgl-router](https://github.com/sgl-project/sglang/tree/main/sgl-router), [vllm-project/router](https://github.com/vllm-project/router), [vLLM rust/](https://github.com/vllm-project/vllm/tree/main/rust) | You can explain "how a request gets assigned to a particular worker" |

**Suggested mini project (tied to your work):** write an "LLM-as-a-judge scoring proxy" in Rust + tokio: receive evaluation requests, use consistent hashing on the rubric prefix to send each one to a fixed vLLM worker (so the prefix cache hits), return the score, and log TTFT. This project exercises async, traits, and HTTP at the same time, and lets you directly measure the effect of prefix caching.

---

## 8. Self-check

1. Why does moving the tokenizer and router to Rust raise GPU utilization? And why are GPU kernels rarely written in Rust?
2. What is PyO3 responsible for, and what is maturin responsible for?
3. A router has 10,000 concurrent connections and spends most of its time waiting for upstream responses. What is the difference between "one OS thread per connection" and tokio?
4. When do you use Triton, CuTe DSL, and CUDA C++?
5. What does "shifting from threads to tiles" mean? How does it relate to tensor cores?
6. How does MPI's all-reduce relate to NCCL's all-reduce?

---

## 9. Sources

All checked on 2026-12-07.

**Rust inference components**
- tokenizers <https://github.com/huggingface/tokenizers> · safetensors <https://github.com/safetensors/safetensors> · llguidance <https://github.com/guidance-ai/llguidance>
- vLLM Rust frontend <https://github.com/vllm-project/vllm/tree/main/rust> · vllm-project/router <https://github.com/vllm-project/router>
- SGLang <https://github.com/sgl-project/sglang> · Shepherd Model Gateway <https://github.com/smg-project/smg>
- NVIDIA Dynamo <https://github.com/ai-dynamo/dynamo> · Mooncake <https://github.com/kvcache-ai/Mooncake>
- mistral.rs <https://github.com/EricLBuehler/mistral.rs> · candle <https://github.com/huggingface/candle> · Burn <https://github.com/tracel-ai/burn>
- TGI (archived) <https://github.com/huggingface/text-generation-inference>

**Rust language and interop**
- Rust 1.100.1 <https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/> · Rust 1.85.0 (edition 2024) <https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/>
- PyO3 <https://pyo3.rs> · maturin <https://www.maturin.rs> · tokio <https://tokio.rs>

**GPU kernels**
- CUDA Toolkit release notes <https://docs.nvidia.com/cuda/cuda-toolkit-release-notes/> · cuTile Python <https://github.com/NVIDIA/cutile-python> · CUDA Tile IR <https://github.com/NVIDIA/cuda-tile>
- CUTLASS <https://github.com/NVIDIA/cutlass> · Triton <https://github.com/triton-lang/triton> · TileLang <https://github.com/tile-ai/tilelang> · ThunderKittens <https://github.com/HazyResearch/ThunderKittens>
- Mojo / MAX <https://github.com/modular/modular> · JAX Pallas <https://docs.jax.dev/en/latest/pallas/>
- ROCm release notes <https://rocm.docs.amd.com/en/latest/about/release-notes.html> · HIP <https://github.com/ROCm/hip> · rocm-libraries <https://github.com/ROCm/rocm-libraries>
- NVIDIA cuda-rust <https://github.com/NVIDIA/cuda-rust> · cudarc <https://github.com/chelsea0x3b/cudarc> · Rust-CUDA <https://github.com/Rust-GPU/rust-cuda> · Rust GPU <https://github.com/Rust-GPU/rust-gpu>

**CPU parallelism**
- OpenMP specifications <https://www.openmp.org/specifications/> · MPI documents <https://www.mpi-forum.org/docs/>
- C++26 status (Herb Sutter's 2026-11 meeting report) <https://herbsutter.com/2026/11/21/c26-is-done-again-trip-report-november-2026-iso-c-standards-meeting-buzios-brazil/>
