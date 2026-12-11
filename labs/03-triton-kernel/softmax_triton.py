#!/usr/bin/env python3
"""Fused row softmax in Triton vs. eager PyTorch - why kernel fusion matters.

Needs a GPU: NVIDIA (CUDA) or AMD Instinct/Radeon (ROCm). The Triton source is identical on both;
the compiler targets PTX or AMDGPU ISA. Free options: Google Colab (NVIDIA T4) or AMD Developer
Cloud credits from the AMD AI Developer Program.

  pip install torch triton      # on ROCm use the ROCm PyTorch wheel, which bundles Triton
  python softmax_triton.py

What to look for: softmax is memory-bound. The eager version launches several kernels and reads
and writes the matrix several times; the fused kernel reads it once and writes it once, so its
GB/s is much closer to the HBM bandwidth.
"""

import torch
import triton
import triton.language as tl


@triton.jit
def softmax_kernel(
    out_ptr, in_ptr, in_row_stride, out_row_stride, n_cols, BLOCK: tl.constexpr
):
    row = tl.program_id(0)  # one program instance per row
    offs = tl.arange(0, BLOCK)
    mask = offs < n_cols
    x = tl.load(in_ptr + row * in_row_stride + offs, mask=mask, other=-float("inf"))
    x = x - tl.max(x, axis=0)  # subtract the row max for numerical stability
    num = tl.exp(x)
    den = tl.sum(num, axis=0)
    tl.store(out_ptr + row * out_row_stride + offs, num / den, mask=mask)


def softmax_triton(x):
    rows, cols = x.shape
    block = triton.next_power_of_2(cols)
    # More warps (NVIDIA, 32 lanes) / wavefronts (AMD CDNA, 64 lanes) for wider rows.
    num_warps = 4 if block <= 2048 else 8 if block <= 8192 else 16
    out = torch.empty_like(x)
    softmax_kernel[(rows,)](
        out, x, x.stride(0), out.stride(0), cols, BLOCK=block, num_warps=num_warps
    )
    return out


def softmax_eager(x):
    # What you get without fusion: each line is at least one kernel and one full pass over memory.
    m = x.max(dim=1, keepdim=True).values
    e = torch.exp(x - m)
    return e / e.sum(dim=1, keepdim=True)


def main():
    assert (
        torch.cuda.is_available()
    ), "needs an NVIDIA or AMD GPU (PyTorch exposes both as 'cuda')"
    name = torch.cuda.get_device_name()
    backend = (
        f"ROCm {torch.version.hip}"
        if torch.version.hip
        else f"CUDA {torch.version.cuda}"
    )
    print(f"{name} · {backend} · Triton {triton.__version__}")
    torch.manual_seed(0)
    print(f"{'rows x cols':>14}{'eager GB/s':>12}{'torch GB/s':>12}{'triton GB/s':>13}")
    for cols in [1024, 4096, 16384]:
        x = torch.randn(4096, cols, device="cuda", dtype=torch.float32)
        y = softmax_triton(x)
        torch.testing.assert_close(y, torch.softmax(x, dim=1), atol=1e-5, rtol=1e-5)
        gbytes = 2 * x.numel() * x.element_size() / 1e9  # ideal: read once, write once
        row = []
        for fn in (softmax_eager, lambda t: torch.softmax(t, dim=1), softmax_triton):
            ms = triton.testing.do_bench(lambda: fn(x))
            row.append(gbytes / (ms / 1e3))
        print(
            f"{'4096 x ' + str(cols):>14}{row[0]:>12.0f}{row[1]:>12.0f}{row[2]:>13.0f}"
        )
    print(
        "Compare the best column with your GPU's HBM bandwidth (bench.py in lab 02 measures it)."
    )


if __name__ == "__main__":
    main()
