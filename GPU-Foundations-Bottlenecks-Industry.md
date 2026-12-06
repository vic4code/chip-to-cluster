# GPU 底層原理、瓶頸、最佳化取捨與產業地圖

這份筆記搭配[互動課程](https://vic4code.github.io/high-performance-computing/)裡的 8 堂新課：

| 主題 | 互動課 | 本文章節 |
| --- | --- | --- |
| GPU 怎麼算：SM / CU、warp、SIMT、分歧、矩陣單元 | [Inside a GPU](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1) | [§1](#1-gpu-底層原理一千條小跑道) |
| GPU 記憶體階層與延遲隱藏 | [GPU memory](https://vic4code.github.io/high-performance-computing/#/gpu-memory/1) | [§2](#2-gpu-記憶體階層與延遲隱藏) |
| 看懂 NVIDIA / AMD / Intel 產品名稱 | [Decode a GPU product name](https://vic4code.github.io/high-performance-computing/#/product-names/1) | [§3](#3-產品名稱怎麼讀) |
| 一個 GPU 工作會卡在哪裡 | [Where a GPU job waits](https://vic4code.github.io/high-performance-computing/#/bottlenecks/1) | [§4](#4-運算路徑上的瓶頸) |
| 最佳化手段怎麼選、取捨大全 | [Choose an optimization](https://vic4code.github.io/high-performance-computing/#/optimization-playbook/1) | [§5](#5-最佳化手段與取捨大全) |
| Intel、AMD、NVIDIA 的關係 | [Who builds what](https://vic4code.github.io/high-performance-computing/#/vendor-map/1) | [§6](#6-intelamdnvidia-的關係) |
| Benchmark 與排行榜 | [Read the scoreboards](https://vic4code.github.io/high-performance-computing/#/benchmarks/1) | [§7](#7-benchmark-與排行榜) |
| 真實客戶問題與兩家的解法 | [Customer problems](https://vic4code.github.io/high-performance-computing/#/customer-problems/1) | [§8](#8-真實客戶問題nvidia-與-amd-的解法) |

> **數字規則：** 規格數字都附官方來源（查看日期 2026-12-06）。標「示意」的是教學用數字，不是實測。產品與 benchmark 變化很快，報價或面試前請再核對官方頁面。

---

## 1. GPU 底層原理：一千條小跑道

### 1.1 直覺：主廚 vs 團膳生產線

- **CPU** 像幾位頂尖主廚：每位都很會變通（分支預測、亂序執行、大快取），一道複雜的菜做得很快，但人數少。
- **GPU** 像團膳生產線：幾千位廚師，每人只會照口令做同一個動作，但同時做幾千份。只要工作是「很多份資料做同樣的事」（矩陣乘、卷積、attention），生產線的總產量遠勝主廚。
- 所以 CPU 追求**單一工作的延遲**，GPU 追求**總吞吐量**。

### 1.2 晶片地圖：從整顆 GPU 到一條 lane

| 層級 | NVIDIA H100 SXM5 | AMD MI300X |
| --- | --- | --- |
| 大區塊 | GPC（Graphics Processing Cluster） | XCD（Accelerator Complex Die），8 顆 |
| 基本運算單元 | SM（Streaming Multiprocessor），**132 個** | CU（Compute Unit），**304 個**（每顆 XCD 40 個、啟用 38 個） |
| 純量 lane | 每個 SM 128 個 FP32 CUDA core，共 **16,896** | **19,456** 個 stream processor |
| 矩陣單元 | 每個 SM 4 個 Tensor Core，共 **528** | **1,216** 個 Matrix Core |
| 一起執行的一組執行緒 | warp = **32** 條執行緒 | wavefront = **64** 條執行緒（CDNA；RDNA 是 32） |

來源：[NVIDIA Hopper 架構深入解析](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/)、[AMD CDNA 3 白皮書](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf)、[ROCm MI300 架構](https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi300.html)、[ROCm GPU 規格表](https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html)。H100 PCIe 版只有 114 個 SM。

### 1.3 一個 kernel 怎麼被執行

1. **Launch：** `kernel<<<grid, block>>>()` 一次送出一整個 grid，裡面有很多 thread block。
2. **派工：** 硬體把 block 分給各個 SM / CU；一個 block 從頭到尾待在同一個 SM / CU 上，所以 block 內的執行緒可以共用 shared memory（AMD 叫 LDS）並互相同步。
3. **分組：** block 裡的執行緒每 32（NVIDIA）或 64（AMD CDNA）條組成一個 warp / wavefront。
4. **SIMT：** 同一個 warp 的所有 lane 同時執行同一道指令，只是資料不同（Single-Instruction Multiple-Threads）。官方說法：「groups of 32 threads called warps. A warp executes the kernel code in a Single-Instruction Multiple-Threads (SIMT) paradigm」（[CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html)）。

### 1.4 分歧（divergence）：同一個 warp 走不同路

- `if (lane % 2) a(); else b();` 這種寫法讓同一個 warp 一半走 `a`、一半走 `b`。
- 硬體只能一次執行一條路，所以**兩條路依序執行**，不在那條路上的 lane 被遮罩（mask）掉。官方說法：「the warp executes each branch path taken, disabling threads that are not on that path」（[CUDA Programming Guide · advanced kernel programming](https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html)）。AMD 說法：「ALUs still process the full warp, but the result for divergent threads is masked out」（[HIP programming model](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html)）。
- 上面的例子裡，每條路只有一半 lane 在做事，lane 使用率約 50%（示意）。
- **寫 kernel 的原則：** 讓同一個 warp 裡的執行緒走同一條路（例如按 warp 對齊分支條件）。

### 1.5 矩陣單元：Tensor Core / Matrix Core

- 一般 lane 一次做一個乘加；Tensor Core / Matrix Core 一道指令就做一小塊矩陣的乘加（matrix multiply-accumulate）。
- AI 的主要運算是 GEMM（矩陣乘），所以幾乎所有算力都落在矩陣單元上，規格表上的 BF16 / FP8 / FP4 TFLOPS 指的就是它們。
- 精度越低，每道指令能塞越多元素、每次從記憶體搬的 bytes 越少，這就是 FP8、MXFP4 / NVFP4 能加速的原因（代價是準確度，見 §5）。

### 1.6 Occupancy：一個 SM / CU 同時能放幾個 warp

- 每個 SM / CU 的暫存器與 shared memory 是固定的：H100 每個 SM 有 256 KB 暫存器（64K 個 32-bit）、最多 64 個 warp（2,048 條執行緒）；MI300X 每個 CU 有 512 KiB VGPR、64 KB LDS。
- 一個 block 用越多暫存器或 shared memory，能同時駐留的 warp 就越少。
- 駐留的 warp 多，才有「別的 warp 可以切換」來隱藏記憶體延遲（§2.4）。但 occupancy 不是越高越好：有些 kernel 用更多暫存器換更少記憶體存取反而更快，要看 profiler。
- AMD 每個 SIMD 最多駐留幾個 wavefront，官方文件的數字不一致（8 或 10），本文不寫死。

---

## 2. GPU 記憶體階層與延遲隱藏

### 2.1 直覺：抽屜、書架、倉庫

越近越小越快，越遠越大越慢。好的 kernel 會把常用的資料搬到近的地方重複使用。

| 層級 | 誰能用 | H100 SXM5 | MI300X |
| --- | --- | --- | --- |
| 暫存器 | 單一執行緒 | 256 KB / SM | 512 KiB VGPR / CU |
| Shared memory / LDS | 同一個 block | L1 + shared 合計最多 256 KB / SM，shared 最多 228 KB | 64 KB / CU（MI355X 為 160 KB） |
| L2 | 整顆 GPU（AMD 為每顆 XCD） | 50 MB | 每顆 XCD 4 MB |
| Infinity Cache | 整顆 GPU | — | 256 MB |
| HBM | 整顆 GPU | 80 GB HBM3，3.35 TB/s | 192 GB HBM3，5.3 TB/s |

來源：[Hopper Tuning Guide](https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html)、[Hopper 架構深入解析](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/)、[CDNA 3 白皮書](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf)、[CDNA 4 白皮書](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-4-architecture-whitepaper.pdf)、[MI300X data sheet](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf)。

### 2.2 暫存器溢出（spill）

暫存器不夠時，變數被搬到較慢的記憶體，kernel 會明顯變慢。`ncu` / `rocprof-compute` 會顯示 spill。

### 2.3 HBM：頻寬大，但延遲長

CUDA Best Practices Guide 的說法是：存取沒有被快取的 global memory 時，「there are hundreds of clock cycles of memory latency」（[來源](https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html)）。官方沒有給精確的 cycle 數，本文不寫具體數字。

### 2.4 延遲隱藏：一個 warp 在等，換另一個 warp 做

- 一個 warp 發出讀 HBM 的指令後要等幾百個 cycle。
- 如果 SM 上只有這一個 warp，lane 就閒著。
- 如果有很多駐留的 warp，排程器立刻切到一個資料已經到的 warp。官方說法：「the SM switches to execute another warp while memory operations complete」，而且「switching between warps incurs no cost」（[CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html)）。
- 這就是 GPU 用「大量執行緒」而不是「大快取」來對付記憶體延遲的方式，也是 occupancy 重要的原因。
- 和 CPU 對照：CPU 的 context switch 要存暫存器到記憶體（課程第 03 課〈What the operating system does〉）；GPU 每個 warp 的暫存器本來就各自留在 SM 上，所以切換不用搬。

### 2.5 Coalescing：一起讀相鄰的位址

- 同一個 warp 的 32 / 64 條執行緒讀**連續**位址時，硬體合併成少數幾次大的記憶體交易。
- 跳著讀（stride）時要很多次交易，浪費頻寬。
- 寫法上：讓 `threadIdx.x` 對應到最內層、連續的維度。

### 2.6 Tiling：搬一次，用很多次

- 矩陣乘時，把 A、B 的一小塊（tile）先搬進 shared memory / LDS，block 裡所有執行緒重複使用。
- 每個從 HBM 讀進來的 byte 做更多運算，arithmetic intensity 變高，從 memory-bound 往 compute-bound 移動（Roofline，見課程 Memory, bandwidth, and precision 與 labs/02）。

---

## 3. 產品名稱怎麼讀

### 3.1 NVIDIA

| 名稱片段 | 意思 | 例子 |
| --- | --- | --- |
| 字母 | 架構世代 | A = Ampere（A100）、H = Hopper（H100 / H200）、B = Blackwell（B200）、B300 = Blackwell Ultra、L40S = Ada Lovelace |
| 數字 | 同世代裡的等級 / 版本 | H100 → H200（同架構、更大 HBM）；B200 → B300 |
| SXM / PCIe / NVL | 外型與互連 | H100 SXM：模組，NVLink 900 GB/s；H100 NVL：PCIe 雙槽卡，NVLink 600 GB/s |
| G 開頭 | Grace CPU + GPU 的 superchip | GB200 = 1 顆 Grace CPU + 2 顆 Blackwell GPU；GB300 = Grace + Blackwell Ultra |
| NVL72 | 72 顆 GPU 組成一個 NVLink 網域的機櫃 | GB200 NVL72：72 GPU + 36 Grace CPU；Vera Rubin NVL72：72 Rubin GPU + 36 Vera CPU |
| DGX / HGX | NVIDIA 自家整機 / 給 OEM 的 8-GPU 主板 | DGX H100 用 2 顆 Intel Xeon 8480C；DGX B200 用 2 顆 Xeon Platinum 8570 |
| Compute capability | 編譯器看到的硬體版本 | A100 = 8.0、L40S = 8.9、H100 = 9.0、B200 = 10.0、B300 = 10.3 |
| RTX PRO / GeForce | 工作站 / 消費級顯示卡 | RTX PRO 6000 Blackwell：96 GB GDDR7（不是 HBM） |

來源：[H100](https://www.nvidia.com/en-us/data-center/h100/)、[GB200 NVL72](https://www.nvidia.com/en-us/data-center/gb200-nvl72/)、[GB300 NVL72](https://www.nvidia.com/en-us/data-center/gb300-nvl72/)、[Vera Rubin NVL72](https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/)、[DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/)、[DGX H100 user guide](https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html)、[CUDA GPUs](https://developer.nvidia.com/cuda-gpus)、[RTX PRO 6000](https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/)。

### 3.2 AMD

| 名稱片段 | 意思 | 例子 |
| --- | --- | --- |
| Instinct / Radeon / EPYC | 資料中心加速器（CDNA 架構）/ 顯示卡（RDNA）/ 伺服器 CPU | CDNA 專攻 HPC 與 ML，RDNA 專攻繪圖與低延遲運算 |
| MI + 數字 | 世代 | MI300 系列 = CDNA 3；MI350 系列 = CDNA 4；MI400 系列 = 下一代 |
| X / A | X = 純 GPU；A = APU（CPU + GPU 同封裝） | MI300X：純 GPU；MI300A：24 顆 Zen 4 CPU 核心 + 6 顆 XCD，用在 El Capitan |
| 中間數字 | 同世代的版本 | MI325X：MI300X 的 256 GB HBM3E 版本；MI350X（1000 W、氣冷）vs MI355X（1400 W、直接液冷） |
| MI400 家族 | 不同定位 | MI455X / MI450X：前沿 AI（Helios 機櫃 72 顆）；MI430X：主權 AI 與 HPC，最高 288 TFLOPS FP64；MI440X：企業地端 8-GPU（官方尚未公布規格） |
| gfx 編號 | 編譯器目標（LLVM target） | gfx942 = MI300X / MI300A / MI325X；gfx950 = MI350X / MI355X |
| EPYC 世代 | 伺服器 CPU | EPYC 9005 = 第 5 代「Turin」，Zen 5 / Zen 5c，最多 192 核 |

來源：[CDNA 3 白皮書](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf)、[CDNA 4 白皮書](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-4-architecture-whitepaper.pdf)、[MI325X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi325x.html)、[MI400 系列](https://www.amd.com/en/products/accelerators/instinct/mi400.html)、[MI430X](https://www.amd.com/en/products/accelerators/instinct/mi400/mi430x.html)、[ROCm GPU 規格表](https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html)、[HIP hardware implementation](https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html)、[EPYC 9005](https://www.amd.com/en/products/processors/server/epyc/9005-series.html)。

### 3.3 Intel

| 產品 | 意思 |
| --- | --- |
| Xeon 6 | 伺服器 CPU：P-core（Granite Rapids）與 E-core（Sierra Forest）兩種 |
| Gaudi 3 | AI 加速器（來自收購的 Habana Labs）：128 GB HBM2e、3.7 TB/s、24 個 200 Gbps RDMA 網路埠內建在晶片上 |
| Intel GPU D-series（原代號 Crescent Island） | 推論 GPU：Xe3P 架構，LPDDR5X（Intel 自家 PCIe 卡 160 GB，合作夥伴 ODM 卡最多 480 GB）、1.5 TB/s 記憶體頻寬、1.3 PFLOPS FP8、350 W（[2026-10 OCP 新聞稿](https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era)） |
| Jaguar Shores | Intel 的下一代 AI 加速器；Falcon Shores 改為內部測試晶片，不上市 |

來源：[Gaudi 架構文件](https://docs.habana.ai/en/latest/Gaudi_Overview/Gaudi_Architecture.html)、[Intel Xeon 6 新聞稿](https://www.intc.com/news-events/press-releases/detail/1697/intel-accelerates-ai-everywhere-at-computex-2024-redefines)、[Intel FY2024 10-K](https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000009/intc-20241228.htm)。Intel GPU D-series（原 Crescent Island）規格見 [2026-10-12 OCP 新聞稿](https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era)。

---

## 4. 運算路徑上的瓶頸

一個 AI 工作的資料從硬碟出發，一路經過 CPU、PCIe、HBM、運算單元、GPU 之間的連線、網路。**最慢的那一段決定整體速度。**

| 關卡 | 規格量級（官方） | 卡住時的症狀 | 用什麼看 | 訓練 | Prefill | Decode |
| --- | --- | --- | --- | --- | --- | --- |
| 儲存 | 依檔案系統而定 | GPU 週期性閒置、checkpoint 很久 | `iostat`、DataLoader 計時 | 中 | 低 | 低 |
| CPU host | — | kernel 之間有空隙、`.item()` 同步 | `nsys` / `rocprof-sys` 時間軸 | 中 | 中 | 高（小 batch） |
| PCIe | Gen5 x16 每方向 64 GB/s；Gen6 x16 雙向 256 GB/s | H2D / D2H 複製佔時間 | 時間軸上的 memcpy | 低 | 低 | 低 |
| HBM | 3.35 TB/s（H100）、5.3 TB/s（MI300X）、8 TB/s（B200 / MI355X） | 頻寬打滿、算力閒 | `ncu` / `rocprof-compute` Roofline | 中 | 低 | **高** |
| 運算 | BF16 dense：989 TFLOPS（H100）、1,307 TFLOPS（MI300X） | 矩陣單元打滿 | Roofline、MFU | **高** | **高** | 低 |
| Scale-up 連線 | NVLink 4 每 GPU 900 GB/s、NVLink 5 1.8 TB/s；MI300X 7 條 × 128 GB/s Infinity Fabric | TP all-reduce 時間長 | `nccl-tests` / `rccl-tests` busbw | 高（TP） | 中（TP） | 中（TP） |
| Scale-out 網路 | ConnectX-7 400 Gb/s、ConnectX-8 800 Gb/s、Pensando Pollara 400 Gb/s（每張約 50 / 100 GB/s） | 跨節點 DP / PP 慢、尾端延遲 | busbw、交換器計數器 | **高**（多節點） | 低 | 低（除非 PD 分離） |
| 電力與散熱 | MI350X 1000 W 氣冷 vs MI355X 1400 W 液冷 | 時脈下降、效能忽高忽低 | `nvidia-smi` / `amd-smi` 功耗與時脈 | 中 | 中 | 中 |

「低 / 中 / 高」是教學上的判斷，不是量測。PCIe 數字來源：[Hopper 架構深入解析](https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/)（Gen5）、[Blackwell Ultra 介紹](https://developer.nvidia.com/blog/inside-nvidia-blackwell-ultra-the-chip-powering-the-ai-factory-era/)（Gen6）；NVLink：[NVLink 頁面](https://www.nvidia.com/en-us/data-center/nvlink/)；Infinity Fabric：[MI300X data sheet](https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf)；NIC：[DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/)、[ConnectX-8 SuperNIC](https://www.nvidia.com/en-us/networking/products/ethernet/supernic/)、[Pollara 400 product brief](https://www.amd.com/en/products/network-interface-cards/pensando.html)；TFLOPS 見 [NVIDIA-AMD-AI-Stack-Notes.md §1.1](NVIDIA-AMD-AI-Stack-Notes.md#11-nvidia-vs-amd-資料中心主力-gpu-世代對照表)。

**記法：** 訓練看算力與網路；prefill 看算力；小 batch decode 看 HBM 頻寬（每產生一個 token 都要把權重讀一遍）。

---

## 5. 最佳化手段與取捨大全

### 5.1 決策流程：先量，再分類，再選手段

```mermaid
flowchart TD
  M[錄時間軸 + Roofline] --> Q1{GPU 有空檔?}
  Q1 -- 有 --> H[Host / 閒置瓶頸]
  Q1 -- 沒有 --> Q2{通訊佔比高?}
  Q2 -- 是 --> C[通訊瓶頸]
  Q2 -- 否 --> Q3{HBM 頻寬打滿、算力閒?}
  Q3 -- 是 --> B[記憶體頻寬瓶頸]
  Q3 -- 否 --> Q4{矩陣單元打滿?}
  Q4 -- 是 --> F[算力瓶頸]
  Q4 -- 否 --> L[延遲 / occupancy 問題]
  M --> Q5{裝不下?}
  Q5 -- 是 --> K[容量瓶頸]
```

### 5.2 取捨大全

| 瓶頸 | 手段 | 換到什麼 | 付出什麼 | 適合的目標 |
| --- | --- | --- | --- | --- |
| Host / 閒置 | CUDA Graph / HIP Graph | 去掉每個 kernel 的 launch 開銷 | 形狀要固定、記憶體預先配置、除錯較難 | 延遲 |
| | 非同步資料載入、pinned memory | GPU 不等資料 | CPU 記憶體與核心 | 吞吐 |
| | 加大 batch | 每次 launch 做更多事 | 顯存、單一請求延遲變長 | 吞吐、成本 |
| 記憶體頻寬 | Kernel fusion（例如 FlashAttention） | 少讀寫 HBM | 開發成本、需要專用 kernel | 延遲、吞吐 |
| | 降精度權重（FP8、INT4、MXFP4 / NVFP4） | 每個 token 讀的 bytes 少 | 準確度風險，要驗證 | 延遲、成本 |
| | FP8 KV cache | 長 context 讀得少、放得多 | 準確度風險 | 吞吐、成本 |
| | Continuous batching | 讀一次權重給更多 token 用 | 每個使用者的 TPOT 變差 | 吞吐、成本 |
| | Speculative decoding | 一次驗證多個 token | 草稿模型成本；接受率低或大 batch 時沒好處 | 延遲 |
| 算力 | FP8 / FP4 矩陣運算 | 每秒更多 FLOPs | 準確度、需要 scaling 策略 | 吞吐、成本 |
| | 對齊矩陣形狀（64 / 128 倍數）、用 hipBLASLt / cuBLASLt | 吃到最快的 kernel | 模型或 batch 形狀受限 | 全部 |
| 通訊 | 算傳重疊（DDP bucket、FSDP prefetch） | 通訊藏在計算後面 | 顯存、調參 | 吞吐 |
| | TP 只放節點內、拓樸感知排程 | 走最快的連線 | 平行策略受限 | 全部 |
| | 加大 batch / 梯度累積 | 通訊次數變少 | 收斂行為改變、要調學習率 | 吞吐 |
| 容量 | ZeRO / FSDP | 模型狀態切成 1/N | 每層 all-gather 的通訊 | 能跑起來 |
| | Activation recompute | activation 顯存大降 | 多約一次 forward 的計算 | 能跑起來 |
| | Offload 到 CPU / NVMe | 放得下更大的模型 | 很慢，受 PCIe 限制 | 能跑起來、成本 |
| | PagedAttention、前綴共用 | KV cache 不浪費、可重用 | 實作複雜度 | 吞吐、成本 |
| | 換大 HBM 的卡（192 / 288 GB） | 少卡、少 TP、少跨節點 | 硬體採購 | 成本、延遲 |

主要來源：[FlashAttention](https://arxiv.org/abs/2205.14135)、[ZeRO](https://arxiv.org/abs/1910.02054)、[PagedAttention / vLLM](https://arxiv.org/abs/2309.06180)、[Speculative decoding](https://arxiv.org/abs/2211.17192)、[Reducing activation recomputation](https://arxiv.org/abs/2205.05198)、[PyTorch CUDA semantics（CUDA Graphs）](https://docs.pytorch.org/docs/stable/notes/cuda.html)、[PyTorch activation checkpointing](https://docs.pytorch.org/docs/stable/checkpoint.html)。

### 5.3 三條取捨規則

1. **延遲 vs 吞吐：** batch 越大總吞吐越高，但每個請求越慢。先問 SLA，再在 SLA 內找最大吞吐（goodput）。
2. **速度 vs 準確度：** 所有降精度手段都要過準確度關卡：公開 benchmark + 客戶自己的黃金測資，敏感層保留高精度。
3. **效能 vs 工程成本：** 先用現成的函式庫與設定（容器、flag），再考慮手寫 kernel。客戶的時程通常比最後 5% 的效能重要。

---

## 6. Intel、AMD、NVIDIA 的關係

### 6.1 一張表看誰做什麼

| 層 | Intel | AMD | NVIDIA |
| --- | --- | --- | --- |
| CPU | Xeon（x86） | EPYC（x86） | Grace（Arm Neoverse V2，每顆 72 核；Grace CPU Superchip 兩顆共 144 核）、Vera（Olympus 核心，Arm 相容） |
| GPU / 加速器 | Gaudi 3；Crescent Island、Jaguar Shores | Instinct MI300 / MI350 / MI400 | H100 / H200、B200 / B300、Rubin |
| 網路 | Ethernet E830（最高 200GbE） | Pensando：Pollara 400 AI NIC、Salina DPU、Vulcano | Mellanox：InfiniBand Quantum、Spectrum-X Ethernet、ConnectX、BlueField |
| 製造 | 自有晶圓廠，對外開放 Intel Foundry | TSMC（MI300X：5nm + 6nm；MI355X：3nm + 6nm） | TSMC（Blackwell：4NP） |
| 軟體 | — | ROCm / HIP | CUDA / CUDA-X |
| Scale-up 標準 | UALink 成員 | UALink 成員 | NVLink、NVLink Fusion |

### 6.2 競爭與合作同時存在

- **x86 是 Intel 和 AMD 共有的：** 2009 年雙方和解並簽了新的專利交叉授權，Intel 付給 AMD 12.5 億美元；AMD 的 10-K 至今仍列出這份協議，並寫明 x86 指令集由 Intel 控制。
- **NVIDIA 的伺服器常用 Intel CPU：** DGX H100 和 DGX B200 的 host CPU 都是 Intel Xeon。
- **NVIDIA 投資 Intel：** 2025-09-18 宣布合作（Intel 做整合 NVIDIA RTX GPU chiplet 的 x86 SoC，以及支援 NVLink 的客製 x86 CPU），50 億美元的入股在 2025-12-26 完成。
- **AMD 與 Intel 一起推 UALink**，對上 NVIDIA 的 NVLink / NVLink Fusion；乙太網路陣營有 Ultra Ethernet Consortium。
- **大家都靠 TSMC**（Intel 自己也有晶圓廠）。

### 6.3 重要交易時間軸

| 年份 | 事件 |
| --- | --- |
| 2006 | AMD 完成收購 ATI（約 54 億美元）→ AMD 有了 GPU |
| 2009 | Intel 與 AMD 和解、簽交叉授權 |
| 2019 | Intel 收購 Habana Labs（約 20 億美元）→ Gaudi |
| 2020 | NVIDIA 完成收購 Mellanox（70 億美元）→ InfiniBand、網卡 |
| 2022 | NVIDIA 收購 Arm 因監管問題終止；AMD 完成收購 Xilinx、Pensando（約 19 億美元） |
| 2024 | AMD 完成收購 Silo AI（約 6.65 億美元）；NVIDIA 宣布收購 Run:ai |
| 2025 | AMD 完成收購 ZT Systems，之後把製造部門賣給 Sanmina；美國政府投資 Intel 89 億美元；SoftBank 投資 Intel 20 億美元；NVIDIA 投資 Intel 50 億美元 |
| 2026 | NVIDIA 將 Run:ai 平台開源；UALink 2.0 規格通過 |

來源：[AMD–Intel 和解新聞稿](https://ir.amd.com/news-events/press-releases/detail/321/amd-and-intel-announce-settlement-of-all-antitrust-and-ip-disputes)、[AMD FY2025 10-K](https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000018/amd-20251227.htm)、[AMD 收購 ATI](https://ir.amd.com/financial-information/sec-filings/content/0001193125-06-217735/dex991.htm)、[Xilinx](https://ir.amd.com/news-events/press-releases/detail/1047/amd-completes-acquisition-of-xilinx)、[Pensando](https://ir.amd.com/news-events/press-releases/detail/1071/amd-expands-data-center-solutions-capabilities-with-acquisition-of-pensando)、[Silo AI](https://ir.amd.com/news-events/press-releases/detail/1210/amd-completes-acquisition-of-silo-ai-to-accelerate-development-and-deployment-of-ai-models-on-amd-hardware)、[ZT Systems](https://newsroom.amd.com/news/amd-completes-acquisition-of-zt-systems/)、[Sanmina](https://ir.amd.com/news-events/press-releases/detail/1263/amd-completes-divestiture-of-zt-systems-data-center-infrastructuremanufacturing-business-to-sanmina)、[Mellanox](https://nvidianews.nvidia.com/news/nvidia-completes-acquisition-of-mellanox-creating-major-force-driving-next-gen-data-centers)、[Arm 終止](https://nvidianews.nvidia.com/news/nvidia-and-softbank-group-announce-termination-of-nvidias-acquisition-of-arm-limited)、[NVIDIA–Intel 合作](https://nvidianews.nvidia.com/news/nvidia-and-intel-to-develop-ai-infrastructure-and-personal-computing-products)、[Intel 8-K（NVIDIA 入股完成）](https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000204/intc-20251226.htm)、[Habana](https://www.intc.com/news-events/press-releases/detail/30/intel-acquires-artificial-intelligence-chipmaker-habana-labs)、[美國政府投資](https://www.intc.com/news-events/press-releases/detail/1748/intel-and-trump-administration-reach-historic-agreement-to)、[SoftBank](https://group.softbank/en/news/press/20250819)、[Run:ai](https://blogs.nvidia.com/blog/runai/)、[Run:ai 開源](https://developer.nvidia.com/blog/nvidia-runai-is-now-open-source-as-part-of-nvidia-dsx-ai-factory-platform/)、[UALink 2.0](https://ualinkconsortium.org/wp-content/uploads/2026/04/UALink-2.0-Specification-PR_FINAL.pdf)、[Blackwell（TSMC 4NP）](https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/)、[MI355X](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html)、[MI300X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html)、[Grace](https://www.nvidia.com/en-us/data-center/grace-cpu/)、[Vera](https://www.nvidia.com/en-us/data-center/vera-cpu/)、[Pensando](https://www.amd.com/en/products/network-interface-cards/pensando.html)、[Intel E830](https://www.intc.com/news-events/press-releases/detail/1728/intel-unveils-leadership-ai-and-networking-solutions-with)、[Ultra Ethernet](https://ultraethernet.org/)、[NVLink Fusion](https://www.nvidia.com/en-us/data-center/nvlink-fusion/)。

---

## 7. Benchmark 與排行榜

| 名稱 | 誰辦 | 量什麼 | 最新可確認的版本（2026-12-06） |
| --- | --- | --- | --- |
| MLPerf Training | MLCommons | 訓練到指定品質的時間（time-to-train）；Closed / Open 兩個 division | v6.1（2026-11）：24 個組織，含 AMD、NVIDIA |
| MLPerf Inference | MLCommons | Offline、Server / Interactive（有 TTFT / TPOT 限制，例如 Llama2-70B interactive 為 450 ms / 40 ms）、SingleStream、MultiStream | v6.1（2026-09）：30 個組織，含 AMD、Intel |
| InferenceX（原 InferenceMAX） | SemiAnalysis，開源 | 每 GPU 吞吐 vs 每使用者 tok/s、每百萬 token 成本、每 MW token 數；每晚自動跑 | 2026-11 的結果涵蓋 B200、B300、GB200、MI355X |
| TOP500 | top500.org | HPL（解稠密線性方程組）FP64 效能 | 2026-11：#1 LineShine（只用 CPU，2.198 EF/s）、#2 El Capitan（AMD MI300A，1.809 EF/s） |
| Green500 | top500.org | 每瓦 GFLOPS | 2026-11：#1 KAIROS（NVIDIA GH200，73.28 GF/W） |
| HPCG | hpcg-benchmark.org | 比 HPL 更接近真實 HPC 程式的記憶體與通訊行為 | 2026-11：#1 LineShine（22.00 PF/s） |
| HPL-MxP | hpl-mxp.org | 混合精度（AI 類運算）的 HPL | 2026-11：#1 El Capitan（16.7 EF/s） |
| SPEC CPU 2017 / SPECpower | SPEC | CPU 運算效能 / 伺服器功耗效能 | — |
| STREAM | U. Virginia | 可持續的記憶體頻寬 | — |
| Artificial Analysis | 獨立公司 | AI 模型、API 端點與硬體系統的效能與價格 | — |
| LMArena（Arena） | 獨立平台 | **模型品質**，不是硬體 | — |

### 怎麼公平地讀

1. **同模型、同精度、同軟體版本**才能比。
2. **正規化：** 每 GPU、每瓦、每美元。8 卡和 72 卡的總數不能直接比。
3. **Closed division** 比的是系統；Open division 允許改模型。
4. **看誰送的：** MLPerf 成績是各家自己提交的，大家都挑最好的配置；有些廠商沒參加某些項目。
5. **看 SLA：** 推論要看在延遲限制內的 goodput，不是無限制的最大吞吐。
6. **benchmark 不等於客戶的工作負載：** POC 一定要用客戶的模型與流量。

來源：[MLPerf Inference 規則](https://raw.githubusercontent.com/mlcommons/inference_policies/master/inference_rules.adoc)、[MLPerf Training 規則](https://raw.githubusercontent.com/mlcommons/training_policies/master/training_rules.adoc)、[Inference v6.1](https://mlcommons.org/2026/09/mlperf-inference-v6-1-results/)、[Training v6.1](https://mlcommons.org/2026/11/mlperf-training-v6-1-results/)、[InferenceMAX 發表文](https://newsletter.semianalysis.com/p/inferencemax-open-source-inference)、[InferenceX repo](https://github.com/SemiAnalysisAI/InferenceX)、[TOP500 2026-11](https://top500.org/lists/top500/2026/11/)、[Green500 2026-11](https://top500.org/lists/green500/2026/11/)、[HPL-MxP 2026-11](https://top500.org/lists/top500/2026/11/highs/)、[HPL](https://top500.org/project/linpack/)、[HPCG](https://www.hpcg-benchmark.org/)、[HPL-MxP](https://hpl-mxp.org/)、[SPEC CPU 2017](https://www.spec.org/cpu2017/Docs/overview.html)、[SPECpower](https://www.spec.org/power_ssj2008/)、[STREAM](https://www.cs.virginia.edu/stream/ref.html)、[Artificial Analysis 方法](https://artificialanalysis.ai/methodology)、[Arena](https://lmarena.ai/about)。

---

## 8. 真實客戶問題：NVIDIA 與 AMD 的解法

| 客戶遇到的問題 | 根本原因 | NVIDIA 的解法 | AMD 的解法 | FAE 怎麼證明 |
| --- | --- | --- | --- | --- |
| 程式綁在 CUDA 上 | 自寫 kernel、CUDA 專用函式庫 | 留在 CUDA / CUDA-X | HIPIFY 自動轉換 + ROCm；純 PyTorch 通常不用改 | POC：跑通、比對結果、量效能（labs/04） |
| 模型或 KV cache 裝不下 | 參數多、長 context | 量化（TensorRT-LLM）、Dynamo 把 KV 快取延伸到較便宜的儲存層 | 大 HBM（MI355X 288 GB）、Quark 量化 | 顯存估算（labs/01）+ 準確度回歸 |
| GPU 使用率低 | 排程不佳、資源被占著不用 | Run:ai（已開源）、Base Command Manager | AMD Resource Manager（配額與閒置資源再分配） | 使用率儀表板、排隊時間 |
| 推論成本太高 | SLA 下的 goodput 低 | NIM 微服務、Dynamo、TensorRT-LLM | Enterprise AI Suite 的 AIMs（預先調好的推論容器）、AITER、vLLM / SGLang | 每百萬 token 成本（labs/08、09） |
| 大規模訓練 | 平行策略與穩定性 | NeMo、DGX SuperPOD 參考架構 | Primus、Helios 機櫃參考設計 | MFU、time-to-train |
| GPU / 節點故障 | 規模大必然壞 | DCGM 健康檢查、Mission Control 自動復原 | ROCm Validation Suite、Device Metrics Exporter、GPU Operator | 故障偵測與恢復時間（labs/06） |
| 網路壅塞 | 大量 all-reduce、多租戶 | Spectrum-X、InfiniBand、BlueField DPU | Pollara 400（UEC-ready AI NIC）、Vulcano | busbw、尾端延遲（labs/05） |
| 多租戶共用 / K8s | 一張大卡給小工作太浪費 | MIG 切分、GPU Operator | 分區模式（CPX 把每顆 XCD 當一張 GPU、NPS 記憶體分區）、SR-IOV（MxGPU）、AMD GPU Operator | 每租戶隔離與使用率 |
| 量化後準確度下降 | 降精度誤差 | TensorRT-LLM / NVFP4 校準 | Quark（MXFP4、FP8） | 黃金測資 + LLM-as-a-judge |
| 電力與散熱上限 | 機房每櫃功率有限 | Mission Control 管電力與冷卻 | MI350X 氣冷 1000 W / MI355X 液冷 1400 W 兩種選擇 | 每櫃 tok/s/kW（labs/09） |

**FAE 的通用流程：** 聽懂問題 → 在 POC 環境重現 → 量測並找出瓶頸 → 提出方案與取捨 → 用數字證明，寫成報告。

來源：[NVIDIA AI Enterprise](https://www.nvidia.com/en-us/data-center/products/ai-enterprise/)、[NIM](https://www.nvidia.com/en-us/ai-data-science/products/nim-microservices/)、[Dynamo](https://www.nvidia.com/en-us/ai/dynamo/)、[TensorRT-LLM](https://developer.nvidia.com/tensorrt-llm)、[NeMo](https://www.nvidia.com/en-us/ai-data-science/products/nemo/)、[Base Command Manager](https://www.nvidia.com/en-us/data-center/base-command-manager/)、[Run:ai](https://www.nvidia.com/en-us/software/run-ai/)、[Mission Control](https://www.nvidia.com/en-us/data-center/mission-control/)、[DCGM](https://developer.nvidia.com/dcgm)、[MIG](https://www.nvidia.com/en-us/technologies/multi-instance-gpu/)、[Spectrum-X](https://www.nvidia.com/en-us/networking/spectrumx/)、[BlueField](https://www.nvidia.com/en-us/networking/products/data-processing-unit/)、[DGX SuperPOD](https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/index.html)、[CUDA-X](https://developer.nvidia.com/gpu-accelerated-libraries)、[ROCm](https://www.amd.com/en/products/software/rocm.html)、[HIPIFY](https://rocm.docs.amd.com/projects/HIPIFY/en/latest/)、[Enterprise AI Suite](https://www.amd.com/en/developer/resources/enterprise-ai-suite.html)、[AMD Resource Manager](https://rocm.blogs.amd.com/software-tools-optimization/amd-resource-manager/README.html)、[Quark](https://quark.docs.amd.com/latest/)、[AITER](https://github.com/ROCm/aiter)、[Primus](https://github.com/AMD-AGI/Primus)、[AMD GPU Operator](https://instinct.docs.amd.com/projects/gpu-operator/en/latest/)、[MI300X 分區](https://instinct.docs.amd.com/projects/amdgpu-docs/en/latest/gpu-partitioning/mi300x/overview.html)、[SR-IOV / MxGPU](https://instinct.docs.amd.com/projects/virt-drv/en/latest/)、[RVS](https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/)、[Device Metrics Exporter](https://instinct.docs.amd.com/projects/device-metrics-exporter/en/latest/)、[Helios](https://www.amd.com/en/products/rackscale-solutions/helios.html)。

---

## 9. 自我檢查

1. H100 SXM5 有 132 個 SM、每個 SM 128 個 FP32 core。一共有多少個 FP32 core？為什麼這個數字不能直接換算成 AI 算力？
2. 一個 warp 遇到 `if/else`，一半 lane 走 if、一半走 else，lane 使用率大約多少？怎麼改寫？
3. 為什麼 GPU 切換 warp 不用像 CPU context switch 那樣存暫存器？
4. MI355X 和 MI350X 都是 CDNA 4、都是 288 GB，差在哪裡？客戶的機房只有氣冷，你推薦哪一個？
5. 小 batch decode 很慢，最可能卡在 §4 的哪一關？給兩個手段並說出各自的代價。
6. 客戶拿 TOP500 第一名問你「為什麼 #1 不是 GPU 系統」，你怎麼回答？HPL-MxP 的結果又說明了什麼？
