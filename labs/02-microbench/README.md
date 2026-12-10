# Lab 02 · GEMM and Memory Bandwidth Microbenchmark

## Goal

On any machine, measure the "actual" matrix-multiply TFLOPS and memory GB/s, draw a Roofline, decide whether an operation is memory-bound or compute-bound, and compute the efficiency against the spec sheet.

## Interview skills covered

- The first step of a POC / RFP: running the same script on both machines is the only fair comparison
- Roofline: arithmetic intensity, ridge point
- Explaining "why measured numbers never reach the spec-sheet peak"

## Steps

```sh
pip install torch
python bench.py                       # Picks the device automatically: CUDA / ROCm / MPS / CPU
python bench.py --device cpu --quick  # Small sizes for a laptop CPU
# With a GPU, pass the spec-sheet peaks to compute efficiency (look them up on the official spec page; they differ by dtype and sparse vs dense)
python bench.py --peak-tflops <BF16 dense TFLOPS> --peak-tbs <HBM TB/s>
```

On AMD GPUs, the ROCm build of PyTorch also calls the device `cuda`, so no code changes are needed.

## Reference output (Apple Silicon Mac, MPS, PyTorch 2.8, excerpt)

```
Device: Apple GPU (MPS) · arm64 · PyTorch 2.8.0

GEMM  (C = A @ B, square n x n)
  dtype          n    TFLOPS  FLOP/byte       ms
  float32     1024      1.10        171     1.95
  float32     4096      3.02        683    45.58
  float32     8192      2.37       1365   463.01
  float16     1024      2.26        341     0.95
  float16     4096      3.35       1365    41.04
  float16     8192      2.32       2731   472.99

Memory copy 1024 MiB fp32: 75 GB/s achieved (28.79 ms)
Elementwise add: 6.21 GFLOPS at 0.083 FLOP/byte -> limited by memory (75 GB/s)

Roofline (measured best): peak 3.35 TFLOPS, 75 GB/s -> ridge point 44.9 FLOP/byte
  elementwise add  AI  0.083 -> memory-bound, ceiling 6.2 GFLOPS
  GEMM n=8192 fp32 AI   1365 -> compute-bound
```

The Roofline peak uses the best GEMM across all dtypes (here, float16 at 3.35). On the same machine, `--device cpu` measures about 1.7 TFLOPS (fp32) and 49 GB/s. Numbers vary by a few % from run to run, so the script takes the median.

## Key points for reading the numbers

- **Always synchronize before and after timing** (`torch.cuda.synchronize()`): GPUs are asynchronous, so without syncing you only measure the time to "submit the commands".
- **Warm up first:** The first call includes kernel compilation and memory allocation.
- **Small matrices can't reach peak:** At n=1024 the kernel is too short and launch overhead takes a large share.
- **Elementwise add has an AI of only 0.083:** It does 1 addition per 12 bytes (read 2 fp32 values, write 1). No amount of compute helps; only bandwidth or fusion does (see Lab 03).

## How to say it in an interview

> "When I compare performance for a customer, the first step is running the same microbenchmark on both machines. I check what fraction of spec the GEMM and HBM bandwidth reach, to rule out issues like drivers, power settings, or thermal throttling, and only then move up to real models. If a kernel's arithmetic intensity is to the left of the ridge point, adding compute won't help. You need fusion or lower precision to cut data movement."

## Further exercises

1. Run it on a Colab T4 or AMD Developer Cloud, plug in the official spec peaks, and compute efficiency.
2. Change the GEMM n to something that isn't a multiple of 64 (for example 4095), see how much TFLOPS drops, and think about why (tile alignment).
3. Watch power and clock speed with `rocm-smi` / `amd-smi` or `nvidia-smi` while it runs, and look for throttling.
