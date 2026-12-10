# Lab 09 · POC Report and TCO

## Goal

Turn the numbers you measured in the earlier labs into a POC report that both the customer and the bid desk can understand, and compute the "cost per million output tokens".

## Interview skills covered

- RFP-driven POC: define success criteria first, then measure, then report
- TCO: CapEx amortization, power (including PUE), utilization, goodput
- Notes §8.2 Q9: when a competitor has higher peak TFLOPS, how to win the customer over with engineering and cost
- Behavioral question: "Tell me about a time you explained a technical result to a non-technical audience"

## Files

| File | Purpose |
| --- | --- |
| `POC-Report-Template.md` | One-page POC report template (in English, since customer documents are usually in English) |
| `tco.py` | Cost per million tokens for two configurations, tok/s/kW, and how many servers it takes to meet demand |
| `example.json` | The same (made-up) numbers as the built-in example; copy it and replace them with yours |

## Steps

```sh
python3 tco.py                        # Built-in example (the numbers are made up)
cp example.json my_rfp.json           # Copy the example JSON and replace its numbers with real ones from the bid desk and the POC
python3 tco.py --config my_rfp.json
```

`example.json` uses the same format as `EXAMPLE` in `tco.py`:

```json
{
  "demand_tok_s": 200000, "years": 4, "pue": 1.3, "usd_per_kwh": 0.12, "utilization": 0.6,
  "configs": {
    "server A (8 GPUs)": {"capex_usd": 300000, "power_kw": 10.0, "opex_usd_per_h": 1.0, "goodput_tok_s": 12000},
    "server B (8 GPUs)": {"capex_usd": 350000, "power_kw": 12.0, "opex_usd_per_h": 1.0, "goodput_tok_s": 16000}
  }
}
```

## Reference output (built-in example; the numbers are made up and only demonstrate the method)

```
config                     $/h   (capex  power)  $/1M tok  tok/s/kW  servers   fleet CapEx  fleet kW
----------------------------------------------------------------------------------------------------
server A (8 GPUs)        11.12     8.56    1.56     0.429       923       17         5.1 M       221
server B (8 GPUs)        12.86     9.99    1.87     0.372      1026       13         4.5 M       203

lowest cost per 1M tokens: server B (8 GPUs)
  13% cheaper per token than server A (8 GPUs), 4 fewer servers for the same demand
```

How to read it: each B server costs more and draws more power, but its goodput is 33% higher, so it is 13% cheaper per token, and the whole fleet needs 4 fewer servers, with lower total CapEx and total power. This is why you "don't just compare per-GPU price or peak TFLOPS".

## Formulas

- Cost per hour = CapEx ÷ (years × 8760) + power kW × PUE × electricity price + other OpEx
- Tokens per hour = goodput (measured within the SLA) × utilization × 3600
- Cost per million tokens = cost per hour ÷ tokens per hour × 10⁶
- Servers needed = ⌈ peak demand ÷ goodput per server ⌉ (sized for peak, so average utilization will be below 100%)

goodput must be a number measured with Lab 08 or `vllm bench serve` under the customer's SLA, not one derived from a spec sheet.

## How to say it in an interview

> "Before a POC starts, I write down the success criteria with the customer: model, precision, input/output length distribution, TTFT and TPOT SLAs, and accuracy threshold. The first page of the report is the conclusion and the cost per million tokens, followed by the method, environment versions, and raw data, so the customer can reproduce it themselves. When a competitor has higher peak numbers, I bring the comparison back to goodput under the SLA, tokens per watt, and total fleet cost."

## Further exercises

1. Following the hint on the last line of `tco.py`'s output, do a sensitivity analysis: halve utilization, change depreciation from the example's 4 years to 3 and then 5 years, cut goodput by 20%. Which configuration still comes out ahead?
2. Fill in a `POC-Report-Template.md` with the numbers you measured in Lab 08.
3. Add a "rack count" constraint: at a maximum of 40 kW per rack, how many racks does each need?
