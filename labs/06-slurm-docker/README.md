# Lab 06 · Slurm Cluster in Docker

## Goal

Build a mini Slurm cluster on your own computer with 3 containers (1 controller + 2 compute nodes), and practice what HPC customers do every day: submit multi-node jobs, watch the queue, resume a preempted job from a checkpoint, and take a broken node offline.

## Interview skills covered

- `sbatch` / `srun` / `squeue` / `sinfo` / `scontrol`
- Multi-node PyTorch: `MASTER_ADDR`, rendezvous, how each rank gets its number
- Fault tolerance: `--requeue`, `--signal`, atomic checkpoint writes, `SLURM_RESTART_COUNT`
- Operations: drain a node when its health check fails, resume it once fixed

## Files

| File | Purpose |
| --- | --- |
| `Dockerfile`, `entrypoint.sh` | Debian trixie + Slurm 24.11 + munge + CPU build of PyTorch |
| `slurm.conf`, `cgroup.conf` | 2 nodes `c[1-2]`, `select/cons_tres`; comments explain which settings a real GPU cluster changes |
| `cluster.sh` | `up` creates, `shell` enters the controller, `down` deletes everything |
| `allreduce.sbatch` | 2 nodes × 2 ranks, runs the Lab 05 all-reduce with torchrun |
| `train.sbatch`, `train_ckpt.py` | 2-node DDP training, saves a checkpoint every 10 steps, can resume after a requeue |

The whole repo is mounted at `/work` in every container to simulate the cluster's shared file system. Output goes to `out/` (git-ignored).

## Steps

```sh
./cluster.sh up          # The first run builds the image, takes a few minutes
./cluster.sh shell       # Enter the controller; type all the commands below here
sinfo                    # Both nodes idle

# 1. Multi-node all-reduce
sbatch allreduce.sbatch
squeue                   # Check job status
cat out/allreduce-*.out

# 2. Preemption and resume: submit training, send SIGUSR1 halfway (same as Slurm's warning when time is nearly up)
sbatch train.sbatch      # Note the job id, e.g. 2
sleep 25; scancel --signal=USR1 2
squeue                   # State becomes PD (BeginTime): a requeued job restarts only after about 2 minutes
cat out/train-2.out      # At the end you'll see resumed from step N and training finished

# 3. Node operations
scontrol update nodename=c2 state=drain reason="dcgm diag failed (demo)"
sinfo -R                 # See why the node is offline
sbatch allreduce.sbatch; squeue    # A job that needs 2 nodes gets stuck in PD
scontrol update nodename=c2 state=resume

exit
./cluster.sh down        # Always shut it down when you're done
```

## Reference output (Apple Silicon Mac, Docker)

An old `ckpt.pt` was deliberately left in place before submitting. The first run (restart count 0) deletes it and starts from step 0; SIGUSR1 was sent after step 30:

```
start · job 1 · restart count 0 · nodes c[1-2]
step   10  loss 7.014  (4 ranks, rank 0 on c1)
step   20  loss 7.049  (4 ranks, rank 0 on c1)
step   30  loss 6.955  (4 ranks, rank 0 on c1)
SIGUSR1: checkpoint saved at step 31, requeueing the job
start · job 1 · restart count 1 · nodes c[1-2]
resumed from step 31 (/work/labs/06-slurm-docker/out/ckpt.pt)
step   40  loss 6.873  (4 ranks, rank 0 on c1)
...
step  120  loss 5.707  (4 ranks, rank 0 on c1)
training finished
```

(Slurm's own `srun:` and `slurmstepd:` messages are omitted, for example `*** JOB 1 ON c1 CANCELLED ... DUE TO JOB REQUEUE ***`.)

During the drain exercise, the pending job's reason shows `(Nodes required for job are DOWN, DRAINED or reserved for jobs in higher priority partitions)`; after resume it starts running immediately.

## Two details people often ask about

- **Why doesn't `train.sbatch` use torchrun?** The `--signal=USR1@60` signal goes to the processes srun launched. With torchrun in between, the signal hits the launcher instead of the training processes. So here srun starts one task per rank, and the program maps `SLURM_PROCID`, `SLURM_NTASKS`, `SLURM_LOCALID` to `RANK`, `WORLD_SIZE`, `LOCAL_RANK` itself. The all-reduce job doesn't need signals, so it uses torchrun to show the other approach.
- **Why write the checkpoint to `.tmp` first and then `os.replace`?** If the job is killed mid-write, the old checkpoint is still intact. A rename on the same file system is atomic.
- **What's in the checkpoint?** The model, optimizer, step count, and each rank's data sampling state (generator state), so after resuming it doesn't revisit batches it has already trained on. A fresh `sbatch` (restart count 0) deletes the old checkpoint and starts over; only the requeued run resumes.

## Differences from a real GPU cluster

To run inside Docker, this lab turns off cgroups and task affinity (`CgroupPlugin=disabled`, `TaskPlugin=task/none`). A real cluster would use:

- `GresTypes=gpu` and `gres.conf` (`AutoDetect=rsmi` for AMD, `AutoDetect=nvml` for NVIDIA), `--gpus-per-node=8`
- `TaskPlugin=task/cgroup,task/affinity` to pin ranks to CPU cores close to the GPU and NIC (NUMA)
- Automatic drain when a health check (for example NHC, DCGM, or AMD's RVS / AGFHC) fails
- Containers: Pyxis + Enroot, or Apptainer

## How to say it in an interview

> "I've built a Slurm cluster in Docker for practice. For multi-node training I use `scontrol show hostnames` and take the first node as `MASTER_ADDR`. Long training runs should always use `--requeue` and `--signal=USR1@60`: when the signal arrives, write the checkpoint atomically, then `scontrol requeue`, and after the restart resume from the checkpoint. If a node fails its health check, drain it so the scheduler stops sending it work, then resume it once it's fixed."

## Further exercises

1. Make `--every` larger and work out how many steps you lose on average when preempted (Young's formula: optimal interval ≈ √(2 × checkpoint save time × MTBF)).
2. Add a second partition in `slurm.conf` with a maximum run time, submit a job that exceeds it, and see what happens.
3. Turn on `AccountingStorageType` with slurmdbd and use `sacct` to view job history.
