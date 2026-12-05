# Lab 05 · 分散式：all-reduce 頻寬與 DDP vs FSDP

## 目標

1. 用跟 `nccl-tests` / `rccl-tests` 一樣的定義量 all-reduce 的 algbw 與 busbw。
2. 同一個小模型分別用 DDP 和 FSDP 訓練，看每個 rank 的顯存差多少、loss 是否一樣。

全部在筆電 CPU 上就能跑（gloo 後端），換到 GPU 機器上程式不用改（NCCL / RCCL）。

## 對應的面試技能

- busbw 是什麼、為什麼要拿它跟 NIC / xGMI / NVLink 速度比
- DDP 與 FSDP（ZeRO-3）的差別、各自的通訊（all-reduce vs all-gather + reduce-scatter）
- 筆記 §8.2 Q5、Q7、Q8（平行策略、MFU、擴展預測）

## 步驟

```sh
pip install torch            # Python 3.10+ 建議；3.9 需要另外 pip install importlib_metadata
torchrun --nproc-per-node=4 allreduce_bench.py --max-mb 16
torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy ddp
torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy fsdp
# GPU 機器（8 張卡）
torchrun --nproc-per-node=8 allreduce_bench.py --max-mb 1024
```

## 參考輸出（Apple Silicon Mac，4 個 CPU rank，gloo）

- all-reduce：4 MB 時 busbw 約 2.3 GB/s（CPU 行程之間走記憶體，數字只用來理解趨勢）。
- DDP vs FSDP（同一個 TinyLM，4 層、d=256，30 步）：

| 策略 | 每個 rank 的模型狀態 | 4 個 rank 加總 | 每步時間 | loss |
| --- | --- | --- | --- | --- |
| DDP | 56.7 MB | 226.9 MB | 171 ms | 7.142 → 6.877 |
| FSDP | 14.6 MB | 56.7 MB | 237 ms | 7.142 → 6.877 |

## 要看懂的三件事

- **busbw = algbw × 2(n−1)/n：** ring all-reduce 每個 rank 實際要送收約 2(n−1)/n 倍的資料，乘回去之後的數字跟 rank 數無關，可以直接跟連線頻寬比。8 卡 GPU 節點上 busbw 遠低於 xGMI / NVLink 規格，就要查拓樸或設定。
- **FSDP 每個 rank 只存 1/4：** 56.7 / 4 ≈ 14.2 MB（多出的一點是沒被切的小參數）。代價是每層前向、反向都要 all-gather 權重，所以在 CPU 上反而比較慢；在 GPU 上靠算傳重疊（overlap）把這段時間藏起來。
- **loss 完全一樣：** 切分只改變資料放哪裡，不改變數學。如果不一樣，代表有 bug。

## 面試時怎麼講

> 「我會先用 rccl-tests 確認 busbw 接近連線規格，再跑模型。DDP 每張卡存完整的權重、梯度、Adam 狀態；FSDP 像 ZeRO-3 一樣切成 1/N，用 all-gather 換顯存。我在 4 個 rank 上實測模型狀態從每 rank 56.7 MB 降到 14.6 MB，loss 曲線完全一致。實務上 70B 以上幾乎一定要 FSDP 或 ZeRO-3，再看通訊能不能跟計算重疊。」

## 延伸練習

1. `--bucket-mb 1` vs `25`：DDP 的梯度桶大小怎麼影響 all-reduce 次數？（Lab 07 會用 trace 量。）
2. 在 GPU 機器上設 `NCCL_DEBUG=INFO`，看它選了哪種演算法（ring / tree）與哪條連線。
3. 把 rank 數從 2 加到 8，畫 busbw 的變化。
