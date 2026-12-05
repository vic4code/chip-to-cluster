#!/bin/bash
# Start / stop a 3-container Slurm practice cluster with plain Docker (no compose plugin needed).
#   ./cluster.sh up      build the image, create the network, start slurmctld, c1, c2
#   ./cluster.sh shell   open a shell on the controller (where you run sbatch, squeue, scontrol)
#   ./cluster.sh down    remove the containers and the network
set -euo pipefail
cd "$(dirname "$0")"
REPO="$(cd ../.. && pwd)"          # mounted at /work in every container = the shared file system
IMAGE=sa-slurm-lab
NET=sa-slurm-lab

case "${1:-}" in
  up)
    docker build -t "$IMAGE" .
    docker network inspect "$NET" >/dev/null 2>&1 || docker network create "$NET" >/dev/null
    docker run -d --name sa-slurmctld --hostname slurmctld --network "$NET" -v "$REPO:/work" "$IMAGE" slurmctld >/dev/null
    for n in c1 c2; do
      docker run -d --name "sa-$n" --hostname "$n" --network "$NET" -v "$REPO:/work" "$IMAGE" slurmd >/dev/null
    done
    echo "waiting for the nodes to register..."
    for _ in $(seq 1 30); do
      if docker exec sa-slurmctld sinfo -h -o "%T" 2>/dev/null | grep -q idle; then break; fi
      sleep 1
    done
    docker exec sa-slurmctld sinfo
    ;;
  shell)
    docker exec -it -w /work/labs/06-slurm-docker sa-slurmctld bash
    ;;
  down)
    docker rm -f sa-slurmctld sa-c1 sa-c2 >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
    echo "cluster removed"
    ;;
  *)
    echo "usage: $0 up|shell|down" >&2
    exit 1
    ;;
esac
