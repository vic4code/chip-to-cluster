# Lab 08 · 推論 benchmark：TTFT、TPOT 與併發

## 目標

量一個 OpenAI 相容的推論服務（vLLM、SGLang 等）在不同併發下的 TTFT、TPOT、總吞吐量，並找出「還符合 SLA 的最大吞吐量」（goodput）。

## 對應的面試技能

- 推論指標的精確定義，能在 POC 報告上寫清楚
- 為什麼併發越高總吞吐越大、但每個使用者越慢（continuous batching）
- 筆記 §8.2 Q1、Q4、Q9（推論 POC、長 context、對手峰值比較）

## 步驟

**沒有 GPU：用假伺服器理解指標**

```sh
python3 fake_server.py --port 8000 &
python3 bench_client.py --model fake --concurrency 1,4,16,32 --requests 32 --max-tokens 64
kill %1
```

假伺服器模擬 continuous batching：固定 50 ms 的 prefill，之後每步產生一個 token，batch 裡請求越多，每步越慢。數字是設計出來的，不代表任何真實 GPU。

**有 GPU：真的 vLLM**

```sh
pip install vllm                      # AMD 請用 ROCm 版 vLLM 的官方容器
vllm serve Qwen/Qwen2.5-0.5B-Instruct --port 8000 &
python3 bench_client.py --model Qwen/Qwen2.5-0.5B-Instruct --concurrency 1,4,16,64 --requests 64 --max-tokens 128
# 官方工具，用來交叉驗證
vllm bench serve --model Qwen/Qwen2.5-0.5B-Instruct --dataset-name random \
  --random-input-len 512 --random-output-len 128 --max-concurrency 16 --num-prompts 64
```

> **驗證狀態：** 假伺服器版本已在 Mac 執行；vLLM 版本需要 GPU，沒有在本 repo 執行過。`vllm bench serve` 的參數請以 [vLLM 文件](https://docs.vllm.ai/en/latest/cli/bench/serve.html) 為準。

## 參考輸出（假伺服器，Apple Silicon Mac）

| 併發 | TTFT p50 | TPOT p50 | 總吞吐量 |
| --- | --- | --- | --- |
| 1 | 70 ms | 14.7 ms | 60 tok/s |
| 4 | 78 ms | 21.8 ms | 168 tok/s |
| 16 | 105 ms | 47.0 ms | 324 tok/s |
| 32 | 140 ms | 79.4 ms | 387 tok/s |

讀法：如果 SLA 是 TPOT p99 < 50 ms，這台「伺服器」的 goodput 就是併發 16 時的約 324 tok/s（該次 TPOT p99 為 48.9 ms），不是併發 32 的 387。p50 / p99 用 inclusive 百分位計算，不會外插出比實際樣本更大的尾端值。

## 指標定義（寫報告時直接用）

- **TTFT**（time to first token）：送出請求 → 收到第一個 token。包含排隊與 prefill，長 prompt 時主要看這個。
- **TPOT**（time per output token）：第一個 token 之後，平均每個 token 的間隔 =（結束 − 第一個 token）/（token 數 − 1）。決定使用者看到的「打字速度」。
- **E2E latency**：整個請求的時間 ≈ TTFT + TPOT × (輸出長度 − 1)。
- **Throughput**：所有請求的輸出 token 總數 / 牆鐘時間。
- **Goodput**：只算符合 SLA 的請求或在 SLA 內的最大吞吐量，這才是跟客戶比較的數字。

用 `ignore_eos` 強制每個請求都產生固定長度，否則模型提早結束會讓結果不能比較。

## 面試時怎麼講

> 「推論 benchmark 我會固定輸入輸出長度，從併發 1 掃到 SLA 被打破為止，報 TTFT 與 TPOT 的 p50 與 p99。總吞吐量隨併發上升，但 TPOT 也變差，所以要在 SLA 內取最大值當 goodput。跟競爭對手比，一定要同模型、同精度、同輸入輸出分佈、同 SLA，否則數字沒有意義。」

## 延伸練習

1. 把 `--input-words` 從 512 改成 4096，TTFT 怎麼變？哪個階段是 compute-bound？
2. 在 vLLM 上比較 `--max-num-seqs` 不同值的 goodput。
3. 把 p99 也畫出來：平均值好看不代表尾端延遲好。
