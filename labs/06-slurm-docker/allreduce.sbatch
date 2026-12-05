#!/bin/bash
# Two-node all-reduce benchmark: one srun task per node, torchrun starts 2 ranks on each.
#SBATCH --job-name=allreduce
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=1
#SBATCH --cpus-per-task=2
#SBATCH --output=/work/labs/06-slurm-docker/out/%x-%j.out

# First host in the allocation hosts the rendezvous (same idea as MASTER_ADDR on a GPU cluster).
export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29500
export GLOO_SOCKET_IFNAME=eth0      # GPU cluster equivalent: NCCL_SOCKET_IFNAME, NCCL_IB_HCA
echo "job $SLURM_JOB_ID on $SLURM_JOB_NODELIST · master $MASTER_ADDR"

srun torchrun --nnodes="$SLURM_NNODES" --nproc-per-node=2 \
  --rdzv-backend=c10d --rdzv-endpoint="$MASTER_ADDR:$MASTER_PORT" --rdzv-id="$SLURM_JOB_ID" \
  /work/labs/05-distributed/allreduce_bench.py --max-mb 16
