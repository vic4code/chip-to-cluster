# Lab 09 · POC 報告與 TCO

## 目標

把前面量到的數字整理成一份客戶與 bid desk 看得懂的 POC 報告，並算出「每百萬個輸出 token 的成本」。

## 對應的面試技能

- RFP 驅動的 POC：先定義成功條件，再量，再報告
- TCO：CapEx 攤提、電力（含 PUE）、利用率、goodput
- 筆記 §8.2 Q9：對手峰值 TFLOPS 比較高時，怎麼用工程與成本說服客戶
- 行為題：「講一次你把技術結果講給非技術的人聽」

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `POC-Report-Template.md` | 一頁式 POC 報告範本（英文，客戶文件通常用英文） |
| `tco.py` | 兩種配置的每百萬 token 成本、tok/s/kW、滿足需求要幾台伺服器 |
| `example.json` | 跟內建範例一樣的數字（編的），複製後改成你的 |

## 步驟

```sh
python3 tco.py                        # 內建範例（數字是編的）
cp example.json my_rfp.json           # 複製範例 JSON，換成 bid desk 與 POC 的真實數字
python3 tco.py --config my_rfp.json
```

`example.json` 的格式跟 `tco.py` 裡的 `EXAMPLE` 一樣：

```json
{
  "demand_tok_s": 200000, "years": 4, "pue": 1.3, "usd_per_kwh": 0.12, "utilization": 0.6,
  "configs": {
    "server A (8 GPUs)": {"capex_usd": 300000, "power_kw": 10.0, "opex_usd_per_h": 1.0, "goodput_tok_s": 12000},
    "server B (8 GPUs)": {"capex_usd": 350000, "power_kw": 12.0, "opex_usd_per_h": 1.0, "goodput_tok_s": 16000}
  }
}
```

## 參考輸出（內建範例，數字是編的，只用來示範方法）

```
config                     $/h   (capex  power)  $/1M tok  tok/s/kW  servers   fleet CapEx  fleet kW
----------------------------------------------------------------------------------------------------
server A (8 GPUs)        11.12     8.56    1.56     0.429       923       17         5.1 M       221
server B (8 GPUs)        12.86     9.99    1.87     0.372      1026       13         4.5 M       203

lowest cost per 1M tokens: server B (8 GPUs)
  13% cheaper per token than server A (8 GPUs), 4 fewer servers for the same demand
```

讀法：B 每台比較貴、比較耗電，但 goodput 高 33%，所以每 token 便宜 13%，而且整個機隊少 4 台、總 CapEx 與總電力都比較低。這就是「別只比單卡價格或峰值 TFLOPS」的原因。

## 公式

- 每小時成本 = CapEx ÷（年數 × 8760）＋ 功耗 kW × PUE × 電價 ＋ 其他 OpEx
- 每小時 token = goodput（SLA 內實測）× 利用率 × 3600
- 每百萬 token 成本 = 每小時成本 ÷ 每小時 token × 10⁶
- 需要幾台 = ⌈ 尖峰需求 ÷ 單台 goodput ⌉（按尖峰配置，所以平均利用率會低於 100%）

goodput 一定要用 Lab 08 或 `vllm bench serve` 在客戶 SLA 下量到的數字，不能用規格表換算。

## 面試時怎麼講

> 「POC 開始前，我會先跟客戶把成功條件寫下來：模型、精度、輸入輸出長度分佈、TTFT 與 TPOT 的 SLA、準確度門檻。報告第一頁就是結論與每百萬 token 成本，後面附方法、環境版本與原始數據，讓客戶能自己重現。對手峰值比較高時，我會把比較拉回 SLA 下的 goodput、每瓦 token 數與總機隊成本。」

## 延伸練習

1. 依 `tco.py` 最後一行的提示做敏感度分析：利用率減半、折舊年限 3 年改 5 年、goodput 降 20%，哪個配置還領先？
2. 用 Lab 08 量到的數字填一份 `POC-Report-Template.md`。
3. 加上「機櫃數」限制：每櫃最多 40 kW 時，各要幾個機櫃？
