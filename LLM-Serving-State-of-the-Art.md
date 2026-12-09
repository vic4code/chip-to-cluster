# LLM Serving 最新技術：vLLM、SGLang、TensorRT-LLM、Dynamo、llm-d（2026-12）

這份筆記整理「把一個 LLM 變成線上服務」的最新做法，搭配[互動課程](https://vic4code.github.io/high-performance-computing/)的推論章節：

| 主題 | 互動課 | 本文章節 |
| --- | --- | --- |
| Prefill 與 decode 為什麼不一樣 | [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) | [§1](#1-先建立直覺一間很忙的餐廳) |
| KV cache 是什麼、為什麼會滿 | [KV cache](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) | [§2](#2-三個心算公式) |
| 推論最佳化手段 | [Inference optimization](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) | [§4](#4-八個核心技術2026-版) |
| 量化 | [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1) | [§4.7](#47-低精度fp8nvfp4mxfp4-與-4-bit-kv-cache) |

> **數字規則：** 版本與功能都查自官方 GitHub release、官方文件或官方部落格（查看日期 2026-12-07）。標 **[官方自報]** 的是專案或廠商自己量的數字，沒有獨立重現。標 **示意** 的是教學用的估算。這個領域每月都在變，引用前請再看一次 release notes。

相關筆記：[NVIDIA vs AMD AI 堆疊 §6](NVIDIA-AMD-AI-Stack-Notes.md)（量化格式細節）、[Rust 與高效能語言](Rust-and-HPC-Languages.md)、[AI 硬體 2026 與 DGX Spark](AI-Hardware-2026-DGX-Spark.md)、[完整知識地圖](HPC-Knowledge-Map-2026.md)。

---

## 目錄

1. [先建立直覺：一間很忙的餐廳](#1-先建立直覺一間很忙的餐廳)
2. [三個心算公式](#2-三個心算公式)
3. [一個請求在 serving 系統裡走的路](#3-一個請求在-serving-系統裡走的路)
4. [八個核心技術（2026 版）](#4-八個核心技術2026-版)
5. [引擎現況：vLLM、SGLang、TensorRT-LLM 與其他](#5-引擎現況vllmsglangtensorrt-llm-與其他)
6. [叢集層：Dynamo、llm-d、Mooncake、LMCache](#6-叢集層dynamollm-dmooncakelmcache)
7. [指標與 benchmark](#7-指標與-benchmark)
8. [2026 下半年最大的 8 個變化](#8-2026-下半年最大的-8-個變化)
9. [怎麼選、怎麼調：決策流程](#9-怎麼選怎麼調決策流程)
10. [和你的工作的連結](#10-和你的工作的連結)
11. [自我檢查](#11-自我檢查)
12. [來源](#12-來源)

---

## 1. 先建立直覺：一間很忙的餐廳

把 GPU 想成一間餐廳的廚房：

- **Prefill（讀菜單）**：客人一次把整張點單（prompt）交給廚房，廚房可以同時處理很多道菜。這一段**算力**最吃緊（compute-bound）。
- **Decode（一道一道出菜）**：之後每出一個 token，都要把整本食譜（模型權重）和這位客人的筆記（KV cache）從倉庫搬到爐台一次。這一段卡在**搬運速度**，也就是記憶體頻寬（memory-bound）。
- **Batching（併桌）**：同一次搬運順便做很多位客人的下一道菜，搬一次權重就服務 N 個人，所以 batch 越大，每個 token 越便宜。
- **KV cache（每桌的筆記本）**：每位客人前面點過什麼都要記住，放在爐台旁邊（HBM）。爐台空間有限，筆記本一多，新客人就排不進來。

幾乎所有 serving 技術都在回答這四個問題：**怎麼讓併桌更大、筆記本更省空間、重複的筆記不要重寫、讀菜單和出菜不要互相卡住。**

---

## 2. 三個心算公式

### 公式 1：一個 token 的 KV cache 有多大

```
KV bytes / token = 2 (K 和 V) × 層數 × KV heads × head_dim × 每個數字的 bytes
```

例：Llama 3.1 8B（32 層、8 個 KV heads、head_dim 128、FP16 = 2 bytes）
→ 2 × 32 × 8 × 128 × 2 = 131,072 bytes ≈ **128 KiB / token**。
一個 32K token 的對話 ≈ 4 GiB。換成 FP8 KV 減半，NVFP4 KV 再減約一半。

### 公式 2：decode 速度的上限（batch = 1）

```
tokens/s 上限 ≈ 記憶體頻寬 ÷ 每個 token 要讀的 bytes（≈ 啟用參數量 × 每參數 bytes）
```

**示意**：DGX Spark 頻寬 273 GB/s。
- 70B dense、4-bit（約 35 GB）→ 上限約 7.8 tok/s。
- GPT-OSS-120B 是 MoE，每個 token 只啟用約 5.1B 參數，4-bit 約 2.7 GB → 上限約 100 tok/s。NVIDIA 公布的實測是 55.4 tok/s（llama.cpp）[官方自報]，比上限低，因為還要讀 KV、啟用的專家會換、kernel 也有額外開銷。

這就是為什麼 **MoE + 低精度** 在頻寬小的機器上特別划算。

### 公式 3：batch 多大才從「卡頻寬」轉成「卡算力」

```
每個 token 每個參數：要算 2 FLOP（一乘一加），要讀「每參數 bytes」（權重整批共用）
batch = B 時，每讀 1 byte 權重能做 2B ÷ 每參數 bytes 的 FLOP
臨界 batch B* ≈ (峰值算力 ÷ 頻寬) × 每參數 bytes ÷ 2
```

**示意**：一張卡 dense FP8 約 5 PFLOP/s、頻寬 8 TB/s，峰值算力 ÷ 頻寬 ≈ 625 FLOP/byte。FP8 權重每參數 1 byte → B* ≈ 625 × 1 ÷ 2 ≈ 312。batch 小於約 300 時卡頻寬，大於才開始卡算力（忽略 KV cache 的讀取，實際臨界點會更高）。

直覺版：一張卡的「算力 ÷ 頻寬」越大，就需要越大的 batch 才能把算力吃滿。Blackwell / Rubin 這類卡的比值很大，所以 serving 系統拼命做大 batch、做 prefix 共用、做 speculative decoding，目的都是**讓每次搬權重做更多事**。

---

## 3. 一個請求在 serving 系統裡走的路

```mermaid
flowchart LR
  C["Client<br/>OpenAI / Anthropic API"] --> G["Gateway / Router<br/>（多為 Rust）<br/>KV-aware、session affinity"]
  G --> F["Frontend<br/>tokenize、chat template"]
  F --> S["Scheduler<br/>continuous batching<br/>chunked prefill"]
  S --> P["Prefill workers<br/>算 KV"]
  P -- "KV 傳輸<br/>NIXL / Mooncake" --> D["Decode workers<br/>一次一個 token<br/>+ speculative decoding"]
  D --> K[("KV cache 分層<br/>HBM → DRAM → SSD → 遠端")]
  P --> K
  D --> F
```

1. **Gateway / Router**：決定這個請求送去哪台機器。2026 的重點是 **KV-aware routing**：送到已經有這段 prefix 的 KV cache 的機器，省掉重算。這一層幾乎都改用 Rust 寫（見 [Rust 筆記](Rust-and-HPC-Languages.md)）。
2. **Frontend**：把文字變成 token、套 chat template、做結構化輸出的語法限制。vLLM 和 SGLang 都在試驗用 Rust 重寫這一層。
3. **Scheduler**：每一步決定哪些請求一起跑。
4. **Prefill / Decode workers**：可以在同一台，也可以拆開（P/D 分離）。
5. **KV cache 分層**：熱的放 HBM，冷的往 CPU 記憶體、SSD、遠端儲存搬。

---

## 4. 八個核心技術（2026 版）

### 4.1 Continuous batching 與 chunked prefill

- **Continuous batching**：以「一步」為單位排程，有人生完最後一個 token，下一步馬上補新的人進來，不用等整批結束。
- **Chunked prefill**：把很長的 prompt 切成小塊，跟其他人的 decode 混在同一步跑，避免一個長 prompt 讓所有人卡住。
- 2026 新東西 [官方]：vLLM 0.31 加了 `--max-num-active-seqs`、自適應的 `--long-prefill-token-threshold`；0.34 加了可選的 cache-aware admission（依快取命中決定先放誰進來）。

### 4.2 Paged KV cache（PagedAttention 的概念）

- 像作業系統的虛擬記憶體：KV cache 切成固定大小的 block，不需要連續空間，碎片幾乎消失。
- [官方] vLLM 0.34 把預設 block size 從 16 改成 **64**（ROCm 仍是 16），並預設開啟 extensible KV cache、`gpu_memory_utilization` 預設 1.0。官方舉例：MiniMax-M3 在 H200 上可放的 token 從 433K 變 672K，但部分模型 TPOT 變慢 6–18% [官方自報]。
- 注意：vLLM 0.25 已移除「舊版 PagedAttention kernel」，概念還在，實作換成新的 attention backend。

### 4.3 Prefix caching（RadixAttention / 自動前綴快取）

- 很多請求的開頭一樣（system prompt、agent 工具說明、RAG 文件、多輪對話歷史），算過的 KV 直接重用，跳過重複的 prefill。
- SGLang 的 RadixAttention 用基數樹管理共用前綴；2026 預設是 **UnifiedRadixTree**，同一棵樹管 full attention、sliding window 和 Mamba 類狀態 [官方]。SGLang 的 prefix cache 核心從 0.5.21 起預設用 Rust 實作 [官方]。
- 對 agent 工作負載特別重要：多輪工具呼叫的前綴幾乎都一樣。

### 4.4 Prefill / Decode 分離（P/D disaggregation）

- 把 prefill 和 decode 放到不同 GPU 池：prefill 池吃算力、decode 池吃頻寬，兩邊各自擴縮。prefill 算完的 KV 用高速網路（NVLink、RDMA）傳給 decode 機器。
- 經典論文：DistServe（以 goodput 為目標）、Splitwise。
- 2026 進一步：
  - vLLM 支援 **E/P/D**（encoder 也拆出去，給多模態用）[官方]。
  - SGLang 0.5.21 可以在不重啟的情況下讓機器在 prefill / decode 角色間切換 [官方]。
  - **Attention / FFN 分離**（MegaScale-Infer、Step-3 AFD）：把 attention 和 MoE 的 FFN 放在不同節點，是更細的拆法。

### 4.5 Wide Expert Parallelism（大規模 MoE 專家平行）

- MoE 模型每個 token 只用少數專家。把幾百個專家分散到幾十張卡，每張卡只放少數專家，batch 可以做得非常大。
- 關鍵元件：DeepEP（DeepSeek 的 all-to-all 通訊庫；V2 起用 NCCL Gin 後端，V2.5 移除 V1 與 NVSHMEM）、EPLB（專家負載平衡）、Elastic EP（壞一張卡可以縮編繼續跑）。
- [官方自報] vLLM 在一個 GB300 NVL72 機櫃上，用 P/D + Wide-EP 跑 DeepSeek-V4.1-Flash（AgentX 工作負載）報 954K tokens/s per GPU、每位使用者 P90 196 tok/s，並稱 decode 吞吐在 batch 8–256 都和 DeepSeek 自家引擎 DeepInfer 差距在 6% 以內（這個比較是在 GB200 上量的）。SGLang 則報告在 DeepInfer 自己的 benchmark 上「持平或領先」：4 張 GB300 / B300 的 prefill 最多 1.04 倍、64 張 GB300 的 decode step 最多短 7.4% [官方自報]。AgentX 的 token 計算方式和一般 chat benchmark 不同，不要直接跟其他數字比。
- vLLM 的 Elastic EP 把縮編停機時間從 100 秒降到 0.82 秒 [官方自報]。

### 4.6 Speculative decoding（推測解碼）

- 先用便宜的方法猜好幾個 token，主模型讀一次權重就驗證多個 token，直接打破「一次一個 token」的頻寬牆。輸出分布和不用推測時一樣（lossless），除非選的是 lossy 方法。
- 2026 的主流 drafter：
  - **EAGLE-3**：在主模型的多層特徵上訓練的小 draft head。
  - **MTP**：模型自帶的多 token 預測頭（DeepSeek-V3 起），直接當 drafter。
  - **n-gram / suffix decoding**：不用模型，從已出現的文字找重複片段，對程式碼和 agent 很有效。vLLM 0.34 把 suffix decoding 搬到 GPU 上，比舊實作快 1.05–1.33× [官方自報]。
  - **DFlash（block diffusion drafter）、DSpark（半自回歸 drafter + 依信心排程驗證）**：2026 新方法，vLLM、SGLang、TensorRT-LLM 都已支援 [官方]。
- 已被移除：Medusa（vLLM 0.33、TensorRT-LLM 1.3 都拿掉了）、vLLM 的 MLP speculator。
- MLPerf Inference v6.0 起，DeepSeek-R1 互動情境**正式允許 speculative decoding** [官方]。

### 4.7 低精度：FP8、NVFP4、MXFP4 與 4-bit KV cache

- 權重：FP8 已是基本款；Blackwell 起 NVFP4 / MXFP4 是主流（格式差異見 [NVIDIA vs AMD 筆記 §6.1](NVIDIA-AMD-AI-Stack-Notes.md)）。
- KV cache：FP8 KV 普及；2026 下半年 **NVFP4 KV** 進入 vLLM（0.25 起，0.32 擴大到更多 GPU 世代）和 TensorRT-LLM（1.3）[官方]。KV 變一半，同一張卡能放的對話長度和 batch 都變大。
- vLLM 的量化入口：LLM Compressor、NVIDIA ModelOpt、AMD Quark、GGUF。TorchAO 在 vLLM 文件中標為 deprecated [官方]。
- **品質要驗**：低精度 KV 對長 context 和推理任務比較敏感，一定要跑黃金測資或 LLM-as-a-judge 回歸。

### 4.8 Kernel、編譯與 CUDA Graph

- Attention kernel：FlashAttention-3（Hopper）、**FlashAttention-4（Blackwell，2026-03）**、FlashInfer（可客製的 attention 引擎）、FlashMLA（DeepSeek 的 MLA kernel；2026-09 起不再支援 Hopper）。
- 稀疏 attention：NSA → DeepSeek Sparse Attention（V3.2）→ DeepSeek-V4 的混合壓縮稀疏 attention（1M context）。長 context 的成本從「全部讀一遍」變成「只讀挑出來的一部分」。
- CUDA Graph：把 decode 迴圈錄起來重播，省掉 Python 和 kernel launch 的開銷。vLLM 0.34 對 Qwen3.5 支援不經 torch.compile 的 breakable CUDA graph，ITL 降 3.0–8.8% [官方自報]。
- 結構化輸出（JSON schema、grammar）：後端是 xgrammar、llguidance（Rust）、outlines。

---

## 5. 引擎現況：vLLM、SGLang、TensorRT-LLM 與其他

| 引擎 | 最新版本（2026-12-07） | 2026 下半年重點 | 適合誰 |
| --- | --- | --- | --- |
| **vLLM** | 0.34.0（2026-11-16） | Model Runner V2 成為唯一執行核心（V1 已移除）；預設 block 64；Rust frontend 實驗中；NVFP4 KV；DFlash / DSpark；Wide-EP、Elastic EP；TPU 改走 `vllm-torchtpu` 外掛；CUDA 只支援 13.0 | 最多模型、最多硬體、社群最大，預設首選 |
| **SGLang** | 1.0.0（2026-12-04） | 1.0 的重點是 API 穩定：舊旗標移除且啟動時報錯並提示新名稱；`sgl-model-gateway` 刪除、改為精簡的 Rust `sgl-router`；HiCache 三層 KV；UnifiedRadixTree；Rust HTTP frontend 實驗中 | 前綴重用多（agent、RAG）、大規模 MoE、要結構化輸出 |
| **TensorRT-LLM** | 1.3.0（2026-11-20） | **TensorRT 後端移除，只剩 PyTorch 後端**，`trtllm-build` 消失；KV Cache Manager V2；NVFP4 KV；支援 Anthropic `/v1/messages` | NVIDIA 硬體上追求極限效能、要用 NVIDIA 整套 |
| **TGI（Hugging Face）** | 3.3.7，repo 已封存 | 官方說進入 maintenance mode，建議改用 vLLM、SGLang，本機用 llama.cpp 或 MLX | 不建議新專案使用 |
| **llama.cpp / Ollama** | b13045 / 0.40.21 | 本機、邊緣、Apple Silicon、DGX Spark 都有 | 單人本機、筆電、離線 |
| **mistral.rs** | 0.9.5 | 純 Rust 推論引擎，有 OpenAI / Anthropic 相容 API | 想用 Rust 嵌入推論 |

### vLLM 要記得的改名與移除

- `VLLM_USE_V2_MODEL_RUNNER=0` 在 0.34 會直接啟動失敗（V1 runner 已刪）。
- 0.32 移除 cascade attention、`bench throughput --dataset`、sonnet dataset。
- 0.33（GitHub 上的 tag 是 `v0.33.0rc3`，PyPI 是 0.33.0）移除 Medusa；lm-format-enforcer 標 deprecated，文件說 0.35 會移除。
- 0.34 移除 Marlin W4A8、`fp_quant`。
- Rust 部分：`rust/` 目錄下的 **vllm-frontend-rs**，是相容 OpenAI API 的 Rust 前端（axum），用 ZMQ 跟 Python 的 EngineCore 溝通，用 `VLLM_USE_RUST_FRONTEND=1` 開啟，**還是實驗功能**。
- Router：另外的 repo `vllm-project/router`（Rust，0.1.18），README 說它 fork 自 SGLang Model Gateway。

### SGLang 1.0 升級注意

- `--enable-dp-attention` 改成 `--attn-dp-size`；`--disable-cuda-graph` 拆成兩個旗標。舊旗標在 1.0 會直接報錯。
- 以前被默默忽略的錯誤設定，現在會被拒絕。
- 管理用 API 需要 `--admin-api-key`。
- 承諾：1.x 期間不會在沒有事先 deprecation 的情況下移除功能。
- 原本的 `sgl-model-gateway` 已刪除，由精簡的 `sgl-router` 取代。需要完整 gateway 功能的話，另有獨立專案 **Shepherd Model Gateway（SMG）**：與引擎無關的 Rust gateway，不是 SGLang 的一部分。


### 五個常被拿來比的工具，其實做不同的事（查看日期 2026-12-09）

互動版在課程第 26 課：<https://vic4code.github.io/high-performance-computing/#/inference-runtimes/1>。這裡不排速度名次，因為沒有任何一個專案公布「同一台機器、同一個模型」的最新對照。

| 工具 | 它是什麼 | 吃的模型檔 | 怎麼碰到晶片 | 記憶體不夠時 | 對外介面 | 最新版 / 授權 |
| --- | --- | --- | --- | --- | --- | --- |
| **llama.cpp** | 推論 runtime（C/C++，底層是 ggml） | GGUF（`convert_hf_to_gguf.py` 轉、`llama-quantize` 壓） | 編譯時選後端：CPU、Metal（macOS 預設開）、CUDA、HIP、Vulkan、SYCL | GGUF 量化；`--n-gpu-layers N` 只放 N 層到 VRAM，其餘留在 RAM | 內建 OpenAI 相容 server（預設 port 9931），`-np` 設 slot 數，continuous batching 預設開 | v1.1.1（2026-12-04）/ MIT |
| **CTranslate2** | 推論 runtime（C++ 加 Python），強項是翻譯、語音等 Transformer | 自己的轉換格式（Transformers、OpenNMT、Fairseq、Marian、OPUS-MT 有轉換器） | GPU 需要 CUDA 12.x，卷積模型另需 cuDNN；CPU 預設用 Intel MKL | `compute_type`：int8、int8_float16、float16 等 | 函式庫，沒有內建 server；`translate_batch`、`inter_threads` | v4.9.2（2026-12-04）/ MIT |
| **vLLM** | 推論 server（Python，跑在 PyTorch 上） | 直接讀 Hugging Face 模型 | 內含預先編好的 C++ 與 CUDA binary，綁定特定 CUDA 與 PyTorch 版本，官方建議裝在全新環境 | 量化（FP8、INT4、AWQ、GPTQ 等）；`--tensor-parallel-size` 拆到多張 GPU；`gpu_memory_utilization` | `vllm serve`，OpenAI 相容 | v0.35.0（2026-12-08）/ Apache-2.0 |
| **DeepSpeed** | 主要是訓練函式庫（ZeRO 等），推論是附帶功能 | 已載入的 PyTorch / Hugging Face 模型，不用匯出 | 疊在 PyTorch 上，`replace_with_kernel_inject=True` 換成自家 kernel | ZeRO-Inference：權重分散在 GPU、CPU、NVMe | DeepSpeed-MII（gRPC，最後一版 v0.3.3，2025-03-25） | v0.20.2（2026-11-28）/ Apache-2.0 |
| **LLaMA-Factory** | 微調工具（LoRA、QLoRA、全參數等） | Hugging Face 模型加 LoRA adapter | 訓練走 PyTorch；推論預設用 Hugging Face Transformers，也可交給 vLLM 或 SGLang worker（`infer_backend`） | QLoRA：README 估 7B 模型全參數 120 GB、LoRA 16 GB、4-bit QLoRA 6 GB | `llamafactory-cli api`（OpenAI 風格，背後預設是 Transformers，可換 vLLM / SGLang） | v0.9.5（2026-05-30）/ Apache-2.0 |

**CUDA 在這裡的角色**：工具決定「算什麼、先算誰」，CUDA（編譯器、runtime、cuBLAS、cuDNN 等函式庫）負責讓這些運算真的在 NVIDIA GPU 上跑。路徑是：工具 → 數學層（PyTorch 或自家 kernel）→ 裝置函式庫（CUDA / Metal / CPU 數學庫）→ driver → 晶片。裝不起來的問題，多半是這條鏈上有一層版本對不上。

**一句話選法**：單人、小機器、Mac 用 llama.cpp；翻譯、語音、CPU 服務用 CTranslate2；很多人同時用、資料中心 GPU 用 vLLM；訓練超大模型用 DeepSpeed；微調用 LLaMA-Factory，調完再交給前面的引擎上線。

來源（各專案官方 README 與文件）：[llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/README.md)、[llama.cpp build](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md)、[llama.cpp server](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md)、[CTranslate2](https://github.com/OpenNMT/CTranslate2/blob/master/README.md)、[CTranslate2 installation](https://github.com/OpenNMT/CTranslate2/blob/master/docs/installation.md)、[vLLM](https://github.com/vllm-project/vllm/blob/main/README.md)、[vLLM GPU 安裝](https://github.com/vllm-project/vllm/blob/main/docs/getting_started/installation/gpu.cuda.inc.md)、[DeepSpeed](https://github.com/deepspeedai/DeepSpeed/blob/master/README.md)、[ZeRO-Inference](https://github.com/deepspeedai/DeepSpeedExamples/blob/master/inference/huggingface/zero_inference/README.md)、[DeepSpeed-MII](https://github.com/deepspeedai/DeepSpeed-MII/blob/main/README.md)、[LLaMA-Factory](https://github.com/hiyouga/LlamaFactory/blob/main/README.md)。

---

## 6. 叢集層：Dynamo、llm-d、Mooncake、LMCache

引擎管「一台機器裡怎麼跑」，叢集層管「很多台機器怎麼分工」。

| 專案 | 版本 | 是什麼 | 2026 下半年重點 |
| --- | --- | --- | --- |
| **NVIDIA Dynamo** | 1.7.1（2026-12-04） | 架在 vLLM / SGLang / TensorRT-LLM 之上的調度層。README 寫「Rust 負責效能、Python 負責擴充」；router、runtime、frontend 是 Rust，K8s operator 是 Go | KV-aware routing、SLA 導向的 Planner 自動擴縮、Global Router 跨多個池路由、依截止時間排序的佇列；**KVBM 在 1.5 標 deprecated、1.7 起不再發佈**，KV 下放改用各引擎原生功能 |
| **llm-d** | 1.1.0（2026-12-07；1.0.0 是 2026-10-20） | Kubernetes 原生的分散式推論（Red Hat、Google Cloud、IBM Research、CoreWeave、NVIDIA 發起，CNCF Sandbox） | prefix-cache 感知路由、P/D 分離 + Wide-EP、分層 KV 下放、多租戶 QoS、router 高可用；1.1 加入更公平的流量控制與 cache-aware admission；Gateway API Inference Extension 的完整 Endpoint Picker 移到 llm-d |
| **Mooncake** | 0.3.14 | Kimi（Moonshot AI）的 KV-cache 為中心架構，FAST'25 最佳論文 | Transfer Engine（RDMA、NVLink、NVMe-oF、CXL 等）、Mooncake Store、已整合進 vLLM、SGLang、TensorRT-LLM、LMDeploy、Dynamo |
| **LMCache** | 0.5.9（2026-12-02） | 獨立的 KV cache 層，不跟引擎同生共死 | CPU RAM → 本機 SSD → 遠端（Redis、S3、Mooncake、NIXL）；可重用非前綴的 KV（CacheBlend） |
| **NIXL** | 1.5.2 | NVIDIA 的推論資料搬運庫，P/D 分離時傳 KV 用 | 加入 NIXL EP（彈性專家平行通訊）與 NIXL Store |

### KV cache 分層（2026 的共通語言）

| 層 | 位置 | 例子 |
| --- | --- | --- |
| G1 | GPU HBM | 正在用的 KV |
| G2 | CPU 記憶體 | 最近用過、可能再用 |
| G3 | 本機 SSD | 較冷的對話 |
| G3.5 | 機櫃層級、以乙太網路連接的 flash | NVIDIA CMX（BlueField-4）[官方宣布；實際出貨我未確認] |
| G4 | 共用儲存 | 物件儲存、檔案系統 |

直覺：**重算一段 prefix 要花 GPU 算力；從下一層搬回來要花頻寬。** 只要搬回來比重算快，就值得存。長對話、agent、RAG 這類前綴重複率高的工作負載收益最大。

---

## 7. 指標與 benchmark

| 指標 | 白話 | 誰在意 |
| --- | --- | --- |
| **TTFT**（time to first token） | 按下送出到看到第一個字 | 聊天體驗 |
| **TPOT / ITL**（每個輸出 token 的時間 / token 間隔） | 字吐出來的速度 | 串流體驗 |
| **Throughput**（tokens/s/GPU） | 一張卡每秒總共生多少 token | 成本 |
| **Goodput** | 符合 SLO（例如 p99 TTFT ≤ 1.5 s）的請求每秒有幾個 | 真正能賣的容量 |
| **$/百萬 token** | 成本 | 老闆、客戶 |

- **MLPerf Inference**：最新一輪是 **v6.1（2026-09-17）**，30 個提交者、新增端到端 RAG 與 Agentic Edge 測試，Vera Rubin 首次出現在 Preview 類別 [官方]。DeepSeek-R1 互動情境的延遲限制是 TTFT 1.5 s、TPOT 15 ms（[MLPerf inference rules](https://github.com/mlcommons/inference_policies/blob/master/inference_rules.adoc)）。
- **InferenceX**（SemiAnalysis，原名 InferenceMAX）：用公開的 GitHub Actions 持續跑各家硬體與引擎；2026-08 推出 **AgentX**（開放的多輪、超過 1M token 的 agent 工作負載）。
- **工具**：`vllm bench serve`（0.34 支援 trace replay、BFCL、Responses API）、GuideLLM。
- **讀 benchmark 的三個陷阱**：(1) 工作負載不同（chat、agent、長 context）數字不能比；(2) 吞吐和每人速度要一起看，只看吞吐可以靠把每人速度壓很低刷出來；(3) 廠商自己量的數字要找可重現的設定。

---

## 8. 2026 下半年最大的 8 個變化

1. **vLLM 重寫執行核心**：Model Runner V2 成為唯一 runner，KV 配置預設改變（block 64、extensible KV）。
2. **Rust 進入 serving 熱路徑**：vLLM 的 Rust frontend 與 router、SGLang 的 Rust server、sgl-router 和 Rust radix 核心、Dynamo 的 Rust router。
3. **SGLang 1.0**：以 API 穩定為優先，gateway 拆分、改名。
4. **TensorRT-LLM 1.3 只剩 PyTorch 後端**：「先 build engine 再 serve」的流程結束。
5. **Speculative decoding 成為標配**：DFlash、DSpark 等新 drafter 三大引擎都支援；MLPerf 正式允許；Medusa 被移除。
6. **機櫃級 serving 成熟**：NVL72 上 P/D + Wide-EP、約 1 秒停機的 Elastic EP，開源引擎自報追上 DeepSeek 自家引擎。
7. **KV cache 多層化、可共享**：從 HBM 一路到 SSD 與物件儲存；4-bit KV 普及；Dynamo 退出自己做 KV 管理，交給引擎和 LMCache、Mooncake。
8. **工作負載轉向 agent**：AgentX、MLPerf v6.1 的 RAG / agentic 測試、Dynamo 和 llm-d 的 session affinity。

---

## 9. 怎麼選、怎麼調：決策流程

```mermaid
flowchart TD
  A["先量：TTFT、TPOT、tokens/s、GPU 利用率、KV 使用率"] --> B{"卡在哪？"}
  B -- "TTFT 高，prompt 長" --> C["prefix caching、chunked prefill；<br/>流量大就做 P/D 分離"]
  B -- "TPOT 高，batch 小" --> D["speculative decoding（MTP / EAGLE-3 / suffix）；<br/>FP8 / NVFP4 權重"]
  B -- "KV 滿、排隊" --> E["FP8 / NVFP4 KV、KV 下放到 CPU / SSD、<br/>調 max-num-seqs"]
  B -- "MoE 很大" --> F["Wide-EP + EPLB；P/D 分離"]
  B -- "多台機器、快取命中低" --> G["KV-aware router<br/>（Dynamo / llm-d / sgl-router / vllm-router）"]
  C --> H["回歸驗證：品質（黃金測資、LLM-as-a-judge）+ 成本"]
  D --> H
  E --> H
  F --> H
  G --> H
```

**選引擎的簡單規則（推論，非官方建議）：**
- 不知道選什麼：**vLLM**。
- agent / RAG、前綴大量重複、要結構化輸出：**SGLang**（也可以 vLLM + prefix caching，兩邊都試）。
- 全 NVIDIA、要榨乾最後 10–20%：**TensorRT-LLM**，或用 Dynamo 搭配任一引擎。
- Kubernetes 上多模型、多租戶：**llm-d** 或 **Dynamo**。
- 單機本機：**llama.cpp / Ollama**；DGX Spark 上 vLLM、SGLang、llama.cpp 都有官方 playbook。

---

## 10. 和你的工作的連結

- **LLM 評估**：評估 pipeline 也是 serving 工作負載。同一份 rubric / system prompt 對上千筆資料打分，前綴高度重複，開 prefix caching（或用 SGLang）通常能明顯省下 prefill。judge 模型如果用低精度 KV，要先確認分數分布沒有漂移。
- **RAG 與 reranker**：RAG 的檢索文件很長、prefill 很重；LMCache 的 CacheBlend 就是為「文件順序不同但內容重複」設計的。reranker 是短輸出、大 batch，通常卡算力而不是頻寬。
- **AI agent**：agent 多輪工具呼叫讓前綴越來越長，TTFT 主要取決於快取命中率。這也是 2026 benchmark 轉向 AgentX 的原因。
- **推論加速研究**：讀論文時先問三件事：它省的是 prefill 算力、decode 頻寬，還是 KV 空間？在哪種 batch size 下量的？品質有沒有掉？

---

## 11. 自我檢查

1. 用公式 1 算：一個 64 層、8 個 KV heads、head_dim 128 的模型，FP8 KV，100K token 的對話要多少 GB？
2. 為什麼 decode 在 batch = 1 時卡頻寬，batch 大了以後會轉成卡算力？
3. P/D 分離解決了什麼問題？它新增了什麼成本？
4. 你的 judge pipeline 每筆資料的 system prompt 有 3K tokens、答案 500 tokens，prefix caching 大概能省下哪一段的成本？
5. vLLM 0.34 把預設 block size 改大、`gpu_memory_utilization` 預設 1.0，可能帶來什麼好處和風險？
6. 某廠商說「我們的 tokens/s/GPU 是對手的 3 倍」，你要追問哪三件事？

---

## 12. 來源

查看日期都是 2026-12-07。

**引擎**
- vLLM releases：<https://github.com/vllm-project/vllm/releases> ・文件：<https://docs.vllm.ai/en/latest/> ・Rust frontend：<https://github.com/vllm-project/vllm/tree/main/rust> ・router：<https://github.com/vllm-project/router>
- vLLM 部落格：Wide-EP on GB300 NVL72 <https://vllm.ai/blog/2026-10-23-deepseek-v41-flash-pd-wide-ep> ・Elastic EP <https://vllm.ai/blog/2026-10-19-elastic-ep-near-zero-downtime> ・Tiered KV offloading <https://vllm.ai/blog/2026-09-10-tiered-kv-offloading> ・Suffix decoding <https://vllm.ai/blog/2026-11-30-suffix-decoding-mrv2>
- SGLang v1.0.0：<https://github.com/sgl-project/sglang/releases/tag/v1.0.0> ・Shepherd Model Gateway：<https://github.com/smg-project/smg> ・SGLang 對比 DeepInfer：<https://lmsys.org/blog/2026-10-24-dsv41-deepinfer>
- TensorRT-LLM releases：<https://github.com/NVIDIA/TensorRT-LLM/releases>
- TGI（已封存）：<https://github.com/huggingface/text-generation-inference>
- llama.cpp：<https://github.com/ggml-org/llama.cpp> ・Ollama：<https://github.com/ollama/ollama> ・mistral.rs：<https://github.com/EricLBuehler/mistral.rs>

**叢集層**
- NVIDIA Dynamo：<https://github.com/ai-dynamo/dynamo> ・NIXL：<https://github.com/ai-dynamo/nixl>
- llm-d releases：<https://github.com/llm-d/llm-d/releases> ・Gateway API Inference Extension：<https://github.com/kubernetes-sigs/gateway-api-inference-extension>
- Mooncake：<https://github.com/kvcache-ai/Mooncake> ・論文（FAST'25）：<https://www.usenix.org/system/files/fast25-qin.pdf>
- LMCache：<https://github.com/LMCache/LMCache>
- NVIDIA CMX：<https://www.nvidia.com/en-us/data-center/ai-storage/cmx/>

**論文**
- DistServe <https://arxiv.org/abs/2401.09670> ・Splitwise <https://arxiv.org/abs/2311.18677> ・MegaScale-Infer <https://arxiv.org/abs/2504.02263> ・Step-3 AFD <https://arxiv.org/abs/2507.19427>
- EAGLE-3 <https://arxiv.org/abs/2503.01840> ・DeepSeek-V3（MTP）<https://arxiv.org/abs/2412.19437> ・DFlash <https://arxiv.org/abs/2602.06036> ・DSpark <https://arxiv.org/abs/2607.05147>
- FlashAttention-3 <https://arxiv.org/abs/2407.08608> ・FlashAttention-4 <https://arxiv.org/abs/2603.05451> ・FlashInfer <https://arxiv.org/abs/2501.01005> ・FlashMLA <https://github.com/deepseek-ai/FlashMLA> ・DeepEP <https://github.com/deepseek-ai/DeepEP>
- NSA <https://arxiv.org/abs/2502.11089> ・DeepSeek-V3.2（DSA）<https://arxiv.org/abs/2512.02556> ・DeepSeek-V4 <https://arxiv.org/abs/2606.19348>
- NVFP4：<https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/>

**Benchmark**
- MLPerf Inference v6.1：<https://mlcommons.org/2026/09/chairs-mlperf-inference-v6-1/> ・v6.0：<https://mlcommons.org/2026/04/mlperf-inference-v6-0-results/>
- InferenceX：<https://github.com/SemiAnalysisAI/InferenceX>
