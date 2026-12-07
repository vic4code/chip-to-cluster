# 高效能運算完整知識地圖（2026-12）

這是整個課程與所有筆記的**總目錄**：從一顆 CPU 核心到一整座資料中心，把高效能運算（HPC）與 AI 基礎設施要懂的東西分成 14 層。每一層都寫了：

- **核心概念**：一定要懂的幾件事。
- **2026 最新**：到 2026-12 為止的最新技術。
- **一個公式或判斷**：讓數字馬上有感覺。
- **去哪裡學**：對應的互動課和筆記章節。

> **數字規則：** 「2026 最新」的版本與規格都查自官方來源（查看日期 2026-12-07），細節與連結在各深入筆記裡。標 **示意** 的是教學估算。

**四份 2026-12 新筆記：**
- [LLM Serving 最新技術：vLLM、SGLang、TensorRT-LLM、Dynamo、llm-d](LLM-Serving-State-of-the-Art.md)
- [Rust 與高效能運算語言：從推論 router 到 GPU kernel](Rust-and-HPC-Languages.md)
- [AI 硬體 2026：DGX Spark、桌上型 AI 電腦與資料中心路線圖](AI-Hardware-2026-DGX-Spark.md)
- 本文：完整知識地圖

**原有筆記：**
- [High Performance Computing — CPU to GPU](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)
- [GPU 底層原理、瓶頸、最佳化取捨與產業地圖](GPU-Foundations-Bottlenecks-Industry.md)
- [NVIDIA vs AMD AI 堆疊完全筆記](NVIDIA-AMD-AI-Stack-Notes.md)
- [GPU 叢集與 CUDA / ROCm 學習地圖](GPU-Cluster-CUDA-Learning-Map.md)
- [AI Infra / FAE 面試題庫](AI-Infra-Interview-Prep.md)
- [Learning Cookbook](Learning%20Cookbook.md)

---

## 一張圖看全貌

```mermaid
flowchart TB
  subgraph L1["硬體：從小到大"]
    A1["1 CPU 與記憶體階層"] --> A3["3 GPU 架構"]
    A3 --> A5["5 互連：NVLink、InfiniBand、乙太網路"]
    A5 --> A6["6 節點、機櫃、資料中心"]
  end
  subgraph L2["程式：怎麼讓硬體忙起來"]
    B2["2 平行程式模型"] --> B4["4 數值精度"]
    B4 --> B7["7 軟體堆疊與 kernel 語言"]
  end
  subgraph L3["工作負載"]
    C8["8 大規模訓練"]
    C9["9 推論與 serving"]
  end
  subgraph L4["工程與營運"]
    D10["10 效能分析方法"]
    D11["11 叢集排程與營運"]
    D12["12 儲存與資料管線"]
    D13["13 Benchmark"]
    D14["14 產業地圖"]
  end
  L1 --> L2 --> L3 --> L4
```

**一句話主軸：** 高效能運算就是**讓最貴的那個零件一直有事做**。CPU 時代是讓核心不要等記憶體；GPU 時代是讓 tensor core 不要等 HBM；機櫃時代是讓 72 顆 GPU 不要等網路；serving 時代是讓每次搬權重服務最多個 token。

---

## 1. CPU 與記憶體階層

