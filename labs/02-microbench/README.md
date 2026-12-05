# Lab 02 · GEMM 與記憶體頻寬 microbenchmark

## 目標

在任何一台機器上量出「實際」的矩陣乘 TFLOPS 與記憶體 GB/s，畫出 Roofline，判斷一個運算是 memory-bound 還是 compute-bound，並算出跟規格表比的效率。

## 對應的面試技能

- POC / RFP 的第一步：同一支腳本在兩台機器上跑，才是公平比較
- Roofline：arithmetic intensity、ridge point
- 解釋「為什麼實測永遠到不了規格表峰值」

## 步驟

```sh
pip install torch
python bench.py                       # 自動選裝置：CUDA / ROCm / MPS / CPU
python bench.py --device cpu --quick  # 筆電 CPU 用小尺寸
# 有 GPU 時填入規格表峰值，算效率（數字請查官方規格頁，依 dtype 與是否 sparse 而不同）
python bench.py --peak-tflops <BF16 dense TFLOPS> --peak-tbs <HBM TB/s>
```

AMD GPU 上 PyTorch 的 ROCm 版也叫 `cuda` 裝置，不用改程式。

## 參考輸出（Apple Silicon Mac，MPS，PyTorch 2.8，節錄）

```
Device: Apple GPU (MPS) · arm64 · PyTorch 2.8.0

GEMM  (C = A @ B, square n x n)
  dtype          n    TFLOPS  FLOP/byte       ms
  float32     1024      1.10        171     1.95
  float32     4096      3.02        683    45.58
  float32     8192      2.37       1365   463.01
  float16     1024      2.26        341     0.95
  float16     4096      3.35       1365    41.04
  float16     8192      2.32       2731   472.99

Memory copy 1024 MiB fp32: 75 GB/s achieved (28.79 ms)
Elementwise add: 6.21 GFLOPS at 0.083 FLOP/byte -> limited by memory (75 GB/s)

Roofline (measured best): peak 3.35 TFLOPS, 75 GB/s -> ridge point 44.9 FLOP/byte
  elementwise add  AI  0.083 -> memory-bound, ceiling 6.2 GFLOPS
  GEMM n=8192 fp32 AI   1365 -> compute-bound
```

Roofline 的峰值取所有 dtype 裡最好的 GEMM（這裡是 float16 的 3.35）。同一台機器用 `--device cpu` 量到約 1.7 TFLOPS（fp32）與 49 GB/s。數字每次會有幾 % 的波動，所以腳本取中位數。

## 讀數字的重點

- **計時前後一定要同步**（`torch.cuda.synchronize()`）：GPU 是非同步的，不同步量到的是「送出指令」的時間。
- **先 warm-up：** 第一次呼叫包含 kernel 編譯、記憶體配置。
- **小矩陣到不了峰值：** n=1024 時 kernel 太短，launch overhead 佔比大。
- **elementwise add 的 AI 只有 0.083：** 每 12 bytes（讀 2 個 fp32、寫 1 個）只做 1 次加法，再快的算力也幫不上，只能靠頻寬或 fusion（見 Lab 03）。

## 面試時怎麼講

> 「我跟客戶比效能的第一步，是在雙方機器上跑同一支 microbenchmark，先確認 GEMM 跟 HBM 頻寬達到規格的幾成，排除驅動、電源設定、散熱降頻這類問題，再往上跑真實模型。如果一個 kernel 的 arithmetic intensity 在 ridge point 左邊，加算力沒用，要做 fusion 或降精度減少搬運。」

## 延伸練習

1. 在 Colab T4 或 AMD Developer Cloud 上跑，填入官方規格峰值，算效率。
2. 把 GEMM 的 n 改成不是 64 的倍數（例如 4095），看 TFLOPS 掉多少，想想為什麼（tile 對齊）。
3. 用 `rocm-smi` / `amd-smi` 或 `nvidia-smi` 邊跑邊看功耗與時脈，觀察降頻。
