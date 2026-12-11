#!/usr/bin/env python3
"""All-reduce bandwidth benchmark in the style of nccl-tests / rccl-tests (algbw and busbw).

  # one machine, 4 processes on the CPU (gloo backend) - works on a laptop
  torchrun --nproc-per-node=4 allreduce_bench.py
  # one GPU node: NCCL on NVIDIA, RCCL on AMD (PyTorch calls both backend "nccl")
  torchrun --nproc-per-node=8 allreduce_bench.py --max-mb 1024
  # two nodes under Slurm: see ../06-slurm-docker/allreduce.sbatch

algbw = message size / time. busbw = algbw * 2(n-1)/n for all-reduce, which removes the
dependence on the rank count so you can compare busbw with the link or NIC speed.
"""

import argparse
import os
import time

import torch
import torch.distributed as dist


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--min-kb", type=int, default=4)
    ap.add_argument("--max-mb", type=int, default=64)
    ap.add_argument("--iters", type=int, default=20)
    args = ap.parse_args()

    use_gpu = torch.cuda.is_available()
    backend = "nccl" if use_gpu else "gloo"
    dist.init_process_group(backend)
    rank, world = dist.get_rank(), dist.get_world_size()
    local_rank = int(os.environ.get("LOCAL_RANK", 0))
    device = torch.device("cuda", local_rank) if use_gpu else torch.device("cpu")
    if use_gpu:
        torch.cuda.set_device(device)

    def sync():
        if use_gpu:
            torch.cuda.synchronize()

    if rank == 0:
        host = os.environ.get("SLURMD_NODENAME") or os.uname().nodename
        name = (
            "RCCL"
            if use_gpu and torch.version.hip
            else "NCCL" if use_gpu else "gloo (CPU)"
        )
        print(f"all_reduce · {world} ranks · backend {name} · first host {host}")
        print(f"{'size':>10}{'time (us)':>12}{'algbw GB/s':>12}{'busbw GB/s':>12}")

    size = args.min_kb * 1024
    while size <= args.max_mb * 2**20:
        x = torch.ones(size // 4, dtype=torch.float32, device=device)
        for _ in range(3):
            dist.all_reduce(x)
        sync()
        dist.barrier()
        t0 = time.perf_counter()
        for _ in range(args.iters):
            dist.all_reduce(x)
        sync()
        t = (time.perf_counter() - t0) / args.iters
        # Check the answer: after warm-up and timed rounds every element is world ** rounds.
        expected = float(world) ** (3 + args.iters)
        assert torch.allclose(
            x[:1], torch.tensor([expected], device=device), rtol=1e-3
        ), "wrong all-reduce result"
        algbw = size / t / 1e9
        busbw = algbw * 2 * (world - 1) / world
        if rank == 0:
            label = f"{size // 1024} KB" if size < 2**20 else f"{size // 2 ** 20} MB"
            print(f"{label:>10}{t * 1e6:>12.1f}{algbw:>12.2f}{busbw:>12.2f}")
        size *= 4
    dist.destroy_process_group()


if __name__ == "__main__":
    main()
