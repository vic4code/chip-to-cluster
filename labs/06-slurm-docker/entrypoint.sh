#!/bin/bash
set -e
# Every Slurm daemon authenticates with munge, so start it first.
su -s /bin/bash munge -c /usr/sbin/munged
case "$1" in
  slurmctld) exec /usr/sbin/slurmctld -D -i ;;          # controller in the foreground
  slurmd)    exec /usr/sbin/slurmd -D -N "$(hostname)" ;;  # compute node named after the container
  *)         exec "$@" ;;
esac
