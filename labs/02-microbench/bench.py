#!/usr/bin/env python3
"""Measure achieved GEMM TFLOPS and memory bandwidth, then place each kernel on a roofline.

Runs on whatever PyTorch finds: NVIDIA (CUDA), AMD (ROCm - PyTorch still calls it "cuda"),
Apple (MPS) or the CPU. The same script on two machines gives you a like-for-like comparison,
which is exactly what a POC or RFP benchmark needs.

  python bench.py                       # auto device, default sizes
  python bench.py --device cpu --quick  # small sizes for a laptop
  python bench.py --peak-tflops 1307 --peak-tbs 5.3   # compare with a spec sheet (MI300X BF16 dense)
"""

import argparse
import platform
import time

import torch


def pick_device(name):
    if name != "auto":
        return torch.device(name)
    if torch.cuda.is_available():
        return torch.device("cuda")
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return torch.device("mps")
    return torch.device("cpu")


def sync(device):
    if device.type == "cuda":
        torch.cuda.synchronize()
    elif device.type == "mps":
        torch.mps.synchronize()


def timed(fn, device, warmup=3, iters=10):
    """Median wall time of fn() in seconds. GPU work is asynchronous, so synchronize around it."""
    for _ in range(warmup):
        fn()
    sync(device)
    times = []
    for _ in range(iters):
        t0 = time.perf_counter()
        fn()
        sync(device)
        times.append(time.perf_counter() - t0)
    times.sort()
    return times[len(times) // 2]


def describe(device):
    if device.type == "cuda":
        p = torch.cuda.get_device_properties(device)
        backend = (
            f"ROCm/HIP {torch.version.hip}"
            if torch.version.hip
            else f"CUDA {torch.version.cuda}"
        )
        return f"{p.name} · {p.total_memory / 2**30:.0f} GiB · {p.multi_processor_count} SMs/CUs · {backend}"
    if device.type == "mps":
        return f"Apple GPU (MPS) · {platform.machine()}"
    return f"CPU · {platform.processor() or platform.machine()} · {torch.get_num_threads()} threads"


def gemm(device, n, dtype):
    a = torch.randn(n, n, device=device, dtype=dtype)
    b = torch.randn(n, n, device=device, dtype=dtype)
    t = timed(lambda: a @ b, device)
    flops = 2 * n**3  # one multiply + one add per inner-product term
    bytes_moved = (
        3 * n * n * a.element_size()
    )  # read A, read B, write C (ideal, perfect reuse)
    return flops / t / 1e12, flops / bytes_moved, t


def copy_bw(device, mib):
    n = mib * 2**20 // 4
    x = torch.empty(n, device=device, dtype=torch.float32)
    y = torch.empty_like(x)
    t = timed(lambda: y.copy_(x), device)
    return 2 * x.numel() * 4 / t / 1e12, t  # read x + write y


def add_kernel(device, mib):
    n = mib * 2**20 // 4
    x = torch.randn(n, device=device)
    y = torch.randn(n, device=device)
    t = timed(lambda: x + y, device)
    flops, bytes_moved = n, 3 * n * 4  # 1 add per element; read x, read y, write out
    return flops / t / 1e12, flops / bytes_moved, bytes_moved / t / 1e12


def main():
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--device", default="auto", help="auto | cuda | mps | cpu")
    ap.add_argument("--quick", action="store_true", help="small sizes (laptop / CPU)")
    ap.add_argument(
        "--peak-tflops",
        type=float,
        help="spec-sheet peak for the GEMM dtype, to compute efficiency",
    )
    ap.add_argument(
        "--peak-tbs", type=float, help="spec-sheet memory bandwidth in TB/s"
    )
    args = ap.parse_args()
    device = pick_device(args.device)
    torch.manual_seed(0)
    print("Device:", describe(device), "· PyTorch", torch.__version__)

    sizes = [512, 1024, 2048] if args.quick else [1024, 4096, 8192]
    dtypes = (
        [torch.float32]
        if device.type == "cpu"
        else [torch.float32, torch.float16, torch.bfloat16]
    )
    if device.type == "mps":
        dtypes = [torch.float32, torch.float16]

    print("\nGEMM  (C = A @ B, square n x n)")
    print(f"  {'dtype':<10}{'n':>6}{'TFLOPS':>10}{'FLOP/byte':>11}{'ms':>9}")
    best = 0.0
    for dt in dtypes:
        for n in sizes:
            tflops, ai, t = gemm(device, n, dt)
            best = max(best, tflops)
            print(
                f"  {str(dt).replace('torch.', ''):<10}{n:>6}{tflops:>10.2f}{ai:>11.0f}{t * 1e3:>9.2f}"
            )

    mib = 64 if args.quick else 1024
    bw, t = copy_bw(device, mib)
    print(
        f"\nMemory copy {mib} MiB fp32: {bw * 1e3:.0f} GB/s achieved ({t * 1e3:.2f} ms)"
    )
    add_tflops, add_ai, add_bw = add_kernel(device, mib)
    print(
        f"Elementwise add: {add_tflops * 1e3:.2f} GFLOPS at {add_ai:.3f} FLOP/byte -> limited by memory "
        f"({add_bw * 1e3:.0f} GB/s)"
    )

    peak_t = args.peak_tflops or best
    peak_b = args.peak_tbs or bw
    ridge = peak_t / peak_b
    print(
        f"\nRoofline ({'spec sheet' if args.peak_tflops else 'measured best'}): peak {peak_t:.2f} TFLOPS, "
        f"{peak_b * 1e3:.0f} GB/s -> ridge point {ridge:.1f} FLOP/byte"
    )
    print(
        "  A kernel left of the ridge point is memory-bound; right of it, compute-bound."
    )
    print(
        f"  elementwise add  AI {add_ai:6.3f} -> memory-bound, ceiling {add_ai * peak_b * 1e3:.1f} GFLOPS"
    )
    n = sizes[-1]
    gemm_ai = 2 * n**3 / (3 * n * n * 4)
    side = "compute-bound" if gemm_ai > ridge else "memory-bound"
    print(f"  GEMM n={n} fp32 AI {gemm_ai:6.0f} -> {side}")
    if args.peak_tflops:
        print(
            f"  best GEMM reached {best / args.peak_tflops * 100:.0f}% of the spec-sheet peak"
        )
    if args.peak_tbs:
        print(
            f"  copy reached {bw / args.peak_tbs * 100:.0f}% of the spec-sheet bandwidth"
        )


if __name__ == "__main__":
    main()
