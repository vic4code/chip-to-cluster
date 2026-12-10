# Lab 04 · CUDA → HIP Port: warp 32 vs wavefront 64

> **Verification status:** `reduce_sum.hipified.cpp` was produced by hand following hipify-perl's conversion rules. None of the three files has been compiled or run in this repo (the dev machine has no GPU and no ROCm). Verify them yourself on a machine with `nvcc` or `hipcc`.

## Goal

Walk through the porting flow customers hit most often: CUDA program → automatic HIPIFY conversion → it compiles → **but the result is wrong** → find the cause and fix it.

## Interview skills covered

- Notes §8.2 Q2: "After HIPIFY it compiles but gives wrong results. What's the most likely cause?"
- Knowing that HIPIFY only renames APIs and does not change hardware assumptions baked into the algorithm
- AMD CDNA (MI300X / MI355X) wavefronts have 64 lanes; NVIDIA warps have 32

## The three files

| File | Contents |
| --- | --- |
| `reduce_sum.cu` | Original CUDA program: a warp-shuffle sum with hardcoded `32`, `offset = 16`, and the 32-bit mask `0xffffffff` |
| `reduce_sum.hipified.cpp` | What it looks like after HIPIFY: every `cuda*` becomes `hip*`, but all the 32 assumptions remain |
| `reduce_sum.hip.cpp` | Fixed version: uses `warpSize`, the 64-bit mask `~0ull`, and `warps = (blockDim.x + warpSize - 1) / warpSize` |

## Steps

```sh
# 1. NVIDIA (a Colab T4 works too): the original should print OK
nvcc -O3 reduce_sum.cu -o reduce_sum_cuda && ./reduce_sum_cuda

# 2. Run HIPIFY yourself and compare with reduce_sum.hipified.cpp (hipify-perl is available on ROCm machines)
hipify-perl reduce_sum.cu > my_hipified.cpp
diff my_hipified.cpp reduce_sum.hipified.cpp

# 3. AMD (gfx942 for MI300X, gfx950 for MI355X)
hipcc -O3 --offload-arch=gfx942 reduce_sum.hipified.cpp -o naive && ./naive   # Expected: wrong result or compile failure
hipcc -O3 --offload-arch=gfx942 reduce_sum.hip.cpp -o fixed && ./fixed         # Expected: OK
diff reduce_sum.hipified.cpp reduce_sum.hip.cpp                                 # See which lines were fixed
```

## Why the naive version breaks

- **Only half gets shuffled:** `offset` starts at 16, so it only sums 32 lanes; a wavefront has 64 lanes, and the other half is dropped.
- **Wrong lane / warp numbering:** On 64-lane hardware, `threadIdx.x % 32` makes two lanes both think they are lane 0.
- **Wrong mask width:** HIP's `_sync` shuffles require a 64-bit mask. The 32-bit `0xffffffff` covers only half the lanes, and newer ROCm versions reject it at compile time with a static assert.
- **Version differences:** `_sync` intrinsics such as `__shfl_down_sync` are enabled by default starting in ROCm 7.0; older versions need `-DHIP_ENABLE_WARP_SYNC_BUILTINS`.

## How to say it in an interview

> "HIPIFY only maps APIs. It doesn't understand the hardware assumptions in the code. The most common trap is warp size: CUDA code often hardcodes 32, but AMD CDNA uses 64, so the shuffle loops, lane numbering, and mask width all need to switch to `warpSize`. My approach is to grep for `32`, `0xffffffff`, `__shfl`, and `__ballot` first, then compare against a CPU result on a small test input. The second kind of trap is lower occupancy from different LDS and register usage, and for that you need `rocprof-compute`."

## Further exercises

1. In `reduce_sum.cu`, use `__ballot_sync` to count the positive numbers, then port it again (ballot returns 64 bits).
2. Try `hipify-clang` from the [HIPIFY docs](https://rocm.docs.amd.com/projects/HIPIFY/en/latest/) and compare it with `hipify-perl`.
3. Measure the fixed version's GB/s on MI300X and compare it with the memory bandwidth from Lab 02.
