# Lab 05 · Distributed: all-reduce Bandwidth and DDP vs FSDP

## Goal

1. Measure all-reduce algbw and busbw using the same definitions as `nccl-tests` / `rccl-tests`.
2. Train the same small model with DDP and with FSDP, and see how much per-rank memory differs and whether the loss is the same.

Everything runs on a laptop CPU (gloo backend), and the code runs unchanged on a GPU machine (NCCL / RCCL).

## Interview skills covered

- What busbw is, and why you compare it with NIC / xGMI / NVLink speeds
- The difference between DDP and FSDP (ZeRO-3) and the communication each uses (all-reduce vs all-gather + reduce-scatter)
- Notes §8.2 Q5, Q7, Q8 (parallelism strategy, MFU, scaling prediction)

## Steps

```sh
pip install torch            # Python 3.10+ recommended; 3.9 also needs pip install importlib_metadata
torchrun --nproc-per-node=4 allreduce_bench.py --max-mb 16
torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy ddp
torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy fsdp
# GPU machine (8 GPUs)
torchrun --nproc-per-node=8 allreduce_bench.py --max-mb 1024
```

## Reference output (Apple Silicon Mac, 4 CPU ranks, gloo)

- all-reduce: busbw is about 2.3 GB/s at 4 MB (CPU processes communicate through memory, so the number is only useful for understanding trends).
- DDP vs FSDP (the same TinyLM, 4 layers, d=256, 30 steps):

| Strategy | Model state per rank | Total across 4 ranks | Time per step | loss |
| --- | --- | --- | --- | --- |
| DDP | 56.7 MB | 226.9 MB | 171 ms | 7.142 → 6.877 |
| FSDP | 14.6 MB | 56.7 MB | 237 ms | 7.142 → 6.877 |

## Three things to understand

- **busbw = algbw × 2(n−1)/n:** In a ring all-reduce, each rank actually sends and receives about 2(n−1)/n times the data. After multiplying that back in, the number no longer depends on the rank count and can be compared directly with link bandwidth. If busbw on an 8-GPU node is far below the xGMI / NVLink spec, check the topology or the configuration.
- **FSDP stores only 1/4 per rank:** 56.7 / 4 ≈ 14.2 MB (the small extra is small parameters that aren't sharded). The cost is an all-gather of the weights in every layer's forward and backward pass, so on a CPU it is actually slower; on a GPU, compute/communication overlap hides that time.
- **The loss is identical:** Sharding only changes where data lives, not the math. If the loss differs, there's a bug.

## How to say it in an interview

> "I first use rccl-tests to confirm busbw is close to the link spec, and then run the model. With DDP, every GPU holds the full weights, gradients, and Adam state; FSDP, like ZeRO-3, shards them into 1/N and trades all-gathers for memory. On 4 ranks I measured model state dropping from 56.7 MB to 14.6 MB per rank, with identical loss curves. In practice, at 70B and above you almost always need FSDP or ZeRO-3, and then the question is whether communication can overlap with compute."

## Further exercises

1. `--bucket-mb 1` vs `25`: how does DDP's gradient bucket size affect the number of all-reduce calls? (Lab 07 measures this with a trace.)
2. On a GPU machine, set `NCCL_DEBUG=INFO` and see which algorithm (ring / tree) and which link it picks.
3. Increase the rank count from 2 to 8 and plot how busbw changes.
