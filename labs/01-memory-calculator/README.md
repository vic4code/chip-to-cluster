# Lab 01 · 顯存計算機

## 目標

客戶問「70B 模型要幾張卡？」時，能在 1 分鐘內用公式估出來，並講清楚每一塊顯存是什麼。

## 對應的面試技能

- 訓練顯存：每個參數 16 bytes 從哪來、ZeRO-1/2/3 各省哪一塊
- 推論顯存：權重 + KV cache，為什麼長 context 吃顯存
- 選卡與 TCO：大 HBM 的卡能少用幾張、少跨節點

## 步驟

```sh
python3 mem_calc.py                                  # 預設：Llama-3 70B，訓練與推論都算
python3 mem_calc.py --model llama3-70b --mode train --dp 8 --zero 1
python3 mem_calc.py --model llama3-70b --mode train --dp 8 --zero 3 --recompute full
python3 mem_calc.py --model llama3-70b --mode infer --weight-dtype fp8 --kv-dtype fp8 --context 32768 --batch 8
python3 mem_calc.py --help                           # 公式與所有參數
```

不需要 GPU 或任何套件，只用 Python 標準函式庫。

## 參考輸出（Apple Silicon Mac，Python 3.9，節錄）

```
Model llama3-70b: 70.6 B parameters, 80 layers, hidden 8192, 64 heads / 8 KV heads

Training · DP=8 TP=1 PP=1 ZeRO-3 · seq 4096 · micro-batch 1 · recompute=selective
  weights            17.6 GB
  grads              17.6 GB
  optimizer         105.9 GB
  activations        91.3 GB
  total             232.5 GB per GPU
  fits with 10% headroom on: MI355X (288 GB)
  (model states without any sharding: 1,130 GB = 16 B x parameters)

Inference · weights bf16 · KV bf16 · 16 sequences x 8192 tokens · TP=1
  weights           141.2 GB
  kv_cache           42.9 GB
  total             184.1 GB per GPU
  fits with 10% headroom on: MI325X (256 GB), MI355X (288 GB)
  KV cache per token: 320 KiB (all layers, one sequence)
  H100    needs at least 3 GPU(s) at this load (10% headroom, before TP overheads)
  MI300X  needs at least 2 GPU(s) at this load (10% headroom, before TP overheads)
  MI355X  needs at least 1 GPU(s) at this load (10% headroom, before TP overheads)
```

（實際輸出會列出全部 6 種 GPU。）

## 自己驗算一次（面試會叫你在白板上算）

- **16 B/參數：** BF16 權重 2 + BF16 梯度 2 + FP32 master 權重 4 + Adam m、v 各 4 = 16。70.6B × 16 B ≈ 1,130 GB。
- **ZeRO-3、DP=8：** 1,130 / 8 ≈ 141 GB（= 17.6 + 17.6 + 105.9）。
- **KV cache 每 token：** 2（K、V）× 80 層 × 8 KV heads × 128 head_dim × 2 B = 327,680 B = 320 KiB。
- **16 條 × 8192 token：** 320 KiB × 131,072 ≈ 42.9 GB。

## 面試時怎麼講

> 「先拆成權重、梯度、optimizer 狀態、activation 四塊。混合精度 Adam 每個參數 16 bytes，70B 光模型狀態就要 1.1 TB，所以一定要 ZeRO-3 或 FSDP 切掉；activation 用 selective recompute 壓。推論則是權重加 KV cache，GQA 讓 70B 每 token 只要 320 KiB。我寫過一個小計算機，估完再用 profiler 看實際值，通常實際會多幾 GB 的 runtime 與通訊 buffer。」

## 延伸練習

1. 把 `--weight-dtype` 換成 `fp8`、`fp4`，看哪些卡從「裝不下」變「裝得下」。
2. 在 `MODELS` 加一個 MoE 模型（總參數 vs 啟用參數），想想訓練顯存跟推論顯存各看哪一個。
3. 跟 [Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook) 的顯存預估器對照，差在哪裡？
