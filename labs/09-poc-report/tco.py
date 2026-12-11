#!/usr/bin/env python3
"""Cost per 1M output tokens for two inference configurations (the bid-desk conversation).

  python tco.py                       # runs the built-in EXAMPLE (made-up numbers)
  python tco.py --config my_rfp.json  # your own numbers, same keys as EXAMPLE below

Formula (NVIDIA-AMD-AI-Stack-Notes.md section 8.1):
  cost per hour   = CapEx / (years * 8760 h) + power kW * PUE * price per kWh + other OpEx per hour
  tokens per hour = goodput tok/s (measured at the SLA) * utilization * 3600
  cost per 1M tokens = cost per hour / tokens per hour * 1e6

Goodput means throughput *while TTFT/TPOT meet the SLA* - take it from lab 08 or `vllm bench serve`,
never from peak TFLOPS. The script also sizes each fleet for a target demand.
"""

import argparse
import json
import math

# EXAMPLE ONLY - invented round numbers to show the method. Replace them with the bid desk's prices,
# measured goodput from your POC, and the customer's power price before showing anyone a result.
EXAMPLE = {
    "demand_tok_s": 200000,  # customer's peak output tokens per second, fleet-wide
    "years": 4,  # depreciation period
    "pue": 1.3,  # data-centre power usage effectiveness
    "usd_per_kwh": 0.12,
    "utilization": 0.6,  # average share of the day the fleet is busy
    "configs": {
        "server A (8 GPUs)": {
            "capex_usd": 300000,
            "power_kw": 10.0,
            "opex_usd_per_h": 1.0,
            "goodput_tok_s": 12000,
        },
        "server B (8 GPUs)": {
            "capex_usd": 350000,
            "power_kw": 12.0,
            "opex_usd_per_h": 1.0,
            "goodput_tok_s": 16000,
        },
    },
}


def evaluate(cfg, common):
    capex_h = cfg["capex_usd"] / (common["years"] * 8760)
    power_h = cfg["power_kw"] * common["pue"] * common["usd_per_kwh"]
    cost_h = capex_h + power_h + cfg.get("opex_usd_per_h", 0.0)
    tokens_h = cfg["goodput_tok_s"] * common["utilization"] * 3600
    servers = math.ceil(
        common["demand_tok_s"] / cfg["goodput_tok_s"]
    )  # sized for peak, at the SLA
    return {
        "capex_h": capex_h,
        "power_h": power_h,
        "cost_h": cost_h,
        "usd_per_1m": cost_h / tokens_h * 1e6,
        "tok_s_per_kw": cfg["goodput_tok_s"] / (cfg["power_kw"] * common["pue"]),
        "servers": servers,
        "fleet_capex": servers * cfg["capex_usd"],
        "fleet_kw": servers * cfg["power_kw"] * common["pue"],
    }


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--config", help="JSON file with the same keys as EXAMPLE")
    args = ap.parse_args()
    data = json.load(open(args.config)) if args.config else EXAMPLE
    if not args.config:
        print("EXAMPLE numbers (invented) - pass --config with real ones.\n")
    print(
        f"demand {data['demand_tok_s']:,} tok/s · {data['years']} y depreciation · PUE {data['pue']} · "
        f"${data['usd_per_kwh']}/kWh · utilization {data['utilization']:.0%}\n"
    )
    head = (
        f"{'config':<22}{'$/h':>8}{'(capex':>9}{'power)':>8}{'$/1M tok':>10}{'tok/s/kW':>10}"
        f"{'servers':>9}{'fleet CapEx':>14}{'fleet kW':>10}"
    )
    print(head)
    print("-" * len(head))
    rows = {}
    for name, cfg in data["configs"].items():
        r = rows[name] = evaluate(cfg, data)
        print(
            f"{name:<22}{r['cost_h']:>8.2f}{r['capex_h']:>9.2f}{r['power_h']:>8.2f}{r['usd_per_1m']:>10.3f}"
            f"{r['tok_s_per_kw']:>10.0f}{r['servers']:>9}{r['fleet_capex'] / 1e6:>12.1f} M{r['fleet_kw']:>10.0f}"
        )
    best = min(rows, key=lambda n: rows[n]["usd_per_1m"])
    others = [n for n in rows if n != best]
    print(f"\nlowest cost per 1M tokens: {best}")
    for n in others:
        saving = 1 - rows[best]["usd_per_1m"] / rows[n]["usd_per_1m"]
        diff = rows[n]["servers"] - rows[best]["servers"]
        fleet = f"{diff} fewer servers" if diff >= 0 else f"{-diff} more servers"
        print(f"  {saving:.0%} cheaper per token than {n}, {fleet} for the same demand")
    print(
        "Sensitivity to try: halve utilization, change years 3 -> 5, or lower goodput by 20% "
        "(a tighter SLA) - which config stays ahead?"
    )


if __name__ == "__main__":
    main()
