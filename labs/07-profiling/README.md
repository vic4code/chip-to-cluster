# Lab 07 · Profiling: Finding Where the Time Goes in a Trace

## Goal

Record a trace of a training run, open it in Perfetto, and answer three questions: How long is one step? What share goes to compute, communication, and idle time? After changing one setting, what changed?

## Interview skills covered

- Notes §8.2 Q7: "MFU is only 25%. How do you find the cause?" The first step is looking at the timeline
- PyTorch Profiler ↔ Nsight Systems (NVIDIA) ↔ `rocprof-sys`, `rocprofv3` (AMD)
- DDP gradient buckets and compute/communication overlap

## Steps

```sh
pip install torch
cd ../05-distributed
torchrun --nproc-per-node=2 train_ddp_fsdp.py --strategy ddp --steps 10 --profile --bucket-mb 25
mv trace_ddp_rank0.json trace_b25.json
torchrun --nproc-per-node=2 train_ddp_fsdp.py --strategy ddp --steps 10 --profile --bucket-mb 1
mv trace_ddp_rank0.json trace_b1.json
python ../07-profiling/trace_summary.py trace_b25.json trace_b1.json
```

Then open `trace_b25.json` at [ui.perfetto.dev](https://ui.perfetto.dev) (the file is parsed only in your browser and never uploaded), and look for `ProfilerStep#`, `DistributedDataParallel.forward`, and `gloo:all_reduce`.

The profiler uses `schedule(wait=2, warmup=2, active=3)`: skip the first 2 steps, warm up for 2, and record only 3. When recording ends it calls `on_trace_ready` to write the file. Without this callback, the trace is thrown away.

## Reference output (Apple Silicon Mac, 2 CPU ranks)

```
trace_b25.json
  steps recorded 3 · average step 121.9 ms
  gloo:all_reduce                 1.0 calls/step     20.80 ms/step (sum of spans, async ones may overlap)
  top aten ops (ms per step, CPU time incl. children):
    aten::linear                                    20.16
    aten::addmm                                     14.91
    aten::gelu                                      14.53
    aten::mm                                        14.44
    aten::gelu_backward                              9.35
    aten::_scaled_dot_product_flash_attention_for_cpu_backward     7.99

trace_b1.json
  steps recorded 3 · average step 112.5 ms
  gloo:all_reduce                14.0 calls/step     16.95 ms/step (sum of spans, async ones may overlap)
  top aten ops (ms per step, CPU time incl. children):
    aten::linear                                    24.82
    aten::addmm                                     18.20
    aten::gelu                                      15.79
    aten::mm                                        15.31
    aten::scaled_dot_product_attention               9.58
    aten::_scaled_dot_product_flash_attention_for_cpu     9.55
```

The all-reduce ms/step is the sum of the individual span durations. Asynchronous calls overlap each other, so use it only for comparison, not for subtracting from the step time.

TinyLM has about 3.7M parameters (56.7 MB ÷ 16 B), and its fp32 gradients are about 15 MB:

- **25 MB bucket:** All gradients fit in 1 bucket, so there is 1 all-reduce per step, and sending can't start until the whole backward pass finishes.
- **1 MB bucket:** Split into 14 buckets, so each part is sent as soon as that part of the backward pass is done, and communication can overlap with the remaining compute.

On a CPU the step times are about the same (within noise). On multi-node GPUs, buckets that are too large keep communication from overlapping, while buckets that are too small pile up per-call latency. The PyTorch default is 25 MB; find the best value by sweeping a few values on the target machine.

## Equivalent tools on GPUs

| What you want to see | This lab | NVIDIA | AMD ROCm |
| --- | --- | --- | --- |
| Overall timeline, CPU/GPU gaps, communication | PyTorch Profiler + Perfetto | `nsys profile torchrun ...` | `rocprof-sys`, `rocprofv3 --kernel-trace` |
| Bandwidth, compute, occupancy of a single kernel | — | `ncu` (Nsight Compute) | `rocprof-compute` |
| Live power, temperature, utilization | — | `nvidia-smi`, DCGM | `amd-smi` |

On a GPU, `trace_summary.py` also lists the most time-consuming kernels (events in the trace whose `cat` is `kernel`).

## How to say it in an interview

> "When MFU is low, I first record a timeline and split a step into three parts: compute, exposed communication, and idle. If idle is large, I look at the DataLoader and CPU launch overhead, and CUDA/HIP Graphs can help. If communication is large, I look at busbw, bucket size, and overlap. Only when compute dominates but MFU is still low do I drill down with `rocprof-compute` into a single kernel's Roofline. I've changed the DDP bucket from 25 MB to 1 MB, and in the trace all-reduce went from 1 call per step to 14, and you could clearly see communication start to interleave with backward."

## Further exercises

1. Record once with `--strategy fsdp`, find the all-gather and reduce-scatter calls, and check whether they appear in forward or backward.
2. Add a `loss.item()` line in the training loop and look for the extra sync point in the trace (more obvious on a GPU).
3. Record the same run with `nsys` or `rocprof-sys` on a GPU and compare it with the PyTorch Profiler results.
