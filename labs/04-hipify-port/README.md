# Lab 04 · CUDA → HIP 移植：warp 32 vs wavefront 64

> **驗證狀態：** `reduce_sum.hipified.cpp` 是手動依 hipify-perl 的轉換規則產生的，三個檔案都沒有在本 repo 編譯或執行過（開發機沒有 GPU 與 ROCm）。請在有 `nvcc` 或 `hipcc` 的機器上自己驗證。

## 目標

親手走一次客戶最常見的移植流程：CUDA 程式 → HIPIFY 自動轉換 → 編譯通過 → **但結果算錯** → 找出原因並修好。

## 對應的面試技能

- 筆記 §8.2 Q2：「HIPIFY 後編譯過卻算錯，最可能是什麼？」
- 知道 HIPIFY 只換 API 名稱，不會改演算法裡的硬體假設
- AMD CDNA（MI300X / MI355X）的 wavefront 是 64 個 lane，NVIDIA 的 warp 是 32

## 三個檔案

| 檔案 | 內容 |
| --- | --- |
| `reduce_sum.cu` | 原始 CUDA 程式：warp shuffle 做加總，寫死了 `32`、`offset = 16` 與 32-bit mask `0xffffffff` |
| `reduce_sum.hipified.cpp` | HIPIFY 後的樣子：`cuda*` 都換成 `hip*`，但 32 的假設全部留著 |
| `reduce_sum.hip.cpp` | 修正版：用 `warpSize`、64-bit mask `~0ull`、`warps = (blockDim.x + warpSize - 1) / warpSize` |

## 步驟

```sh
# 1. NVIDIA（Colab T4 也可以）：原始版應該印 OK
nvcc -O3 reduce_sum.cu -o reduce_sum_cuda && ./reduce_sum_cuda

# 2. 自己跑一次 HIPIFY，跟 reduce_sum.hipified.cpp 比較（ROCm 機器上有 hipify-perl）
hipify-perl reduce_sum.cu > my_hipified.cpp
diff my_hipified.cpp reduce_sum.hipified.cpp

# 3. AMD（MI300X 用 gfx942，MI355X 用 gfx950）
hipcc -O3 --offload-arch=gfx942 reduce_sum.hipified.cpp -o naive && ./naive   # 預期：錯誤或編譯失敗
hipcc -O3 --offload-arch=gfx942 reduce_sum.hip.cpp -o fixed && ./fixed         # 預期：OK
diff reduce_sum.hipified.cpp reduce_sum.hip.cpp                                 # 看修了哪幾行
```

## 為什麼 naive 版會出問題

- **只 shuffle 了一半：** `offset` 從 16 開始，只加總了 32 個 lane；wavefront 有 64 個 lane，另一半被丟掉。
- **lane / warp 編號算錯：** `threadIdx.x % 32` 在 64-lane 的硬體上會讓兩個 lane 都以為自己是 lane 0。
- **mask 寬度不對：** HIP 的 `_sync` shuffle 要求 64-bit mask，32-bit 的 `0xffffffff` 只蓋住一半 lane，新版 ROCm 會在編譯時用 static assert 擋下來。
- **版本差異：** `__shfl_down_sync` 這類 `_sync` 內建函式在 ROCm 7.0 起預設開啟；更舊的版本要加 `-DHIP_ENABLE_WARP_SYNC_BUILTINS`。

## 面試時怎麼講

> 「HIPIFY 只做 API 對照，不會理解程式的硬體假設。最常見的雷是 warp size：CUDA 程式常寫死 32，AMD CDNA 是 64，shuffle 的迴圈、lane 編號、mask 寬度都要改成用 `warpSize`。我的作法是先 grep `32`、`0xffffffff`、`__shfl`、`__ballot`，再用一個小測資比對 CPU 結果。第二類雷是 LDS 與暫存器用量不同導致 occupancy 下降，那就要靠 `rocprof-compute` 看。」

## 延伸練習

1. 在 `reduce_sum.cu` 裡用 `__ballot_sync` 數有幾個正數，再移植一次（ballot 回傳 64-bit）。
2. 用 [HIPIFY 文件](https://rocm.docs.amd.com/projects/HIPIFY/en/latest/) 裡的 `hipify-clang`，比較跟 `hipify-perl` 的差別。
3. 量一下修正版在 MI300X 上的 GB/s，跟 Lab 02 的記憶體頻寬比。
