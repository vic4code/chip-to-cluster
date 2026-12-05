# One image for every role (controller and compute nodes) so they share the same munge key.
FROM debian:trixie-slim
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
      slurm-wlm munge python3 python3-venv iproute2 procps ca-certificates \
    && rm -rf /var/lib/apt/lists/*
# CPU-only PyTorch: the lab practises Slurm and torchrun, not GPU kernels.
RUN python3 -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir torch numpy --index-url https://download.pytorch.org/whl/cpu
RUN test -f /etc/munge/munge.key || (mungekey --create && chown munge:munge /etc/munge/munge.key) \
    && mkdir -p /var/spool/slurmctld /var/spool/slurmd /var/log/slurm /run/munge \
    && chown munge:munge /run/munge
COPY slurm.conf cgroup.conf /etc/slurm/
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV PATH=/opt/venv/bin:$PATH
ENTRYPOINT ["/entrypoint.sh"]
