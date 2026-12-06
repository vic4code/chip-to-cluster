# AI Infra / GPU 應用工程師（FAE）面試題庫與實作對照

這份題庫是給「懂 AI 與資料科學，但 GPU 系統與客戶現場經驗比較少」的人準備 AI Field Application Engineer（HPC / AI，AMD Instinct 與 EPYC 平台）這類職缺用的。

- **題目怎麼答**：看這份文件。每題有考點、答題骨架、延伸追問。
- **證明你做過**：每題都標了對應的 [labs/](labs/) 實作。面試時講自己量到的數字，比背規格更有說服力。
- **觀念從哪學**：連到 [互動課程](https://vic4code.github.io/high-performance-computing/) 的章節、[NVIDIA-AMD-AI-Stack-Notes.md](NVIDIA-AMD-AI-Stack-Notes.md)（下稱「筆記」）與 [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md)（下稱「學習地圖」）。

> 筆記 §8.2 已有 10 題高頻題（POC 第一週、HIPIFY 地雷、NVFP4 vs MXFP4、64K decode、平行拓樸、精度驗證、MFU 25%、1→8 節點預測、RFP 峰值比較、缺融合算子）。本文不重複那 10 題，而是補齊其他類別，並在相關處標「見筆記 Q1–Q10」。

## 目錄

1. [職缺要求 → 技能 → 證據](#1-職缺要求--技能--證據)
2. [答題的通用框架](#2-答題的通用框架)
3. [A. 硬體與系統](#a-硬體與系統)
4. [B. GPU 程式設計與移植](#b-gpu-程式設計與移植)
5. [C. 訓練](#c-訓練)
6. [D. 推論](#d-推論)
7. [E. 叢集、網路與 MLOps](#e-叢集網路與-mlops)
8. [F. Benchmark 方法論](#f-benchmark-方法論)
9. [G. 客戶情境：POC、RFP、TCO、JIRA](#g-客戶情境pocrfptcojira)
10. [H. 行為面試（STAR）與英文自我介紹](#h-行為面試star與英文自我介紹)
11. [I. 白板心算題](#i-白板心算題)
12. [反問面試官](#反問面試官)
13. [兩週練習計畫](#兩週練習計畫)

---

## 1. 職缺要求 → 技能 → 證據

| 職缺要求（摘要） | 面試會怎麼考 | 先讀 | 用哪個 lab 證明 |
| --- | --- | --- | --- |
| 以 RFP 為導向的 POC，在 Instinct GPU 與 EPYC CPU 上跑通 AI 工作負載 | 情境題：第一週怎麼規劃、成功條件怎麼定 | 筆記 Q1、§8.1 | [09 POC 報告](labs/09-poc-report/)、[08 推論](labs/08-inference-bench/) |
| 用 PyTorch / TensorFlow / JAX 跑訓練與推論並調校 | 平行策略、顯存估算、profiling | 課程 [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism)、[Training optimization](https://vic4code.github.io/high-performance-computing/#/training-optimization) | [01 顯存](labs/01-memory-calculator/)、[05 分散式](labs/05-distributed/)、[07 profiling](labs/07-profiling/) |
| MLPerf、Hugging Face 等 benchmark | 公平比較、Offline vs Server、指標定義 | 筆記 §7.3 | [02 microbench](labs/02-microbench/)、[08 推論](labs/08-inference-bench/) |
| 競爭比較、調校指南、白皮書、教育訓練、簡報 | 「把技術講給客戶聽」、報告結構 | 本文 G、H | [09 POC 報告](labs/09-poc-report/) |
| 和 bid desk 一起做 TCO 模型 | 每百萬 token 成本、goodput、電力 | 筆記 §8.1 | [09 tco.py](labs/09-poc-report/tco.py) |
| 用 JIRA 追問題並推動解決 | 怎麼寫一張工程師願意接的 ticket | 筆記 Q10、本文 G4 | [07 trace](labs/07-profiling/) 當作附件 |
| MLOps：KVM、Kubernetes、OpenStack、OpenShift | GPU Operator、passthrough、SR-IOV | 筆記 §7.3、本文 E | [06 Slurm](labs/06-slurm-docker/)（排程觀念相通） |
| Linux 管理與 HPC middleware | Slurm、MPI、模組、驅動版本 | 學習地圖 §4 | [06 Slurm](labs/06-slurm-docker/) |
| 硬體（記憶體、互連、網路）對效能的影響 | Roofline、HBM、xGMI vs NVLink、RDMA | 課程 [GPU links](https://vic4code.github.io/high-performance-computing/#/gpu-links)、筆記 §1.2 | [02 microbench](labs/02-microbench/)、[05 all-reduce](labs/05-distributed/) |
| 軟體堆疊（框架、精度、編譯器、函式庫）對效能的影響 | ROCm 堆疊各層、FP8 / MXFP4、hipBLASLt | 課程 [AI software stack](https://vic4code.github.io/high-performance-computing/#/ai-software-stack)、筆記 §2 | [03 Triton](labs/03-triton-kernel/) |
| 加分：HIP / CUDA / C++ / Fortran / OpenMP | 移植、warp size、offload | 筆記 §3、學習地圖 §1 | [04 HIPIFY](labs/04-hipify-port/) |
| 加分：效能預測、跨節點網路、記憶體與快取階層 | 1→N 節點預測、busbw | 筆記 Q8、學習地圖 §5 | [05 all-reduce](labs/05-distributed/)、[06 Slurm](labs/06-slurm-docker/) |
| 英文溝通、10–20% 出差 | 英文自我介紹、用英文講一個技術題 | 本文 H | 用英文講一遍任一 lab |

---

## 2. 答題的通用框架

技術題都可以套這個順序，不知道答案時也不會卡住：

1. **先確認問題**：模型多大？訓練還是推論？SLA 是什麼？哪一代硬體？（FAE 的第一個本能就是問需求。）
2. **給一個估算**：用公式算出數量級（顯存、頻寬上限、時間）。
3. **講怎麼量**：用什麼工具驗證估算（microbenchmark、profiler、rccl-tests）。
4. **講怎麼改**：依瓶頸給 2–3 個選項，說各自的代價。
5. **講怎麼報告**：結論、數字、假設、下一步。

**不知道時：** 「這個我沒有直接經驗。我的推理是……；我會用……驗證；在客戶面前我會說我回去確認，24 小時內回覆。」誠實加上推理過程，比硬猜好得多。

---

## A. 硬體與系統

**A1. GPU 和 CPU 在設計上最大的差別是什麼？什麼工作適合 GPU？**
- 考點：throughput vs latency 導向。
- 骨架：CPU 少量大核心、大快取、分支預測，追求單執行緒延遲；GPU 大量小核心、用大量執行緒輪替隱藏記憶體延遲，追求吞吐。適合大量相同運算、資料平行的工作（矩陣乘、卷積、attention）。分支多、資料依賴強的工作留在 CPU。
- 課程：[Watch work reach the GPU](https://vic4code.github.io/high-performance-computing/#/gpu)。

**A2. 一張資料中心 GPU 的規格，你會先看哪三個數字？**
- 骨架：HBM 容量（裝不裝得下、要幾張）、HBM 頻寬（小 batch decode 速度上限）、矩陣算力與支援的精度（訓練與 prefill 速度）。然後才看互連（scale-up 網域大小）與功耗。
- 筆記 §1.1、§1.2；Lab [01](labs/01-memory-calculator/)、[02](labs/02-microbench/)。

**A3. MI300X 為什麼可以有 192 GB HBM？chiplet 設計對軟體有什麼影響？**
- 骨架：多個運算 chiplet（XCD）與 I/O die 用 3D 堆疊與 Infinity Fabric 連在一起，周圍放 8 疊 HBM3，每疊 24 GB。好處是容量大、良率好；對軟體的影響是記憶體存取有 NUMA 特性、L2 是每個 XCD 各自的，大部分情況由函式庫處理，但可以用分區模式（SPX/CPX、NPS1/NPS4）配合工作負載。
- 學習地圖 §3.1；課程 [GPU packages](https://vic4code.github.io/high-performance-computing/#/gpu-packages)。
- 追問：「什麼時候會用 CPX 模式？」→ 很多小模型或多租戶推論，把一張卡切成多個獨立 GPU。

**A4. 節點內 8 張 GPU 怎麼連？AMD 和 NVIDIA 的拓樸差在哪？**
- 骨架：NVIDIA 用 NVSwitch，任兩張卡都能拿到整條 NVLink 頻寬；AMD 8 卡平台是 xGMI 全互連 mesh，每對卡之間一條直連，點對點只用到一條，集合通訊要靠 RCCL 同時用滿 7 條。所以兩卡 P2P benchmark 會讓 AMD 看起來吃虧，但 8 卡 all-reduce 的 busbw 才是 TP 實際會用到的。
- 筆記 §1.2 公式 4；學習地圖 §3.2、自我檢查第 2 題；Lab [05](labs/05-distributed/)。

**A5. 為什麼 GPU 伺服器的 CPU 型號和 BIOS 設定也會影響 AI 效能？**
- 骨架：CPU 負責資料前處理、kernel launch、通訊的 host 端；PCIe lane 數決定能直連幾張 GPU 與 NIC；NUMA 設定（EPYC 的 NPS）與核心綁定決定 rank 是否靠近自己的 GPU 和網卡。設錯會出現 GPU 閒置、跨 socket 流量、網路頻寬打折。
- 學習地圖 §5.1。
- 追問：「怎麼檢查？」→ `lscpu`、`numactl -H`、`lstopo`，GPU 端 `amd-smi` / `rocm-smi --showtopo` 或 `nvidia-smi topo -m`。

**A6. 記憶體階層從 register 到 HBM 有哪些層？寫 kernel 時為什麼要在意？**
- 骨架：register → LDS / shared memory（每個 CU / SM）→ L1 → L2 → （AMD 有 Infinity Cache）→ HBM。越往外越大越慢。好的 kernel 會把資料搬進 LDS 重複使用（tiling），減少 HBM 存取。
- 課程 [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision)。

**A7. 什麼是 Roofline？怎麼用它判斷瓶頸？**
- 骨架：橫軸 arithmetic intensity（FLOP/byte），縱軸可達 FLOPS。斜線是頻寬上限，平線是算力上限，交點是 ridge point = 峰值算力 / 頻寬。kernel 在左邊是 memory-bound（要減少搬運：fusion、降精度、加大 batch），在右邊是 compute-bound（用更低精度、更好的數學函式庫）。
- 筆記 §1.2 公式 3、§7.2；Lab [02](labs/02-microbench/) 實際畫一次。

---

## B. GPU 程式設計與移植

**B1. 解釋 thread、warp / wavefront、block、grid。**
- 骨架：thread 是最小單位；32 個（NVIDIA warp）或 64 個（AMD CDNA wavefront）一起執行同一道指令（SIMT）；block 是共用 LDS / shared memory、可以同步的一群 thread，被派到一個 CU / SM；grid 是整個 kernel 的所有 block。
- 筆記 §3.1；Lab [04](labs/04-hipify-port/)。

**B2. 什麼是 occupancy？越高越好嗎？**
- 骨架：一個 CU / SM 上同時活著的 wavefront 數占上限的比例，受 register、LDS 用量與 block 大小限制。高 occupancy 可以在等記憶體時切換到別的 wavefront 隱藏延遲；但不是越高越好，有些 kernel 用更多 register 換更少記憶體存取反而更快。要看 profiler 實際的瓶頸。
- 追問：「register spill 是什麼？」→ register 不夠時溢出到較慢的記憶體，`rocprof-compute` / `ncu` 會顯示。

**B3. 什麼是 memory coalescing？什麼是 LDS bank conflict？**
- 骨架：coalescing＝同一個 wavefront 的相鄰 thread 存取相鄰位址，硬體可以合併成少數幾次大存取；跳著存取會浪費頻寬。bank conflict＝多個 thread 同時存取 LDS 同一個 bank 的不同位址，會被序列化，常見解法是 padding 或改變存取順序。

**B4. 把客戶的 CUDA 專案搬到 ROCm，你的流程是什麼？**
- 骨架：
  1. 盤點：純 PyTorch / 框架層（通常不用改）、用到哪些 CUDA 函式庫（cuBLAS → hipBLAS / hipBLASLt、cuDNN → MIOpen、NCCL → RCCL）、自寫 kernel、inline PTX。
  2. 自寫 kernel 用 `hipify-perl` 或 `hipify-clang` 轉，編譯。
  3. 用小測資比對 CPU 或原平台結果。
  4. 找硬體假設：warp size 32、shuffle / ballot mask、shared memory 大小。
  5. profiling 調校，能用函式庫（hipBLASLt、Composable Kernel、AITER）就不要手寫。
- 見筆記 Q2；Lab [04](labs/04-hipify-port/) 完整走一次。

**B5. 什麼時候用 Triton，什麼時候用 HIP / CUDA C++？**
- 骨架：Triton 以 block 為單位寫，編譯器處理 thread 對應與記憶體合併，同一份程式在 NVIDIA 與 AMD 都能跑，適合 fusion、自訂 attention 變體、快速止血。需要極致效能、特殊指令（例如直接用 MFMA）或非常不規則的存取時用 HIP / C++ 或 Composable Kernel。
- Lab [03](labs/03-triton-kernel/)；見筆記 Q10。

**B6. HPC 客戶的程式是 Fortran + OpenMP，怎麼上 GPU？**
- 骨架：三條路。① OpenMP target offload（`!$omp target teams distribute parallel do`），AMD 編譯器用 `--offload-arch=gfx942` 之類指定目標；② 呼叫 GPU 函式庫（rocBLAS、rocFFT）處理熱點；③ 把熱點改寫成 HIP kernel，用 `hipfort` 從 Fortran 呼叫。先 profile 找熱點，不要整份重寫。
- 學習地圖 §2.5 的 AMD 官方資源。

**B7. 為什麼一個 GEMM 的矩陣維度改成 4095 會變慢？**
- 骨架：矩陣核心（MFMA / Tensor Core）和函式庫的 tile 是以 16、32、64、128 等倍數設計，不對齊時要補零或走較慢的路徑。模型設計與 batch 大小盡量對齊。
- Lab [02](labs/02-microbench/) 延伸練習 2。

---

## C. 訓練

**C1. 訓練一個 8B 模型（例如 Llama-3 8B），顯存大概要多少？**
- 骨架：混合精度 Adam 每參數 16 B → 8B × 16 = 128 GB 模型狀態，再加 activation（跟 seq、batch、層數成正比）。單卡放不下就用 ZeRO / FSDP 切模型狀態、用 recompute 壓 activation。
- Lab [01](labs/01-memory-calculator/)：`python3 mem_calc.py --model llama3-8b --mode train`。

**C2. DP、TP、PP、FSDP 各切什麼？通訊各是什麼？**
- 骨架：

| 策略 | 切什麼 | 主要通訊 | 放哪一層網路 |
| --- | --- | --- | --- |
| DP | 資料，每卡完整模型 | 每步梯度 all-reduce | 最外層 |
| FSDP / ZeRO-3 | 資料 + 模型狀態 1/N | 每層 all-gather 權重、reduce-scatter 梯度 | 節點內或外，靠重疊藏 |
| TP | 每層矩陣切開 | 每層 all-reduce activation，量大又頻繁 | 節點內（xGMI / NVLink） |
| PP | 不同層放不同卡 | 相鄰 stage 傳 activation（點對點） | 可跨節點，要壓 bubble |

- 見筆記 Q5；課程 [Model parallelism](https://vic4code.github.io/high-performance-computing/#/model-parallelism)；Lab [05](labs/05-distributed/)。

**C3. 什麼是 MFU？怎麼算？**
- 骨架：Model FLOPs Utilization = 實際模型 FLOPs / 硬體峰值。dense transformer 訓練每個 token 約 6N FLOPs（forward 2N、backward 4N）。MFU = 6 × N × tokens/s ÷（GPU 數 × 單卡峰值）。算例見 I3。
- 見筆記 Q7。

**C4. activation recomputation（checkpointing）是什麼？代價？**
- 骨架：forward 時不存中間 activation，backward 時重算。省顯存，代價是多約一次 forward 的計算。selective recompute 只重算 attention 裡便宜但佔空間的部分，是常見折衷。
- Lab [01](labs/01-memory-calculator/)：比較 `--recompute none / selective / full`。

**C5. BF16、FP16、FP8 訓練差在哪？**
- 骨架：FP16 範圍小，需要 loss scaling；BF16 指數位和 FP32 一樣，範圍大、通常不用 loss scaling，是現在主流；FP8 要搭配每個 tensor 的 scale（例如 delayed scaling），通常由 Transformer Engine 類的函式庫處理，換來更高算力與更少搬運，要監控 loss 曲線是否偏離 BF16 基準。
- 課程 [Memory and precision](https://vic4code.github.io/high-performance-computing/#/memory-precision)。

**C6. 大型訓練多久存一次 checkpoint？中斷了怎麼辦？**
- 骨架：Young 公式：最佳間隔 ≈ √(2 × 存檔時間 × 平均故障間隔)。用非同步 / 分散式 checkpoint 降低存檔時間。排程端用 `--requeue` 與 `--signal`，收到訊號就存檔並重新排隊，重啟後自動接續。
- 學習地圖 §4.5；Lab [06](labs/06-slurm-docker/) 實際做過 requeue 接續。

**C7. DDP 訓練擴到更多卡，速度沒有線性成長，可能原因？**
- 骨架：通訊沒有被藏住（bucket 大小、網路 busbw 不足）、某一張卡或節點比較慢（straggler，所有人等它）、DataLoader 餵不飽、batch 變大後要調學習率。先用 trace 切出計算 / 通訊 / 閒置。
- 學習地圖 §5.4、§5.5；Lab [07](labs/07-profiling/)。

---

## D. 推論

**D1. prefill 和 decode 有什麼不同？各自的瓶頸？**
- 骨架：prefill 一次處理整段 prompt，大量矩陣乘，通常 compute-bound，決定 TTFT；decode 每次只產生一個 token，每步要把權重與 KV cache 從 HBM 讀一次，小 batch 時 memory-bound，決定 TPOT。
- 課程 [Prefill and decode](https://vic4code.github.io/high-performance-computing/#/prefill-decode)。

**D2. KV cache 是什麼？怎麼算大小？怎麼省？**
- 骨架：把每個 token 每層的 K、V 存起來，避免重算。大小 = 2 × 層數 × KV heads × head_dim × token 數 × batch × bytes。省法：GQA / MQA（模型設計）、FP8 KV、PagedAttention 減少碎片、前綴共用（prefix caching / RadixAttention）、KV 下放到 CPU 記憶體或 SSD。
- Lab [01](labs/01-memory-calculator/)（70B 每 token 320 KiB）；見筆記 Q4。

**D3. continuous batching 和 PagedAttention 解決什麼問題？**
- 骨架：傳統 static batching 要等整批最長的請求做完；continuous batching 每個 decode 步驟都可以讓新請求加入、完成的離開，GPU 一直滿載。PagedAttention 把 KV cache 切成固定大小的 page，像作業系統的虛擬記憶體，減少碎片與浪費，能塞更多併發請求。
- Lab [08](labs/08-inference-bench/) 的假伺服器就是模擬 continuous batching。

**D4. 解釋 TTFT、TPOT、throughput、goodput。客戶只說「要快」時你會問什麼？**
- 骨架：定義見 Lab 08 README。要問：互動式還是批次？輸入輸出長度分佈？p99 目標？尖峰併發？這些決定要優化 TTFT 還是 throughput。
- Lab [08](labs/08-inference-bench/)。

**D5. 量化（FP8、INT4、MXFP4）對推論有什麼幫助與風險？**
- 骨架：權重變小 → 裝得下、decode 讀得少、可以用低精度矩陣核心。風險是準確度下降，要用公開基準加客戶自己的黃金測資驗證，敏感層保留高精度。
- 見筆記 Q3、Q6。

**D6. speculative decoding 為什麼能加速？什麼時候沒用？**
- 骨架：用小模型（或 MTP head）一次猜幾個 token，大模型一次平行驗證，把「讀一次權重」攤給多個 token。接受率低（任務難猜、草稿模型不準）或已經是大 batch compute-bound 時，效益變小甚至變慢。
- 筆記 §6.2。

**D7. 70B 模型要服務 64 個併發使用者，你怎麼決定 TP 要開多少？**
- 骨架：先算權重加 KV cache 需要的顯存（Lab 01），能放進一張卡就優先用多個 TP=1 的副本（沒有 TP 通訊、擴展簡單）；放不下或 TPOT 達不到 SLA 才開 TP=2、4、8，TP 只放在節點內。最後用 benchmark 掃併發確認 goodput。大 HBM 的卡在這裡的優勢是能用更小的 TP。
- Lab [01](labs/01-memory-calculator/)、[08](labs/08-inference-bench/)。

---

## E. 叢集、網路與 MLOps

**E1. all-reduce 怎麼實作？ring 和 tree 差在哪？**
- 骨架：ring 把資料切成 N 份，reduce-scatter 加 all-gather 兩階段，每個 rank 收送約 2(N−1)/N 倍資料，頻寬最佳但延遲隨 N 增加；tree 延遲是 log N，適合小訊息與大規模。NCCL / RCCL 會依訊息大小與拓樸自動選。
- 學習地圖 §4.4；Lab [05](labs/05-distributed/)。

**E2. busbw 只有預期的一半，你依序檢查什麼？**
- 骨架：拓樸與親和性（rank 是否靠近 GPU 與 NIC）→ 實際走哪條路（`NCCL_DEBUG=INFO`，是否誤走 PCIe 或 TCP）→ NIC 與交換器設定（RoCE 的 PFC / ECN、MTU）→ 驅動與韌體版本 → 單節點先測、再兩節點、再全部，二分找出壞掉的節點或線。
- 學習地圖 §5.3 與自我檢查第 5 題。

**E3. InfiniBand 和 RoCEv2 差在哪？**
- 骨架：都是 RDMA，繞過 CPU 直接讀寫遠端記憶體。InfiniBand 是專用網路，原生無損；RoCEv2 跑在乙太網路上，需要 PFC / ECN（例如 DCQCN）維持低丟包，設定難度較高但成本與生態有優勢。
- 筆記 §4.4。

**E4. Slurm 怎麼知道每台機器有幾張 GPU？使用者怎麼申請？**
- 骨架：`slurm.conf` 設 `GresTypes=gpu` 與節點的 `Gres=gpu:8`，`gres.conf` 用 `AutoDetect=rsmi`（AMD）或 `nvml`（NVIDIA）。使用者用 `--gpus-per-node=8`，Slurm 設 `ROCR_VISIBLE_DEVICES` / `CUDA_VISIBLE_DEVICES`。
- 學習地圖 §4.2；Lab [06](labs/06-slurm-docker/) 的 `slurm.conf` 註解。

**E5. Kubernetes 上怎麼讓 Pod 使用 GPU？**
- 骨架：裝 GPU Operator（AMD 或 NVIDIA 各有），它包含 device plugin、驅動管理、節點標籤、監控 exporter；Pod 在 resources 申請 `amd.com/gpu: 8` 或 `nvidia.com/gpu: 8`。多節點訓練再搭配 RDMA 網路外掛（Multus、SR-IOV）與排程器（Volcano、Kueue）做 gang scheduling。OpenShift 也是透過 Operator 安裝。
- 筆記 §7.3。
- 追問：「Slurm 和 K8s 怎麼選？」→ Slurm 擅長批次 HPC 與大型訓練、排隊公平性；K8s 擅長服務化推論、彈性擴縮與既有雲原生流程。很多客戶兩者並存。

**E6. 虛擬化環境（KVM、OpenStack）怎麼給 VM 用 GPU？**
- 骨架：整張卡 VFIO passthrough 給一台 VM，效能接近裸機；要切給多租戶則用 SR-IOV 虛擬功能，或硬體分區（AMD 分區模式、NVIDIA MIG）。要注意 IOMMU、NUMA 對齊、驅動版本相容。
- 筆記 §7.3。

**E7. 叢集裡一張 GPU 偶發錯誤，怎麼處理才不影響其他人？**
- 骨架：監控（`amd-smi`、DCGM、ECC 錯誤）→ 自動健康檢查失敗就 `scontrol update state=drain reason=...` → 工作 requeue 到其他節點 → 診斷、更換、`resume`。
- Lab [06](labs/06-slurm-docker/) 做過 drain / resume。

---

## F. Benchmark 方法論

**F1. 客戶要你比較兩家 GPU，怎麼做才公平？**
- 骨架：同模型、同精度（或明說差異）、同輸入輸出長度分佈、同 SLA、同軟體成熟度的最佳設定（各自用官方推薦容器）、都暖機、跑多次取中位數與 p99、記錄所有版本。報告寫清楚假設，讓對方能重現。
- Lab [02](labs/02-microbench/)、[08](labs/08-inference-bench/)、[09 範本](labs/09-poc-report/POC-Report-Template.md)。

**F2. MLPerf 的 Closed / Open division、Offline / Server scenario 差在哪？**
- 骨架：Closed 鎖定模型與規則，比系統；Open 允許改模型與演算法。Offline 一次給全部請求，看最大吞吐；Server 依 Poisson 到達，必須達到延遲限制，比較接近線上服務。
- 筆記 §7.3。
- 追問：「MLPerf 成績能直接代表客戶的工作負載嗎？」→ 不能，它是標準化的參考；POC 一定要用客戶自己的模型與流量。

**F3. 你量到的數字比規格表低很多，客戶質疑，怎麼解釋？**
- 骨架：規格是理論峰值（dense / sparse 要分清楚）；實際受頻寬、kernel 效率、矩陣大小、功耗與降頻影響。先用 microbenchmark 顯示 GEMM 與 HBM 達到規格的幾成，證明硬體正常，再說明工作負載本身的瓶頸。
- Lab [02](labs/02-microbench/)。

**F4. benchmark 結果每次跑都不一樣，怎麼辦？**
- 骨架：先暖機；固定時脈與功耗設定；確認沒有其他工作；多跑幾次報中位數與分佈；檢查溫度降頻；GPU 計時要同步。變異大本身就是要回報的發現。

---

## G. 客戶情境：POC、RFP、TCO、JIRA

> 筆記 Q1（POC 第一週）、Q9（對手峰值較高）、Q10（截止前 10 天缺融合算子）都屬於這一類，先讀那三題。

**G1. 客戶的需求很模糊：「我們想評估你們的 GPU」。你怎麼開始？**
- 骨架：先問業務目標（降成本？擴容？資料主權？）、工作負載（訓練或推論、模型、流量）、現況基準與痛點、時程與決策者、成功條件。把成功條件寫成一頁文件，雙方確認後才開始。
- Lab [09 範本](labs/09-poc-report/POC-Report-Template.md) 第 2 節。

**G2. POC 結果不如預期，比競爭對手慢 15%，你怎麼跟客戶說？**
- 骨架：誠實呈現數字與歸因（profiling 證據）；區分「可以馬上調的設定」「需要工程修正」「硬體本質差異」；給修正計畫與時程；同時把比較拉回客戶真正在意的指標（SLA 下的 goodput、每 token 成本、容量帶來的機器數差異）。絕不隱藏不利結果。

**G3. bid desk 要你提供 TCO 的技術輸入，你給什麼？**
- 骨架：實測 goodput（SLA 下）、單台功耗、需要的台數（依尖峰需求）、機櫃電力與散熱限制、軟體與維運假設。把公式與假設寫清楚，讓財務能調整價格與電價做敏感度分析。
- Lab [09 tco.py](labs/09-poc-report/tco.py)。

**G4. 你發現一個 ROCm 的 bug，要開 JIRA 給工程團隊，ticket 要包含什麼？**
- 骨架：一句話問題描述與影響（哪個客戶、多大商機、截止日）；最小可重現範例；預期 vs 實際結果；完整環境（硬體、驅動、ROCm、框架、容器 tag）；trace 或 log；已試過的 workaround。之後主動追進度，同步客戶。
- Lab [07](labs/07-profiling/) 的 trace 可以當附件示範。

**G5. 同時有三個客戶找你，你怎麼排優先順序？**
- 骨架：看商機大小與截止日、是否卡住（blocker）、是否有其他人能幫。跟主管對齊優先順序，對每個客戶設定明確的回覆時間，不要默默拖延。

**G6. 客戶的工程師比你更懂他們的模型，質疑你的建議，怎麼應對？**
- 骨架：先聽，承認對方對模型的掌握；把討論拉到數據上（一起看 profiler、一起跑實驗）；你帶來的是硬體與軟體堆疊的專業。用實驗結果說話，而不是爭論。

---

## H. 行為面試（STAR）與英文自我介紹

### STAR 格式

**S**ituation（背景）→ **T**ask（你的責任）→ **A**ction（你做了什麼，用「我」不是「我們」）→ **R**esult（結果，盡量有數字，加上學到什麼）。每個故事控制在 2 分鐘內。

### 先準備這 6 個故事

| 題目 | 可以用的素材 |
| --- | --- |
| 講一次你快速學會新技術 | 用這些 labs：從零搭 Slurm 叢集、做 DDP vs FSDP 實驗 |
| 講一次你把技術結果講給非技術的人聽 | 過去把模型評估或資料分析結果報告給業務或主管的經驗 |
| 講一次你和別人意見不合 | 技術方案選擇的分歧，怎麼用數據收斂 |
| 講一次失敗或出錯 | 一個上線後才發現的問題，怎麼處理、之後怎麼預防 |
| 講一次你在資訊不足下做決定 | 時程壓力下先做估算、再用實驗驗證 |
| 講一次你主動多做 | 發現流程問題，自己寫工具或文件解決 |

**資料科學背景的優勢要講出來：** 設計公平實驗、統計變異、模型評估（LLM-as-a-judge、benchmark）、把結果講成故事。這些正是 POC 與 benchmark 工作需要的能力，GPU 系統知識則用 labs 補上。

### 英文自我介紹骨架（60–90 秒）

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

### 英文常用句

- "Let me make sure I understand the requirement: ..."
- "My back-of-the-envelope estimate is ..., and I would validate it with ..."
- "The bottleneck here is memory bandwidth, not compute, because ..."
- "I don't have direct experience with that, but here is how I would approach it."
- "I'll follow up with the engineering team and get back to you by tomorrow."

---

## I. 白板心算題

面試官常給一個數字讓你當場算。下面的硬體數字來自筆記 §1.1（官方規格，dense）；「假設」的數字是題目設定，不是實測。

**I1. Llama 70B 用 BF16 推論，權重多大？H100 和 MI300X 各要幾張？**
- 70B × 2 B = 140 GB。H100 80 GB 至少 2 張；MI300X 192 GB 1 張放得下權重，但還要留空間給 KV cache。

**I2. 同一個模型，batch=1 decode 在 MI300X 上最快多少 tok/s？**
- 上限 ≈ 頻寬 / 每步要讀的 bytes ≈ 5,300 GB/s ÷ 140 GB ≈ 38 tok/s。實際會更低。結論：小 batch decode 看頻寬，不看 TFLOPS。

**I3. 假設 8 張 MI300X 訓練 70B，量到每張卡每秒處理 800 個 token，MFU 是多少？**
- 每張卡 6 × 70e9 × 800 = 3.36e14 FLOP/s = 336 TFLOPS；336 ÷ 1,307（BF16 dense）≈ 26%。這就是筆記 Q7「MFU 只有 25%」的情境。

**I4. 假設用 64 張 MI300X、MFU 40%，訓練 8B 模型 1T token 要多久？**
- 總 FLOPs = 6 × 8e9 × 1e12 = 4.8e22。叢集速度 = 64 × 1,307e12 × 0.4 ≈ 3.35e16 FLOP/s。時間 ≈ 1.43e6 秒 ≈ 16.6 天。

**I5. MI300X 的 BF16 ridge point 是多少？batch=1 decode 落在哪裡？**
- 1,307 TFLOPS ÷ 5.3 TB/s ≈ 247 FLOP/byte。batch=1 decode 每讀 2 B 權重只做 2 FLOP，intensity ≈ 1，遠在左邊（memory-bound）。

**I6. Llama 70B，32K context、batch 8，KV cache 多大？（KV heads 8、head_dim 128、80 層、BF16）**
- 每 token：2 × 80 × 8 × 128 × 2 B = 320 KiB。總共 320 KiB × 32,768 × 8 ≈ 80 GiB（約 86 GB）。可以用 `mem_calc.py --mode infer --context 32768 --batch 8` 驗證。

**I7. 假設 8 卡節點內 all-reduce busbw 是 300 GB/s，每步要同步 14 GB 梯度（7B BF16），通訊要多久？**
- busbw = algbw × 2(N−1)/N，而 algbw = 資料量 ÷ 時間，所以時間 = 資料量 × 2(N−1)/N ÷ busbw = 14 GB × 1.75 ÷ 300 GB/s ≈ 82 ms。這段能否藏在 backward 後面，決定擴展效率。

**I8. checkpoint 存一次 5 分鐘，叢集平均 4 小時故障一次，多久存一次？**
- √(2 × 5 × 240) ≈ 49 分鐘。（學習地圖自我檢查第 6 題）

---

## 反問面試官

選 2–3 題，展現你在乎的是工作本身：

1. 這個職位在台灣主要支援哪些類型的客戶？HPC 中心、雲端業者、企業，比例大概如何？
2. 一個典型 POC 從開始到結束多久？團隊通常幾個人一起做？
3. 新人前三個月的成功標準是什麼？
4. 遇到需要工程團隊修正的問題時，從 field 到總部工程的流程是怎樣的？
5. 團隊內部怎麼分享調校經驗，例如內部知識庫或固定的技術分享？

---

## 兩週練習計畫

每天約 1.5–2 小時。原則：**先做 lab，再練題目，最後用嘴巴講出來（錄音或對鏡子）。**

| 天 | 實作 | 題目 | 口說練習 |
| --- | --- | --- | --- |
| 1 | Lab 01 顯存計算機 | C1、D2、I1、I6 | 用 1 分鐘講 16 B/參數 |
| 2 | Lab 02 microbench | A2、A7、F3、I2、I5 | 用英文解釋 Roofline |
| 3 | 課程 GPU links、Model parallelism | A4、C2、筆記 Q5 | 畫出 TP / PP / DP 放哪層網路 |
| 4 | Lab 05 all-reduce 與 DDP / FSDP | E1、C3、I3、I7 | 講 DDP vs FSDP，帶你量到的數字 |
| 5 | Lab 07 profiling | C7、筆記 Q7 | 講「MFU 25% 怎麼查」 |
| 6 | Lab 06 Slurm（前半：叢集與 all-reduce） | E4、A5 | 講多節點 torchrun 怎麼拿到 MASTER_ADDR |
| 7 | Lab 06 Slurm（後半：requeue 與 drain） | C6、E7、I8 | 講一個 checkpoint / requeue 的 STAR 故事 |
| 8 | Lab 08 推論 benchmark（假伺服器） | D1、D3、D4 | 用英文定義 TTFT、TPOT、goodput |
| 9 | 課程 Inference optimization、筆記 §6 | D5、D6、D7、筆記 Q3、Q4 | 講「64K decode 很慢怎麼拆」 |
| 10 | Lab 09 POC 報告與 TCO | G1、G3、筆記 Q9 | 用 2 分鐘講一份 POC 報告的結論 |
| 11 | 拿到 GPU：Lab 03 Triton、Lab 02 再跑一次 | B2、B3、B5 | 講 kernel fusion |
| 12 | 拿到 GPU：Lab 04 HIPIFY | B1、B4、筆記 Q2 | 講 warp 32 vs 64 的地雷 |
| 13 | 複習：E、F、G 全部 | E2、E5、E6、F1、F2、G2、G4 | 準備 6 個 STAR 故事 |
| 14 | 模擬面試 | 隨機抽 10 題 + 英文自我介紹 | 全程錄影，看自己哪裡卡住 |

沒有 GPU 也能完成第 1–10、13、14 天。GPU 取得方式見 [labs/README.md](labs/README.md#環境準備)。

---

## 相關資源

- [labs/](labs/)：9 個實作 lab
- [NVIDIA-AMD-AI-Stack-Notes.md](NVIDIA-AMD-AI-Stack-Notes.md)：規格、軟體堆疊、筆記 §8.2 的 10 題
- [GPU-Cluster-CUDA-Learning-Map.md](GPU-Cluster-CUDA-Learning-Map.md)：CUDA / ROCm 生態、Slurm、多節點優化、Ultra-Scale Playbook
- [互動課程](https://vic4code.github.io/high-performance-computing/)
