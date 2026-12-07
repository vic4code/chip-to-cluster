---
type: learning
status: active
created: 2026-12-05
updated: 2026-12-05
target_role: "GPU / AI field application engineering (AMD FAE – AI 類角色)"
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

# NVIDIA vs AMD：GPU 產品、HPC 平行運算、AI 軟體堆疊、訓練與推論最佳化完全筆記

> **對應互動課程（High Performance Computing 線上版）**
> - Lesson 01–03：[What is inside a computer](https://vic4code.github.io/high-performance-computing/#/machine/1) · [Inside a CPU](https://vic4code.github.io/high-performance-computing/#/cpu-core/1) · [What the operating system does](https://vic4code.github.io/high-performance-computing/#/os-basics/1)
> - Lesson 04–06：[Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) · [Inside one SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1) · [GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1)（GPU 底層原理，詳見 [GPU-Foundations-Bottlenecks-Industry.md](GPU-Foundations-Bottlenecks-Industry.md)）
> - Lesson 09：[CUDA, ROCm, and drivers](https://vic4code.github.io/high-performance-computing/#/stack/1)
> - Lesson 10–11：[NVIDIA and AMD generations](https://vic4code.github.io/high-performance-computing/#/products/1) · [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1)
> - Lesson 12–14：[Memory & precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1) · [Two GPUs, one job](https://vic4code.github.io/high-performance-computing/#/gpu-links/1) · [Inside the package](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1)
> - Lesson 15：[AI software stack: CUDA vs ROCm](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1)
> - Lesson 16：[Model & data parallelism: DP, TP, PP, CP, EP](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1)
> - Lesson 17：[Pipeline bubbles, from GPipe to DualPipe](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1)
> - Lesson 18：[Training at scale: NeMo vs Primus](https://vic4code.github.io/high-performance-computing/#/training-optimization/1)
> - Lesson 19–22：[Prefill & decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1) · [Inference serving: TRT-LLM & Dynamo vs ROCm](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1) · [KV cache engineering](https://vic4code.github.io/high-performance-computing/#/kv-cache/1) · [Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1)
> - Lesson 23–24：[Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) · [Choose an optimization: the trade-off map](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1)
> - Lesson 25–27：[From data center to one GPU lane](https://vic4code.github.io/high-performance-computing/#/datacenter/1) 與 Clusters & data centers（見 [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md)）
> - Lesson 28–30：[Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) · [Benchmarks](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) · [Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1)
>
> **適用目標**：建立對 AMD／NVIDIA 產品與數字的工程直覺、吃透大型 HPC／平行運算與訓練／推論軟體堆疊，並對齊 **AMD Field Application Engineer – AI（HPC Centre of Excellence）類職缺**與雲端 AI Infra／SA 面試。
>
> **資料核對日期**：2026-12-05（文末附全部官方一手連結；文中教學試算與倍數皆標明來源或示意性質）。

---

## 章節架構地圖（Chapter Architecture）

```mermaid
flowchart LR
  C1["Ch 1<br/>產品線與數字直覺<br/>GB · TB/s · TFLOPS 心算"] --> C2["Ch 2<br/>AI 軟體堆疊 1:1 對照<br/>CUDA vs ROCm 7"]
  C2 --> C3["Ch 3<br/>微架構與遷移實戰<br/>Warp 32 vs Wave 64 · HIPIFY"]
  C3 --> C4["Ch 4<br/>Large-Scale HPC<br/>平行運算 · 網路 · 容錯"]
  C4 --> C5["Ch 5<br/>大規模訓練最佳化<br/>NeMo/Megatron vs Primus"]
  C4 --> C6["Ch 6<br/>推論最佳化與量化<br/>TRT-LLM/Dynamo vs Quark/AITER"]
  C5 & C6 --> C7["Ch 7<br/>效能剖析 · Roofline<br/>MLPerf · MLOps"]
  C7 --> C8["Ch 8<br/>競爭定位 · TCO 建模<br/>FAE-AI 面試 10 題"]
```

| 章節 | 主題 | 讀完你會掌握什麼 |
| --- | --- | --- |
| [**Ch 1**](#1-產品線總覽與讓效能數字馬上有感覺的-4-個心算公式) | 產品線與數字直覺 | 秒分 H100/H200/B200/B300/Rubin vs MI300X/MI325X/MI355X/MI455X，用 4 個心算公式把 GB、TB/s、TFLOPS 換算成真實速度。 |
| [**Ch 2**](#2-全層級-ai-軟體堆疊對照nvidia-cuda-vs-amd-rocm-7) | 全層級軟體堆疊對照 | 一張架構圖＋1:1 對照表，從驅動一路對應到訓練與推論調度。 |
| [**Ch 3**](#3-底層微架構編譯器與-cuda--rocm-遷移實戰) | 微架構與 CUDA→ROCm | 看懂 SM/CU、Warp 32 vs Wavefront 64、LDS、Triton/XLA 與 POC 遷移 5 大地雷。 |
| [**Ch 4**](#4-large-scale-hpc-與平行運算基礎) | Large-Scale HPC 平行運算 | 搞懂 Scale-Up vs Scale-Out、Collective 原語、Ring/Tree All-Reduce、Strong/Weak Scaling、RDMA/RoCEv2 與萬卡容錯。 |
| [**Ch 5**](#5-大規模訓練最佳化training-optimizationnemo--megatron-vs-primus) | 大規模訓練最佳化 | 單卡 OOM 記憶體帳本、5D Parallelism（TP/PP/DP/CP/EP）、FP8/FP4 訓練、MFU 公式、NeMo vs ROCm Primus。 |
| [**Ch 6**](#6-推論最佳化inference-optimizationtensorrt-llm--dynamo-vs-quark--aiter--vllm--sglang) | 推論最佳化與量化 | **NVFP4 vs MXFP4** 數學細節、融合引擎、Continuous Batching、Paged/Radix KV、PD 分離（NIXL/Mooncake）與投機解碼。 |
| [**Ch 7**](#7-效能剖析rooflinemlperf-與-mlops-叢集實戰) | 剖析、MLPerf 與 MLOps | `nsys/ncu` vs `rocprof-sys/rocprof-compute`、Roofline 診斷 SOP、MLPerf Offline/Server、K8s/OpenShift/Slurm。 |
| [**Ch 8**](#8-競爭定位tco-建模與-amd-fae-ai-面試-10-題) | 競爭定位、TCO 與面試 | HBM 紅利怎麼轉成 TCO 數字、金融垂直切入點、10 題 FAE-AI 高頻面試題作答骨架。 |
| [**Ch 9**](#9-官方一手參考來源) | 官方一手來源 | 全部於 2026-12-05 實測確認 HTTP 200 的官方文件與 GitHub 專案。 |

---

## 1. 產品線總覽與讓效能數字馬上有感覺的 4 個心算公式

很多人背了一堆 GPU 規格表還是無感，因為沒把 **三個數字** 對應到三個真實問題：
1. **HBM 容量（GB）** → 決定「**模型＋KV Cache 裝不裝得下、需要幾張卡**」。
2. **HBM 頻寬（TB/s）** → 決定「**小 Batch Decode 1 秒最多能吐幾個 token**」。
3. **矩陣算力（TFLOPS / PFLOPS）** → 決定「**訓練速度、Prefill TTFT、以及大 Batch 推論的上限**」。

### 1.1 NVIDIA vs AMD 資料中心主力 GPU 世代對照表

> 註：算力皆標示 **Dense（稠密）理論峰值**；若啟用 2:4 Structured Sparsity 帳面數字會再乘 2。不同伺服器 OEM／氣冷／液冷規格可能略有差異，RFP 報價前一律核對最新官方 Datasheet。

| 產品型號 | 架構世代 | HBM 容量 | HBM 頻寬 | BF16 / FP16 (Dense) | FP8 (Dense) | FP4 (Dense) | 節點內互連 | 典型定位與一句話記憶 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **NVIDIA H100 SXM** | Hopper | **80 GB** HBM3 | 3.35 TB/s | 989 TFLOPS | 1,979 TFLOPS | — | NVLink 4 (900 GB/s) | 上一代黃金基準；70B BF16 單卡裝不下（要 2 張）。 |
| **NVIDIA H200 SXM** | Hopper | **141 GB** HBM3e | 4.8 TB/s | 989 TFLOPS | 1,979 TFLOPS | — | NVLink 4 (900 GB/s) | 算力同 H100，單純把 HBM 加大加寬救推論。 |
| **NVIDIA B200 / GB200** | Blackwell | **180–192 GB** HBM3e | 8.0 TB/s | 2,250 TFLOPS | 4,500 TFLOPS | **9.0 PFLOPS** (NVFP4/MXFP4) | NVLink 5 (1.8 TB/s, NVL72) | 引入原生 FP4 與 72 卡單一 NVLink 機櫃大域。 |
| **NVIDIA B300 / GB300** | Blackwell Ultra | **~288 GB** HBM3e | 8.0 TB/s | 2,250 TFLOPS | 4.5–5.0 PFLOPS | **~14–15 PFLOPS** | NVLink 5 (1.8 TB/s) | 針對長鏈推理模型把 FP4 算力與 HBM 頂到極致。 |
| **NVIDIA Rubin (Vera Rubin)** | Rubin | **288 GB** HBM4 | **19.2 TB/s** | — | — | **35 PF 訓練（dense）/ 50 PF 推論（稀疏）** (NVFP4) | NVLink 6（3 TB/s） | 下一代機櫃級平台，針對超大 MoE 與 Agentic 推論。 |
| **AMD MI300X** | CDNA 3 | **192 GB** HBM3 | **5.3 TB/s** | 1,307 TFLOPS | 2,615 TFLOPS | — | Infinity Fabric (xGMI) | 同代容量王者：單卡直接吃下 70B BF16 或多個小模型。 |
| **AMD MI325X** | CDNA 3 | **256 GB** HBM3e | **6.0 TB/s** | 1,307 TFLOPS | 2,615 TFLOPS | — | Infinity Fabric (xGMI) | MI300X 的 HBM3e 擴容版，對標 H200 強化大顯存推論。 |
| **AMD MI355X** | CDNA 4 | **288 GB** HBM3e | **8.0 TB/s** | 2,516 TFLOPS | **5,033 TFLOPS** | **10.1 PFLOPS** (MXFP4) | Infinity Fabric (xGMI) | 正式補齊原生 OCP **MXFP4 / MXFP6**，8 TB/s 頻寬對標 Blackwell Ultra。 |
| **AMD MI455X / Helios** | CDNA 5 | **432 GB** HBM4 | HBM4 級 | — | — | **最高 ~40 PF** (家族級) | **UALink**（AMD 規格頁寫 UALink over Ethernet；Helios 72-GPU 機櫃） | 下一代對標 Rubin：開放標準 UALink 72 卡超大 Scale-Up 域。 |

> **搭配 CPU 一併記（JD 明寫 EPYC）**：AMD 伺服器平台以 **AMD EPYC** 搭配 Instinct GPU（例如單機 8× MI300X/MI355X 配雙路 EPYC），PCIe Lane 數充足、可直連多張 400G/800G RDMA NIC；NVIDIA 機櫃版則推自家 ARM CPU（Grace / Vera）透過 NVLink-C2C 與 GPU 緊耦合。

### 1.2 讓效能數字「馬上有感覺」的 4 個心算公式（Back-of-the-Envelope）

在面試白板或客戶會議上，**會當場心算這 4 題，專業度立刻拉滿**：

#### 公式 1：模型裝不裝得下？（推論 vs 訓練）
- **推論權重大小** $\approx \text{參數量 } P \times \text{每參數 Bytes}$（BF16 = `2 B`、FP8 = `1 B`、FP4 = `0.5 B`；另留 20–40% 空間給 KV Cache 與系統開銷）。
  - **70B 模型**：BF16 = `140 GB`（H100 80 GB 要 **2 張**；MI300X 192 GB **1 張搞定**）；FP8 = `70 GB`；MXFP4/NVFP4 = `~35–40 GB`。
  - **DeepSeek 671B MoE**：FP8 = `~671 GB`（H100 80 GB 8 張只有 640 GB **放不下**，得跨 2 台機！而 8× MI300X 有 **1,536 GB**、8× MI355X 有 **2,304 GB**，**單台 8 卡機輕鬆裝進還留超多 KV Cache！**）。
- **訓練靜態記憶體（BF16 + AdamW）** $\approx 16 \times P\text{ bytes}$（不含 Activation）：
  - **70B 訓練**：光權重＋梯度＋FP32 Master＋Adam 就吃 **`1,120 GB`（1.12 TB）**，加上 Activation 至少要一整台 8× 192GB+ 節點或跨多節點分片。

#### 公式 2：Decode 1 秒最多吐幾個字？（Memory Bandwidth 上限）
在 Batch = 1 時，每生成 1 個 token 要把整份權重從 HBM 搬一次進計算單元：
$$\text{理想最高 Decode 速度 (tok/s)} \approx \frac{\text{HBM 頻寬 (GB/s)}}{\text{模型權重 (GB)} + \text{單步讀取的 KV Cache (GB)}}$$
- **有感範例**：
  - `Llama 70B (BF16 = 140 GB)` 跑在 **MI300X (`5,300 GB/s`)**：理論極限 $\approx 5300 / 140 \approx \mathbf{38\text{ tok/s}}$（這是上限；實際還要扣掉 KV Cache 讀取與 kernel 效率，會明顯更低，數字以實測為準）。
  - 同一顆模型壓成 **MXFP4 (`~38 GB` 含 scale)** 跑在 **MI355X (`8,000 GB/s`)**：理論極限暴衝到 $8000 / 38 \approx \mathbf{210\text{ tok/s}}$！
  - **直覺 takeaway**：單人互動嫌吐字慢 → **壓小權重（量化）**或**買更高 HBM 頻寬（TB/s）**，單純堆 TFLOPS 救不了 Batch=1 Decode！

#### 公式 3：什麼時候從「卡頻寬」轉成「卡算力」？（Roofline 嶺點 / Ridge Point）
$$\text{硬體嶺點（Arithmetic Intensity 門檻）} = \frac{\text{峰值算力 (TFLOPS)}}{\text{HBM 頻寬 (TB/s)}}\quad (\text{單位：FLOPs / Byte})$$
- **有感範例（以 MI355X 或 B200 FP8 為例）**：
  - 峰值 FP8 算力約 `~4,500–5,000 TFLOPS`，HBM 頻寬 `8.0 TB/s` → 嶺點 $\approx \mathbf{560\text{–}625\text{ FLOPs/Byte}}$！
  - FP8 每個權重佔 `1 Byte`，一個矩陣乘加（FMA）算 `2 FLOPs`：
    - **Batch = 1 Decode**：讀 `1 Byte` 權重只做 `2 FLOPs` → 算術強度 = **`2`**（遠小於 `600`，**GPU 算力閒置超過 99%！**）
    - **Batch = 256 Decode**（或 Prefill 一次吃 512 prompt tokens）：同 1 個權重只讀一次，卻乘以 256 個 token → 算術強度 $\approx \mathbf{512}$，開始逼近嶺點，把 Tensor/Matrix Core 真正點燃！
  - **直覺 takeaway**：這就是為什麼推論系統拼命做 **Continuous Batching** 和 **Speculative Decoding**——**把「讀一次權重」攤提給更多 token！**

#### 公式 4：跨卡通訊有多慢？（把頻寬化成時間感）
以傳送 **1 GB** 的張量為例（理想單向傳輸時間，未含協定與延遲開銷）：

| 傳輸路徑 | 典型頻寬量級（單向近似） | 傳 1 GB 理想時間 | 適合放什麼平行策略？ |
| --- | --- | --- | --- |
| **卡內 HBM** | 5,000 – 8,000 GB/s | **~0.13 – 0.2 ms** | 單卡矩陣計算與 KV 讀取 |
| **節點內 NVLink + NVSwitch**（H100 / B200） | 每卡 450 / 900 GB/s 單向（雙向 0.9 / 1.8 TB/s）；經 NVSwitch，**任兩張卡之間都拿得到全頻寬** | **~1 – 2 ms** | **Tensor Parallelism (TP)**、單機內 EP |
| **節點內 xGMI / Infinity Fabric**（MI300X / MI355X 8 卡） | **全互連 mesh**：每對 GPU 只有 1 條直連，MI300X 每條約 64 GB/s 單向（AMD 規格 128 GB/s 雙向；7 條合計 896 GB/s 雙向），MI355X 每條 144 GB/s（AMD 規格頁未標方向，比照 MI300X 視為雙向；2026-12-05 查看） | MI300X 單一對卡點對點 **~16 ms**（MI355X 約 14 ms）；集合通訊同時用滿 7 條時約 **~2 ms** | TP（靠 RCCL 同時用滿所有連結）、單機內 EP |
| **跨節點 400G/800G RDMA (IB / RoCEv2)** | 50 – 100 GB/s（單埠） | **~10 – 20 ms** | **Pipeline Parallelism (PP)**、**DP/FSDP**、PD 分離 KV 傳輸 |
| **一般 PCIe Gen5 x16** | ~64 GB/s（實測常 ~50 GB/s） | **~20 ms** | Host ↔ GPU 資料搬運（絕不該讓 TP 誤退回走 PCIe！） |

> **一眼秒懂**：卡內 HBM 比跨節點網路快 **50–100 倍**，節點內 NVLink（或用滿所有連結的 xGMI 集合通訊）比單埠跨節點網路快 **~10 倍**，這就是大規模分散式架構的物理鐵律。**AMD 面試必考細節**：xGMI 是 mesh，不是交換器，點對點只能用到一條連結；所以 TP／EP 的效能取決於 RCCL 能不能同時用滿 7 條連結。

---

## 2. 全層級 AI 軟體堆疊對照：NVIDIA CUDA vs AMD ROCm 7

從 Python 呼叫一個 Transformer block，到 GPU 晶片上的矩陣單元算出結果，兩家都走相同的分層思維，但**整合策略不同**：
- **NVIDIA**：從硬體（Blackwell / Rubin）、專有格式（NVFP4）、訓練（NeMo + Megatron-Core）、推論（TensorRT-LLM）到叢集調度（Dynamo）高度垂直整合。
- **AMD（ROCm 7 時代）**：底層開放驅動（上游 Linux `amdgpu`）與開放標準（OCP MXFP4、HIP、UALink / Ultra Ethernet），搭配官方深度強化層（**AITER**、**Composable Kernel**、**Quark**、**Primus**），並與開源主流引擎（**PyTorch / vLLM / SGLang / Mooncake**）深度融合。

```mermaid
flowchart TB
  subgraph Top["共用上層（High-Level Entry）"]
    App["PyTorch / JAX / TensorFlow / Hugging Face / Triton"]
  end

  subgraph NV["NVIDIA CUDA 生態系"]
    NV_Train["訓練套件：NeMo + Megatron-Core + NeMo-RL"]
    NV_Inf["推論與調度：Model Optimizer → TensorRT-LLM → NVIDIA Dynamo (+ NIXL)"]
    NV_Ops["Kernel 與融合算子：CUTLASS · Transformer Engine · FlashAttention"]
    NV_Lib["數學與通訊庫：cuBLASLt · cuDNN · NCCL · NVSHMEM"]
    NV_RT["Runtime 與驅動：CUDA Runtime · libcuda · nvidia.ko"]
    NV_HW["硬體：Tensor Cores · HBM3e/HBM4 · NVLink / NVSwitch · InfiniBand / Spectrum-X"]
  end

  subgraph AMD["AMD ROCm 7 生態系"]
    AMD_Train["訓練套件：ROCm Primus (Primus-LM · Primus-Turbo · Primus-SaFE)"]
    AMD_Inf["推論與調度：AMD Quark → vLLM / SGLang (+ AITER) → NIXL / Mooncake / MoRI"]
    AMD_Ops["Kernel 與融合算子：Composable Kernel (CK) · AITER · ROCm Transformer Engine"]
    AMD_Lib["數學與通訊庫：hipBLASLt · MIOpen · RCCL · rocSHMEM"]
    AMD_RT["Runtime 與驅動：HIP Runtime · ROCr · amdgpu (Linux Upstream)"]
    AMD_HW["硬體：Matrix Cores · HBM3e/HBM4 · Infinity Fabric (xGMI) / UALink · RoCEv2 / UEC / IB"]
  end

  App --> NV_Train & NV_Inf
  App --> AMD_Train & AMD_Inf
  NV_Train & NV_Inf --> NV_Ops --> NV_Lib --> NV_RT --> NV_HW
  AMD_Train & AMD_Inf --> AMD_Ops --> AMD_Lib --> AMD_RT --> AMD_HW
```

### 2.1 全層級 1:1 元件對照表

| 層級 | 職責 | NVIDIA 對應 | AMD ROCm 對應 | 客戶 POC / 面試關鍵一句話 |
| --- | --- | --- | --- | --- |
| **Linux Kernel 驅動** | 裝置管理、記憶體映射、Command Queue | `nvidia.ko`（含 open-gpu-kernel-modules） | **`amdgpu`**（直接進 Linux 上游主線核心） | 驅動負責設 queue 與映射，不負責跑矩陣乘法。 |
| **Runtime 與低階 API** | 非同步 Stream 排程、GPU 執行環境 | **CUDA Runtime (`libcudart`) + `libcuda`** | **HIP Runtime + ROCr (HSA Runtime)** | Kernel launch 對 Host 是非同步的，回傳不等於算完。 |
| **編譯器與跨平台語言** | 將 kernel 編譯為機器碼 | `nvcc` → PTX → SASS；**Triton** / `torch.compile` / XLA | `hipcc` (LLVM-AMDGPU) → CDNA ISA；**Triton** / `torch.compile` / XLA | 用 PyTorch + Triton 可大幅降低跨平台移植成本。 |
| **輕量 GEMM 數學庫** | 混合精度矩陣乘法（含融合 Epilogue） | **cuBLASLt** | **hipBLASLt** | LLM Prefill/Decode 最吃重的核心算子底層。 |
| **深度學習原語庫** | Conv、Norm、Softmax、Attention | **cuDNN**（含 cuDNN Graph） | **MIOpen** | 常見神經網路層的硬體調優實作。 |
| **Kernel 範本生成庫** | C++ Template 客製化高效能融合算子 | **CUTLASS**（含 CuTe） | **Composable Kernel (CK)** | 寫客製化 GEMM / FlashAttention / 量化算子的底層武器。 |
| **GenAI 融合算子引擎** | 針對 LLM / MoE 的預融合高速模組 | **Transformer Engine** + TensorRT-LLM Kernels | **AITER**（AI Tensor Engine for ROCm）+ ROCm TE | 融合 RMSNorm、RoPE、Attention、MoE，省下 HBM 來回讀寫。 |
| **集合通訊庫** | All-Reduce、All-Gather、Reduce-Scatter、All-to-All | **NCCL** | **RCCL** | API 高度相容；底層依拓樸挑 Ring / Tree 演算法。 |
| **細粒度遠端記憶體（PGAS）** | GPU 直接發起跨卡讀寫，繞過 CPU | **NVSHMEM**（支援 DeepEP） | **rocSHMEM** | MoE 稀疏專家路由（All-to-All）降低延遲的核心。 |
| **大規模訓練框架** | 5D 平行、容錯、預訓練到 RL 對齊 | **NeMo Framework** + **Megatron-Core** + **NeMo-RL** | **ROCm Primus**（`Primus-LM` / `Primus-Turbo` / `Primus-SaFE`） | 把分散式平行、低精度算子、叢集容錯包成可重現配方。 |
| **模型量化工具** | PTQ / QAT 壓縮到 FP8 / FP4 | **TensorRT Model Optimizer (ModelOpt)** | **AMD Quark** | 壓縮權重並校準 scaling factor；Quark 也支援載入時動態重定量化。 |
| **推論引擎** | 單節點／單實例極致 tok/s 與低延遲 | **TensorRT-LLM**（也支援 vLLM / SGLang） | **vLLM / SGLang**（深度整合 **AITER + CK + QuickReduce**） | Continuous Batching、Paged/Radix KV、CUDA/HIP Graph。 |
| **叢集推論調度與 KV 傳輸** | PD 分離、KV 感知路由、多層快取 | **NVIDIA Dynamo** + **NIXL** | **NIXL / Mooncake / MoRI**（MoRI 是 AMD 的 RDMA 通訊／傳輸庫）+ SGLang HiCache / vLLM Connector | 把 Prefill 與 Decode 拆池並跨節點高速搬運 KV Cache。 |
| **效能剖析器（Profiler）** | 系統時間軸與 Kernel 硬體計數器 | **Nsight Systems (`nsys`)** + **Nsight Compute (`ncu`)** | **ROCm Systems Profiler (`rocprof-sys`)** + **`rocprofv3`** + **`rocprof-compute` (Omniperf)** | 查 Occupancy、HBM 頻寬、L2/LDS 命中率與 Roofline。 |
| **叢集與 MLOps 中介層** | 容器排程、GPU 暴露、健康監控 | NVIDIA GPU Operator + DCGM + Slurm | AMD GPU Operator / `k8s-device-plugin` + `amd-smi` + Slurm | 企業 K8s / OpenShift / HPC 叢集上線必備。 |

---

## 3. 底層微架構、編譯器與 CUDA → ROCm 遷移實戰

### 3.1 硬體執行模型差異（寫 Kernel 或讀 Profiler 必知）

| 概念 | NVIDIA（Hopper / Blackwell / Rubin） | AMD Instinct（CDNA 3 / CDNA 4） | 實戰影響 |
| --- | --- | --- | --- |
| **核心計算單元** | **SM**（Streaming Multiprocessor） | **CU**（Compute Unit） | 排程與佔用率（Occupancy）分析的基本單位。 |
| **SIMT 最小鎖步群組** | **Warp = 32 threads** | **Wavefront = 64 threads**（CDNA） | **頭號遷移地雷！** 硬寫 `32` 或 `0xffffffff` 的 warp shuffle / ballot bitmask 會在 AMD 上算錯，須用 `warpSize` 與 `uint64_t` mask。 |
| **矩陣加速引擎** | **Tensor Core** | **Matrix Core (MFMA)** | 決定 BF16 / FP8 / FP4 的峰值 TFLOPS。 |
| **片上共享高速記憶體** | **Shared Memory**（與 L1 共用可配置） | **LDS**（Local Data Share） | FlashAttention / GEMM Tiling 都靠它把資料留晶片上，減少 HBM 流量；Bank conflict 與容量上限不同需重新 tune tile size。 |
| **暫存器檔案（Registers）** | 每 SM 專屬 Register File | **VGPR（向量）+ SGPR（純量）+ AGPR（矩陣累積）** | CDNA 額外區分 SGPR（純量暫存器：同一個 wavefront 的 64 個 lane 共用同一份值，每個 wavefront 各有一份）與 AGPR（MFMA 累積），Register 壓力過高會掉 Occupancy 或發生 Register Spill。 |

### 3.2 編譯器與框架執行路徑

1. **PyTorch Eager → `torch.compile` (TorchInductor) → Triton**：
   - 上層算子透過 `TorchInductor` 自動融合 elementwise / reduction 並生成 **Triton** kernel，再由 Triton 後端分別降譯為 **PTX (NVIDIA)** 或 **LLVM AMDGPU ISA (AMD)**。
   - 極致 GEMM / MLA / MoE 算子仍需呼叫 `cuBLASLt`/`CUTLASS` 或 `hipBLASLt`/`CK`/`AITER`。
2. **JAX / TensorFlow → OpenXLA**：
   - 透過 **XLA** 做整圖編譯與算子融合；AMD 在 **Primus-LM** 與官方 ROCm 堆疊中亦支援 MaxText（JAX）與 TorchTitan（PyTorch）。

### 3.3 客戶 POC：CUDA → ROCm 遷移三條路徑與 5 大地雷

1. **Path 1 — 零改碼框架層遷移（最優先；標準 PyTorch／vLLM／SGLang 模型多半走這條）**：切換官方 ROCm 容器（`rocm/pytorch`、`rocm/vllm`、`rocm/sglang`），模型權重與 Python 腳本幾乎不動。
2. **Path 2 — Triton / PyTorch Custom Op 層遷移**：檢查 tile size、`num_warps`（因 Wavefront=64，同執行緒數對應的 wavefront 數是 NVIDIA 的一半）與 LDS 上限。
3. **Path 3 — 原始碼級遷移（`HIPIFY`）**：用 `hipify-perl` / `hipify-clang` 將 `.cu` 轉為 `.hip`（`cudaMalloc` → `hipMalloc`）。
   - **必查 5 大地雷**：① **Warp Size 寫死 32**；② **Inline PTX 組合語言**（改寫為 CK / hipBLASLt / MFMA）；③ **專有 NVFP4 檢查點**（MI355X 啟用 SGLang + Quark online MXFP4 requantization）；④ **NCCL / NUMA / RoCEv2 設定殘留**；⑤ **HIP Graph 捕獲被動態 shape 或 host sync 中斷**。

---

## 4. Large-Scale HPC 與平行運算基礎

> 對應 JD 的 **HPC Centre of Excellence（HPC CoE）**：在大規模叢集（幾百到數萬張 GPU）上，**算得快只是入場券，怎麼把幾千張卡協調成一台「超級電腦」才是真正門檻**。

### 4.1 Scale-Up vs Scale-Out 兩層拓樸

```mermaid
flowchart TB
  subgraph Rack["Scale-Up 域（單節點 8 卡 / 機櫃級 72 卡）"]
    G0["GPU 0"] <-->|"NVLink / xGMI / UALink<br/>高頻寬 · 超低延遲"| G1["GPU 1"]
    G1 <--> G2["GPU 2 ... GPU 7 / 71"]
  end
  subgraph Cluster["Scale-Out 域（跨節點 / 跨機櫃：數百～數萬卡）"]
    N0["Node / Rack A"] <-->|"InfiniBand / RoCEv2 / Ultra Ethernet<br/>GPU-Direct RDMA (多張 400G/800G NIC)"| N1["Node / Rack B"]
  end
  Rack -.-> Cluster
```

- **Scale-Up（垂直擴展）**：把更多 GPU 放進同一個超高速記憶體互連域（如單台 8× MI355X 用 Infinity Fabric、或機櫃級 72 卡的 NVIDIA NVL72 / AMD Helios UALink）。域內可以直接做 **TP（張量平行）** 與高頻細粒度同步。
- **Scale-Out（水平擴展）**：靠高速網路交換器（Fat-Tree / Rail-Optimized 拓樸）把數十到數千個節點串起來，跑 **DP/FSDP、PP、跨機 EP** 與分散式推論 KV 搬運。

### 4.2 HPC 必背 5 大集合通訊原語（Collective Primitives — NCCL / RCCL / MPI）

| 原語 | 白話做了什麼？ | LLM 訓練／推論哪裡用到？ |
| --- | --- | --- |
| **`All-Reduce`** | 每張卡各自有一份局部結果，全部加總（或取平均）後，**每張卡都拿到完全相同的最終總和**。 | DDP 梯度同步、**TP 每層輸出同步**。 |
| **`Reduce-Scatter`** | 先加總，但只把屬於各卡的那一份分片發回對應的 GPU（每卡最後只拿 $1/N$）。 | **ZeRO-2/3 / FSDP 梯度分片**、Sequence Parallelism。 |
| **`All-Gather`** | 每張卡貢獻自己那 $1/N$ 分片，最後每張卡拼出完整張量。 | **FSDP 前向取完整權重**、Sequence Parallelism。 |
| **`All-to-All`** | 每張卡分別把不同資料塊寄給不同的目標 GPU（個人化大洗牌）。 | **MoE Expert Parallelism (EP)** 的 Token 派發與回收、Ulysses CP。 |
| **`Broadcast` / `P2P Send-Recv`** | 一對多廣播初始權重，或點對點傳給下一站。 | **Pipeline Parallelism (PP)** 跨 Stage 傳遞 Activation、**PD 分離傳 KV**。 |

> **Ring vs Tree All-Reduce 怎麼選？**
> - **Ring（環狀）**：每張卡只傳給下一張，**頻寬利用率最接近理論上限**（傳輸量 $2\frac{N-1}{N} \cdot \text{Size}$），適合**大張量（>數 MB）**；缺點是延遲隨卡數 $N$ 線性增加。
> - **Tree（樹狀）**：延遲只隨 $\log N$ 成長，適合**小張量、超高卡數**的延遲敏感通訊。NCCL / RCCL 會依訊息大小與節點數自動切換演算法。

### 4.3 Strong Scaling vs Weak Scaling（對客戶做效能預測必備）

- **Strong Scaling（強擴展 — Amdahl's Law）**：**總工作量固定**（例如 Global Batch Size 不變），把 GPU 從 8 張加到 64 張，希望牆鐘時間變 $1/8$。
  - **現實瓶頸**：每張卡分到的計算變小，但通訊與同步開銷沒同比例縮小 → 擴展效率會隨卡數上升而下降（單卡 Batch 太小時甚至算力吃不滿）。
- **Weak Scaling（弱擴展 — Gustafson's Law）**：**每張卡工作量固定**，卡數變 8 倍時 Global Batch 也變 8 倍，看總吞吐（tokens/sec）能不能逼近 8 倍。
  - **現實瓶頸**：跨節點網路頻寬、集體通訊延遲與尾延遲（Straggler：只要 1,000 張卡裡有 1 張降頻或掉包，其他 999 張都要在 Barrier 等它！）。

### 4.4 網路與系統底層調校：RDMA、NUMA 與萬卡容錯

1. **GPU-Direct RDMA（InfiniBand vs RoCEv2 / Ultra Ethernet）**：
   - 讓網卡直接從 GPU HBM 讀寫資料送上網線，**完全繞過 Host CPU 與主記憶體拷貝**（AMD 透過 Linux `amdgpu` DMA-BUF 支援）。
   - **RoCEv2（RDMA over Converged Ethernet）實戰地雷**：乙太網預設會掉包，RDMA 對掉包極度敏感！部署 ROCm 跨節點叢集時，交換器與 NIC 必須正確配置 **PFC（Priority Flow Control）＋ ECN（Explicit Congestion Notification）＋ DCQCN**，否則跨機 `rccl-tests` 頻寬會直接崩盤。
2. **NUMA 與 PCIe Affinity（EPYC 系統關鍵！）**：
   - 雙路 EPYC 伺服器有多個 NUMA Node（每個 Socket 至少一個，NPS 設定可再細分）。如果 GPU 0 接在 Socket 0 的 PCIe Switch，卻讓 Socket 1 的 CPU Thread 去餵資料或透過 Socket 1 的 NIC 做 RDMA，流量就得跨 CPU 間互連，延遲飆升。上線必用 `numactl` / `amd-smi topology`（舊工具 `rocm-smi --showtopo` 已逐步淘汰）/ `nvidia-smi topo -m` 綁對親和性。
3. **萬卡叢集的容錯與 Checkpoint（HPC CoE 真實痛點）**：
   - 單卡健康度 99.9%，乘上 4,000 張卡，平均每隔幾小時就可能遇到 HBM ECC 錯誤、光模組抖動或節點當機。
   - 現代大規模訓練框架（如 AMD **Primus-SaFE**、NVIDIA Resiliency）都必須支援**非同步 Checkpoint（先寫入本機 CPU DRAM / NVMe 再背景刷物件儲存）**、**自動健康預檢**與**熱備節點快速接替**，才能保住 Goodput（有效訓練時間佔比）。

---

## 5. 大規模訓練最佳化（Training Optimization）：NeMo / Megatron vs Primus

### 5.1 NVIDIA 與 AMD 訓練堆疊深度拆解

| 層次 | NVIDIA 訓練堆疊 | AMD 訓練堆疊 | 核心功能 |
| --- | --- | --- | --- |
| **端到端套件** | **NVIDIA NeMo Framework** | **ROCm Primus** | 封裝資料前處理、預訓練、SFT、評估與對齊配方。 |
| **分散式引擎層** | **Megatron-Core**（Megatron-LM 核心庫） | **Primus-LM**（整合 Megatron-LM、TorchTitan、MaxText） | 實作 5D Parallelism、通訊重疊與高效排程。 |
| **低精度與加速算子層** | **Transformer Engine (TE)** + FlashAttention | **Primus-Turbo** + **AITER** + **ROCm Transformer Engine** | FP8 / FP4 動態縮放 GEMM、融合 Attention / Norm / MoE。 |
| **後訓練與對齊（RL）** | **NeMo-RL**（支援 GRPO、DPO、PPO 等） | **Primus-LM** + 社群／AMD RL 框架（如 `vime`、verl on ROCm） | 處理推理模型 Rollout 生成與策略更新閉環。 |
| **叢集容錯與調度** | Base Command / Run:ai / Slurm + Resiliency | **Primus-SaFE**（Topology-aware Scheduling + Fault Tolerance） | 萬卡長訓中偵測壞卡、快速從 Checkpoint 復原。 |

### 5.2 Model Parallelism vs Data Parallelism 深度拆解（矩陣怎麼切、顯存省多少？）

> 延伸閱讀：Hugging Face 的 [The Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook) 用互動圖和 4,100 多個實驗（最多 512 張 H100）完整走過 DP、ZeRO、TP、SP、CP、PP、EP，並給出「先塞進記憶體 → 湊 batch size → 提高吞吐量」的三步配置法；重點摘要見 [GPU 叢集學習地圖 §2.6](GPU-Cluster-CUDA-Learning-Map.md#26-the-ultra-scale-playbookhugging-face-nanotron-團隊)。

初學分散式最常把 **Data Parallel** 和 **Model Parallel** 搞混。一句話分清楚：
- **Data Parallel（DP / DDP / ZeRO / FSDP）**：**切資料（Batch）**。每張卡算不同的輸入樣本，再把梯度同步。
- **Model Parallel（TP / PP / EP）**：**切模型本身（權重矩陣、層數、專家）**。當單張 GPU 裝不下模型或想壓低單筆延遲時必用。

#### ① Data Parallel 演進：DDP vs ZeRO-1 / 2 / 3（FSDP）
以 $N$ 張 GPU、混合精度 AdamW（靜態狀態 $16\Phi = 2\Phi\text{ 權重} + 2\Phi\text{ 梯度} + 12\Phi\text{ FP32 Optimizer}$）為例：

| 策略 | 每張 GPU 存什麼？ | 單卡靜態顯存 | 額外通訊代價 |
| --- | --- | --- | --- |
| **DDP（傳統資料平行）** | 完整權重＋梯度＋Optimizer | $16\Phi$（無節省） | 1× `All-Reduce` 梯度 |
| **ZeRO-1** | Optimizer 切 $1/N$，其餘完整 | $4\Phi + 12\Phi/N$ | 與 DDP 幾乎相同 |
| **ZeRO-2** | Optimizer＋梯度都切 $1/N$ | $2\Phi + 14\Phi/N$ | `Reduce-Scatter` 梯度＋`All-Gather` 更新後權重 |
| **ZeRO-3 / PyTorch FSDP** | **權重、梯度、Optimizer 全切 $1/N$** | **$16\Phi / N$**（8 卡直接省 8 倍！） | 前向與反向各多 1 次權重 `All-Gather`（可與計算重疊藏住） |

#### ② Tensor Parallelism（TP，層內模型平行 — Megatron-LM 經典切法）
為什麼 Megatron-LM 兩層 MLP（$Y = \text{GeLU}(XA) \cdot B$）只需 **1 次 `All-Reduce`** 而非 2 次？

```mermaid
flowchart LR
  X["輸入 X (複製在 GPU 0 & 1)"] --> A0["GPU 0: Column-Parallel A0<br/>算 Y0 = GeLU(X·A0)"]
  X --> A1["GPU 1: Column-Parallel A1<br/>算 Y1 = GeLU(X·A1)"]
  A0 --> B0["GPU 0: Row-Parallel B0<br/>算 Z0 = Y0·B0"]
  A1 --> B1["GPU 1: Row-Parallel B1<br/>算 Z1 = Y1·B1"]
  B0 & B1 --> AR["1 次 All-Reduce (NVLink / xGMI)<br/>Z = Z0 + Z1"]
```

- **第一層（Column-Parallel）按「欄」切 $A = [A_0 \mid A_1]$**：因 GeLU 是逐元素運算，兩張卡各自獨立算完 $Y_0, Y_1$，**完全不用通訊**！
- **第二層（Row-Parallel）按「列」切 $B = \begin{bmatrix} B_0 \\ B_1 \end{bmatrix}$**：各自算完局部積 $Z_0, Z_1$ 後，做 **1 次 `All-Reduce`** 相加即得完整 $Z$！
- **Attention 層同理**：直接把 Multi-Head Attention 的 Heads 按 GPU 數均分（例如 64 Heads 分給 8 卡各 8 Heads），輸出投影層再做 1 次 `All-Reduce`。
- **限制**：每層（Attention＋MLP）共要 2 次高頻 `All-Reduce`，所以 **TP 必須鎖在單節點內的高速 NVLink / xGMI 域**。

#### ③ Pipeline Parallelism（PP，層間模型平行）與 1F1B 氣泡
- 把 80 層模型切成 4 個 Stage（GPU 0 管 L1–20、GPU 1 管 L21–40…），**只在 Stage 交界用 P2P `Send/Recv` 傳送 Activation**，通訊量極低，最適合跨節點。
- **痛點（Pipeline Bubble）**：單一 Batch 時，Stage 0 算完才輪到 Stage 1，其他 GPU 全在等。
- **解法**：將一個 Batch 切成 $M$ 個 Micro-batches（如 $M \ge 4 \times \text{Stages}$），氣泡比例約為 $(P-1)/M$（$P$ 為 Stage 數），所以 $M$ 越大氣泡越小。**1F1B（One Forward One Backward）** 的氣泡和 GPipe 一樣是 $(P-1)/M$，它省的是 Activation 記憶體（同時在飛的 micro-batch 變少）；要再壓低氣泡得用 **Interleaved 1F1B**（每張卡放 $v$ 段虛擬 Stage，氣泡約降為 $1/v$）或 **Zero-Bubble** 排程。

#### ④ 5D Parallelism 總覽矩陣

| 平行維度 | 切什麼？ | 主要通訊原語 | 建議放置範圍 | 核心取捨 |
| --- | --- | --- | --- | --- |
| **DP / ZeRO / FSDP**（資料平行） | 切 Batch；ZeRO-1/2/3 與 FSDP 再將 Optimizer、Grad、Weights 分片 | `All-Reduce` 或 `Reduce-Scatter` + `All-Gather` | 跨節點最外層 | 擴展性最好；FSDP3 省顯存但多一次權重 All-Gather，需與計算重疊。 |
| **TP + SP**（張量＋序列平行） | 切單層矩陣（MLP/Attention 頭）；SP 切 LayerNorm/Dropout 的序列維度 | 每層前後高頻 `All-Reduce`（SP 改 `All-Gather` + `Reduce-Scatter`） | **嚴格限制在單節點／Scale-Up 域內**（NVLink / xGMI） | 降低單卡權重與 Activation，但跨節點跑 TP 會被網路延遲拖垮。 |
| **PP**（流水線平行） | 按層數切成多個 Stage | 僅在 Stage 邊界傳遞 Activation（P2P `Send/Recv`） | 跨節點 | 通訊量極小，但有 **Pipeline Bubble（氣泡閒置）**；透過 **1F1B / Interleaved / Zero-Bubble** 壓低氣泡。 |
| **CP**（上下文平行） | 沿長序列切分（如 128K–1M Context） | Ring Attention（P2P 輪轉 KV）或 DeepSpeed Ulysses（`All-to-All`） | 節點內或高頻寬跨節點 | 解決超長序列 Activation 爆炸，讓 Attention KV 可與計算重疊。 |
| **EP**（專家平行，MoE 專用） | 將不同 Experts 分散在不同 GPU | 稀疏 Token 路由 **`All-to-All`**（**DeepEP / NVSHMEM** vs **RCCL / rocSHMEM**） | 節點內或高速 RDMA 域 | 決定 MoE（如 DeepSeek）吞吐上限；最怕 **Load Imbalance（熱點專家塞車）** 與通訊延遲。 |

### 5.3 訓練效能核心調優與 MFU 公式

1. **低精度訓練（BF16 → FP8 → NVFP4 / MXFP4）**：用 **Transformer Engine** 或 **Primus-Turbo** 跑低精度 GEMM＋動態 Scaling，保留 **FP32 Master Weights** 確保收斂。
2. **Selective Activation Checkpointing**：只重算省算力但佔顯存的層（如 Attention/Norm），保留昂貴的 GEMM 輸出。
3. **Compute–Communication Overlap**：把 TP / FSDP / EP 通訊切塊與矩陣乘法重疊在不同 Stream 上執行。
4. **MFU（Model FLOPs Utilization）**：
   $$\text{MFU} = \frac{\text{實測每秒有效模型 FLOPs（不含重算）}}{\text{GPU 該精度下理論峰值 FLOPs}}$$
   - Dense Transformer 每 token 訓練約需 $6N$ FLOPs（$N$ 為啟用參數量；長序列再加 Attention 項 $12 L H S$）。公開參考值：Meta 訓練 Llama 3 405B（最多 16K 張 H100）報告的 BF16 MFU 約 **38–43%**（[The Llama 3 Herd of Models](https://arxiv.org/abs/2407.21783)）。MFU 依模型、序列長度、精度與叢集規模差很多；明顯低於同級公開數字時，先查通訊、氣泡或資料 IO。

---

## 6. 推論最佳化（Inference Optimization）：TensorRT-LLM / Dynamo vs Quark / AITER / vLLM / SGLang

```mermaid
flowchart LR
  M["原始權重 (BF16/FP8)"] --> Q["1. 量化壓縮<br/>NV: ModelOpt (NVFP4/FP8)<br/>AMD: Quark (MXFP4/FP8)"]
  Q --> E["2. 融合引擎與圖捕獲<br/>NV: TensorRT-LLM (CUDA Graph)<br/>AMD: vLLM/SGLang + AITER + CK (HIP Graph)"]
  E --> B["3. 動態排程與 KV 複用<br/>In-Flight Batching<br/>Paged / Radix Attention"]
  B --> PD["4. 分離式 PD 服務<br/>Prefill 池 ──(NIXL / Mooncake)──▶ Decode 池"]
  PD --> R["5. 叢集路由與投機解碼<br/>NV: Dynamo + EAGLE-3<br/>AMD: SGLang Router / HiCache + MTP"]
```

### 6.1 核心深水對照：NVFP4 vs MXFP4（2026 推論必考題！）

兩者元素皆為 4-bit 浮點 `E2M1`（$\pm\{0, 0.5, 1, 1.5, 2, 3, 4, 6\}$），關鍵差別在 **微縮放（Microscaling）顆粒度與 Scale 格式**：

| 規格項目 | **NVFP4**（NVIDIA 專有設計） | **MXFP4**（OCP Open Compute 開放標準） |
| --- | --- | --- |
| **每組縮放大小（Block Size）** | **16 個元素**共享 1 個 Scale | **32 個元素**共享 1 個 Scale |
| **區塊縮放格式（Block Scale）** | **FP8 (`E4M3`)**（具 3-bit 尾數，支援非 2 的冪次微調） | **`E8M0`**（僅指數無尾數，**嚴格鎖定為 $2^n$**） |
| **全域張量縮放（Tensor Scale）** | **有（FP32）**，整張張量共 1 個 | **無**（完全由區塊 Scale 處理） |
| **等效每位元大小** | **~4.5 bits / element** | **4.25 bits / element**（每 32 元素多 8 bits） |
| **離群值（Outlier）抗性** | 較佳：Block 減半＋可微調的 `E4M3` Scale，MSE 誤差更低 | 較容易受離群值影響，實務常搭配 Rotation / SmoothQuant / AutoRound 校準 |
| **原生硬體支援** | **NVIDIA Blackwell / Rubin**（同時原生支援 NVFP4 與 MXFP4） | **AMD Instinct MI355X (CDNA 4)** 與 **NVIDIA Blackwell / Rubin** |
| **跨平台相容解法** | NVIDIA 生態檢查點（ModelOpt）預設多輸出 NVFP4 | AMD ROCm 透過 **SGLang + AMD Quark** 在模型載入時執行 **Online Requantization（NVFP4 → MXFP4）**，免離線重轉即可吃滿 MI355X 原生 FP4 算力 |

### 6.2 五大推論加速技術拆解

1. **算子融合與 CUDA / HIP Graph**：`TensorRT-LLM` 或 `vLLM / SGLang + AITER + CK` 融合 RMSNorm、RoPE、QKV、FlashAttention/MLA、MoE GEMM，並用 Graph 錄製 Decode 迴圈，消滅 Python Launch Overhead。
2. **In-Flight / Continuous Batching**：以單步 Token Iteration 為排程粒度，某請求吐出 EOS 下一步立刻插入新請求。
3. **PagedAttention vs RadixAttention**：PagedAttention 消除連續 KV 顯存碎片；**RadixAttention（SGLang）** 以基數樹快取共用前綴（Agent 系統提示、多輪歷史、RAG 文件），命中直接跳過重複 Prefill。
4. **Disaggregated Prefill–Decode (PD) 分離架構**：將計算密集的 **Prefill Pool** 與頻寬密集的 **Decode Pool** 拆開，避免長輸入卡死線上流式用戶（Head-of-Line Blocking）；Prefill 算完 KV 後經 **NIXL / Mooncake / MoRI**（NVLink / RoCEv2 RDMA）高速寫入 Decode 節點。
5. **KV-Aware Routing、多層級 KV 下放與 Speculative Decoding**：**NVIDIA Dynamo** 或 **SGLang Router** 把續問導到已有熱 KV 的節點，冷 KV 下放到 CPU DRAM / NVMe SSD；**EAGLE-3 / Multi-Token Prediction** 先猜多顆 Draft token，讓主模型讀一次權重驗證多個 token，直接突破 Decode 頻寬牆。

---

## 7. 效能剖析、Roofline、MLPerf 與 MLOps 叢集實戰

### 7.1 Profiler 工具鏈 1:1 對照

| 分析層次 | 要抓的問題 | NVIDIA 工具 | AMD ROCm 工具 |
| --- | --- | --- | --- |
| **系統級時間軸（Trace）** | CPU launch 氣泡、DataLoader 卡頓、NCCL/RCCL 同步等待、H2D 搬移 | **Nsight Systems (`nsys`)** + PyTorch Profiler | **ROCm Systems Profiler (`rocprof-sys`)** + **`rocprofv3`** + PyTorch Profiler |
| **單一 Kernel 硬體深度剖析** | Roofline（算力 vs HBM 頻寬）、L1/L2/Shared(LDS) 命中率、Occupancy、Register Spill、Bank Conflict | **Nsight Compute (`ncu`)** | **`rocprof-compute`（原 Omniperf）** |
| **即時硬體健康與功耗監控** | GPU 利用率、顯存、溫度、功耗、PCIe/Link 錯誤、ECC | `nvidia-smi` + **DCGM** | **`amd-smi`** + AMD Device Metrics Exporter |

### 7.2 Roofline 瓶頸診斷 SOP（FAE 客戶現場 4 步法）

1. **查時間軸（`rocprof-sys` / `nsys`）**：Kernel 間有空縫 → **CPU / Launch Overhead**（開 HIP/CUDA Graph、拿掉 `.item()` 同步）；大段卡在 RCCL/NCCL → **通訊瓶頸**（查 PCIe vs xGMI、RoCEv2 PFC/ECN、算傳重疊）。
2. **查 Roofline 斜坡區（Memory-Bandwidth-Bound）**：HBM 頻寬打滿但算力低 → **算子融合（AITER / CK / TE）**、**降精度（FP8 / MXFP4）**、**拉大 Batch / 投機解碼**。
3. **查 Roofline 平頂區（Compute-Bound）**：Matrix/Tensor Core 打滿 → 確認已啟用更低精度與最佳數學庫（`hipBLASLt` / `cuBLASLt`）。
4. **兩邊都沒打滿（Latency / Occupancy-Bound）**：查 **VGPR/AGPR Register Spill**、**LDS Bank Conflict**、矩陣維度未對齊（未對齊 64/128/256）。

### 7.3 MLPerf Benchmarking 與 MLOps（K8s / OpenShift / Slurm / KVM）

- **MLPerf Training**：看 **Time-to-Train**（Closed Division 鎖架構超參比純系統實力；Open Division 允許演算法創新）。
- **MLPerf Inference**：**Offline**（純最大 Throughput）vs **Server**（Poisson 動態到達＋嚴格 p99 TTFT / TPOT SLA → 看真實 **Goodput**）。
- **K8s / OpenShift**：用 **AMD GPU Operator**（`k8s-device-plugin` + NFD + KMM + Metric Exporter）或 **NVIDIA GPU Operator** 自動管理驅動、GPU 與 RDMA（Multus / SR-IOV）。
- **Slurm / KVM / OpenStack**：Slurm 綁對 EPYC NUMA + GPU GRES；多租戶 VM 隔離採 VFIO Passthrough 或硬體切分（NVIDIA **MIG** vs AMD **SPX/CPX/DPX 分區＋SR-IOV**）。

---

## 8. 競爭定位、TCO 建模與 AMD FAE-AI 面試 10 題

### 8.1 競爭定位與 TCO 建模公式（跟客戶與 Bid Desk 對話）

1. **HBM 容量紅利 → 少卡、少跨節點、省通訊與電力**：例如 671B FP8 模型在 8× MI300X (1.5 TB) 或 8× MI355X (2.3 TB) 單機即可裝下，省掉跨節點網路開銷與額外伺服器。
2. **TCO 核心公式**：
   $$\text{Cost per 1M Output Tokens} = \frac{\text{硬體 CapEx 攤提（3–5 年）} + \text{機櫃電力與冷卻 OpEx}}{\text{SLA 達標下的 Goodput (tok/s)} \times \text{平均利用率} \times \text{時間（秒）}} \times 10^6$$
   - 永遠把比較從「帳面 Peak TFLOPS」拉回：**SLA 下的 Goodput**、**Tokens / Dollar**、**Tokens / Watt（tok/s/kW）**。
3. **開放生態優勢**：ROCm / HIP / OCP MXFP4 / PyTorch / vLLM / SGLang / RoCEv2-UEC / UALink 降低單一供應商鎖定風險。
4. **金融／企業垂直切入點**：地端部署與資料主權、量化後業務精度回歸驗證（黃金測資＋LLM-as-a-judge）、RAG 與多輪 Agent 長前綴（RadixAttention）成本優化。

### 8.2 AMD FAE-AI 高頻面試 10 題與作答骨架

1. **Q1：客戶現有 PyTorch + vLLM 服務跑在 H100，想做 MI300X/MI355X POC，第一週怎麼規劃？**
   - 釐清負載（模型、Context 分佈、TTFT/TPOT SLA、自訂 op）→ 官方 ROCm 容器（`rocm/vllm` 或 `rocm/sglang` + AITER）跑通 Baseline 與精度回歸 → 處理 NVFP4（Quark online MXFP4）或自訂 op → `rocprof-sys` / `rocprof-compute` 調優（善用 HBM 降 TP、HIP Graph）→ 交付含 Goodput、Perf/Watt、TCO 的對比報告。
2. **Q2：手寫 CUDA Kernel 用 HIPIFY 搬到 AMD，編譯過卻算錯或效能腰斬，最可能哪三個雷？**
   - ① **Warp 32 vs Wavefront 64**（shuffle / ballot mask）；② **LDS / VGPR / AGPR 配置與 Register Spill** 掉 Occupancy；③ **形狀未對齊 MFMA** 或誤走 fallback 而沒吃到 `hipBLASLt` / `CK` / `AITER`。
3. **Q3：解釋 NVFP4 與 MXFP4 的差異，為何對 MI355X 部署關鍵？**
   - 16-elem `E4M3` + FP32 tensor scale（~4.5 b/elem）vs OCP 32-elem `E8M0` 2 的冪次（4.25 b/elem）。MI355X 原生跑 MXFP4；載入 NVIDIA NVFP4 checkpoint 時靠 SGLang + Quark online requantization 並驗證業務準確度。
4. **Q4：長 Context (64K) 下 Decode 很卡（TPOT 飄高），怎麼拆解？**
   - 區分「Prefill 搶資源（Head-of-Line Blocking）」vs「KV Cache 太大打爆頻寬」→ 前者開 Chunked Prefill 或 **Disaggregated PD（NIXL / Mooncake）**；後者開 FP8 KV、**RadixAttention 前綴複用**、多層級 KV 下放（DRAM/SSD）。
5. **Q5：訓練 70B Dense 或 600B+ MoE 時，TP / PP / DP-FSDP / CP / EP 怎麼配網路拓樸？**
   - TP 放單機內（xGMI / NVLink）→ PP 跨節點（加大 micro-batch 數、Interleaved 1F1B 壓氣泡）→ DP/FSDP 放最外層做算傳重疊 → 長序列加 CP → MoE 加 EP（RCCL + rocSHMEM / DeepEP + NVSHMEM）並監控 Load Imbalance。
6. **Q6：怎麼向金融客戶證明 BF16 → FP8 / MXFP4 沒傷害準確度？**
   - 分層驗證：公共基準＋客戶領域黃金測資（RAG 引用忠實度、Tool-call JSON 合法率）＋LLM-as-a-judge / 人工盲測；敏感層用 Quark 保留較高精度。
7. **Q7：訓練任務 MFU 只有 25%，怎麼定位根因？**
   - `rocprof-sys` 先切 Compute / Comm / Idle 佔比：Idle 高查 DataLoader / Checkpoint；Comm 高查 RCCL、RoCEv2 PFC/ECN、NUMA、算傳重疊；Compute 高但 MFU 低再用 `rocprof-compute` 查 Roofline 與 MFMA 命中率。
8. **Q8：從 1 Node 擴到 8 Nodes，如何做可靠的 Performance Projection？**
   - 拆 $T_{\text{step}} = T_{\text{compute}} + T_{\text{exposed\_comm}} + T_{\text{bubble}}$；用單機實測＋`rccl-tests`（BusBW 與延遲）估算曝露通訊，明分 Weak vs Strong Scaling，並註明網路與 Batch 假設。
9. **Q9：RFP 競標時對手單卡峰值 TFLOPS 較高，怎麼用工程與 TCO 說服客戶？**
   - 把焦點從 Peak TFLOPS 拉回「**SLA 下的 Goodput per Dollar & per Watt**」：用客戶真實流量實測、量化大 HBM 少卡少跨節點的整機櫃省費、並強調開放生態降低鎖定風險。
10. **Q10：POC 中發現某新模型在 ROCm 缺融合算子慢了 30%，離 RFP 截止剩 10 天怎麼辦？**
    - 1–2 天內先用 AITER/CK/Triton 替代路徑或平行配置止血；同時備妥 Minimal Repro + `rocprofv3` Trace + 環境版本開 JIRA 推動 Engineering；對客戶透明呈現目前實測、瓶頸歸因與修正後預期時程。

---

## 9. 官方一手參考來源

> 以下全部連結均於 **2026-12-05** 實測確認可開啟（HTTP 200）。

### NVIDIA 官方文件與開源專案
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

### AMD ROCm 官方文件與開源專案
- [AMD ROCm Documentation — What is ROCm?](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html)
- [AMD hipBLASLt Documentation](https://rocm.docs.amd.com/projects/hipBLASLt/en/latest/)
- [AMD MIOpen Documentation](https://rocm.docs.amd.com/projects/MIOpen/en/latest/)
- [AMD Composable Kernel (CK) Documentation](https://rocm.docs.amd.com/projects/composable_kernel/en/latest/)
- [AMD AITER — AI Tensor Engine for ROCm (GitHub)](https://github.com/ROCm/aiter)
- [AMD RCCL Documentation](https://rocm.docs.amd.com/projects/rccl/en/latest/)
- [AMD rocSHMEM Documentation](https://rocm.docs.amd.com/projects/rocSHMEM/en/latest/)
- [AMD ROCm Primus Training Framework (GitHub)](https://github.com/AMD-AGI/Primus)
- [AMD Quark Quantization Documentation](https://quark.docs.amd.com/latest/)

### 跨平台主流推論與 KV 傳輸開源引擎
- [vLLM Documentation](https://docs.vllm.ai/en/latest/)
- [SGLang Documentation](https://docs.sglang.io/)
- [Mooncake — KV-Cache Transfer Engine (GitHub)](https://github.com/kvcache-ai/Mooncake)

### 延伸閱讀（本 Repo 相關筆記與外部教材）
- [The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook)（Hugging Face nanotron 團隊）
- [GPU 叢集與 CUDA / ROCm 生態學習地圖](GPU-Cluster-CUDA-Learning-Map.md)
- [High Performance Computing — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [Learning Cookbook](Learning%20Cookbook.md)
