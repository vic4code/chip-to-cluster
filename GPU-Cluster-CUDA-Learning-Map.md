# GPU 叢集與 CUDA / ROCm 生態學習地圖

> 搭配互動課程第 5 章「Clusters at scale」：
> [14 · Inside the package](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1) ·
> [15 · Slurm GPU cluster](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1) ·
> [16 · Optimize a multi-node job](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1)
>
> 前置閱讀：[NVIDIA vs AMD AI Stack 筆記](NVIDIA-AMD-AI-Stack-Notes.md)（產品、平行化、訓練與推論優化）。
> 本頁的圖都是課程自己畫的示意圖（不按比例），不是廠商照片；規格數字附官方連結，查看日期 2026-12-05。
> 標示「示意」的時間與數字是教學用例子，不是實測。

## 目錄

1. [一張圖看懂 CUDA 與 ROCm 生態](#1-一張圖看懂-cuda-與-rocm-生態)
2. [學習路線：書、教程與官方資源](#2-學習路線書教程與官方資源)
3. [產品對照圖：封裝、節點、機櫃](#3-產品對照圖封裝節點機櫃)
4. [在 Slurm 上部署 GPU 叢集](#4-在-slurm-上部署-gpu-叢集)
5. [多節點優化清單](#5-多節點優化清單)
6. [自我檢查與面試題](#6-自我檢查與面試題)
7. [來源](#7-來源)

---

## 1. 一張圖看懂 CUDA 與 ROCm 生態

生活比喻：GPU 像一座大型中央廚房。**框架**（PyTorch）是點菜單，**函式庫**是預先寫好的標準食譜（GEMM、attention、通訊），**編譯器與 runtime** 把食譜翻成廚師聽得懂的指令，**驅動**負責排班、把工作送進廚房，**硬體**就是爐台（Tensor Core / Matrix Core）和冰箱（HBM）。

```mermaid
flowchart TB
  subgraph App["應用 / 框架"]
    PT["PyTorch · JAX · vLLM · SGLang"]
  end
  subgraph Lib["函式庫"]
    N1["NVIDIA: cuBLAS/cuBLASLt · cuDNN · CUTLASS · Transformer Engine · NCCL · NVSHMEM · TensorRT"]
    A1["AMD: rocBLAS/hipBLASLt · MIOpen · Composable Kernel · AITER · RCCL · rocSHMEM · MIGraphX"]
  end
  subgraph Prog["程式模型 / 編譯器"]
    N2["CUDA C++ · nvcc · PTX · Triton"]
    A2["HIP C++ · amdclang++/hipcc · AMDGPU ISA · Triton"]
  end
  subgraph Drv["Runtime / 驅動"]
    N3["CUDA runtime + driver API · nvidia.ko"]
    A3["HIP runtime · ROCr · amdgpu"]
  end
  subgraph HW["硬體"]
    N4["SM · Tensor Core · HBM · NVLink"]
    A4["CU · Matrix Core · HBM · Infinity Fabric"]
  end
  App --> Lib --> Prog --> Drv --> HW
```

| 層 | NVIDIA（CUDA） | AMD（ROCm） | 一句話 |
| --- | --- | --- | --- |
| 寫 kernel | CUDA C++、`nvcc` | HIP C++、`hipcc` / `amdclang++` | HIP 的 API 幾乎一對一對應 CUDA，`hipify-perl` / `hipify-clang` 可自動轉 |
| Python kernel | Triton、CuPy、Numba、cuda-python | Triton（ROCm 後端）、CuPy（ROCm 版） | 先學 Triton，兩家通用 |
| 矩陣運算 | cuBLAS / cuBLASLt、CUTLASS | rocBLAS / hipBLASLt、Composable Kernel | LLM 的時間大多花在 GEMM |
| DL 原語 | cuDNN、Transformer Engine | MIOpen、AITER、Primus-Turbo | attention、norm、FP8 GEMM |
| 平行演算法 | CCCL（Thrust / CUB） | rocThrust / hipCUB / rocPRIM | scan、sort、reduce |
| 多 GPU 通訊 | NCCL、NVSHMEM | RCCL、rocSHMEM | RCCL 讀同名的 `NCCL_*` 環境變數 |
| 推論引擎 | TensorRT、TensorRT-LLM、Dynamo | MIGraphX、vLLM / SGLang（ROCm） | 詳見 AI Stack 筆記第 7 章 |
| 分析工具 | Nsight Systems、Nsight Compute、compute-sanitizer | `rocprofv3`、rocprof-sys、rocprof-compute、`amd-smi` | 先 timeline，再單一 kernel |
| 叢集健康 | DCGM（`dcgmi diag`）、`nvidia-smi` | ROCm Validation Suite（`rvs`）、`amd-smi` | 上工前先體檢 |

**移植時最常踩的三個坑**

1. **Warp 32 vs Wavefront 64**：CDNA 的 wavefront 是 64 條 lane，寫死 32 的 warp shuffle、ballot、shared memory bank 假設都要改。
2. **硬編碼的 tile 大小**：為 SM 調好的 tile 不一定適合 CU 的 LDS 大小與 Matrix Core 形狀，要重新 autotune。
3. **函式庫缺口**：先確認 cuDNN / CUTLASS 呼叫在 MIOpen / CK / hipBLASLt 是否有對應；沒有時用 Triton 重寫通常最快。

---

## 2. 學習路線：書、教程與官方資源

### 2.1 四週計畫（每週 6–8 小時）

| 週 | 目標 | 做什麼 | 產出 |
| --- | --- | --- | --- |
| 1 | 看懂 GPU 怎麼執行 | 讀 PMPP 第 1–5 章；在課程跑 [lesson 04–06](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1)（GPU 底層原理）、[08](https://vic4code.github.io/high-performance-computing/#/gpu/1)、[09](https://vic4code.github.io/high-performance-computing/#/stack/1) | 寫出 vector add 與 reduction，量出有效頻寬 |
| 2 | 用 profiler 找瓶頸 | hello-gpu 的 profiling 與 roofline 章節；Nsight Compute 或 `rocprof-compute` | 一張 roofline 圖：你的 kernel 是記憶體受限還是計算受限 |
| 3 | 優化經典算子 | softmax → GEMM → attention（HIP / Triton 或 CUDA / Triton 任選） | naive 與優化版的時間、頻寬、FLOPS 對照表 |
| 4 | 走到多節點 | 課程 [16](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1)、[14](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1)、[25](https://vic4code.github.io/high-performance-computing/#/datacenter/1)–[27](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1)；[Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook) 的 DP / TP / PP 章節；本頁第 4–5 節；跑 nccl-tests 或 rccl-tests | 一份 2 節點的 sbatch、busbw 量測紀錄，以及用「三步找配置」為一個 70B 模型選出的平行化組合 |

### 2.2 書單（取自 awesome-cuda-books，MIT 授權清單，依程度排列）

| 程度 | 書 | 為什麼讀 |
| --- | --- | --- |
| 入門 | *CUDA by Example*（Sanders & Kandrot, 2010） | 短、全是範例，第一本 |
| 入門 | *Learn CUDA Programming*（Han & Sharma, 2019） | CUDA 10+ 範例，有 GitHub repo |
| 核心 | *Programming Massively Parallel Processors*（Kirk & Hwu 等, 2022） | GPU 架構與平行演算法的教科書；清單標 3rd edition，連結的 2022 年版（ISBN 0323912311）一般稱為第 4 版，買之前核對版次 |
| 實務 | *Professional CUDA C Programming*（Cheng, Grossman & McKercher, 2014） | streams、多 GPU、函式庫與效能陷阱 |
| 實務 | *Programming in Parallel with CUDA*（Ansorge, 2022） | 現代 C++ 與科學計算例子 |
| 實務 | *CUDA for Deep Learning*（Arledge, 2025） | 從第一個 kernel 到 Flash Attention，搭配 Nsight Compute |
| 進階 | *The CUDA Handbook*（Wilt, 2013） | API 與底層細節的參考書 |
| Python | *Hands-On GPU Programming with Python and CUDA*（Tuomanen, 2018） | Numba、CuPy |

書會過時，永遠搭配最新的 [CUDA C++ Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/) 或 [ROCm 文件](https://rocm.docs.amd.com/)。

### 2.3 hello-gpu（Datawhale，CC BY-NC-SA 4.0）

- 以 **AMD Radeon RX 9070 XT + ROCm 10.0 + Ubuntu 24.04** 為實驗平台，路線是「硬體 → Profiling → 算子 → Agent」。
- 六類算子：Element-wise、Reduction、Softmax、GEMM、Attention、RMSNorm，每個都走 HIP 與 Triton 兩條路線，先有正確基線再優化。
- 強調「測量 → 定位 → 修改 → 再測」，最後做一個自動做 profiling、改碼、benchmark 的算子優化 Agent。
- **不涵蓋多 GPU 與叢集**，所以叢集部分要接本頁第 4–5 節。
- 授權是非商業、相同方式分享：可以學、可以引用，但不要把內容搬進商業教材。

### 2.4 GPU Gems 2 · Chapter 35「GPU Program Optimization」

2005 年 Cliff Woolley 寫的，早於 CUDA，但原則到今天仍成立：

1. **先 profile，找出真正的瓶頸**再動手，不要憑感覺優化。
2. **讓資料平行**：每個元素的工作彼此獨立，GPU 才能同時跑大量執行緒；也利用指令層平行（ILP）。
3. **把計算放到頻率最低的地方**：能在每個 batch 算一次的，不要在每個像素或元素算一次（今天的說法：把常數提到 kernel 外、把可預先算的放到前處理）。
4. **避免內層迴圈分支**：分支會讓同一個 warp / wavefront 的 lane 分流執行，浪費算力。

對照今天的工具：第 1 點對應 Nsight / rocprof，第 2 點對應 occupancy 與 ILP，第 4 點對應 warp divergence 指標。

### 2.5 AMD 官方資源

| 資源 | 用途 |
| --- | --- |
| [ROCm 產品頁](https://www.amd.com/en/products/software/rocm.html) | ROCm 是開放軟體堆疊：程式模型、工具、編譯器、函式庫、runtime；可用容器、Kubernetes、Slurm 部署 |
| [ROCm for HPC](https://www.amd.com/en/products/software/rocm/hpc.html) | HPC 應用、函式庫與部署 |
| [ROCm 文件](https://rocm.docs.amd.com/) | 安裝、相容性矩陣、各函式庫與 profiler |
| [AMD Instinct 文件](https://instinct.docs.amd.com/latest/) | MI300 / MI350 系列系統調校、驗證與叢集指南 |
| [AMD Developer Central](https://www.amd.com/en/developer.html) | AI Developer Program、雲端試用、技術文章入口 |
| [AMD AI Academy](https://developer.amd.com/amd-ai-academy) | 課程與認證路線 |
| [ROCm Primus](https://github.com/AMD-AGI/Primus) | AMD 的大規模訓練框架（對照 NVIDIA NeMo） |

### 2.6 The Ultra-Scale Playbook（Hugging Face nanotron 團隊）

[The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook) 是一本免費線上書（也有 PDF），把多 GPU 訓練從一張卡講到上千張卡，每一招都有互動圖和實測數據。它補的正好是 hello-gpu 沒講的「多 GPU 與叢集」那一段。

- **規模**：作者跑了 4,100 多個分散式實驗（含測試超過 16k 次），最多 512 張 GPU，叢集是 1–64 台 8×H100 節點。
- **章節順序**：單卡記憶體（權重、梯度、optimizer、activation）→ activation recomputation、gradient accumulation → DP 與 ZeRO-1/2/3 → TP 與 Sequence Parallel → Context Parallel（Ring / Zig-Zag Ring Attention）→ Pipeline Parallel（AFAB、1F1B、interleaved、Zero Bubble、DualPipe）→ Expert Parallel → 5D 平行總整理 → 找最佳配置 → GPU 底層（kernel fusion、FlashAttention、混合精度）。
- **附錄**很適合面試前複習：A0 平行程式速成（collective 原語）、A1 分散式訓練 profiling、A2 LLM 訓練的典型數量級、A3 計算與通訊重疊的數學。
- **程式碼**：教學用的 [Picotron](https://github.com/huggingface/picotron)（每個概念一個短檔案）和正式用的 [Nanotron](https://github.com/huggingface/nanotron)。

**書裡的「三步找配置」**（摘要，詳見原文 *Finding the Best Training Configuration*）

1. **先塞進記憶體**：10B 以下，單一手法（TP 或 ZeRO-3 加 full recompute）在 8 張卡上就夠；10B–100B 用 TP=8 搭配 PP 或 ZeRO-3，或純 ZeRO-3；到 512 張以上純 ZeRO-3 的通訊開始吃虧，改成 DP 搭配 TP 或 PP；1024 張以上可考慮 TP=8 + ZeRO-2 + PP。超長序列加 CP、MoE 加 EP，都放在節點之間。
2. **湊到目標 global batch size**：太小就加 DP 或 gradient accumulation（長序列可用 CP）；太大就把 DP 換成其他平行方式。
3. **提高吞吐量**：TP 加到接近一台節點的 GPU 數（用節點內的高速連線），ZeRO-3 擴 DP，DP 通訊成瓶頸時改用 PP，一次只調一個維度，並試不同 micro-batch size。

**和本頁第 4–5 節的關係**：書中〈Lessons learned on benchmarking〉寫到在 Slurm 上大量跑實驗時遇到的真實問題：PyTorch process 沒清乾淨、Slurm 強制終止 job 造成節點故障、job 卡住不動，最後花很多時間在縮短叢集重啟時間、讀 NCCL debug log、研究 CUDA memory allocator。這正是第 4.5 節（健康檢查、drain、requeue）和第 5.5 節（goodput）要防的事。

---

## 3. 產品對照圖：封裝、節點、機櫃

### 3.1 單顆 GPU：一顆大晶片 vs 多個小晶片

![H100 vs MI300X 封裝示意](docs/img/package-h100-vs-mi300x.png)

![B200 vs MI355X 封裝示意](docs/img/package-b200-vs-mi355x.png)

| | H100 SXM | MI300X | B200 | MI355X |
| --- | --- | --- | --- | --- |
| 架構 | Hopper | CDNA 3 | Blackwell | CDNA 4 |
| 運算晶片 | 1 顆 GH100 | 8 個 XCD 疊在 4 個 I/O die 上 | 2 顆 die，以 10 TB/s NV-HBI 相連 | 8 個 XCD 疊在 2 個 I/O die 上 |
| HBM | 5 個 HBM3 × 16 GB = **80 GB**（6 個位置，1 個未啟用） | 8 個 HBM3 × 24 GB = **192 GB** | 8 個 HBM3e × 24 GB = **192 GB**（DGX B200 標 1,440 GB / 8 = 180 GB 可用） | 8 個 HBM3E × 36 GB = **288 GB** |
| 記憶體頻寬 | 3.35 TB/s | 5.3 TB/s | 8 TB/s | 8 TB/s |
| GPU 間連線 | NVLink 4：900 GB/s | 8 條 Infinity Fabric × 128 GB/s；8-GPU 平台上 7 條接其他 GPU = 896 GB/s | NVLink 5：1.8 TB/s | 7 條 × 144 GB/s ≈ 1 TB/s |

**直覺**：容量 = HBM 疊數 × 每疊大小；頻寬也大致隨疊數成長。70B 模型 BF16 權重約 140 GB：放不進一張 H100（80 GB），放得進一張 MI300X（192 GB），但還要留 KV cache 和 runtime 空間。

### 3.2 一台 8-GPU 伺服器：交換器 vs 全網狀

![NVSwitch vs xGMI mesh](docs/img/node-nvswitch-vs-xgmi-mesh.png)

- **NVIDIA HGX**：每顆 GPU 都接到 NVSwitch，任兩顆 GPU 都能用滿 NVLink 頻寬（any-to-any）。
- **AMD 8-GPU 平台**：沒有交換器，每對 GPU 之間有一條直連的 Infinity Fabric 鏈路（每顆 GPU 有 7 條接到其他 GPU）。單一對 GPU 的點對點傳輸只用一條鏈路（MI300X 128 GB/s 雙向峰值；MI355X 144 GB/s，AMD 未標方向，這裡比照 MI300X 視為雙向），collective 要同時用滿 7 條才能達到總頻寬。RCCL 的 ring / tree 演算法就是在做這件事。
- 面試追問：「為什麼 MI300X 上 TP=8 的 all-reduce 快，但兩顆 GPU 之間搬一大塊 KV cache 比較慢？」答案就是上面這段。

### 3.3 一整個機櫃：72 顆 GPU 的 scale-up 網域

![NVL72 vs Helios](docs/img/rack-nvl72-vs-helios.png)

| | GB200 NVL72 | AMD Helios |
| --- | --- | --- |
| GPU | 72 顆 Blackwell + 36 顆 Grace CPU | 72 顆 MI455X |
| 每顆記憶體 | 186 GB HBM3E（每個 superchip 372 GB） | 432 GB HBM4（12 疊） |
| 整櫃記憶體 | 13.4 TB HBM3E | 31 TB HBM4 |
| Scale-up 網路 | 9 個 NVLink switch tray，整櫃 130 TB/s | UALink over Ethernet，整櫃 260 TB/s scale-up |

NVL72 有 18 個 compute tray 和 9 個 NVLink switch tray；兩個機櫃的托盤位置在圖中都是示意，實際配置看官方頁面。

**為什麼重要**：scale-up 網域越大，tensor parallel 和 expert parallel 能跨越的 GPU 就越多，不必走較慢的 scale-out 網路（InfiniBand / RoCE）。

---

## 4. 在 Slurm 上部署 GPU 叢集

### 4.1 叢集長什麼樣子

```mermaid
flowchart LR
  U["使用者"] -->|ssh| L["Login node"]
  L -->|sbatch| C["slurmctld<br/>排程器"]
  C -->|配置| A["Node A · 8 GPU"]
  C -->|配置| B["Node B · 8 GPU"]
  A <-->|"NCCL / RCCL<br/>GPUDirect RDMA"| S["Leaf switch<br/>InfiniBand / RoCE"]
  B <--> S
  A -->|checkpoint| FS["平行檔案系統<br/>Lustre / GPFS / WEKA"]
  B --> FS
  D["slurmdbd"] --- C
```

![Slurm 配置節點](docs/img/slurm-allocate.png)

### 4.2 控制面設定（管理員）

**`slurm.conf`（節錄）**

```ini
ClusterName=gpu-lab
SlurmctldHost=ctl01
GresTypes=gpu
SelectType=select/cons_tres          # 以 CPU / 記憶體 / GPU 為單位分配
SelectTypeParameters=CR_Core_Memory
ProctrackType=proctrack/cgroup
TaskPlugin=task/cgroup,task/affinity # 綁核、限制裝置
TopologyPlugin=topology/tree         # NVL72 這類機櫃可評估 topology/block
HealthCheckProgram=/usr/sbin/nhc     # 例：Node Health Check
HealthCheckInterval=300
JobRequeue=1

NodeName=gpu[001-016] CPUs=192 Sockets=2 CoresPerSocket=48 ThreadsPerCore=2 RealMemory=2000000 Gres=gpu:8 State=UNKNOWN
PartitionName=train Nodes=gpu[001-016] Default=YES MaxTime=7-00:00:00 State=UP
```

**`gres.conf`：讓 Slurm 自己找 GPU**

```ini
# NVIDIA：用 NVML 偵測（也能讀到 NVLink 拓撲）
AutoDetect=nvml
# AMD：用 ROCm SMI 偵測
# AutoDetect=rsmi
```

Slurm 官方文件也列出 `AutoDetect=nvidia`（24.11 起，不需 NVML，但偵測不到 MIG 與 NVLink）和 `AutoDetect=amd`（26.11 起，不需 ROCm SMI）。Slurm 會依 GPU 設定 `CUDA_VISIBLE_DEVICES`，AMD 則是 `ROCR_VISIBLE_DEVICES`。

**`topology.conf`：告訴排程器誰跟誰近**

```ini
SwitchName=leaf1 Nodes=gpu[001-008]
SwitchName=leaf2 Nodes=gpu[009-016]
SwitchName=spine Switches=leaf[1-2]
```

**`cgroup.conf`**

```ini
ConstrainCores=yes
ConstrainDevices=yes   # job 只看得到分配給它的 GPU
ConstrainRAMSpace=yes
```

### 4.3 使用者端：一個 2 節點訓練 job

**寫法 A：每顆 GPU 一個 Slurm task（課程 lesson 26 的畫法）**

```bash
#!/bin/bash
#SBATCH --job-name=llm-pretrain
#SBATCH --partition=train
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=8          # 每顆 GPU 一個 rank
#SBATCH --gpus-per-node=8
#SBATCH --cpus-per-task=24          # 8 × 24 = 192，整台節點的 CPU 都給這個 step，map_ldom 才會生效
#SBATCH --exclusive
#SBATCH --time=48:00:00
#SBATCH --requeue                    # 節點故障時重新排隊
#SBATCH --signal=USR1@300            # 時間到前 5 分鐘送 SIGUSR1 給每個 task；train.py 要攔截它並存 checkpoint
#SBATCH --output=%x-%j.out

export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29500
export NCCL_DEBUG=WARN               # 除錯時改 INFO

# 每節點 8 個 task 共用 8 顆 GPU，各自用 LOCAL_RANK 選卡（不做 per-task GPU 綁定，NCCL/RCCL 的 P2P 才不會被 cgroup 擋住）
# 假設 GPU 0–3 在 socket 0、4–7 在 socket 1；先用 nvidia-smi topo -m 或 amd-smi topology 確認
srun --cpu-bind=map_ldom:0*4,1*4 \
  bash -c 'RANK=$SLURM_PROCID LOCAL_RANK=$SLURM_LOCALID WORLD_SIZE=$SLURM_NTASKS python train.py --resume latest'
```

**寫法 B：每個節點一個 task，交給 `torchrun` 開 8 個 process**

```bash
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=1
#SBATCH --gpus-per-node=8
#SBATCH --cpus-per-task=96

export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29500
srun torchrun --nnodes="$SLURM_NNODES" --nproc-per-node=8 \
  --rdzv-backend=c10d --rdzv-endpoint="$MASTER_ADDR:$MASTER_PORT" \
  train.py
```

**容器**

```bash
# NVIDIA：Pyxis + Enroot（映像格式 REGISTRY#IMAGE:TAG）
srun --container-image=nvcr.io#nvidia/pytorch:<tag> \
     --container-mounts=/lustre:/lustre python train.py

# AMD：Apptainer
apptainer pull pytorch_rocm.sif docker://rocm/pytorch:<tag>
srun apptainer exec --rocm --bind /lustre pytorch_rocm.sif python train.py
```

### 4.4 Collective 通訊怎麼走

![NCCL 經由 leaf switch](docs/img/slurm-collectives.png)

- 節點內：NVLink / NVSwitch，或 Infinity Fabric 全網狀。
- 節點間：GPU → NIC → leaf switch → NIC → GPU，用 GPUDirect RDMA 跳過 CPU 記憶體複製。
- InfiniBand 與 RoCE 兩家都能用；課程開關只是各配一種常見組合。

常用環境變數（NCCL 與 RCCL 都讀）：

| 變數 | 用途 |
| --- | --- |
| `NCCL_DEBUG=INFO` | 印出拓撲、選到的 transport、ring / tree |
| `NCCL_SOCKET_IFNAME=eth0` | bootstrap 走哪張網卡 |
| `NCCL_IB_HCA=mlx5_0,mlx5_1,...` | 指定 RDMA 網卡（多軌網路） |
| `NCCL_IB_GID_INDEX=3` | RoCE v2 常見設定；實際值依網路設定 |
| `NCCL_NET_GDR_LEVEL` | 何時啟用 GPUDirect RDMA |

### 4.5 故障與復原

![節點故障後重新排隊](docs/img/slurm-recover-amd.png)

1. 開工前體檢：NVIDIA `dcgmi diag -r 2`；AMD `rvs -c /opt/rocm/share/rocm-validation-suite/conf/gst_single.conf`（路徑依安裝位置）加上 `amd-smi metric`。
2. 體檢失敗就 drain：`scontrol update nodename=gpu007 state=drain reason="dcgm fail"`。Slurm 也能只 drain 單一 GRES。
3. Job 用 `--requeue`，程式從最新 checkpoint 接續。
4. Checkpoint 寫到平行檔案系統；大模型用非同步或分片 checkpoint，避免所有 rank 同時卡在 I/O。

---

## 5. 多節點優化清單

### 5.1 親和性：rank 要靠近自己的 GPU 和 NIC

| 沒綁定 | 綁定後 |
| --- | --- |
| ![未綁定：跨 socket](docs/img/opt-affinity-unbound.png) | ![綁定：同一 NUMA](docs/img/opt-affinity-bound.png) |

- 先看 `nvidia-smi topo -m` 或 `amd-smi topology`，知道哪幾顆 GPU、哪張 NIC 在哪個 NUMA node。
- CPU 綁定：`srun --cpu-bind=map_ldom:0*4,1*4`，只在整台節點都分給 job（`--exclusive`）且 step 拿到全部 CPU 時生效（NUMA 編號以 `numactl -H` 為準；AMD EPYC 開 NPS4 時每個 socket 會有 4 個 NUMA node）。
- `--gpu-bind=closest` 會把一個 task 綁到同 NUMA 的「所有」GPU；若改用每 task 一顆 GPU 的綁定，搭配 `ConstrainDevices=yes` 時要加 `--gres-flags=allow-task-sharing`，否則 rank 之間的 GPU P2P 會被擋。
- NIC 不由 Slurm 綁定：NCCL/RCCL 依拓撲自動選同一 PCIe switch 下的 NIC，必要時用 `NCCL_IB_HCA` 指定。
- 檢查：沒有跨 socket 流量、每顆 GPU 用同一個 PCIe switch 下的 NIC。

### 5.2 Rail-optimized 網路

![Rail-optimized fabric](docs/img/opt-rails.png)

每台節點的 GPU k 都經由 NIC k 接到 leaf k，大部分 collective 只要一跳交換器。Slurm 的 topology plugin 讓 job 盡量落在同一組 leaf 下。

### 5.3 先量網路，再跑訓練

```bash
# 先用 MPI 編譯（nccl-tests 與 rccl-tests 都一樣），跨節點才會是一次量測而不是 16 個單卡測試
make MPI=1 MPI_HOME=/path/to/mpi
# 每個 task 一顆 GPU（-g 1），由 PMIx 把 16 個 task 串成一個 MPI job
srun --mpi=pmix --nodes=2 --ntasks-per-node=8 --gpus-per-node=8 \
  ./build/all_reduce_perf -b 8 -e 8G -f 2 -g 1
```

- 看 **busbw**（bus bandwidth）。all-reduce 的 busbw = algbw × 2(n−1)/n，可以直接和硬體鏈路速度比。
- 大訊息的 busbw 應接近每顆 GPU 的網路或鏈路速度；只有某一對節點特別低，就單獨測那一對（線材、NIC 設定、健康狀態）。

### 5.4 把通訊藏在計算底下

![計算與通訊重疊](docs/img/opt-overlap.png)

- DDP 把梯度分成 bucket（預設 `bucket_cap_mb=25`），一個 bucket 算好就先送 all-reduce，backward 同時繼續算前面的層。
- FSDP 用 prefetch 提前 all-gather 下一層的權重。
- 檢查：timeline 上只剩最後一個 bucket 的通訊露在外面。

### 5.5 Goodput：慢的那一顆決定全部

- 每個 collective 都要等最慢的 rank，一顆降頻的 GPU 會拖慢整個 job。用 DCGM / RVS 預檢，持續看溫度、功耗、ECC 錯誤。
- Checkpoint 間隔用 Young 近似：**τ ≈ √(2 × 存一次的時間 × 平均故障間隔)**。
  - 示意：存一次 2 分鐘、每 8 小時故障一次 → √(2 × 2 × 480) ≈ 44 分鐘。
  - 存得太頻繁浪費 I/O；太少則故障時重算太多。
- 參考量級：Llama 3 405B 在 16K 張 H100 上的 MFU 約 38–43%（[arXiv 2407.21783](https://arxiv.org/abs/2407.21783)），其餘時間花在通訊、pipeline bubble、故障等。

### 5.6 一頁檢查表

| 層 | 檢查 | 工具 |
| --- | --- | --- |
| 節點 | GPU 健康、溫度、ECC、時脈 | `dcgmi diag`、`rvs`、`amd-smi` |
| 綁定 | rank ↔ CPU core ↔ GPU ↔ NIC 在同一 NUMA | `--cpu-bind`、`--gpu-bind`、`topo -m` |
| 網路 | busbw 接近鏈路速度、無單點偏低 | nccl-tests / rccl-tests |
| 排程 | 節點落在同一 leaf 或 block | `topology/tree`、`topology/block` |
| 訓練 | 通訊與計算重疊、MFU 合理 | Nsight Systems、rocprof-sys |
| 韌性 | 自動 drain、requeue、checkpoint 間隔 | NHC、`--requeue`、Young 公式 |

---

## 6. 自我檢查與面試題

1. MI355X 有 8 個 36 GB 的 HBM3E，一顆有多少記憶體？為什麼 70B 模型 BF16 能放進一顆，但服務長上下文時還是可能不夠？
2. 為什麼 AMD 8-GPU 平台上兩顆 GPU 的點對點傳輸，可能比 8 顆一起做 all-reduce 的單鏈路效率差？
3. `--nodes=2 --gpus-per-node=8 --ntasks-per-node=8` 和 `--ntasks-per-node=1` 加 `torchrun --nproc-per-node=8`，差在哪？
4. Slurm 怎麼知道一台機器有 8 顆 GPU？NVIDIA 和 AMD 的設定差在哪？
5. nccl-tests 報出的 busbw 只有預期的一半，你會依序檢查哪些東西？
6. 存一次 checkpoint 要 5 分鐘，叢集平均 4 小時壞一次，間隔大約多少？（答：√(2 × 5 × 240) ≈ 49 分鐘）
7. 把一個 CUDA kernel 移植到 MI300X，除了 `hipify`，還要注意哪三件事？

---

## 7. 來源

查看日期：2026-12-05。

**產品**

- [NVIDIA H100](https://www.nvidia.com/en-us/data-center/h100/) · [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/) · [GB200 NVL72](https://www.nvidia.com/en-us/data-center/gb200-nvl72/)
- [AMD Instinct MI300X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html) · [MI355X](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html) · [MI455X](https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html) · [MI400 / Helios](https://www.amd.com/en/products/accelerators/instinct/mi400.html)

**Slurm 與叢集**

- [Slurm GRES](https://slurm.schedmd.com/gres.html) · [sbatch](https://slurm.schedmd.com/sbatch.html) · [srun](https://slurm.schedmd.com/srun.html) · [Topology](https://slurm.schedmd.com/topology.html)
- [NVIDIA Pyxis](https://github.com/NVIDIA/pyxis) · [DCGM diagnostics](https://docs.nvidia.com/datacenter/dcgm/latest/user-guide/dcgm-diagnostics.html) · [ROCm Validation Suite](https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/)
- [NCCL 環境變數](https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html) · [RCCL](https://rocm.docs.amd.com/projects/rccl/en/latest/) · [nccl-tests busbw](https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md) · [rccl-tests](https://github.com/ROCm/rccl-tests)
- [PyTorch DDP（gradient buckets）](https://docs.pytorch.org/docs/stable/notes/ddp.html)

**學習資源**

- [The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook)（Hugging Face nanotron 團隊）· [Picotron](https://github.com/huggingface/picotron) · [Nanotron](https://github.com/huggingface/nanotron)
- [awesome-cuda-books](https://github.com/alternbits/awesome-cuda-books)（MIT）
- [hello-gpu](https://github.com/datawhalechina/hello-gpu)（CC BY-NC-SA 4.0）· [線上閱讀](https://datawhalechina.github.io/hello-gpu/)
- [GPU Gems 2 · Chapter 35: GPU Program Optimization](https://developer.nvidia.com/gpugems/gpugems2/part-iv-general-purpose-computation-gpus-primer/chapter-35-gpu-program-optimization)
- [AMD ROCm](https://www.amd.com/en/products/software/rocm.html) · [AMD Developer Central](https://www.amd.com/en/developer.html)
