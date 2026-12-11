#!/usr/bin/env python3
"""Back-of-the-envelope GPU memory calculator for LLM training and inference.

No GPU or third-party package needed (Python 3.9+).

Training (mixed precision with Adam), per model parameter:
  BF16 weights 2 B + BF16 grads 2 B + FP32 master weights 4 B + Adam m and v 8 B = 16 B
ZeRO shards these model states across the data-parallel (DP) group:
  ZeRO-1 shards the 12 B of optimizer state, ZeRO-2 also the grads, ZeRO-3 also the weights.
Tensor (TP) and pipeline (PP) parallelism split the model itself, so they divide everything.

Activations per transformer layer (Korthikanti et al. 2022, "Reducing Activation Recomputation
in Large Transformer Models", BF16, no recompute): s*b*h*(34 + 5*a*s/h) bytes.
  selective recompute keeps about s*b*h*34, full recompute keeps only the layer input 2*s*b*h.

Inference KV cache: 2 (K and V) * layers * kv_heads * head_dim * tokens * batch * bytes per value.

All results are estimates: real frameworks add CUDA/HIP context, allocator fragmentation,
communication buffers and temporary workspaces (often several GB per GPU).
"""

import argparse
import math

GiB = 1024**3
GB = 1e9

# Public architecture numbers from the model cards / config.json files.
MODELS = {
    "llama3-8b": dict(
        params=8.03e9, layers=32, hidden=4096, heads=32, kv_heads=8, head_dim=128
    ),
    "llama3-70b": dict(
        params=70.6e9, layers=80, hidden=8192, heads=64, kv_heads=8, head_dim=128
    ),
    "llama3-405b": dict(
        params=405.9e9, layers=126, hidden=16384, heads=128, kv_heads=8, head_dim=128
    ),
}

# Memory per GPU in GB as listed on the vendor product pages (B200: DGX B200 usable figure).
GPUS = {
    "H100": 80,
    "H200": 141,
    "B200": 180,
    "MI300X": 192,
    "MI325X": 256,
    "MI355X": 288,
}

BYTES = {"fp32": 4, "bf16": 2, "fp16": 2, "fp8": 1, "int8": 1, "fp4": 0.5, "int4": 0.5}


def training_bytes(m, dp=1, tp=1, pp=1, zero=0, seq=4096, mbs=1, recompute="selective"):
    psi = m["params"] / (tp * pp)  # parameters held by one model-parallel shard
    weights, grads, optim = 2 * psi, 2 * psi, 12 * psi
    if zero >= 1:
        optim /= dp
    if zero >= 2:
        grads /= dp
    if zero >= 3:
        weights /= dp
    s, b, h, a = seq, mbs, m["hidden"], m["heads"]
    per_layer = {
        "none": s * b * h * (34 + 5 * a * s / h),
        "selective": s * b * h * 34,
        "full": 2 * s * b * h,
    }[recompute]
    # With TP plus sequence parallelism each rank keeps 1/tp of the activations.
    # PP: layers / pp is the average; under 1F1B the first stage holds about pp micro-batches in flight,
    # i.e. roughly a full model's worth of layers - treat this as a lower bound for stage 0.
    acts = per_layer * (m["layers"] / pp) / tp
    return dict(weights=weights, grads=grads, optimizer=optim, activations=acts)


def inference_bytes(
    m, weight_dtype="bf16", kv_dtype="bf16", context=8192, batch=1, tp=1
):
    weights = m["params"] * BYTES[weight_dtype] / tp
    # TP splits KV heads across GPUs; beyond kv_heads ranks the heads are copied, not split further.
    kv = (
        2
        * m["layers"]
        * m["kv_heads"]
        * m["head_dim"]
        * context
        * batch
        * BYTES[kv_dtype]
        / min(tp, m["kv_heads"])
    )
    return dict(weights=weights, kv_cache=kv)


def show(title, parts):
    total = sum(parts.values())
    print(f"\n{title}")
    for k, v in parts.items():
        print(f"  {k:<12} {v / GB:10.1f} GB")
    print(f"  {'total':<12} {total / GB:10.1f} GB per GPU")
    fits = [f"{g} ({cap} GB)" for g, cap in GPUS.items() if total / GB <= cap * 0.9]
    print(
        "  fits with 10% headroom on:",
        ", ".join(fits) if fits else "none of the listed GPUs - shard more",
    )
    return total


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--model", choices=MODELS, default="llama3-70b")
    ap.add_argument("--mode", choices=["train", "infer", "both"], default="both")
    ap.add_argument("--dp", type=int, default=8)
    ap.add_argument("--tp", type=int, default=1)
    ap.add_argument("--pp", type=int, default=1)
    ap.add_argument("--zero", type=int, choices=[0, 1, 2, 3], default=3)
    ap.add_argument("--seq", type=int, default=4096)
    ap.add_argument("--mbs", type=int, default=1, help="micro-batch size per GPU")
    ap.add_argument(
        "--recompute", choices=["none", "selective", "full"], default="selective"
    )
    ap.add_argument("--weight-dtype", choices=BYTES, default="bf16")
    ap.add_argument("--kv-dtype", choices=BYTES, default="bf16")
    ap.add_argument(
        "--context", type=int, default=8192, help="tokens per sequence in the KV cache"
    )
    ap.add_argument(
        "--batch", type=int, default=16, help="concurrent sequences for inference"
    )
    args = ap.parse_args()
    m = MODELS[args.model]
    print(
        f"Model {args.model}: {m['params'] / 1e9:.1f} B parameters, {m['layers']} layers, hidden {m['hidden']}, "
        f"{m['heads']} heads / {m['kv_heads']} KV heads"
    )

    if args.mode in ("train", "both"):
        t = training_bytes(
            m, args.dp, args.tp, args.pp, args.zero, args.seq, args.mbs, args.recompute
        )
        show(
            f"Training · DP={args.dp} TP={args.tp} PP={args.pp} ZeRO-{args.zero} · seq {args.seq} · "
            f"micro-batch {args.mbs} · recompute={args.recompute}",
            t,
        )
        unsharded = m["params"] * 16
        print(
            f"  (model states without any sharding: {unsharded / GB:,.0f} GB = 16 B x parameters)"
        )

    if args.mode in ("infer", "both"):
        i = inference_bytes(
            m, args.weight_dtype, args.kv_dtype, args.context, args.batch, args.tp
        )
        show(
            f"Inference · weights {args.weight_dtype} · KV {args.kv_dtype} · {args.batch} sequences x "
            f"{args.context} tokens · TP={args.tp}",
            i,
        )
        per_token = (
            2 * m["layers"] * m["kv_heads"] * m["head_dim"] * BYTES[args.kv_dtype]
        )
        print(
            f"  KV cache per token: {per_token / 1024:.0f} KiB (all layers, one sequence)"
        )
        # GPU count comes from the whole (TP=1) footprint, whatever --tp was passed.
        whole = sum(
            inference_bytes(
                m, args.weight_dtype, args.kv_dtype, args.context, args.batch, 1
            ).values()
        )
        for g, cap in GPUS.items():
            n = math.ceil(whole / GB / (cap * 0.9))
            print(
                f"  {g:<7} needs at least {n} GPU(s) at this load (10% headroom, before TP overheads)"
            )


if __name__ == "__main__":
    main()
