#!/bin/bash
# Two-node DDP training that checkpoints to the shared file system and resumes after a requeue.
# Rank mapping: SLURM_PROCID -> RANK, SLURM_NTASKS -> WORLD_SIZE, SLURM_LOCALID -> LOCAL_RANK.
#SBATCH --job-name=train
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=2           # one task per rank: srun starts the ranks itself
#SBATCH --cpus-per-task=1
#SBATCH --requeue                     # allow Slurm (or you) to put the job back in the queue
#SBATCH --signal=USR1@60              # SIGUSR1 to the tasks 60 s before the time limit
#SBATCH --time=00:10:00
#SBATCH --open-mode=append            # keep one log across restarts
#SBATCH --output=/work/labs/06-slurm-docker/out/%x-%j.out

export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29501
export GLOO_SOCKET_IFNAME=eth0
echo "start · job $SLURM_JOB_ID · restart count ${SLURM_RESTART_COUNT:-0} · nodes $SLURM_JOB_NODELIST"

# A fresh submission starts from step 0; only a requeued run (restart count > 0) resumes.
if [ "${SLURM_RESTART_COUNT:-0}" -eq 0 ]; then rm -f /work/labs/06-slurm-docker/out/ckpt.pt; fi

# No torchrun here: with torchrun in between, Slurm's SIGUSR1 would hit the launcher, not the ranks.
srun python /work/labs/06-slurm-docker/train_ckpt.py --steps 120 --ckpt /work/labs/06-slurm-docker/out/ckpt.pt
