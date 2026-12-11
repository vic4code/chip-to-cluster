#!/usr/bin/env python3
"""DDP training that survives a requeue: checkpoint every N steps, resume from the last one.

Run by train.sbatch (srun starts one task per rank, so SIGUSR1 from Slurm reaches every rank).
Also works on one machine:
  torchrun --nproc-per-node=2 train_ckpt.py --steps 60 --ckpt /tmp/ckpt.pt
"""

import argparse
import os
import signal
import subprocess
import sys
import time

import torch
import torch.distributed as dist
import torch.nn.functional as F
from torch.nn.parallel import DistributedDataParallel as DDP

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "05-distributed")
)
from train_ddp_fsdp import TinyLM  # noqa: E402  (same toy model as lab 05)

stop_requested = False


def on_usr1(signum, frame):
    # Slurm sends SIGUSR1 shortly before the time limit (--signal=USR1@60): save and exit cleanly.
    global stop_requested
    stop_requested = True


def save(path, model, opt, step, data_states):
    tmp = path + ".tmp"
    torch.save(
        {
            "model": model.module.state_dict(),
            "opt": opt.state_dict(),
            "step": step,
            "data": data_states,
        },
        tmp,
    )  # data: each rank's sampler state, so no batch is replayed
    os.replace(tmp, path)  # atomic rename: a crash mid-write never leaves a broken file


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", type=int, default=120)
    ap.add_argument(
        "--every", type=int, default=10, help="checkpoint interval in steps"
    )
    ap.add_argument("--ckpt", required=True)
    ap.add_argument(
        "--sleep",
        type=float,
        default=0.5,
        help="slow each step down so you can requeue mid-run",
    )
    args = ap.parse_args()
    signal.signal(signal.SIGUSR1, on_usr1)

    # Launched by srun with one task per rank (no torchrun): map Slurm's variables to PyTorch's.
    if "RANK" not in os.environ and "SLURM_PROCID" in os.environ:
        os.environ["RANK"] = os.environ["SLURM_PROCID"]
        os.environ["WORLD_SIZE"] = os.environ["SLURM_NTASKS"]
        os.environ["LOCAL_RANK"] = os.environ["SLURM_LOCALID"]
    dist.init_process_group("gloo")
    rank, world = dist.get_rank(), dist.get_world_size()
    torch.manual_seed(0)
    model = DDP(TinyLM(layers=2))
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3)

    g = torch.Generator().manual_seed(1234 + rank)
    start = 0
    if os.path.exists(args.ckpt):
        state = torch.load(args.ckpt, map_location="cpu")
        model.module.load_state_dict(state["model"])
        opt.load_state_dict(state["opt"])
        start = state["step"]
        if len(state.get("data", [])) == world:
            g.set_state(state["data"][rank])
        elif rank == 0:
            print(
                "checkpoint was saved by a different number of ranks; data order restarts from the seed",
                flush=True,
            )
        if rank == 0:
            print(f"resumed from step {start} ({args.ckpt})", flush=True)

    stopped = False
    for step in range(start, args.steps):
        seq = torch.empty(8, 129, dtype=torch.long)
        seq[:, :2] = torch.randint(0, 1024, (8, 2), generator=g)
        for t in range(2, 129):
            seq[:, t] = (seq[:, t - 1] + seq[:, t - 2]) % 1024
        loss = F.cross_entropy(model(seq[:, :-1]).flatten(0, 1), seq[:, 1:].flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        time.sleep(args.sleep)
        done = step + 1
        if rank == 0 and done % 10 == 0:
            host = os.environ.get("SLURMD_NODENAME", "local")
            print(
                f"step {done:4d}  loss {loss.item():.3f}  ({world} ranks, rank 0 on {host})",
                flush=True,
            )
        flag = torch.tensor([1 if stop_requested else 0])
        dist.all_reduce(flag)  # every rank agrees on stopping together
        if done % args.every == 0 or done == args.steps or flag.item():
            states = [None] * world
            dist.all_gather_object(
                states, g.get_state()
            )  # collect every rank's data position
            if rank == 0:
                save(args.ckpt, model, opt, done, states)
            dist.barrier()
        if flag.item():
            stopped = True
            if rank == 0:
                print(
                    f"SIGUSR1: checkpoint saved at step {done}, requeueing the job",
                    flush=True,
                )
                if (
                    "SLURM_JOB_ID" in os.environ
                ):  # put ourselves back in the queue; resume later
                    subprocess.run(
                        ["scontrol", "requeue", os.environ["SLURM_JOB_ID"]], check=False
                    )
            break
    if rank == 0 and not stopped:
        print("training finished", flush=True)
    dist.destroy_process_group()


if __name__ == "__main__":
    main()
