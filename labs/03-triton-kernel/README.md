# Lab 03 · Triton Fused Softmax

> **Verification status:** This repo has only run a Python syntax check on this lab. It has not been run on a GPU (the dev machine has no NVIDIA / AMD GPU). The first time you run it, check the numbers and the correctness check yourself.

## Goal

Write your own GPU kernel and see firsthand why "fusing several kernels into one" can make a memory-bound operation several times faster. The same Triton code runs on both NVIDIA and AMD.

## Interview skills covered

- Kernel fusion: fewer HBM reads and writes
- When a customer's custom op is missing a kernel on AMD, Triton is the fastest workaround (notes §8.2 Q10)
- Evaluating memory-bound kernels in GB/s, not just milliseconds

## Steps

**Google Colab (NVIDIA T4, free)**

```python
# Runtime → Change runtime type → T4 GPU
!pip install -q triton
!wget -q https://raw.githubusercontent.com/vic4code/high-performance-computing/main/labs/03-triton-kernel/softmax_triton.py
!python softmax_triton.py
```

**AMD Developer Cloud (MI300X)**

```sh
# Use the ROCm PyTorch container, which already includes Triton
docker run -it --device=/dev/kfd --device=/dev/dri --group-add video \
  -v "$PWD":/work -w /work rocm/pytorch:latest      # Run from the labs/03-triton-kernel directory
python softmax_triton.py
```

## What to look for

- The script compares three versions: hand-written eager (several kernels), `torch.softmax`, and the fused Triton version. It first checks that the Triton result matches `torch.softmax`.
- GB/s is "effective bandwidth": it always divides the ideal amount of reads and writes (read once, write once) by the time, so the eager version, which makes extra passes over memory, shows a lower number.
- The **eager version** reads and writes the matrix several times (max, subtract, exp, sum, divide), and each step is its own kernel.
- The **fused version** reads and writes each row only once, so its GB/s should be close to the memory bandwidth you measured in Lab 02.
- `torch.softmax` is already a fused kernel, so the Triton version should be about the same as it. Compare against the eager version to see the effect of fusion.

## How to say it in an interview

> "Operations like softmax are memory-bound. The bottleneck is moving data, not computing. I've written a fused version in Triton where one program handles one row, so the data goes in and out of HBM only once, and bandwidth utilization is much higher than the eager version. Triton also compiles on ROCm, so when a customer is missing a fused operator, you can stop the bleeding with Triton first and then push for a proper version in AITER or Composable Kernel."

## Further exercises

1. Change the row width to a number that isn't a power of 2 and observe what `BLOCK` and the mask do.
2. Turn it into an online softmax (compute max and sum in a single pass). This is the core trick behind FlashAttention.
3. Use Nsight Compute (`ncu`) or `rocprof-compute` to look at the fused version's HBM bandwidth utilization.
