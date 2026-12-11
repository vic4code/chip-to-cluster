#!/usr/bin/env python3
"""DDP vs FSDP on a toy transformer: same model, same data, different memory per rank.

  torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy ddp
  torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy fsdp
  torchrun --nproc-per-node=4 train_ddp_fsdp.py --strategy ddp --profile   # writes a trace for lab 07

CPU (gloo) on a laptop, or NCCL/RCCL on GPUs. What to compare between the two runs:
  * "model state per rank": DDP keeps a full copy of weights, grads and Adam state on every rank;
    FSDP (ZeRO-3 style) keeps only 1/N of each and all-gathers weights layer by layer.
  * loss: both must go down the same way - sharding changes memory, not the math.
"""

import argparse
import os
import time

import torch
import torch.distributed as dist
import torch.nn as nn
import torch.nn.functional as F
from torch.nn.parallel import DistributedDataParallel as DDP


class Block(nn.Module):
    def __init__(self, d, heads):
        super().__init__()
        self.ln1, self.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        self.attn = nn.MultiheadAttention(d, heads, batch_first=True)
        self.mlp = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(), nn.Linear(4 * d, d))

    def forward(self, x):
        h = self.ln1(x)
        mask = torch.triu(
            torch.ones(x.size(1), x.size(1), dtype=torch.bool, device=x.device), 1
        )
        x = x + self.attn(h, h, h, attn_mask=mask, need_weights=False)[0]
        return x + self.mlp(self.ln2(x))


class TinyLM(nn.Module):
    def __init__(self, vocab=1024, d=256, layers=4, heads=4, seq=128):
        super().__init__()
        self.emb = nn.Embedding(vocab, d)
        self.pos = nn.Parameter(torch.zeros(1, seq, d))
        self.blocks = nn.ModuleList(Block(d, heads) for _ in range(layers))
        self.head = nn.Linear(d, vocab)

    def forward(self, idx):
        x = self.emb(idx) + self.pos[:, : idx.size(1)]
        for b in self.blocks:
            x = b(x)
        return self.head(x)


def local_numel(t):
    # FSDP2 parameters are DTensors: count only the shard this rank stores.
    return t.to_local().numel() if hasattr(t, "to_local") else t.numel()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--strategy", choices=["ddp", "fsdp"], default="ddp")
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--batch", type=int, default=8, help="sequences per rank")
    ap.add_argument(
        "--bucket-mb",
        type=float,
        default=25,
        help="DDP gradient bucket size (PyTorch default 25)",
    )
    ap.add_argument("--profile", action="store_true")
    args = ap.parse_args()

    use_gpu = torch.cuda.is_available()
    dist.init_process_group("nccl" if use_gpu else "gloo")
    rank, world = dist.get_rank(), dist.get_world_size()
    device = (
        torch.device("cuda", int(os.environ.get("LOCAL_RANK", 0)))
        if use_gpu
        else torch.device("cpu")
    )
    if use_gpu:
        torch.cuda.set_device(device)
    torch.manual_seed(0)  # same initial weights on every rank

    model = TinyLM().to(device)
    if args.strategy == "ddp":
        model = DDP(
            model,
            device_ids=[device.index] if use_gpu else None,
            bucket_cap_mb=args.bucket_mb,
        )
    else:
        from torch.distributed.device_mesh import init_device_mesh
        from torch.distributed.fsdp import fully_shard  # FSDP2, PyTorch 2.6+

        mesh = init_device_mesh(
            device.type, (world,)
        )  # explicit mesh: never guesses the device
        for block in model.blocks:
            fully_shard(
                block, mesh=mesh
            )  # shard each block, all-gather it just in time
        fully_shard(model, mesh=mesh)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-3)

    # Synthetic "language": each token is the sum of the two before it, mod vocab (Fibonacci-like).
    # Each rank draws different sequences - that is what data parallelism means.
    g = torch.Generator().manual_seed(1234 + rank)

    def batch():
        seq = torch.empty(args.batch, 129, dtype=torch.long)
        seq[:, :2] = torch.randint(0, 1024, (args.batch, 2), generator=g)
        for t in range(2, 129):
            seq[:, t] = (seq[:, t - 1] + seq[:, t - 2]) % 1024
        return seq[:, :-1].to(device), seq[:, 1:].to(device)

    def step():
        x, y = batch()
        loss = F.cross_entropy(model(x).flatten(0, 1), y.flatten())
        opt.zero_grad(set_to_none=True)
        loss.backward()  # DDP: bucketed all-reduce; FSDP: reduce-scatter
        opt.step()
        return loss

    prof = None
    if args.profile:
        from torch.profiler import ProfilerActivity, profile, schedule

        acts = [ProfilerActivity.CPU] + ([ProfilerActivity.CUDA] if use_gpu else [])

        def on_ready(p):
            # Called once the "active" steps are recorded; without it the scheduled trace is dropped.
            out = f"trace_{args.strategy}_rank{rank}.json"
            p.export_chrome_trace(out)
            if rank == 0:
                print(f"wrote {out} - open it at https://ui.perfetto.dev")
                print(
                    p.key_averages().table(sort_by="self_cpu_time_total", row_limit=12)
                )

        prof = profile(
            activities=acts,
            schedule=schedule(wait=2, warmup=2, active=3, repeat=1),
            on_trace_ready=on_ready,
            record_shapes=True,
        )
        prof.start()

    t0 = time.perf_counter()
    for i in range(args.steps):
        loss = step()
        if prof:
            prof.step()
        if rank == 0 and (i % 10 == 0 or i == args.steps - 1):
            print(f"step {i:3d}  loss {loss.item():.3f}")
    elapsed = time.perf_counter() - t0

    params = sum(local_numel(p) for p in model.parameters())
    adam = sum(
        local_numel(v)
        for st in opt.state.values()
        for v in st.values()
        if torch.is_tensor(v) and v.dim() > 0
    )
    state_mb = (params * 2 + adam) * 4 / 2**20  # fp32 weights + grads + Adam m, v
    total = torch.tensor([state_mb], device=device)
    dist.all_reduce(total)
    if rank == 0:
        print(
            f"{args.strategy.upper()} · {world} ranks · model state per rank {state_mb:.1f} MB "
            f"(sum over ranks {total.item():.1f} MB) · {elapsed / args.steps * 1e3:.0f} ms/step"
        )
    if prof:
        prof.stop()
    dist.destroy_process_group()


if __name__ == "__main__":
    main()
