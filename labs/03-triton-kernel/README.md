# Lab 03 · Triton 融合 softmax

> **驗證狀態：** 本 repo 只做過 Python 語法檢查，沒有在 GPU 上執行過（開發機沒有 NVIDIA / AMD GPU）。第一次跑請自己確認數字與正確性檢查。

## 目標

寫一個自己的 GPU kernel，親眼看到「把多個 kernel 融合成一個」為什麼能讓 memory-bound 的運算快好幾倍。同一份 Triton 程式碼在 NVIDIA 和 AMD 上都能跑。

## 對應的面試技能

- Kernel fusion：減少 HBM 讀寫次數
- 客戶的自訂 op 在 AMD 上缺 kernel 時，Triton 是最快的替代路徑（筆記 §8.2 Q10）
- 用 GB/s 而不是只用毫秒來評估 memory-bound kernel

## 步驟

**Google Colab（NVIDIA T4，免費）**

```python
# Runtime → Change runtime type → T4 GPU
!pip install -q triton
!wget -q https://raw.githubusercontent.com/vic4code/high-performance-computing/main/labs/03-triton-kernel/softmax_triton.py
!python softmax_triton.py
```

**AMD Developer Cloud（MI300X）**

```sh
# 用 ROCm 版 PyTorch 的容器，裡面已附 Triton
docker run -it --device=/dev/kfd --device=/dev/dri --group-add video \
  -v "$PWD":/work -w /work rocm/pytorch:latest      # 在 labs/03-triton-kernel 目錄執行
python softmax_triton.py
```

## 要觀察什麼

- 腳本會比較三種寫法：手寫 eager（多個 kernel）、`torch.softmax`、Triton 融合版，並先檢查 Triton 版的結果跟 `torch.softmax` 一致。
- GB/s 是「有效頻寬」：一律用理想的讀寫量（讀一次、寫一次）除以時間，所以多跑幾趟記憶體的 eager 版數字會比較低。
- **eager 版**要讀寫矩陣好幾次（max、減法、exp、sum、除法），每一步都是一個 kernel。
- **融合版**每列只讀一次、寫一次，GB/s 應該接近 Lab 02 量到的記憶體頻寬。
- `torch.softmax` 本身已經是融合過的 kernel，所以 Triton 版跟它應該差不多；跟 eager 版比才看得出 fusion 的效果。

## 面試時怎麼講

> 「softmax 這類運算是 memory-bound，瓶頸在搬資料不在算。我用 Triton 寫過融合版，一個 program 處理一列，資料只進出 HBM 一次，跟 eager 寫法比頻寬利用率高很多。Triton 在 ROCm 上也能編譯，所以客戶缺某個融合算子時，可以先用 Triton 止血，再推動 AITER 或 Composable Kernel 的正式版本。」

## 延伸練習

1. 把列寬改成 2 的冪次以外的數字，觀察 `BLOCK` 與 mask 的作用。
2. 改成 online softmax（一次掃描同時算 max 與 sum），這是 FlashAttention 的核心技巧。
3. 用 Nsight Compute（`ncu`）或 `rocprof-compute` 看融合版的 HBM 頻寬利用率。