- **核心概念：** process / thread / 邏輯 CPU、context switch、cache（L1 / L2 / L3）與 cache line、TLB 與虛擬記憶體、NUMA（記憶體離哪顆 CPU 近）、SIMD 向量指令（AVX-512、Arm SVE / SME）、分支預測與管線。
- **2026 最新：** Arm 進入資料中心與桌上型 AI 主機（NVIDIA Grace、Vera；DGX Spark 用 10 × Cortex-X925 + 10 × Cortex-A725）；CPU 在 AI 系統裡的工作變成「餵 GPU」：tokenize、排程、資料前處理、KV cache 的 G2 層。
- **公式：** 平均存取時間 = 命中時間 + 失誤率 × 失誤代價。一次 DRAM 存取約一百多 ns，CPU 一個 cycle 不到 1 ns（示意），所以 cache 失誤一次就浪費上百個 cycle。
- **去哪裡學：** 互動課 [Inside the machine](https://vic4code.github.io/high-performance-computing/#/machine/1)、[CPU core](https://vic4code.github.io/high-performance-computing/#/cpu-core/1)、[OS basics](https://vic4code.github.io/high-performance-computing/#/os-basics/1)；筆記 [CPU to GPU §1](High%20Performance%20Computing%20-%20CPU%20to%20GPU.md)。

## 2. 平行程式模型

- **核心概念：**
  - 平行的四種切法：資料平行、任務平行、管線平行、模型平行。
  - **Amdahl 定律**：加速上限 = 1 ÷（序列部分 + 平行部分 ÷ N）。
  - **Gustafson 定律**：問題規模跟著機器變大時，可擴展性比 Amdahl 樂觀。
  - Strong scaling（問題固定、加機器）vs weak scaling（每台的工作量固定）。
  - 共享記憶體（thread、OpenMP）vs 訊息傳遞（MPI）vs GPU 的 SIMT。
  - 同步：lock、atomic、barrier；常見錯誤是 data race 與 false sharing。
- **2026 最新：** OpenMP 6.1、MPI 5.0；C++26 加入 `std::execution` 與 `std::simd`（ISO 正式發佈仍未完成）；GPU 程式模型從 thread 轉向 **tile**（cuTile、CuTe DSL、Triton）。
- **公式：** 序列部分占 5% 時，無限多核的加速上限是 20 倍。
- **去哪裡學：** [Rust 與高效能語言 §6](Rust-and-HPC-Languages.md)；[NVIDIA vs AMD 筆記 §4.3](NVIDIA-AMD-AI-Stack-Notes.md)（strong / weak scaling）。

## 3. GPU 架構

- **核心概念：** SM / CU、warp（32 條 lane）/ wavefront（64）、SIMT 與分歧、occupancy、tensor core / matrix core、記憶體階層（暫存器 → shared memory / L1 → L2 → HBM）、coalescing、tiling、延遲隱藏。
- **2026 最新：** Blackwell Ultra（GB300）全面供貨；**Vera Rubin**（每 GPU 288 GB HBM4、19.2 TB/s）已出貨；AMD **MI455X**（432 GB HBM4、23.3 TB/s）已上市；FP4 tensor core 成為標配。
- **公式（Roofline）：** 可達效能 = min(峰值算力, 頻寬 × 運算強度)。運算強度（FLOP/byte）低於「峰值算力 ÷ 頻寬」就是卡頻寬。
- **去哪裡學：** 互動課 [Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1)、[Inside an SM](https://vic4code.github.io/high-performance-computing/#/gpu-sm/1)、[GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1)；筆記 [GPU 底層原理 §1–2](GPU-Foundations-Bottlenecks-Industry.md)。

## 4. 數值精度

- **核心概念：** FP64（科學計算）→ FP32 → TF32 → BF16 / FP16 → FP8（E4M3 / E5M2）→ FP4（E2M1）；microscaling：一小組數字共用一個 scale（NVFP4 每 16 個、MXFP4 每 32 個）；量化方法（PTQ、QAT、AWQ、GPTQ、SmoothQuant、rotation）；精度和品質的取捨。
- **2026 最新：** NVFP4 / MXFP4 權重成為主流；**4-bit KV cache（NVFP4 KV）** 進入 vLLM 與 TensorRT-LLM；量化工具：NVIDIA ModelOpt、AMD Quark、LLM Compressor。
- **公式：** 權重 bytes ≈ 參數量 × 每參數 bytes（BF16 = 2、FP8 = 1、FP4 ≈ 0.5，scale 另外約加 3–12%，示意）。
- **去哪裡學：** 互動課 [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision/1)、[Quantization](https://vic4code.github.io/high-performance-computing/#/quantization/1)；筆記 [NVIDIA vs AMD §6.1](NVIDIA-AMD-AI-Stack-Notes.md)。

## 5. 互連

- **核心概念：** PCIe（CPU ↔ GPU）、NVLink / NVSwitch / Infinity Fabric（同一機櫃內的 scale-up）、InfiniBand / RoCE / Ultra Ethernet（機櫃之間的 scale-out）、RDMA、GPUDirect、拓樸（fat-tree、rail-optimized）、集合通訊（all-reduce、all-gather、reduce-scatter、all-to-all）。
- **2026 最新：** 第 6 代 NVLink 每 GPU 3 TB/s（Vera Rubin）；AMD MI455X 透過 UALoE 達 3.6 TB/s scale-up；MoE 的 all-to-all 通訊庫 DeepEP V2 起用 NCCL Gin 後端，V2.5 移除 NVSHMEM；KV cache 傳輸用 NIXL、Mooncake Transfer Engine。
- **公式：** ring all-reduce 每張卡要送約 2 ×（N − 1）/ N × 資料量。單向頻寬 B 時，時間 ≈ 2 × 資料量 ÷ B（N 很大時）。
- **去哪裡學：** 互動課 [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links/1)、[GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1)；筆記 [NVIDIA vs AMD §4](NVIDIA-AMD-AI-Stack-Notes.md)、[GPU 叢集學習地圖 §3](GPU-Cluster-CUDA-Learning-Map.md)。

## 6. 節點、機櫃、資料中心

- **核心概念：** 8-GPU 伺服器（HGX / DGX）、機櫃級 scale-up 網域（72 GPU）、電力（每櫃 kW）、液冷、PUE、故障率與可用性。
- **2026 最新：** GB300 NVL72 與 Vera Rubin NVL72、AMD Helios（72 GPU）；路線圖往 NVL144（Kyber）、NVL576、NVL1152 走；推論專用機櫃（Groq 3 LPX）；桌上型的「縮小版資料中心」：DGX Spark（128 GB、273 GB/s，最多串 8 台）、DGX Station（GB300，748 GB 一致性記憶體）。
- **公式：** 每櫃可用 token/s ÷ 每櫃 kW = 每 kW 的 token 吞吐，是 2026 資料中心最常比的效率指標。
- **去哪裡學：** 互動課 [Data center](https://vic4code.github.io/high-performance-computing/#/datacenter/1)；筆記 [AI 硬體 2026 與 DGX Spark](AI-Hardware-2026-DGX-Spark.md)。

## 7. 軟體堆疊與 kernel 語言

- **核心概念：** 驅動 → runtime（CUDA、ROCm / HIP）→ 數學與通訊函式庫（cuBLAS、cuDNN、NCCL / rocBLAS、RCCL）→ 編譯器（`torch.compile`、XLA、MLIR）→ 框架（PyTorch、JAX）→ 訓練 / 推論框架。
- **2026 最新：** CUDA 13.5（加入 CUDA Tile）、ROCm 10.2（改用 TheRock 建置）；kernel DSL：CuTe DSL（CUTLASS 4.9）、cuTile、Triton 3.9 / Gluon、TileLang、ThunderKittens 2.0、Mojo（編譯器已開源）、JAX Pallas；Rust 在 GPU 以外的熱路徑（tokenizer、router、前端）快速擴張。
- **判斷：** 先 `torch.compile`，不夠再寫 Triton，還不夠才往 CuTe DSL / CUDA C++ 走。
- **去哪裡學：** 互動課 [AI software stack](https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1)；筆記 [Rust 與高效能語言](Rust-and-HPC-Languages.md)、[NVIDIA vs AMD §2–3](NVIDIA-AMD-AI-Stack-Notes.md)。

## 8. 大規模訓練

- **核心概念：** 5D 平行：DP（DDP、ZeRO / FSDP）、TP、PP（GPipe、1F1B、interleaved、Zero Bubble、DualPipe）、CP（長 context）、EP（MoE）；activation checkpointing；混合精度；MFU；checkpoint 與容錯。
- **2026 最新：** FP8 / FP4 訓練在新硬體上普及；MoE 與超長 context 成為主流，所以 EP 和 CP 變成必修；萬卡規模的故障是常態，彈性訓練與自動恢復是基本功能。
- **公式：** 訓練 FLOPs ≈ 6 × 參數量 × token 數；MFU = 實際 FLOP/s ÷ 峰值 FLOP/s。GPipe 的閒置比例 = (p − 1) / (m + p − 1)；Megatron 論文常寫的 (p − 1) / m 是「相對理想時間多花的比例」（p 是 pipeline 段數，m 是 micro-batch 數）。
- **去哪裡學：** 互動課 [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1)、[Pipeline bubbles](https://vic4code.github.io/high-performance-computing/#/pipeline-bubbles/1)、[Training optimization](https://vic4code.github.io/high-performance-computing/#/training-optimization/1)；筆記 [NVIDIA vs AMD §5](NVIDIA-AMD-AI-Stack-Notes.md)。

## 9. 推論與 serving

- **核心概念：** prefill vs decode、KV cache、continuous batching、chunked prefill、paged KV、prefix caching、P/D 分離、Wide-EP、speculative decoding、量化、KV cache 分層、KV-aware routing。
- **2026 最新：** vLLM 0.34（Model Runner V2 是唯一 runner）、SGLang 1.0、TensorRT-LLM 1.3（只剩 PyTorch 後端）、Dynamo 1.7、llm-d 1.1；DFlash / DSpark 等新 drafter；4-bit KV；Rust 前端與 router；工作負載轉向 agent（InferenceX AgentX、MLPerf v6.1）。
- **公式：** KV bytes / token = 2 × 層數 × KV heads × head_dim × bytes；batch 1 的 decode 上限 ≈ 頻寬 ÷ 每 token 讀的 bytes。
- **去哪裡學：** 互動課 [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode/1)、[Inference optimization](https://vic4code.github.io/high-performance-computing/#/inference-optimization/1)、[KV cache](https://vic4code.github.io/high-performance-computing/#/kv-cache/1)；筆記 [LLM Serving 最新技術](LLM-Serving-State-of-the-Art.md)。

## 10. 效能分析方法

- **核心概念：** 先量再改；用 roofline 把問題分成卡算力、卡頻寬、卡延遲 / 開銷、卡通訊；profiler：Nsight Systems（時間軸）、Nsight Compute（單一 kernel）、rocprof、PyTorch Profiler；端到端指標：TTFT、TPOT、tokens/s/GPU、MFU、goodput。
- **2026 最新：** 推論的效能分析重點從「單一 kernel 多快」轉向「整個請求路徑」：路由命中率、KV 搬運、CPU 端開銷（這也是改用 Rust 前端的原因）。
- **判斷：** GPU 利用率高不代表有效率；要看 SM 實際在算的比例和 tensor core 利用率。
- **去哪裡學：** 互動課 [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1)、[Choose an optimization](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1)；筆記 [GPU 底層原理 §4–5](GPU-Foundations-Bottlenecks-Industry.md)、[NVIDIA vs AMD §7](NVIDIA-AMD-AI-Stack-Notes.md)。

## 11. 叢集排程與營運

- **核心概念：** Slurm（partition、gres、gang scheduling、requeue）、Kubernetes（GPU Operator、device plugin、gang scheduling）、容器（Enroot / Pyxis、Apptainer）、監控（DCGM、Prometheus）、健康檢查與自動恢復、多租戶（MIG、分區）。
- **2026 最新：** 推論走向 Kubernetes 原生：llm-d 1.1、Dynamo 的 Grove（NVL72 拓樸感知的 gang scheduling）與 Planner（依 SLA 自動擴縮）、Gateway API Inference Extension。
- **判斷：** 訓練多半用 Slurm（長時間、大塊資源），推論多半用 Kubernetes（彈性擴縮、多服務）。
- **去哪裡學：** 互動課 [Slurm cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1)、[Cluster optimization](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1)；筆記 [GPU 叢集學習地圖 §4](GPU-Cluster-CUDA-Learning-Map.md)；labs/06（Slurm in Docker）。

## 12. 儲存與資料管線

- **核心概念：** 平行檔案系統、物件儲存、資料載入不要讓 GPU 等（prefetch、多 worker）、checkpoint 寫入頻寬、GPUDirect Storage。
- **2026 最新：** 推論出現專門的 **KV cache 儲存層**：NVIDIA 的 G3.5 層（CMX，BlueField-4 驅動的機櫃級 flash，實際出貨我未確認）、LMCache、Mooncake Store、vLLM 的分層 KV 下放（DRAM → 檔案系統 → 物件儲存）。
- **判斷：** 從儲存搬回 KV 的時間 < 重算 prefill 的時間，就值得存。
- **去哪裡學：** 筆記 [LLM Serving §6](LLM-Serving-State-of-the-Art.md)。

## 13. Benchmark

- **核心概念：** HPL（FP64，TOP500）、HPL-MxP（混合精度）、MLPerf Training / Inference、InferenceX；公平比較的條件：相同模型、精度、工作負載、延遲限制、系統規模。
- **2026 最新：** TOP500（2026-11）第一名是中國的 LineShine（2.198 EF，CPU 系統），JUPITER 是歐洲第一台 exascale；MLPerf Inference v6.1 新增端到端 RAG 與 Agentic Edge；InferenceX 推出 AgentX 工作負載；MLPerf 允許 speculative decoding。
- **判斷：** 看 benchmark 要同時看吞吐和每位使用者的速度（例如 tok/s/GPU 和 P90 tok/s/user）。
- **去哪裡學：** 互動課 [Read the scoreboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1)；筆記 [GPU 底層原理 §7](GPU-Foundations-Bottlenecks-Industry.md)、[AI 硬體 2026 §9](AI-Hardware-2026-DGX-Spark.md)、[LLM Serving §7](LLM-Serving-State-of-the-Art.md)。

## 14. 產業地圖

- **核心概念：** 晶片（NVIDIA、AMD、Intel、Google TPU、AWS Trainium、Groq LPU）、雲端與 neocloud、OEM、開源推論社群（vLLM、SGLang、llm-d），以及 FAE / SA 怎麼幫客戶解決問題。
- **2026 最新：** 2026 下半年 Vera Rubin 開始出貨、AMD MI450 系列上市；推論專用晶片增加（Groq 3 LPX、Trainium3SR、TPU 8i）；Google 和 AWS 都推自家晶片並讓 vLLM / SGLang 支援 TPU（TorchTPU 外掛）；記憶體供應吃緊推高硬體價格（DGX Spark 從 $3,999 漲到 $6,950）。
- **去哪裡學：** 互動課 [Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1)、[Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1)；筆記 [GPU 底層原理 §6、§8](GPU-Foundations-Bottlenecks-Industry.md)、[AI Infra 面試題庫](AI-Infra-Interview-Prep.md)。

---

## 建議學習順序

| 階段 | 層 | 目標 | 大約時間 |
| --- | --- | --- | --- |
| 1. 地基 | 1、2、3 | 說得出為什麼 GPU 快、什麼時候卡記憶體 | 2 週 |
| 2. 數字感 | 4、5、10 | 能心算模型大小、decode 上限、通訊時間 | 1 週 |
| 3. 工作負載 | 9 → 8 | 先 serving（跟你的工作最近），再訓練 | 3 週 |
| 4. 工具 | 7 + Rust | 能寫 Triton kernel、讀懂一個 Rust router | 6 週 |
| 5. 系統 | 6、11、12 | 能設計一個推論叢集，說出取捨 | 2 週 |
| 6. 視野 | 13、14 | 能讀 benchmark、跟客戶或面試官談產業 | 持續 |

---

## 怎麼保持最新（每週追蹤的一手來源）

| 來源 | 追什麼 |
| --- | --- |
| [vLLM releases](https://github.com/vllm-project/vllm/releases)、[vLLM blog](https://vllm.ai/blog) | 引擎功能、移除與預設值改變 |
| [SGLang releases](https://github.com/sgl-project/sglang/releases)、[LMSYS blog](https://lmsys.org/blog/) | SGLang 與大規模部署 |
| [NVIDIA Technical Blog](https://developer.nvidia.com/blog/) | 新硬體、TensorRT-LLM、Dynamo、DGX Spark playbook |
| [AMD ROCm Blogs](https://rocm.blogs.amd.com/) | ROCm、MI 系列最佳化 |
| [Dynamo releases](https://github.com/ai-dynamo/dynamo/releases)、[llm-d releases](https://github.com/llm-d/llm-d/releases) | 叢集層 |
| [InferenceX](https://github.com/SemiAnalysisAI/InferenceX)、[MLCommons](https://mlcommons.org/) | 公開 benchmark |
| [arXiv cs.DC](https://arxiv.org/list/cs.DC/recent)、[arXiv cs.LG](https://arxiv.org/list/cs.LG/recent) | 新論文 |
| [TOP500](https://www.top500.org/) | 每年 6 月、11 月的超級電腦榜 |
| [Rust blog](https://blog.rust-lang.org/) | Rust 版本 |

週一、三、五的 AI 研究摘要也會挑推論加速和系統類論文。

---

## 自我檢查：每層一題

1. 為什麼 cache 失誤一次的代價是上百個 cycle？
2. 序列部分占 10% 的程式，用 100 核最多快幾倍？
3. Roofline 圖上，decode 落在左邊還是右邊？為什麼？
4. 70B 模型用 FP8 和 NVFP4 各要多少 GB？
5. 8 張卡做 ring all-reduce，每張卡大約要送幾倍的資料量？
6. 為什麼 2026 的「一台電腦」變成一整個機櫃？
7. 什麼時候該從 `torch.compile` 往下寫 Triton？
8. GPipe 有 4 段 pipeline、16 個 micro-batch，閒置比例和「相對理想多花的比例」各是多少？
9. P/D 分離解決什麼？增加什麼成本？
10. GPU 利用率 100% 卻很慢，可能是什麼原因？
11. 為什麼訓練常用 Slurm、推論常用 Kubernetes？
12. KV cache 什麼時候值得存到 SSD？
13. TOP500 第一名是 CPU 系統，代表 AI 不用 GPU 嗎？
14. 推論專用晶片（LPU、Trainium3SR）和軟體的 P/D 分離有什麼關係？
