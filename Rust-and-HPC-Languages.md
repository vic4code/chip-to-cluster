# Rust 與高效能運算語言：從推論 router 到 GPU kernel（2026-12）

這份筆記回答三個問題：

1. 為什麼 2026 年的 AI serving 系統，把越來越多東西改用 Rust 寫？
2. 現在寫 GPU kernel 有哪些語言和 DSL？各自適合什麼？
3. CPU 端的平行程式（OpenMP、MPI、C++）現在到哪個版本了？

> **數字規則：** 版本都查自官方 GitHub release、官方文件或官方部落格（查看日期 2026-12-07）。「為什麼選 Rust」盡量引用專案自己的說法；標 **（推論）** 的是我的整理，不是官方說法。

相關筆記：[LLM Serving 最新技術](LLM-Serving-State-of-the-Art.md)、[AI 硬體 2026 與 DGX Spark](AI-Hardware-2026-DGX-Spark.md)、[GPU 叢集與 CUDA/ROCm 學習地圖](GPU-Cluster-CUDA-Learning-Map.md)、[完整知識地圖](HPC-Knowledge-Map-2026.md)。

---

## 目錄

1. [直覺：Python 是指揮，Rust 是樂團的節拍器](#1-直覺python-是指揮rust-是樂團的節拍器)
2. [Rust 在 AI 推論堆疊的哪裡](#2-rust-在-ai-推論堆疊的哪裡)
3. [Rust 和 Python 怎麼接在一起：PyO3、maturin、tokio](#3-rust-和-python-怎麼接在一起pyo3maturintokio)
4. [Rust 現在的版本與語言重點](#4-rust-現在的版本與語言重點)
5. [GPU kernel 語言與 DSL 地圖](#5-gpu-kernel-語言與-dsl-地圖)
6. [CPU 端平行程式：OpenMP、MPI、C++26](#6-cpu-端平行程式openmpmpic26)
7. [學習路線：從零到讀懂一個推論 router](#7-學習路線從零到讀懂一個推論-router)
8. [自我檢查](#8-自我檢查)
9. [來源](#9-來源)

---

## 1. 直覺：Python 是指揮，Rust 是樂團的節拍器

一個 LLM 服務裡有兩種工作：

- **GPU 上的重活**：矩陣乘法、attention。這些在 CUDA / Triton kernel 裡跑，跟 Python 慢不慢沒有關係。
- **CPU 上的雜事**：收 HTTP 請求、tokenize、套 chat template、決定送去哪台機器、限制 JSON 輸出格式、把 token 串流回去。每秒上萬個請求時，這些雜事會變成瓶頸。

標準的 CPython 有 GIL（同一時間只有一條 thread 能跑 Python 程式碼；新版 CPython 有可選的 free-threaded 版本，但生態系還在轉換）和直譯器的開銷。GPU 越來越快以後，**CPU 上的雜事開始讓 GPU 等**。Rust 沒有 GC、沒有 GIL、編譯成機器碼，又用型別系統在編譯時擋掉大部分記憶體錯誤和 data race，所以被拿來重寫這些「熱路徑上的雜事」。

各專案給的理由幾乎一樣（推論，整理自各 README）：熱路徑上沒有 GIL 和 Python 開銷、記憶體安全、部署是一個小小的 binary、tokio + axum 擅長高併發 I/O。

---

## 2. Rust 在 AI 推論堆疊的哪裡

| 層 | 元件 | 版本（2026-12-07） | Rust 做什麼 | 專案自己怎麼說 |
| --- | --- | --- | --- | --- |
| Tokenize | **HF tokenizers** | 0.23.3 穩定版；1.0.0-rc.5 | 核心是 Rust，Python / Node / WASM 是包裝 | 大量輸入「在 Rust 裡跨 thread 平行編碼」 |
| 權重格式 | **safetensors** | 0.8.0 | 安全、zero-copy 的 tensor 檔案格式 | 「安全（不像 pickle）」且「快（zero-copy）」 |
| 結構化輸出 | **llguidance** | 1.9.1 | 限制模型只能吐出符合 grammar / JSON schema 的 token | 每個 token 約 50 μs CPU 時間；已整合進 vLLM、SGLang、llama.cpp |
| 前端 | **vLLM vllm-frontend-rs** | 隨 vLLM 0.34.0 | 相容 OpenAI API 的 Rust 前端，用 ZMQ 跟 Python 引擎溝通 | 「用 Rust 重建北向的 serving 層」；**實驗功能**，`VLLM_USE_RUST_FRONTEND=1` |
| 前端 | **SGLang sglang-server** | 隨 SGLang 1.0.0 | Rust HTTP 前端 | 「把延遲敏感的工作放到 Python 之外」；實驗功能，預設關閉 |
| Router | **sgl-router** | 0.1.0 | 精簡的 KV-aware router | 取代被刪除的 sgl-model-gateway |
| Router | **vllm-project/router** | 0.1.18 | KV-aware、cache-aware 負載平衡、P/D 路由 | README 說 fork 自 SGLang Model Gateway |
| Gateway | **Shepherd Model Gateway（SMG）** | 1.15.0 | 與引擎無關的 LLM gateway（獨立專案，不屬於 SGLang） | 「Engine-agnostic LLM gateway in Rust」 |
| 叢集調度 | **NVIDIA Dynamo** | 1.7.1 | runtime、router、frontend、KV 索引 | 「Built in Rust for performance, Python for extensibility」；repo 約 47% 是 Rust |
| KV 傳輸 | **Mooncake** | 0.3.14 | Transfer Engine 的 Rust binding、Rust 版 Store | 熱路徑上不配置 heap |
| 推論引擎 | **mistral.rs** | 0.9.5 | 整個引擎都是 Rust | 「Fast, flexible LLM inference」 |
| ML 框架 | **candle**（HF） | 0.11.0 | 極簡 Rust ML 框架 | 目標是「把 Python 從正式環境移除」 |
| ML 框架 | **Burn** | 0.22.1 | 訓練和推論同一份程式碼；GPU 後端 CubeCL | 「訓練用的程式碼就是正式環境跑的程式碼」 |
| 已封存 | **TGI** | 3.3.7 | router 和 launcher 是 Rust | 2026 已封存，官方建議改用 vLLM、SGLang |

**一句話總結（推論）：** Rust 在 2026 年拿下的是「GPU 以外的熱路徑」：tokenizer、router、gateway、前端、KV 傳輸。GPU kernel 本身還是 CUDA C++、Triton 和各種 tile DSL 的天下。

---

## 3. Rust 和 Python 怎麼接在一起：PyO3、maturin、tokio

### PyO3 + maturin：Python 套件裡藏一顆 Rust 核心

```
你寫的 Rust 函式  ──(PyO3 #[pyfunction])──▶  Python 模組
          │
       maturin build  ──▶  wheel（pip install 就能用）
```

- **PyO3**（0.30.1）：讓 Rust 函式變成 Python 可以 import 的函式，需要 Rust 1.85+、CPython 3.9+。
- **maturin**（1.16.0）：把 PyO3 專案打包成 Python wheel，設定寫在 `pyproject.toml`。
- 用這條路的專案（推論）：tokenizers、safetensors、Dynamo、vllm-router、mistral.rs。所以你 `pip install` 一個套件時，常常其實裝了一個 Rust 編譯的 binary。

最小例子（示意）：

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

### tokio + axum：一台機器扛上萬個連線

- **tokio**（1.54.1）：Rust 的 async runtime。少數幾條 OS thread 就能管上萬個等待中的連線：誰的資料到了就處理誰，沒到的不占 thread。
- **axum**：建在 tokio 上的 HTTP 框架。
- Dynamo、vLLM 的 Rust 前端、sgl-router、SMG、vllm-router、mistral.rs 都是 tokio + axum。
- 跟互動課 [OS basics](https://vic4code.github.io/high-performance-computing/#/os-basics/1) 的連結：router 大部分時間在**等網路**，不是在算。用少數 thread + async，比一個請求一條 thread 省下大量 context switch。

---

## 4. Rust 現在的版本與語言重點

- **最新穩定版：Rust 1.100.1**（2026-11-27）。1.100.0 穩定了 never type `!` 和 core 的 allocator API。
- **Edition 2024**：Rust 1.85.0 起穩定；Dynamo、sglang-server 等專案都已使用。The Rust Book 現在以 1.98+ 和 edition 2024 為準。
- 要先懂的五個概念（讀推論 router 必備）：
  1. **Ownership 與 borrowing**：每個值只有一個主人；借用分唯讀（`&T`）和可寫（`&mut T`），編譯器保證不會同時有人在寫又有人在讀。這就是「沒有 data race」的來源。
  2. **`Result` / `Option`**：錯誤和「可能沒有」都是型別，不能忽略。
  3. **Trait**：介面。router 的負載平衡策略通常是一個 trait，多種實作（round-robin、cache-aware）。
  4. **`Arc<T>` + `Mutex` / `RwLock`**：多 thread 共用狀態，例如「每台 worker 目前有哪些 KV prefix」。
  5. **async / await**：tokio 上的非同步。

---

## 5. GPU kernel 語言與 DSL 地圖

從「最貼近硬體」到「最抽象」：

| 語言 / DSL | 版本（2026-12-07） | 抽象層級 | 適合 | 一句話 |
| --- | --- | --- | --- | --- |
| **CUDA C++** | CUDA Toolkit 13.5 | thread / warp | 需要完全控制 | 基本功；13.x 起加入 CUDA Tile |
| **CUTLASS 4 / CuTe DSL** | 4.9.0 | tile + layout 代數 | 高效 GEMM、attention | CuTe DSL 讓你用 Python 寫 CUTLASS 等級的 kernel |
| **cuTile / CUDA Tile IR** | cuTile Python 1.8.1；Tile IR 13.5.1 | tile | Blackwell 以後的 tensor core | NVIDIA 官方的 tile 程式模型，Tile IR 建在 MLIR 上 |
| **Triton** | 3.9.0 | block / tile | PyTorch 生態、快速寫融合 kernel | `torch.compile` 產生的就是 Triton |
| **Gluon** | Triton 內實驗中 | 比 Triton 低一層 | 要 Triton 給不了的控制 | 和 Triton 共用編譯器 |
| **TileLang** | 0.1.16 | tile（Python，建在 TVM） | 跨 CUDA / ROCm / Metal / Ascend | |
| **ThunderKittens** | 2.0 | tile 原語，嵌入 CUDA | 研究、手寫高效 kernel | AMD 版叫 HipKittens |
| **JAX Pallas** | JAX 0.12.1 | kernel 語言 | TPU 與 GPU | JAX 生態寫 kernel |
| **Mojo / MAX** | Mojo 1.2.0、MAX 26.7 | 系統語言 | Python 語法 + 系統語言效能 | Mojo 編譯器 2026-08 起開源（Apache 2.0 + LLVM exception） |
| **AMD HIP / Composable Kernel** | ROCm 10.2.0 | thread / tile | AMD GPU | ROCm 7.14 起改用 TheRock 建置；CK 移到 rocm-libraries |
| **Rust：NVIDIA cuda-rust** | cuda-oxide 0.5.0 | thread / tile | 想用 Rust 寫 kernel | NVIDIA 官方，但自稱「早期研究專案」；含 cuda-oxide（rustc 後端）和 cutile-rs |
| **Rust：cudarc** | 0.19.10 | host 端 API | 從 Rust 呼叫 CUDA driver、cuBLAS、NCCL | 支援 CUDA 11.4–13.4 |
| **Rust：CubeCL（Burn）** | 隨 Burn 0.22 | kernel | 一份 Rust kernel 編到 CUDA、ROCm、Metal、Vulkan、WebGPU | |
| **Rust：Rust-CUDA / Rust GPU** | 早期 / 0.11.0 | | | 都標「尚未可用於正式環境」 |

**2026 的大趨勢（推論）：從「一條 thread 做什麼」轉向「一個 tile 做什麼」。** Blackwell 以後的 tensor core 一次吃一大塊資料，用 tile 描述比用 thread 描述更自然，所以 NVIDIA（cuTile、CuTe DSL）、OpenAI（Triton / Gluon）、學界（TileLang、ThunderKittens）都在做 tile 抽象。互動課 [Inside an SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) 講的就是 tile 落到硬體的地方。

**怎麼選（推論）：**
- 資料科學家、想加速一個 PyTorch 運算：**Triton**（或先試 `torch.compile`）。
- 要寫 SOTA attention / GEMM：**CuTe DSL** 或 **ThunderKittens**，再往下是 CUDA C++。
- 跨廠牌：**TileLang** 或 **Triton**（也支援 AMD）。
- Rust 寫 kernel：目前都還是早期，正式環境先不要。

---

## 6. CPU 端平行程式：OpenMP、MPI、C++26

| 標準 | 最新版本 | 用途 | 狀態 |
| --- | --- | --- | --- |
| **OpenMP** | 6.1（2026-11） | 單機多核、加 `#pragma omp parallel for` 就平行；也能 offload 到 GPU | 現行 |
| **MPI** | 5.0（2025-06-05 通過） | 多機、多 process 之間傳訊息；HPC 叢集的基本功 | 仍是最新；「MPI Next」還沒有定案功能 |
| **C++26 std::execution** | 已在 C++26 內 | senders / receivers，非同步與平行的標準寫法 | C++26 第一次投票沒過（主要是 contracts 的意見），2026-11-21 技術工作再次完成，進入第二次投票，**ISO 正式發佈仍未完成** |
| **C++26 std::simd** | 已併入 C++26 草案 | 可攜的 SIMD 向量化 | 同上 |

跟 AI 的關係：NCCL / RCCL 的集合通訊（all-reduce 等）就是 MPI 概念的 GPU 版；資料前處理、tokenize 的 CPU 平行化用的是 OpenMP / thread 的概念。互動課：[Inside the machine](https://vic4code.github.io/high-performance-computing/#/machine/1)、[CPU core](https://vic4code.github.io/high-performance-computing/#/cpu-core/1)。

---

## 7. 學習路線：從零到讀懂一個推論 router

順序是我的建議，連結都是官方資源。每週 5–6 小時，大約 6 週。

| 週 | 內容 | 資源 | 完成的證明 |
| --- | --- | --- | --- |
| 1–2 | The Rust Book 第 1–10、13、15、16 章；同時做 Rustlings | [The Rust Book](https://doc.rust-lang.org/book/)、[Rustlings](https://github.com/rust-lang/rustlings) | 能解釋 ownership、borrowing、trait、`Arc<Mutex<T>>` |
| 3 | Async Book，再做 Tokio 教學（做一個 mini-redis） | [Async Book](https://rust-lang.github.io/async-book/)、[Tokio tutorial](https://tokio.rs/tokio/tutorial) | mini-redis 跑起來 |
| 4 | PyO3 + maturin：把一個 Python 熱點函式改寫成 Rust 擴充 | [PyO3 guide](https://pyo3.rs)、[maturin](https://www.maturin.rs) | `pip install` 自己的 wheel，量出加速倍數 |
| 5 | 讀 tokenizers：先 Rust 核心，再看 Python binding | [tokenizers](https://github.com/huggingface/tokenizers) | 畫出一段文字變成 token id 的路徑 |
| 6 | 讀 router：sgl-router（最精簡）→ vllm-router（axum handler 和負載平衡策略）→ `vllm/rust`（vllm-text、vllm-server） | [SGLang sgl-router](https://github.com/sgl-project/sglang/tree/main/sgl-router)、[vllm-project/router](https://github.com/vllm-project/router)、[vLLM rust/](https://github.com/vllm-project/vllm/tree/main/rust) | 說得出「一個請求怎麼被選到某台 worker」 |

**小專案建議（和你的工作連結）：** 用 Rust + tokio 寫一個「LLM-as-a-judge 打分 proxy」：收評估請求、依 rubric 前綴做 consistent hashing 送到固定的 vLLM worker（讓 prefix cache 命中），回傳分數並記錄 TTFT。這個專案同時練到 async、trait、HTTP，也能直接量出 prefix caching 的效果。

---

## 8. 自我檢查

1. 為什麼把 tokenizer 和 router 改用 Rust，能讓 GPU 利用率變高？GPU kernel 為什麼反而很少用 Rust 寫？
2. PyO3 和 maturin 各自負責什麼？
3. 一個 router 有 10,000 個同時連線，大部分時間在等上游回應。用「一個連線一條 OS thread」和用 tokio，差在哪裡？
4. Triton、CuTe DSL、CUDA C++ 各在什麼情況下用？
5. 「從 thread 轉向 tile」指的是什麼？跟 tensor core 有什麼關係？
6. MPI 的 all-reduce 和 NCCL 的 all-reduce 是什麼關係？

---

## 9. 來源

查看日期都是 2026-12-07。

**Rust 推論元件**
- tokenizers <https://github.com/huggingface/tokenizers> ・safetensors <https://github.com/safetensors/safetensors> ・llguidance <https://github.com/guidance-ai/llguidance>
- vLLM Rust frontend <https://github.com/vllm-project/vllm/tree/main/rust> ・vllm-project/router <https://github.com/vllm-project/router>
- SGLang <https://github.com/sgl-project/sglang> ・Shepherd Model Gateway <https://github.com/smg-project/smg>
- NVIDIA Dynamo <https://github.com/ai-dynamo/dynamo> ・Mooncake <https://github.com/kvcache-ai/Mooncake>
- mistral.rs <https://github.com/EricLBuehler/mistral.rs> ・candle <https://github.com/huggingface/candle> ・Burn <https://github.com/tracel-ai/burn>
- TGI（已封存）<https://github.com/huggingface/text-generation-inference>

**Rust 語言與互通**
- Rust 1.100.1 <https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/> ・Rust 1.85.0（edition 2024）<https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/>
- PyO3 <https://pyo3.rs> ・maturin <https://www.maturin.rs> ・tokio <https://tokio.rs>

**GPU kernel**
- CUDA Toolkit release notes <https://docs.nvidia.com/cuda/cuda-toolkit-release-notes/> ・cuTile Python <https://github.com/NVIDIA/cutile-python> ・CUDA Tile IR <https://github.com/NVIDIA/cuda-tile>
- CUTLASS <https://github.com/NVIDIA/cutlass> ・Triton <https://github.com/triton-lang/triton> ・TileLang <https://github.com/tile-ai/tilelang> ・ThunderKittens <https://github.com/HazyResearch/ThunderKittens>
- Mojo / MAX <https://github.com/modular/modular> ・JAX Pallas <https://docs.jax.dev/en/latest/pallas/>
- ROCm release notes <https://rocm.docs.amd.com/en/latest/about/release-notes.html> ・HIP <https://github.com/ROCm/hip> ・rocm-libraries <https://github.com/ROCm/rocm-libraries>
- NVIDIA cuda-rust <https://github.com/NVIDIA/cuda-rust> ・cudarc <https://github.com/chelsea0x3b/cudarc> ・Rust-CUDA <https://github.com/Rust-GPU/rust-cuda> ・Rust GPU <https://github.com/Rust-GPU/rust-gpu>

**CPU 平行**
- OpenMP specifications <https://www.openmp.org/specifications/> ・MPI documents <https://www.mpi-forum.org/docs/>
- C++26 狀態（Herb Sutter 2026-11 會議報告）<https://herbsutter.com/2026/11/21/c26-is-done-again-trip-report-november-2026-iso-c-standards-meeting-buzios-brazil/>
