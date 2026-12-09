# AI 硬體 2026：DGX Spark、桌上型 AI 電腦與資料中心路線圖（2026-12）

這份筆記分兩半：

- **前半：DGX Spark 深入**：它是什麼、規格怎麼讀、能跑多大的模型、速度大概多少、怎麼串多台、適合和不適合做什麼。
- **後半：2026 年底的硬體地圖**：桌上型與邊緣裝置、資料中心 GPU / 加速器、TOP500。

搭配互動課：[Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1)、[GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1)、[GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1)、[Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1)。

> **數字規則：** 規格查自官方產品頁、官方文件、官方新聞稿或部落格（查看日期 2026-12-07）。產品頁沒有日期，以查看日期為準。標 **[官方自報]** 的是廠商自己量的效能，沒有獨立重現；標 **示意** 的是教學估算；標 **[未確認]** 的是找不到一手來源。價格和供貨變動很快，購買前請再看一次官方頁面。

相關筆記：[LLM Serving 最新技術](LLM-Serving-State-of-the-Art.md)、[Rust 與高效能語言](Rust-and-HPC-Languages.md)、[GPU 底層原理與產業地圖](GPU-Foundations-Bottlenecks-Industry.md)、[NVIDIA vs AMD AI 堆疊](NVIDIA-AMD-AI-Stack-Notes.md)、[完整知識地圖](HPC-Knowledge-Map-2026.md)。

---

## 目錄

