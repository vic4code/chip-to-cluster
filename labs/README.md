# Labs：AI Infra / FAE 實作練習

這裡是 9 個可以自己動手跑的小實驗，搭配 [面試題庫](../AI-Infra-Interview-Prep.md) 使用。README 裡寫「筆記 §8.2 Qn」的，指 [NVIDIA-AMD-AI-Stack-Notes.md](../NVIDIA-AMD-AI-Stack-Notes.md) §8.2 的 10 題；題庫本身的題號是 A1–I8。每個 lab 都對應 AI 應用工程師（FAE、Solutions Engineer、AI Infra）面試常考的一項技能。題庫負責「怎麼答」，lab 負責「我真的做過」。

> **原則：** 面試時講自己量到的數字，比背規格表有說服力得多。除了需要 GPU 的 03、04，每個 README 都附了在一台 Apple Silicon Mac 上實際跑出來的輸出，你自己跑一次，換成你的數字。

## 總覽

| # | Lab | 證明你會什麼 | 需要的環境 | 本 repo 驗證狀態 |
| --- | --- | --- | --- | --- |
| 01 | [顯存計算機](01-memory-calculator/) | 訓練/推論顯存估算、ZeRO、KV cache、選卡 | 任何 Python 3.9+ | ✓ 已在 Mac 執行 |
| 02 | [GEMM 與頻寬 microbenchmark](02-microbench/) | 實測 TFLOPS / GB/s、Roofline、跟規格表比效率 | PyTorch（CPU / MPS / CUDA / ROCm） | ✓ Mac CPU 與 MPS |
| 03 | [Triton 融合 softmax](03-triton-kernel/) | Kernel fusion、memory-bound 優化、跨廠牌 kernel | GPU（Colab 或 AMD Developer Cloud） | — 只做語法檢查，需 GPU |
| 04 | [CUDA → HIP 移植](04-hipify-port/) | HIPIFY 流程、warp 32 vs wavefront 64 地雷 | NVIDIA 或 AMD GPU | — 未編譯，需 GPU |
| 05 | [分散式：all-reduce 與 DDP/FSDP](05-distributed/) | NCCL/RCCL busbw、DDP vs FSDP 顯存差異 | PyTorch，CPU 即可 | ✓ Mac 4 個 CPU rank |
| 06 | [Docker 裡的 Slurm 叢集](06-slurm-docker/) | sbatch、多節點 torchrun、requeue、drain | Docker | ✓ 2 節點全部跑過 |
| 07 | [Profiling：讀 trace](07-profiling/) | 用 trace 找出 compute / 通訊 / 閒置 | PyTorch，CPU 即可 | ✓ Mac |
| 08 | [推論 benchmark](08-inference-bench/) | TTFT / TPOT / throughput vs 併發、SLA 取點 | 假伺服器（CPU）或 vLLM（GPU） | ✓ 假伺服器；vLLM 需 GPU |
| 09 | [POC 報告與 TCO](09-poc-report/) | 把數字變成客戶看得懂的報告、每百萬 token 成本 | 任何 Python 3.9+ | ✓ 已在 Mac 執行 |

## 建議順序（大約 2 週，每天 1–2 小時）

1. **01 → 02**：先會「估」再會「量」。這兩個是所有效能對話的基礎。
2. **05 → 07**：分散式訓練與 profiling，Mac 上就能做完。
3. **06**：Slurm，HPC 客戶一定會問。
4. **08 → 09**：推論 benchmark 與 POC 報告，最接近 FAE 日常工作。
5. **03 → 04**：拿到 GPU（Colab 免費 T4，或 AMD Developer Cloud）再做。

## 環境準備

```sh
# Python 3.10 以上較省事（3.9 的 torchrun 需要另外裝 importlib_metadata）
python3 -m venv ~/labs-venv && source ~/labs-venv/bin/activate
pip install torch            # Mac / CPU 版就夠 01、02、05、07
```

- **免費 NVIDIA GPU：** [Google Colab](https://colab.research.google.com/) 選 T4 runtime，可跑 02、03、04（CUDA 版）。
- **AMD Instinct GPU：** [AMD AI Developer Program](https://www.amd.com/en/developer/ai-dev-program.html) 會員可申請 [AMD Developer Cloud](https://www.amd.com/en/developer/resources/cloud-access/amd-developer-cloud.html) 的試用額度（MI300X 機器），可跑 02、03、04（HIP 版）、05（RCCL）、08（vLLM）。額度與資格以官網為準。
- **Docker：** 06 需要 Docker Desktop 或任何能跑 `docker run` 的環境。

## 每個 README 的結構

1. **目標**：做完能講出什麼
2. **對應的面試技能**
3. **步驟**：可直接複製的指令
4. **參考輸出**：本機實測（標明硬體），或標明「未在本 repo 測試」
5. **面試時怎麼講**：一段 30 秒的說法
6. **延伸練習**
