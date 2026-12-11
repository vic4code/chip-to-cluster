#!/usr/bin/env python3
"""Summarize a PyTorch profiler Chrome trace: where does one training step spend its time?

  python trace_summary.py trace_ddp_rank0.json
  python trace_summary.py trace_b25.json trace_b1.json      # compare two runs

Standard library only. It reads the same JSON file you open in https://ui.perfetto.dev and prints:
  * steps recorded and average step time (ProfilerStep#N spans)
  * collective calls (all_reduce, all_gather, reduce_scatter ...) per step and their total time
  * the top operators by total time
On a GPU trace the same file also has the kernels (cat "kernel"): the script lists the top ones.
"""

import json
import sys
from collections import defaultdict

COLLECTIVES = (
    "all_reduce",
    "allreduce",
    "all_gather",
    "allgather",
    "reduce_scatter",
    "reducescatter",
    "broadcast",
    "all_to_all",
    "alltoall",
)


def summarize(path):
    events = [e for e in json.load(open(path))["traceEvents"] if e.get("ph") == "X"]
    # GPU traces repeat step and NCCL/RCCL ranges as "gpu_user_annotation"; keep the CPU-side copy only.
    events = [e for e in events if e.get("cat") != "gpu_user_annotation"]
    steps = [e for e in events if e.get("name", "").startswith("ProfilerStep#")]
    n_steps = max(len(steps), 1)
    step_ms = sum(e["dur"] for e in steps) / n_steps / 1e3 if steps else float("nan")

    coll_calls, coll_us = defaultdict(int), defaultdict(float)
    ops, kernels = defaultdict(float), defaultdict(float)
    for e in events:
        name, cat = e.get("name", ""), e.get("cat", "")
        low = name.lower()
        # Count the backend-level span (gloo:/nccl:/rccl:), not every wrapper around it.
        if (
            any(c in low for c in COLLECTIVES)
            and ":" in name
            and not name.startswith("c10d::")
        ):
            coll_calls[name] += 1
            coll_us[name] += e["dur"]
        elif cat == "cpu_op" and name.startswith("aten::"):
            ops[name] += e["dur"]
        elif cat == "kernel":
            kernels[name] += e["dur"]

    print(f"\n{path}")
    print(f"  steps recorded {len(steps)} · average step {step_ms:.1f} ms")
    for name in sorted(coll_calls):
        print(
            f"  {name:<28} {coll_calls[name] / n_steps:6.1f} calls/step  "
            f"{coll_us[name] / n_steps / 1e3:8.2f} ms/step (sum of spans, async ones may overlap)"
        )
    print("  top aten ops (ms per step, CPU time incl. children):")
    for name, us in sorted(ops.items(), key=lambda kv: -kv[1])[:6]:
        print(f"    {name:<44} {us / n_steps / 1e3:8.2f}")
    if kernels:
        print("  top GPU kernels (ms per step):")
        for name, us in sorted(kernels.items(), key=lambda kv: -kv[1])[:6]:
            print(f"    {name[:60]:<60} {us / n_steps / 1e3:8.2f}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for p in sys.argv[1:]:
        summarize(p)
