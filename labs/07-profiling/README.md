# Lab 07 · Profiling：從 trace 找出時間花在哪

## 目標

錄一段訓練的 trace，在 Perfetto 打開，回答三個問題：一步多久？計算、通訊、閒置各佔多少？改一個設定之後哪裡變了？

## 對應的面試技能

- 筆記 §8.2 Q7：「MFU 只有 25%，怎麼找原因？」第一步就是看 timeline
- PyTorch Profiler ↔ Nsight Systems（NVIDIA）↔ `rocprof-sys`、`rocprofv3`（AMD）
- DDP 梯度桶（bucket）與算傳重疊

## 步驟

```sh
pip install torch
cd ../05-distributed
torchrun --nproc-per-node=2 train_ddp_fsdp.py --strategy ddp --steps 10 --profile --bucket-mb 25
mv trace_ddp_rank0.json trace_b25.json
torchrun --nproc-per-node=2 train_ddp_fsdp.py --strategy ddp --steps 10 --profile --bucket-mb 1
mv trace_ddp_rank0.json trace_b1.json
python ../07-profiling/trace_summary.py trace_b25.json trace_b1.json
```

然後到 [ui.perfetto.dev](https://ui.perfetto.dev) 打開 `trace_b25.json`（檔案只在你的瀏覽器裡解析，不會上傳），找 `ProfilerStep#`、`DistributedDataParallel.forward`、`gloo:all_reduce`。

Profiler 用 `schedule(wait=2, warmup=2, active=3)`：前 2 步跳過、2 步暖機、只錄 3 步。錄完會呼叫 `on_trace_ready` 寫檔，少了這個 callback，trace 會被丟掉。

## 參考輸出（Apple Silicon Mac，2 個 CPU rank）

```
trace_b25.json
  steps recorded 3 · average step 121.9 ms
  gloo:all_reduce                 1.0 calls/step     20.80 ms/step (sum of spans, async ones may overlap)
  top aten ops (ms per step, CPU time incl. children):
    aten::linear                                    20.16
    aten::addmm                                     14.91
    aten::gelu                                      14.53
    aten::mm                                        14.44
    aten::gelu_backward                              9.35
    aten::_scaled_dot_product_flash_attention_for_cpu_backward     7.99

trace_b1.json
  steps recorded 3 · average step 112.5 ms
  gloo:all_reduce                14.0 calls/step     16.95 ms/step (sum of spans, async ones may overlap)
  top aten ops (ms per step, CPU time incl. children):
    aten::linear                                    24.82
    aten::addmm                                     18.20
    aten::gelu                                      15.79
    aten::mm                                        15.31
    aten::scaled_dot_product_attention               9.58
    aten::_scaled_dot_product_flash_attention_for_cpu     9.55
```

all-reduce 的 ms/step 是各個 span 的時間加總；非同步的呼叫會互相重疊，所以只用來比較，不要拿來和步驟時間相減。

TinyLM 約 3.7M 參數（56.7 MB ÷ 16 B），fp32 梯度約 15 MB：

- **桶 25 MB：** 全部梯度裝進 1 個桶，每步 1 次 all-reduce，要等整個 backward 算完才開始傳。
- **桶 1 MB：** 切成 14 個桶，backward 算完一部分就先傳一部分，通訊可以跟剩下的計算重疊。

CPU 上兩者每步時間差不多（誤差範圍內）；在 GPU 多節點上，桶太大會讓通訊無法重疊，桶太小則每次呼叫的延遲累積起來。PyTorch 預設 25 MB；最佳值要在目標機器上掃幾個值實測。

## 換到 GPU 時對應的工具

| 想看的東西 | 這個 lab | NVIDIA | AMD ROCm |
| --- | --- | --- | --- |
| 整體時間軸、CPU/GPU 空檔、通訊 | PyTorch Profiler + Perfetto | `nsys profile torchrun ...` | `rocprof-sys`、`rocprofv3 --kernel-trace` |
| 單一 kernel 的頻寬、算力、occupancy | — | `ncu` (Nsight Compute) | `rocprof-compute` |
| 即時功耗、溫度、使用率 | — | `nvidia-smi`、DCGM | `amd-smi` |

在 GPU 上 `trace_summary.py` 也會列出最花時間的 kernel（trace 裡 `cat` 為 `kernel` 的事件）。

## 面試時怎麼講

> 「MFU 低時我先錄 timeline，把一步切成計算、曝露的通訊、閒置三塊。閒置多看 DataLoader 和 CPU launch，可以用 CUDA/HIP Graph；通訊多看 busbw、bucket 大小與重疊；計算多但 MFU 低才往下用 `rocprof-compute` 看單一 kernel 的 Roofline。我做過把 DDP bucket 從 25 MB 改成 1 MB，trace 裡 all-reduce 從每步 1 次變成 14 次，可以清楚看到通訊開始跟 backward 交錯。」

## 延伸練習

1. 換 `--strategy fsdp` 錄一次，找 all-gather 與 reduce-scatter，它們出現在 forward 還是 backward？
2. 在訓練迴圈裡加一行 `loss.item()`，看 trace 裡多出的同步點（GPU 上更明顯）。
3. 在 GPU 上用 `nsys` 或 `rocprof-sys` 錄同一段，對照 PyTorch Profiler 的結果。