1. [DGX Spark 是什麼：一句話與一個比喻](#1-dgx-spark-是什麼一句話與一個比喻)
2. [規格怎麼讀](#2-規格怎麼讀)
3. [能跑多大、多快：心算與官方數字](#3-能跑多大多快心算與官方數字)
4. [軟體與串接多台](#4-軟體與串接多台)
5. [價格與型號](#5-價格與型號)
6. [適合 / 不適合做什麼](#6-適合--不適合做什麼)
7. [桌上型與邊緣 AI 硬體比較](#7-桌上型與邊緣-ai-硬體比較)
8. [資料中心路線圖（2026 年底）](#8-資料中心路線圖2026-年底)
9. [TOP500：2026 年 11 月](#9-top5002026-年-11-月)
10. [2026 下半年硬體大事](#10-2026-下半年硬體大事)
11. [自我檢查](#11-自我檢查)
12. [來源](#12-來源)

---

## 1. DGX Spark 是什麼：一句話與一個比喻

**一句話：** DGX Spark 是 NVIDIA 把資料中心的 Grace Blackwell 架構縮小成一台 15 公分見方的桌上型電腦。CPU 和 GPU 共用 128 GB 記憶體，作業系統和軟體堆疊（DGX OS、CUDA、NGC 容器）跟資料中心的 DGX 一樣。

**比喻：** 一般的電競 GPU 像一間**爐火很猛但冰箱很小**的廚房（RTX 顯卡算力大，VRAM 只有 16–32 GB）。DGX Spark 是**冰箱很大、爐火中等、送菜走廊普通**的廚房：128 GB 放得下大模型，算力有 1 PFLOP FP4（稀疏），但記憶體頻寬只有 273 GB/s，所以 decode（一個一個吐 token）不會特別快。

**定位：** 它是給開發者的「資料中心縮小版」：在桌上把模型、容器、程式寫好、調好，再原封不動搬到 DGX Cloud 或 GB300 機櫃。它不是用來取代資料中心的推論伺服器。

---

## 2. 規格怎麼讀

| 項目 | 規格 | 這代表什麼 |
| --- | --- | --- |
| 晶片 | **GB10 Grace Blackwell Superchip** | CPU + GPU 在同一個封裝，用 NVLink-C2C 相連 |
| GPU | Blackwell 架構、第 5 代 Tensor Core（支援 FP4）、6,144 CUDA cores | 和資料中心 Blackwell 同代，支援 NVFP4 |
| AI 算力 | 最高 **1 PFLOP FP4（含稀疏）**、約 1,000 TOPS | 「含稀疏」代表要 2:4 結構化稀疏才達得到，dense 約一半 |
| CPU | 20 核 Arm（10 × Cortex-X925 + 10 × Cortex-A725） | 大小核；是 Arm，不是 x86，有些軟體要 aarch64 版本 |
| 記憶體 | **128 GB LPDDR5x 統一記憶體**，256-bit、**273 GB/s** | CPU 和 GPU 共用，不用在 RAM 和 VRAM 之間複製；頻寬是限制 |
| 儲存 | 1 TB 或 4 TB NVMe M.2（自我加密） | |
| 網路 | 10 GbE、**ConnectX-7（2 × QSFP，200 GbE）**、Wi-Fi 7 | ConnectX-7 用來串第二台（或更多台） |
| 功耗 | 240 W 外接電源；GB10 SoC TDP 140 W | 一般插座就能用 |
| 尺寸 | 150 × 150 × 50.5 mm、1.2 kg | |
| 官方模型上限 | 單台約 200B 參數；兩台約 405B | 官方只寫「最多 200B 參數」；用 §3.1 心算，大約是 4-bit 量化才裝得下（推論） |

**和資料中心 GPU 比一下（示意，數字見 §8）：**

| | DGX Spark（GB10） | B200 / GB300 等級單卡 |
| --- | --- | --- |
| 記憶體 | 128 GB LPDDR5x | 約 180–288 GB HBM3e |
| 頻寬 | 273 GB/s | 約 8 TB/s 等級 |
| 頻寬比 | 1× | 約 25–30× |

所以 DGX Spark 的 decode 速度大約是資料中心卡的幾十分之一；它的優勢是**裝得下**和**同一套軟體**，不是快。

---

## 3. 能跑多大、多快：心算與官方數字

### 3.1 裝不裝得下（示意）

```
權重大小 ≈ 參數量 × 每參數 bytes   （BF16 = 2、FP8 = 1、FP4 ≈ 0.5）
```

- 70B、FP8 → 70 GB：裝得下，還剩約 50 GB 給 KV cache 和系統。
- 120B、FP4 → 約 60 GB：裝得下。
- 200B、FP4 → 約 100 GB：剛好，KV cache 空間很少（官方的 200B 上限大概就是這樣算的，推論）。
- 405B、FP4 → 約 200 GB：要兩台。

### 3.2 decode 速度上限（示意）

```
batch = 1 的 tokens/s 上限 ≈ 273 GB/s ÷ 每個 token 要讀的權重 bytes
```

| 模型 | 每 token 讀的權重 | 上限（示意） |
| --- | --- | --- |
| 8B dense、FP4 | 約 4 GB | 約 68 tok/s |
| 70B dense、FP4 | 約 35 GB | 約 7.8 tok/s |
| GPT-OSS-120B（MoE，約 5.1B 啟用參數）、4-bit | 約 2.7 GB | 約 100 tok/s |

**結論：在 DGX Spark 上，MoE 模型比同樣大小的 dense 模型快很多**，因為每個 token 只讀啟用的專家。

### 3.3 NVIDIA 公布的實測 [官方自報]

NVIDIA 開發者部落格（2025-10-24），設定：輸入 2048 token、輸出 128 token、batch 1。

| 模型 | 引擎 | Prefill tok/s | Decode tok/s |
| --- | --- | --- | --- |
| GPT-OSS-20B | llama.cpp | 3,670 | 82.7 |
| GPT-OSS-120B | llama.cpp | 1,725 | 55.4 |
| Llama 3.1 8B NVFP4 | TensorRT-LLM | 10,257 | 38.7 |
| Qwen3 14B NVFP4 | TensorRT-LLM | 5,929 | 22.7 |
| Qwen3 235B（兩台串接） | TensorRT-LLM | 23,477 | 11.7 |

讀法：

- **Prefill 快**（吃算力），**decode 慢**（吃頻寬），這正好是互動課 [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) 講的差別。但 prefill 也沒有吃滿峰值：Llama 8B 的 10,257 tok/s × 每 token 約 2 × 8B FLOP ≈ 164 TFLOP/s，只有 1 PFLOP（稀疏）的約 16%、dense 峰值（約 0.5 PFLOP）的約 33%（示意計算）。
- GPT-OSS-120B 的 decode（55.4）比 dense 的 Qwen3 14B（22.7）還快，對照 §3.2 的 MoE 結論。
- 之後的軟體更新：NVIDIA 說 llama.cpp 平均再快約 35%（2026-01）、vLLM 用 NVFP4 + MTP 讓 Qwen3.6-35B 最多快 2.6 倍（2026-06）[官方自報]。產品頁寫的是「最多 1.9 倍」，兩個數字的測法不同。

---

## 4. 軟體與串接多台

### 軟體

- **DGX OS**：以 Ubuntu 為基礎，大約一年更新兩次（2 月、8 月）。
- **官方 playbook**（build.nvidia.com/spark）：vLLM、vLLM 叢集、SGLang、llama.cpp、Open WebUI（Ollama）、LM Studio、NIM、NCCL、NVFP4 量化、Unsloth、LLaMA-Factory、ComfyUI、串接多台等，一步一步照做。
- 其他：DGX Dashboard、NVIDIA Sync（從筆電遠端連進來用）、Nsight、NGC 容器、90 天 NVIDIA AI Enterprise 授權（官方商店頁）。
- 注意：CPU 是 **Arm（aarch64）**，自己編的套件或冷門 Python wheel 可能沒有 Arm 版本。

### 串接多台

- 用 ConnectX-7 的 QSFP 埠**直接接線**，或每台一條 200 GbE 接到交換器。
- 設定工具：NVIDIA Sync 的 Cluster Assistant，或照 playbook 手動設定（需要 2026 年 4 月以後的 DGX OS）。
- 規模：playbook 寫 2–4 台；NVIDIA 在 2026-12-01 宣布 Sync **最多支援 8 台**的叢集。
- 串接後跑的是**真正的分散式推論**（tensor / pipeline parallel，透過 NCCL），可以把一個放不下的大模型拆到多台。
- 另一個工具 **NVIDIA PAIR** 不同：它把**不同請求**分到不同機器，**不會合併記憶體**，不能用來跑單台放不下的模型。
- 用互動課 [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) 的概念想：200 GbE ≈ 25 GB/s，比單台內部 273 GB/s 慢一個數量級。所以多台串接時，pipeline parallel（層與層之間只傳一小份 activation）通常比 tensor parallel（每層都要通訊）划算（推論）。

---

## 5. 價格與型號

| 型號 | 記憶體 | 價格 | 來源 |
| --- | --- | --- | --- |
| DGX Spark Founders Edition（4 TB） | 128 GB | **US$6,950**（官方商店頁，2026-12-07） | NVIDIA Marketplace |
| 價格歷史 | | 上市 $3,999 → 2026-02 調到 $4,699（原因：全球記憶體供應吃緊）→ 現在 $6,950 | 調到 $4,699 是 NVIDIA 開發者論壇的公告；調到 $6,950 的日期 **[未確認]** |
| **DGX Spark 64 GB**（2026-10-23 上市） | 64 GB | **US$4,999 起**，只由 OEM 銷售（Acer、ASUS、Dell、Gigabyte、HP、MSI） | NVIDIA 部落格 2026-10-02 |
| OEM 的 GB10 機種 | 128 GB | 各家定價 | ASUS Ascent GX10、Dell Pro Max with GB10、HP ZGX Nano 等 |
| RTX Spark（Windows on Arm） | 128 GB | 尚未公布價格 | NVIDIA 產品頁 |

- 64 GB 版同樣是 GB10、同一套 DGX OS 和軟體，單台約可跑 100B 參數；兩台用一條 QSFP 線串起來等於 128 GB、約 200B。
- 記憶體漲價是 2026 年的大背景：HBM 和 LPDDR 的產能被資料中心吃掉，桌上型產品跟著漲（推論）。

---

## 6. 適合 / 不適合做什麼

**適合：**
- 在本機跑 70B–200B（4-bit）模型做開發、測試 prompt、測 agent。
- 微調（LoRA / QLoRA）中型模型：128 GB 能放下比消費級顯卡大很多的模型和優化器狀態。
- 開發 CUDA / NVFP4 / vLLM / SGLang 的程式，再原樣搬到資料中心（同架構、同軟體）。
- 資料不能出公司的場景：本機推論。
- 用 MoE 模型當本機 agent 或 coding assistant。

**不適合：**
- 高併發的正式推論服務：頻寬 273 GB/s 是硬限制。
- 追求 decode 速度的 dense 大模型：70B dense 只有個位數 tok/s。
- 從零預訓練：算力和頻寬都差資料中心幾十倍。
- 只跑小模型（≤ 14B）：一張 RTX 顯卡通常更快、更便宜（推論）。

**和你的工作的連結：** 拿來跑本機 LLM-as-a-judge 很合適。judge 是 prefill 重、輸出短（一個分數或一段理由），剛好落在 DGX Spark 擅長的 prefill；評估資料也不用上雲。缺點是大量評估時吞吐不夠，正式跑分還是放雲端。

---

## 7. 桌上型與邊緣 AI 硬體比較

| 機器 | 記憶體 | 頻寬 | 特色 | 狀態 |
| --- | --- | --- | --- | --- |
| **NVIDIA DGX Spark** | 128 GB（另有 64 GB 版） | 273 GB/s | CUDA 全套、FP4、可串最多 8 台 | 販售中 |
| **NVIDIA DGX Station（GB300）** | GPU 252 GB HBM3e（7.1 TB/s）+ CPU 496 GB LPDDR5X（396 GB/s），共 748 GB 一致性記憶體 | 7.1 TB/s（GPU） | 1 顆 Blackwell Ultra + 72 核 Grace、最高 20 PF FP4、ConnectX-8 800 Gb/s | ASUS、GIGABYTE、MSI、Supermicro 已出貨（2026-05）；NVIDIA 未公布價格 |
| **AMD Ryzen AI Max+ 395（Strix Halo）** | 最高 128 GB LPDDR5x-8000 | 256 GB/s | x86、ROCm；新的 PRO 495 最高 192 GB | 販售中 |
| **Apple Mac Studio M5 Ultra** | 最高 512 GB 統一記憶體 | 1.2 TB/s | 頻寬是 Spark 的 4 倍多；MLX、llama.cpp；沒有 CUDA | 2026-09-22 出貨（512 GB 選項 10 月底），US$5,499 起 |
| **NVIDIA Jetson AGX Thor（T5000）** | 128 GB | 273 GB/s | 機器人與邊緣用，40–130 W，2,070 TFLOPS FP4（稀疏）[官方自報] | 販售中 |

**怎麼選（推論）：**
- 要和資料中心同一套 CUDA / NVFP4 / NCCL：**DGX Spark**。
- 要 decode 最快、能放超大模型、不需要 CUDA：**Mac Studio M5 Ultra**（頻寬 1.2 TB/s）。
- 要 x86、預算低：**Strix Halo**。
- 要接近資料中心單卡的效能、預算很高：**DGX Station**。
- DGX Station 的總記憶體：2026-01 的部落格寫 775 GB，現在產品頁是 748 GB（HBM 從原本規劃縮小，推論）。

---

## 8. 資料中心路線圖（2026 年底）

### NVIDIA

| 產品 | 狀態 | 重點規格（官方） |
| --- | --- | --- |
| **GB300 NVL72**（Blackwell Ultra） | 現貨供應 | 72 GPU + 36 Grace；20 TB HBM、最高 576 TB/s；NVLink 130 TB/s（每 GPU 約 1.8 TB/s）；FP4 1,440 PF（稀疏）/ 1,080 PF（dense） |
| **Vera Rubin NVL72** | **已出貨並量產爬坡**（2026-11-17 財報）；CoreWeave、Google Cloud、Azure、OCI、Nebius 已上線 | 每 GPU：288 GB HBM4、19.2 TB/s、NVFP4 推論 50 PF（**稀疏**）/ 訓練 35 PF（dense）；每櫃 20.7 TB HBM4、1,400 TB/s、NVFP4 推論 3,600 PF（稀疏）/ 訓練 2,520 PF（dense）；第 6 代 NVLink 每 GPU 3 TB/s、每櫃 216 TB/s |
| Vera Rubin Ultra | 路線圖 | NVL72、NVL144（Kyber 機櫃）、NVL576 |
| Feynman | 路線圖 | Kyber NVL1152 |
| **Groq 3 LPX** | 全面量產（2026-08） | 專做 decode 的 LPU 機櫃，每櫃 256 顆 LPU；Nebius 第一家採用；Dynamo 1.6 起支援 |
| Rubin CPX（長 context prefill 專用） | **[未確認]**：原訂 2026 年底，但沒出現在最新的 POD 產品清單 | |

注意名稱：官方現在叫 **Vera Rubin NVL72**，不是早期路線圖的 NVL144。

### AMD

| 產品 | 狀態 | 重點規格（官方） |
| --- | --- | --- |
| **MI355X**（CDNA 4） | 供貨中 | 288 GB HBM3E、8 TB/s、10.1 PF MXFP4 |
| **MI455X**（MI450 系列） | **2026 Q3 上市**（AMD Q3 財報：資料中心營收成長來自 MI450 系列上市） | 432 GB HBM4、23.3 TB/s、40.3 PF MXFP4、透過 UALoE 的 3.6 TB/s scale-up |
| **Helios 機櫃** | 2026-07 宣布量產；AMD Q3 財報：Anthropic、Meta、Microsoft、OpenAI、Oracle Cloud Infrastructure 已在第一批 Helios 上跑模型與工作負載，Q4 擴大 Helios 量產 | 72 GPU、2.9 EF dense FP4、31 TB HBM4（比 Vera Rubin NVL72 要用 dense 對 dense：2,520 PF） |
| MI500 / MI600 | 2027 / 2028 | |

### 其他

| 產品 | 狀態 | 重點 |
| --- | --- | --- |
| **Google TPU Ironwood（第 7 代）** | GA | 每 pod 9,216 顆、42.5 EF |
| Google TPU 第 8 代（8t、8i、8tx、8i Max） | 官方頁仍標「Coming soon」 | 8i：288 GB HBM + 384 MB 晶片內 SRAM |
| **AWS Trainium3（Trn3 UltraServer）** | GA | 最多 144 顆；每顆 2.52 PF FP8、144 GB HBM3e、4.9 TB/s |
| AWS Trainium3SR | 限量預覽（2026-12-01） | SRAM 很大的推論晶片 |
| AWS Trainium4 | 2027 | 官方稱算力是 Trainium3 的 10 倍 [官方自報] |

**2026 的硬體趨勢（推論）：**
1. **推論專用化**：Groq LPX、Trainium3SR、TPU 8i、Rubin CPX 都在把 prefill 和 decode 交給不同晶片，跟軟體的 P/D 分離是同一件事。
2. **機櫃是新的「一台電腦」**：NVL72、Helios 都是 72 GPU 一個 scale-up 網域；serving 的 Wide-EP 就是為這種機櫃設計的。
3. **記憶體是瓶頸也是成本**：HBM4 單卡頻寬到 19–23 TB/s（Rubin 19.2、MI455X 23.3），但記憶體供應吃緊讓桌上型產品漲價。

---

### 8.1 Google TPU 與 GPU 對照，以及用 SGLang 在 TPU 上推論（課程第 38 課）

**比喻**：GPU 像一間大工坊，幾千個什麼都會做的工人，各自去架上拿零件；TPU 像一條只做「矩陣乘法」的生產線，零件從一頭進去、一站傳一站。Google 官方架構頁的說法是：GPU 仍是通用處理器，每次計算都要讀寫暫存器或共享記憶體；TPU 的矩陣單元在相乘過程中不需要存取記憶體。

| 面向 | TPU v6e（Trillium） | TPU7x（Ironwood） | GPU 對照（課程內已有來源） |
|---|---|---|---|
| 晶片內部 | 1 個 TensorCore、2 個 SparseCore | 2 個 TensorCore、4 個 SparseCore（兩個 chiplet，軟體看成 2 個裝置） | NVIDIA 的 SM、AMD 的 CU，裡面有 Tensor Core / Matrix Core |
| 尖峰算力 | 918 TFLOPs（BF16）、1,836 TOPs（Int8） | 2,307 TFLOPs（BF16）、4,614 TFLOPs（FP8） | 本表不比快慢：官方沒有同口徑的對照 |
| 每顆 HBM | 32 GB | 192 GiB（每個 chiplet 96 GiB） | B200 180 GB、MI355X 288 GB |
| HBM 頻寬（官方表寫 GBps） | 1,638 | 7,380（同頁另寫約 7.37 TB/s） | |
| 晶片互連 ICI | 4 個埠、每顆 800 GBps、2D torus | 6 條各 200 GBps、每顆 1,200 GBps、3D torus | NVLink 走交換器；TPU7x 在 cube 內是晶片直接連晶片（銅線），cube 之間經光學鏈路與光學電路交換器（OCS） |
| 一個 pod | 256 顆 | 9,216 顆（144 個 4×4×4 cube） | |

- **TensorCore**：矩陣乘法單元（MXU，v6e 與 TPU7x 是 256×256 的 systolic array）＋向量單元＋純量單元。乘法吃 bfloat16，累加用 FP32。
- **一定要經過編譯器**：TPU 的程式必須由 XLA（JIT 編譯器）編成 TPU 機器碼。代價是第一次執行要編譯，tensor 形狀一變就要重編，所以推論引擎會固定形狀並把編譯結果存成快取。
- **PyTorch 的路線**：2026-10-20 的 release notes 寫明 TorchTPU 取代已停用的 PyTorch/XLA。TPU7x 支援 JAX 與 PyTorch，不支援 TensorFlow。
- **推論引擎**：Google 推論文件列出 vLLM 與 SGLang，兩者都有 JAX 與 PyTorch 兩種後端。
  - **SGLang-JAX**（SGL-JAX）：適用 TPU v6e 與 v7。`uv pip install "sglang-jax[tpu]"`，用 `python -m sgl_jax.launch_server --device=tpu --dtype=bfloat16 --tp-size=4 …` 啟動。
  - **SGLang-TorchTPU**：開發與測試聚焦 TPU7x；從 `lmsysorg/sglang:v0.1.0-tpu` 映像檔開始，一台主機是 4 顆晶片、8 個 TensorCore。
- **最容易踩的坑**：SGLang-JAX 要設 `JAX_COMPILATION_CACHE_DIR`。專案的 Qwen3 指南說這是必要的，沒設的話第一個請求會卡約 4 分鐘重新編譯。
- **數字怎麼讀**：同一份指南列出 Qwen3-8B 在一台 4 顆 TPU7x 主機上 8,521 output tok/s（ISL/OSL 1024、同時 128 個請求、mean TTFT 943 ms）。這是**專案自己量的**，沒有官方來源拿它跟 GPU 同條件比較，不能當排名用。
- **怎麼取得**：TPU 透過 Google Cloud 提供（Compute Engine、GKE、Vertex AI）。Ironwood 與 Trillium 已 GA，第 8 代仍標「Coming soon」。

來源（2026-12-09 查核）：[TPU 架構](https://docs.cloud.google.com/tpu/docs/system-architecture-tpu-vm)、[Intro to Cloud TPU](https://docs.cloud.google.com/tpu/docs/intro-to-tpu)、[TPU v6e](https://docs.cloud.google.com/tpu/docs/v6e)、[TPU7x](https://docs.cloud.google.com/tpu/docs/tpu7x)、[Inference on Cloud TPU](https://docs.cloud.google.com/tpu/docs/tpu-inference)、[PyTorch on Cloud TPU](https://docs.cloud.google.com/tpu/docs/pytorch-on-tpu)、[Release notes](https://docs.cloud.google.com/tpu/docs/release-notes)、[SGLang TPU 文件](https://docs.sglang.io/docs/hardware-platforms/tpu)、[sglang-jax](https://github.com/sgl-project/sglang-jax)、[sglang-jax Qwen3 指南](https://github.com/sgl-project/sglang-jax/blob/main/docs/cookbook/autoregressive/Qwen/Qwen3.md)、[sglang-torchtpu](https://github.com/sgl-project/sglang-torchtpu)。

**小問題**：同樣是把模型切到多顆晶片跑 tensor parallelism，NVL72 機櫃和 TPU pod 在「晶片怎麼互連」上差在哪裡？

## 9. TOP500：2026 年 11 月

| 名次 | 系統 | HPL | 備註 |
| --- | --- | --- | --- |
| 1 | **LineShine**（中國深圳國家超算中心） | 2.198 EF | 2026-06 首次上榜就拿第一；自 2017 年神威太湖之光後第一個中國的第一名；304 核 LX2 CPU、LingQi 互連 |
| 2 | El Capitan | 1.809 EF | |
| 3 | Frontier | 1.353 EF | |
| 4 | Aurora | 1.012 EF | |
| 5 | JUPITER Booster | 1.000 EF | 歐洲第一台 exascale |

這一期沒有新的 exascale 系統，前 10 名和 6 月相同。注意：LineShine 是 CPU 系統。HPL 是 FP64 雙精度，跟 AI 用的 FP4 / FP8 算力是兩回事（見 [GPU 底層原理筆記 §7](GPU-Foundations-Bottlenecks-Industry.md)）。

---

## 10. 2026 下半年硬體大事

1. Vera Rubin NVL72 在 Q3 開始量產出貨。
2. AMD MI450 系列（MI455X）在 Q3 上市，Helios 在 Q4 擴大量產。
3. Groq 3 LPX 全面量產（2026-08）。
4. DGX Spark 64 GB 版以 $4,999 起上市（2026-10-23）；128 GB Founders Edition 官方商店現價 $6,950。
5. DGX Spark 叢集擴到最多 8 台（2026-12-01）。
6. Mac Studio M5 Ultra 出貨（2026-09-22；512 GB 選項 10 月底），最高 512 GB、1.2 TB/s。
7. Google 新增 TPU 8tx 和 8i Max（2026-11），第 8 代仍標「即將推出」。
8. AWS 發表 Trainium3SR（2026-12-01）。

---

## 11. 自我檢查

1. DGX Spark 的 AI 算力很高，為什麼跑 70B dense 模型 decode 還是很慢？用 §3.2 的公式算給自己看。
2. 為什麼 GPT-OSS-120B 在 DGX Spark 上 decode 比 Qwen3 14B 快？
3. 兩台 DGX Spark 串接，比較適合 tensor parallel 還是 pipeline parallel？為什麼？
4. 你要在本機跑一個 judge 模型評估 10,000 筆資料，DGX Spark、Mac Studio M5 Ultra、一張 RTX 顯卡各有什麼優缺點？
5. 「1 PFLOP FP4（含稀疏）」這句話裡，有哪兩個地方要打折扣才能跟其他卡比？
6. TOP500 第一名是 CPU 系統，這跟 AI 訓練用哪種硬體有關係嗎？

---

## 12. 來源

查看日期都是 2026-12-07。

**DGX Spark**
- 硬體規格（官方文件）<https://docs.nvidia.com/dgx/dgx-spark/hardware.html> ・DGX OS <https://docs.nvidia.com/dgx/dgx-spark/dgx-os.html>
- 官方商店（價格）<https://marketplace.nvidia.com/en-us/enterprise/personal-ai-supercomputers/dgx-spark/>
- 調價公告（2026-02-25，論壇）<https://forums.developer.nvidia.com/t/2-23-2026-price-change-announcement/361713>
- 64 GB 版（2026-10-02）<https://blogs.nvidia.com/blog/local-ai-dgx-spark-64gb-sync/>
- 官方效能數字（2025-10-24）<https://developer.nvidia.com/blog/how-nvidia-dgx-sparks-performance-enables-intensive-ai-tasks/>
- llama.cpp 加速（2026-01-05）<https://blogs.nvidia.com/blog/dgx-spark-and-station-open-source-frontier-models/>
- vLLM + NVFP4 + MTP（2026-06-01）<https://developer.nvidia.com/blog/run-local-ai-agents-with-faster-models-and-multi-node-clustering-on-nvidia-dgx-spark/>
- 叢集最多 8 台（2026-12-01）<https://blogs.nvidia.com/blog/local-ai-openshell-rtx-spark-gtc-dc/>
- Playbook：串接多台 <https://build.nvidia.com/spark/connect-multiple-sparks> ・PAIR <https://build.nvidia.com/spark/pair>
- OEM：ASUS Ascent GX10 <https://www.asus.com/networking-iot-servers/desktop-ai-supercomputer/ultra-small-ai-supercomputers/asus-ascent-gx10/> ・Dell Pro Max with GB10 <https://www.dell.com/en-us/shop/desktop-computers/dell-pro-max-with-gb10/spd/dell-pro-max-fcm1253-micro> ・HP ZGX Nano <https://www.hp.com/us-en/workstations/zgx-nano-ai-station.html>
- RTX Spark <https://www.nvidia.com/en-us/products/rtx-spark/>

**桌上型與邊緣**
- DGX Station <https://www.nvidia.com/en-us/products/workstations/dgx-station/> ・出貨（2026-05-31）<https://blogs.nvidia.com/blog/nvidia-gtc-taipei-computex-2026-news/>
- AMD Ryzen AI Max+ 395 <https://www.amd.com/en/products/processors/desktops/ryzen/ryzen-ai-halo/ryzen-ai-max-plus-395.html> ・PRO 495（2026-10-12）<https://www.amd.com/en/blogs/2026/meet-the-next-amd-ryzen-ai-halo.html>
- Apple Mac Studio M5（2026-08-25）<https://www.apple.com/newsroom/2026/08/apple-introduces-new-mac-studio-with-m5-max-and-m5-ultra/>
- Jetson Thor <https://www.nvidia.com/en-us/autonomous-machines/embedded-systems/jetson-thor/>

**資料中心**
- GB300 NVL72 <https://www.nvidia.com/en-us/data-center/gb300-nvl72/> ・Vera Rubin NVL72 <https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/>
- NVIDIA Q3 FY27 財報（2026-11-17）<https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027>
- Vera Rubin POD 路線圖 <https://developer.nvidia.com/blog/nvidia-vera-rubin-pod-seven-chips-five-rack-scale-systems-one-ai-supercomputer/>
- Groq 3 LPX（2026-08-24）<https://blogs.nvidia.com/blog/vera-rubin-lpx-spectrum-x-nvlink-fusion/>
- AMD MI355X <https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html> ・MI455X <https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html> ・Helios <https://www.amd.com/en/blogs/2026/amd-launches-helios-the-highest-performing-rackscale-ai-infrastructure-solution.html> ・路線圖新聞稿（2026-07-23）<https://ir.amd.com/news-events/press-releases/detail/1294/> ・Q3 2026 財報 <https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results>
- Google Cloud TPU <https://cloud.google.com/tpu> ・Next '26（2026-04-22）<https://cloud.google.com/blog/products/compute/ai-infrastructure-at-next26> ・TPU 8i Max / 8tx（2026-11-09）<https://blog.google/innovation-and-ai/infrastructure-and-cloud/global-network/tpu-8i-max-and-8tx/>
- AWS Trn3 <https://aws.amazon.com/ec2/instance-types/trn3/> ・Trainium3SR（2026-12-01）<https://www.aboutamazon.com/news/aws/aws-trainium3sr-ai-inference-chip>

**TOP500**
- 2026 年 11 月榜單 <https://www.top500.org/lists/top500/2026/11/>
