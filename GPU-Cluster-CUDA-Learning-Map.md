# GPU Cluster and CUDA / ROCm Ecosystem Learning Map

> Companion to the interactive course chapter "08. Clusters":
> [04. Reading Hardware · Packages & Racks](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1) ·
> [08. Clusters · Slurm Jobs](https://vic4code.github.io/high-performance-computing/#/slurm-cluster/1) ·
> [08. Clusters · Multi-Node Tuning](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1)
>
> Read first: [NVIDIA vs AMD AI Stack notes](NVIDIA-AMD-AI-Stack-Notes.md) (products, parallelism, training and inference optimization).
> All diagrams on this page were drawn for the course (not to scale); they are not vendor photos. Spec numbers link to official pages, checked on 2026-12-05.
> Times and numbers marked "illustrative" are teaching examples, not measurements.

## Contents

1. [The CUDA and ROCm ecosystem in one picture](#1-the-cuda-and-rocm-ecosystem-in-one-picture)
2. [Learning path: books, tutorials, and official resources](#2-learning-path-books-tutorials-and-official-resources)
3. [Product comparison: package, node, rack](#3-product-comparison-package-node-rack)
4. [Deploying a GPU cluster on Slurm](#4-deploying-a-gpu-cluster-on-slurm)
5. [Multi-node optimization checklist](#5-multi-node-optimization-checklist)
6. [Self-check and interview questions](#6-self-check-and-interview-questions)
7. [Sources](#7-sources)

---

## 1. The CUDA and ROCm ecosystem in one picture

Everyday analogy: a GPU is like a big central kitchen. The **framework** (PyTorch) is the order ticket, **libraries** are pre-written standard recipes (GEMM, attention, communication), the **compiler and runtime** translate recipes into instructions the cooks understand, the **driver** handles scheduling and sends work into the kitchen, and the **hardware** is the stoves (Tensor Core / Matrix Core) and the fridge (HBM).

```mermaid
flowchart TB
  subgraph App["Application / framework"]
    PT["PyTorch · JAX · vLLM · SGLang"]
  end
  subgraph Lib["Libraries"]
    N1["NVIDIA: cuBLAS/cuBLASLt · cuDNN · CUTLASS · Transformer Engine · NCCL · NVSHMEM · TensorRT"]
    A1["AMD: rocBLAS/hipBLASLt · MIOpen · Composable Kernel · AITER · RCCL · rocSHMEM · MIGraphX"]
  end
  subgraph Prog["Programming model / compiler"]
    N2["CUDA C++ · nvcc · PTX · Triton"]
    A2["HIP C++ · amdclang++/hipcc · AMDGPU ISA · Triton"]
  end
  subgraph Drv["Runtime / driver"]
    N3["CUDA runtime + driver API · nvidia.ko"]
    A3["HIP runtime · ROCr · amdgpu"]
  end
  subgraph HW["Hardware"]
    N4["SM · Tensor Core · HBM · NVLink"]
    A4["CU · Matrix Core · HBM · Infinity Fabric"]
  end
  App --> Lib --> Prog --> Drv --> HW
```

| Layer | NVIDIA (CUDA) | AMD (ROCm) | In one sentence |
| --- | --- | --- | --- |
| Writing kernels | CUDA C++, `nvcc` | HIP C++, `hipcc` / `amdclang++` | HIP's API maps almost one-to-one to CUDA; `hipify-perl` / `hipify-clang` can convert automatically |
| Python kernels | Triton, CuPy, Numba, cuda-python | Triton (ROCm backend), CuPy (ROCm build) | Learn Triton first; it works on both |
| Matrix math | cuBLAS / cuBLASLt, CUTLASS | rocBLAS / hipBLASLt, Composable Kernel | Most LLM time goes to GEMM |
| DL primitives | cuDNN, Transformer Engine | MIOpen, AITER, Primus-Turbo | attention, norm, FP8 GEMM |
| Parallel algorithms | CCCL (Thrust / CUB) | rocThrust / hipCUB / rocPRIM | scan, sort, reduce |
| Multi-GPU communication | NCCL, NVSHMEM | RCCL, rocSHMEM | RCCL reads the same `NCCL_*` environment variables |
| Inference engines | TensorRT, TensorRT-LLM, Dynamo | MIGraphX, vLLM / SGLang (ROCm) | See chapter 7 of the AI Stack notes |
| Profiling tools | Nsight Systems, Nsight Compute, compute-sanitizer | `rocprofv3`, rocprof-sys, rocprof-compute, `amd-smi` | Timeline first, then a single kernel |
| Cluster health | DCGM (`dcgmi diag`), `nvidia-smi` | ROCm Validation Suite (`rvs`), `amd-smi` | Run a health check before starting work |

**The three most common porting pitfalls**

1. **Warp 32 vs wavefront 64**: a CDNA wavefront has 64 lanes, so any warp shuffle, ballot, or shared memory bank assumption hard-coded to 32 must change.
2. **Hard-coded tile sizes**: tiles tuned for an SM may not fit a CU's LDS size and Matrix Core shapes; autotune again.
3. **Library gaps**: first check whether your cuDNN / CUTLASS calls have equivalents in MIOpen / CK / hipBLASLt; when they don't, rewriting in Triton is usually fastest.

---

## 2. Learning path: books, tutorials, and official resources

### 2.1 Four-week plan (6–8 hours per week)

| Week | Goal | What to do | Output |
| --- | --- | --- | --- |
| 1 | Understand how a GPU executes | Read PMPP chapters 1–5; in the course, run [02. GPU Basics](https://vic4code.github.io/high-performance-computing/#/gpu-cores/1), [Request to GPU](https://vic4code.github.io/high-performance-computing/#/gpu/1) and [Drivers & Runtimes](https://vic4code.github.io/high-performance-computing/#/stack/1) | Write vector add and reduction, and measure effective bandwidth |
| 2 | Find bottlenecks with a profiler | hello-gpu's profiling and roofline chapters; Nsight Compute or `rocprof-compute` | One roofline chart: is your kernel memory-bound or compute-bound? |
| 3 | Optimize classic operators | softmax → GEMM → attention (HIP / Triton or CUDA / Triton, your choice) | A table comparing time, bandwidth, and FLOPS for naive vs optimized versions |
| 4 | Go multi-node | Course [16](https://vic4code.github.io/high-performance-computing/#/model-parallelism/1), [14](https://vic4code.github.io/high-performance-computing/#/gpu-packages/1), [30](https://vic4code.github.io/high-performance-computing/#/datacenter/1)–[32](https://vic4code.github.io/high-performance-computing/#/cluster-optimization/1); the DP / TP / PP chapters of the [Ultra-Scale Playbook](https://huggingface.co/spaces/nanotron/ultrascale-playbook); sections 4–5 of this page; run nccl-tests or rccl-tests | A 2-node sbatch script, a busbw measurement log, and a parallelism layout for a 70B model chosen with the "three steps to a configuration" method |

### 2.2 Reading list (from awesome-cuda-books, an MIT-licensed list, ordered by level)

| Level | Book | Why read it |
| --- | --- | --- |
| Beginner | *CUDA by Example* (Sanders & Kandrot, 2010) | Short, all examples; read it first |
| Beginner | *Learn CUDA Programming* (Han & Sharma, 2019) | CUDA 10+ examples, with a GitHub repo |
| Core | *Programming Massively Parallel Processors* (Kirk & Hwu et al., 2022) | The textbook on GPU architecture and parallel algorithms; the list says 3rd edition, but the linked 2022 edition (ISBN 0323912311) is usually called the 4th edition, so check the edition before buying |
| Practical | *Professional CUDA C Programming* (Cheng, Grossman & McKercher, 2014) | Streams, multi-GPU, libraries, and performance pitfalls |
| Practical | *Programming in Parallel with CUDA* (Ansorge, 2022) | Modern C++ and scientific computing examples |
| Practical | *CUDA for Deep Learning* (Arledge, 2025) | From your first kernel to Flash Attention, using Nsight Compute |
| Advanced | *The CUDA Handbook* (Wilt, 2013) | Reference for the API and low-level details |
| Python | *Hands-On GPU Programming with Python and CUDA* (Tuomanen, 2018) | Numba, CuPy |

Books go out of date; always pair them with the latest [CUDA C++ Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/) or the [ROCm documentation](https://rocm.docs.amd.com/).

### 2.3 hello-gpu (Datawhale, CC BY-NC-SA 4.0)

- Uses **AMD Radeon RX 9070 XT + ROCm 10.0 + Ubuntu 24.04** as the lab platform; the path is "hardware → profiling → operators → agent".
- Six operator types: element-wise, reduction, softmax, GEMM, attention, RMSNorm. Each one goes through both a HIP track and a Triton track, starting from a correct baseline before optimizing.
- Stresses "measure → locate → change → measure again", and ends by building an operator-optimization agent that profiles, edits code, and benchmarks automatically.
- **Does not cover multi-GPU or clusters**, so for the cluster part continue with sections 4–5 of this page.
- The license is non-commercial, share-alike: you can study it and quote it, but don't move its content into commercial course material.

### 2.4 GPU Gems 2 · Chapter 35 "GPU Program Optimization"

Written by Cliff Woolley in 2005, before CUDA existed, but the principles still hold today:

1. **Profile first and find the real bottleneck** before you change anything; don't optimize by gut feeling.
2. **Make the data parallel**: the work for each element should be independent so the GPU can run many threads at once; also exploit instruction-level parallelism (ILP).
3. **Move computation to where it runs least often**: if something can be computed once per batch, don't compute it once per pixel or element (in today's terms: hoist constants out of the kernel and move precomputable work into preprocessing).
4. **Avoid branches in inner loops**: branches make lanes in the same warp / wavefront diverge, which wastes compute.

Mapping to today's tools: point 1 maps to Nsight / rocprof, point 2 to occupancy and ILP, point 4 to the warp divergence metric.

### 2.5 Official AMD resources

| Resource | Use |
| --- | --- |
| [ROCm product page](https://www.amd.com/en/products/software/rocm.html) | ROCm is an open software stack: programming model, tools, compilers, libraries, runtime; deployable with containers, Kubernetes, or Slurm |
| [ROCm for HPC](https://www.amd.com/en/products/software/rocm/hpc.html) | HPC applications, libraries, and deployment |
| [ROCm documentation](https://rocm.docs.amd.com/) | Installation, compatibility matrix, each library and profiler |
| [AMD Instinct documentation](https://instinct.docs.amd.com/latest/) | MI300 / MI350 series system tuning, validation, and cluster guides |
| [AMD Developer Central](https://www.amd.com/en/developer.html) | Entry point for the AI Developer Program, cloud trials, and technical articles |
| [AMD AI Academy](https://developer.amd.com/amd-ai-academy) | Courses and certification paths |
| [ROCm Primus](https://github.com/AMD-AGI/Primus) | AMD's large-scale training framework (compare NVIDIA NeMo) |

### 2.6 The Ultra-Scale Playbook (Hugging Face nanotron team)

[The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook) is a free online book (also available as a PDF) that takes multi-GPU training from one GPU to thousands, with interactive charts and measured data for every technique. It fills exactly the "multi-GPU and cluster" gap that hello-gpu leaves.

- **Scale**: the authors ran more than 4,100 distributed experiments (over 16k runs including tests), on up to 512 GPUs, on a cluster of 1–64 nodes of 8×H100.
- **Chapter order**: single-GPU memory (weights, gradients, optimizer, activations) → activation recomputation, gradient accumulation → DP and ZeRO-1/2/3 → TP and sequence parallelism → context parallelism (Ring / Zig-Zag Ring Attention) → pipeline parallelism (AFAB, 1F1B, interleaved, Zero Bubble, DualPipe) → expert parallelism → 5D parallelism summary → finding the best configuration → GPU internals (kernel fusion, FlashAttention, mixed precision).
- **The appendices** are great for review before interviews: A0 parallel programming crash course (collective primitives), A1 distributed training profiling, A2 typical scales in LLM training, A3 the math of overlapping compute and communication.
- **Code**: [Picotron](https://github.com/huggingface/picotron) for teaching (one short file per concept) and [Nanotron](https://github.com/huggingface/nanotron) for production.

**The book's "three steps to a configuration"** (summary; see the original section *Finding the Best Training Configuration*)

1. **Fit it in memory first**: below 10B, a single technique (TP, or ZeRO-3 with full recompute) on 8 GPUs is enough; for 10B–100B use TP=8 with PP or ZeRO-3, or pure ZeRO-3; at 512 GPUs and above, pure ZeRO-3 starts to lose on communication, so switch to DP combined with TP or PP; at 1024 GPUs and above, consider TP=8 + ZeRO-2 + PP. Add CP for very long sequences and EP for MoE, both placed across nodes.
2. **Reach the target global batch size**: if it is too small, add DP or gradient accumulation (CP for long sequences); if it is too large, replace some DP with other kinds of parallelism.
3. **Raise throughput**: grow TP up to about the number of GPUs in one node (to use the fast intra-node links), use ZeRO-3 to scale DP, switch to PP when DP communication becomes the bottleneck, tune one dimension at a time, and try different micro-batch sizes.

**How it relates to sections 4–5 of this page**: the book's "Lessons learned on benchmarking" describes real problems from running many experiments on Slurm: PyTorch processes not cleaned up, Slurm force-killing jobs and causing node failures, and jobs hanging. The team ended up spending a lot of time cutting cluster restart time, reading NCCL debug logs, and studying the CUDA memory allocator. This is exactly what section 4.5 (health checks, drain, requeue) and section 5.5 (goodput) are meant to prevent.

---

## 3. Product comparison: package, node, rack

### 3.1 A single GPU: one big die vs many small chiplets

![H100 vs MI300X package diagram](docs/img/package-h100-vs-mi300x.png)

![B200 vs MI355X package diagram](docs/img/package-b200-vs-mi355x.png)

| | H100 SXM | MI300X | B200 | MI355X |
| --- | --- | --- | --- | --- |
| Architecture | Hopper | CDNA 3 | Blackwell | CDNA 4 |
| Compute dies | 1 GH100 | 8 XCDs stacked on 4 I/O dies | 2 dies, linked by 10 TB/s NV-HBI | 8 XCDs stacked on 2 I/O dies |
| HBM | 5 HBM3 × 16 GB = **80 GB** (6 sites, 1 disabled) | 8 HBM3 × 24 GB = **192 GB** | 8 HBM3e × 24 GB = **192 GB** (DGX B200 lists 1,440 GB / 8 = 180 GB usable) | 8 HBM3E × 36 GB = **288 GB** |
| Memory bandwidth | 3.35 TB/s | 5.3 TB/s | 8 TB/s | 8 TB/s |
| GPU-to-GPU links | NVLink 4: 900 GB/s | 8 Infinity Fabric links × 128 GB/s; on an 8-GPU platform, 7 connect to other GPUs = 896 GB/s | NVLink 5: 1.8 TB/s | 7 links × 144 GB/s ≈ 1 TB/s |

**Intuition**: capacity = number of HBM stacks × size per stack; bandwidth also grows roughly with the number of stacks. A 70B model's BF16 weights are about 140 GB: they don't fit on one H100 (80 GB) but do fit on one MI300X (192 GB), though you still need room for KV cache and the runtime.

### 3.2 One 8-GPU server: switch vs full mesh

![NVSwitch vs xGMI mesh](docs/img/node-nvswitch-vs-xgmi-mesh.png)

- **NVIDIA HGX**: every GPU connects to NVSwitch, so any two GPUs can use the full NVLink bandwidth (any-to-any).
- **AMD 8-GPU platform**: there is no switch; each pair of GPUs has one direct Infinity Fabric link (each GPU has 7 links to the other GPUs). A point-to-point transfer between one pair of GPUs uses only one link (MI300X 128 GB/s bidirectional peak; MI355X 144 GB/s, direction not stated by AMD, treated here as bidirectional like MI300X). A collective has to use all 7 links at once to reach the aggregate bandwidth. That is what RCCL's ring / tree algorithms do.
- Interview follow-up: "Why is a TP=8 all-reduce fast on MI300X, but moving a big chunk of KV cache between two GPUs is slower?" The answer is the paragraph above.

### 3.3 A whole rack: a 72-GPU scale-up domain

![NVL72 vs Helios](docs/img/rack-nvl72-vs-helios.png)

| | GB200 NVL72 | AMD Helios |
| --- | --- | --- |
| GPU | 72 Blackwell + 36 Grace CPUs | 72 MI455X |
| Memory per GPU | 186 GB HBM3E (372 GB per superchip) | 432 GB HBM4 (12 stacks) |
| Rack memory | 13.4 TB HBM3E | 31 TB HBM4 |
| Scale-up network | 9 NVLink switch trays, 130 TB/s per rack | UALink over Ethernet, 260 TB/s scale-up per rack |

NVL72 has 18 compute trays and 9 NVLink switch trays; the tray positions in both racks are illustrative in the diagram, so check the official pages for the actual layout.

**Why it matters**: the bigger the scale-up domain, the more GPUs tensor parallelism and expert parallelism can span without going over the slower scale-out network (InfiniBand / RoCE).

---

## 4. Deploying a GPU cluster on Slurm

### 4.1 What the cluster looks like

```mermaid
flowchart LR
  U["User"] -->|ssh| L["Login node"]
  L -->|sbatch| C["slurmctld<br/>scheduler"]
  C -->|allocate| A["Node A · 8 GPU"]
  C -->|allocate| B["Node B · 8 GPU"]
  A <-->|"NCCL / RCCL<br/>GPUDirect RDMA"| S["Leaf switch<br/>InfiniBand / RoCE"]
  B <--> S
  A -->|checkpoint| FS["Parallel file system<br/>Lustre / GPFS / WEKA"]
  B --> FS
  D["slurmdbd"] --- C
```

![Slurm allocating nodes](docs/img/slurm-allocate.png)

### 4.2 Control plane configuration (admins)

**`slurm.conf` (excerpt)**

```ini
ClusterName=gpu-lab
SlurmctldHost=ctl01
GresTypes=gpu
SelectType=select/cons_tres          # allocate by CPU / memory / GPU
SelectTypeParameters=CR_Core_Memory
ProctrackType=proctrack/cgroup
TaskPlugin=task/cgroup,task/affinity # pin cores, restrict devices
TopologyPlugin=topology/tree         # racks like NVL72 can consider topology/block
HealthCheckProgram=/usr/sbin/nhc     # e.g. Node Health Check
HealthCheckInterval=300
JobRequeue=1

NodeName=gpu[001-016] CPUs=192 Sockets=2 CoresPerSocket=48 ThreadsPerCore=2 RealMemory=2000000 Gres=gpu:8 State=UNKNOWN
PartitionName=train Nodes=gpu[001-016] Default=YES MaxTime=7-00:00:00 State=UP
```

**`gres.conf`: let Slurm find the GPUs itself**

```ini
# NVIDIA: detect with NVML (can also read NVLink topology)
AutoDetect=nvml
# AMD: detect with ROCm SMI
# AutoDetect=rsmi
```

The official Slurm docs also list `AutoDetect=nvidia` (since 24.11, no NVML needed, but it can't detect MIG or NVLink) and `AutoDetect=amd` (since 26.11, no ROCm SMI needed). Slurm sets `CUDA_VISIBLE_DEVICES` according to the GPUs allocated; on AMD it is `ROCR_VISIBLE_DEVICES`.

**`topology.conf`: tell the scheduler which nodes are close to each other**

```ini
SwitchName=leaf1 Nodes=gpu[001-008]
SwitchName=leaf2 Nodes=gpu[009-016]
SwitchName=spine Switches=leaf[1-2]
```

**`cgroup.conf`**

```ini
ConstrainCores=yes
ConstrainDevices=yes   # a job only sees the GPUs allocated to it
ConstrainRAMSpace=yes
```

### 4.3 User side: a 2-node training job

**Option A: one Slurm task per GPU (as drawn in the course lesson "Slurm Jobs", 08. Clusters)**

```bash
#!/bin/bash
#SBATCH --job-name=llm-pretrain
#SBATCH --partition=train
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=8          # one rank per GPU
#SBATCH --gpus-per-node=8
#SBATCH --cpus-per-task=24          # 8 × 24 = 192: the step gets every CPU on the node, which map_ldom needs to take effect
#SBATCH --exclusive
#SBATCH --time=48:00:00
#SBATCH --requeue                    # requeue on node failure
#SBATCH --signal=USR1@300            # send SIGUSR1 to every task 5 minutes before time runs out; train.py must catch it and save a checkpoint
#SBATCH --output=%x-%j.out

export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29500
export NCCL_DEBUG=WARN               # change to INFO when debugging

# The 8 tasks on each node share the 8 GPUs and each picks its GPU by LOCAL_RANK (no per-task GPU binding, so cgroup doesn't block NCCL/RCCL P2P)
# Assumes GPUs 0–3 are on socket 0 and 4–7 on socket 1; confirm first with nvidia-smi topo -m or amd-smi topology
srun --cpu-bind=map_ldom:0*4,1*4 \
  bash -c 'RANK=$SLURM_PROCID LOCAL_RANK=$SLURM_LOCALID WORLD_SIZE=$SLURM_NTASKS python train.py --resume latest'
```

**Option B: one task per node, letting `torchrun` start 8 processes**

```bash
#SBATCH --nodes=2
#SBATCH --ntasks-per-node=1
#SBATCH --gpus-per-node=8
#SBATCH --cpus-per-task=96

export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=29500
srun torchrun --nnodes="$SLURM_NNODES" --nproc-per-node=8 \
  --rdzv-backend=c10d --rdzv-endpoint="$MASTER_ADDR:$MASTER_PORT" \
  train.py
```

**Containers**

```bash
# NVIDIA: Pyxis + Enroot (image format REGISTRY#IMAGE:TAG)
srun --container-image=nvcr.io#nvidia/pytorch:<tag> \
     --container-mounts=/lustre:/lustre python train.py

# AMD: Apptainer
apptainer pull pytorch_rocm.sif docker://rocm/pytorch:<tag>
srun apptainer exec --rocm --bind /lustre pytorch_rocm.sif python train.py
```

### 4.4 How collective communication travels

![NCCL through a leaf switch](docs/img/slurm-collectives.png)

- Within a node: NVLink / NVSwitch, or the Infinity Fabric full mesh.
- Between nodes: GPU → NIC → leaf switch → NIC → GPU, using GPUDirect RDMA to skip copies through CPU memory.
- Both vendors work with InfiniBand and RoCE; the course toggle just pairs each with one common combination.

Common environment variables (read by both NCCL and RCCL):

| Variable | Use |
| --- | --- |
| `NCCL_DEBUG=INFO` | Prints the topology, the chosen transport, ring / tree |
| `NCCL_SOCKET_IFNAME=eth0` | Which network interface bootstrap uses |
| `NCCL_IB_HCA=mlx5_0,mlx5_1,...` | Selects RDMA NICs (multi-rail networks) |
| `NCCL_IB_GID_INDEX=3` | Common setting for RoCE v2; the actual value depends on your network config |
| `NCCL_NET_GDR_LEVEL` | When to enable GPUDirect RDMA |

### 4.5 Failure and recovery

![Requeue after a node failure](docs/img/slurm-recover-amd.png)

1. Health check before starting: NVIDIA `dcgmi diag -r 2`; AMD `rvs -c /opt/rocm/share/rocm-validation-suite/conf/gst_single.conf` (path depends on install location) plus `amd-smi metric`.
2. If the check fails, drain the node: `scontrol update nodename=gpu007 state=drain reason="dcgm fail"`. Slurm can also drain a single GRES.
3. Submit jobs with `--requeue`, and have the program resume from the latest checkpoint.
4. Write checkpoints to the parallel file system; for large models use asynchronous or sharded checkpoints so all ranks don't stall on I/O at the same time.

---

## 5. Multi-node optimization checklist

### 5.1 Affinity: ranks should sit close to their GPU and NIC

| Unbound | Bound |
| --- | --- |
| ![Unbound: crossing sockets](docs/img/opt-affinity-unbound.png) | ![Bound: same NUMA](docs/img/opt-affinity-bound.png) |

- First check `nvidia-smi topo -m` or `amd-smi topology` to learn which GPUs and which NIC belong to which NUMA node.
- CPU binding: `srun --cpu-bind=map_ldom:0*4,1*4` only takes effect when the whole node is allocated to the job (`--exclusive`) and the step gets all the CPUs (use `numactl -H` for NUMA numbering; on AMD EPYC with NPS4, each socket has 4 NUMA nodes).
- `--gpu-bind=closest` binds a task to "all" GPUs on the same NUMA node; if you switch to one GPU per task, then with `ConstrainDevices=yes` you must add `--gres-flags=allow-task-sharing`, or GPU P2P between ranks gets blocked.
- Slurm doesn't bind NICs: NCCL/RCCL automatically picks the NIC under the same PCIe switch based on topology; use `NCCL_IB_HCA` to specify it when needed.
- Check: no cross-socket traffic, and every GPU uses the NIC under its own PCIe switch.

### 5.2 Rail-optimized network

![Rail-optimized fabric](docs/img/opt-rails.png)

GPU k on every node connects through NIC k to leaf k, so most collectives need only one switch hop. Slurm's topology plugin tries to place a job under the same group of leaves.

### 5.3 Measure the network before training

```bash
# Build with MPI first (same for nccl-tests and rccl-tests) so a cross-node run is one measurement, not 16 single-GPU tests
make MPI=1 MPI_HOME=/path/to/mpi
# One GPU per task (-g 1); PMIx joins the 16 tasks into one MPI job
srun --mpi=pmix --nodes=2 --ntasks-per-node=8 --gpus-per-node=8 \
  ./build/all_reduce_perf -b 8 -e 8G -f 2 -g 1
```

- Look at **busbw** (bus bandwidth). For all-reduce, busbw = algbw × 2(n−1)/n, which you can compare directly with hardware link speed.
- For large messages, busbw should be close to the per-GPU network or link speed; if only one pair of nodes is notably low, test that pair on its own (cables, NIC settings, health status).

### 5.4 Hide communication under compute

![Overlapping compute and communication](docs/img/opt-overlap.png)

- DDP splits gradients into buckets (default `bucket_cap_mb=25`); as soon as one bucket is ready it sends the all-reduce, while backward keeps computing earlier layers.
- FSDP uses prefetch to all-gather the next layer's weights ahead of time.
- Check: on the timeline, only the last bucket's communication is left exposed.

### 5.5 Goodput: the slowest GPU sets the pace for everyone

- Every collective waits for the slowest rank, so one throttled GPU slows down the whole job. Pre-check with DCGM / RVS, and keep watching temperature, power, and ECC errors.
- Use Young's approximation for the checkpoint interval: **τ ≈ √(2 × time to save once × mean time between failures)**.
  - Illustrative: 2 minutes per save, one failure every 8 hours → √(2 × 2 × 480) ≈ 44 minutes.
  - Saving too often wastes I/O; saving too rarely means too much recomputation after a failure.
- Reference scale: Llama 3 405B on 16K H100s reached about 38–43% MFU ([arXiv 2407.21783](https://arxiv.org/abs/2407.21783)); the rest of the time went to communication, pipeline bubbles, failures, and so on.

### 5.6 One-page checklist

| Layer | Check | Tools |
| --- | --- | --- |
| Node | GPU health, temperature, ECC, clocks | `dcgmi diag`, `rvs`, `amd-smi` |
| Binding | rank ↔ CPU core ↔ GPU ↔ NIC on the same NUMA node | `--cpu-bind`, `--gpu-bind`, `topo -m` |
| Network | busbw close to link speed, no single low outlier | nccl-tests / rccl-tests |
| Scheduling | Nodes land under the same leaf or block | `topology/tree`, `topology/block` |
| Training | Communication overlaps compute, reasonable MFU | Nsight Systems, rocprof-sys |
| Resilience | Automatic drain, requeue, checkpoint interval | NHC, `--requeue`, Young's formula |

---

## 6. Self-check and interview questions

1. MI355X has 8 HBM3E stacks of 36 GB. How much memory does one GPU have? Why can a 70B model in BF16 fit on one, yet still run short when serving long contexts?
2. Why can a point-to-point transfer between two GPUs on an AMD 8-GPU platform have worse per-link efficiency than an all-reduce across all 8?
3. What is the difference between `--nodes=2 --gpus-per-node=8 --ntasks-per-node=8` and `--ntasks-per-node=1` plus `torchrun --nproc-per-node=8`?
4. How does Slurm know a machine has 8 GPUs? How does the configuration differ between NVIDIA and AMD?
5. nccl-tests reports busbw at only half of what you expected. What would you check, in order?
6. A checkpoint takes 5 minutes to save and the cluster fails on average every 4 hours. Roughly what interval should you use? (Answer: √(2 × 5 × 240) ≈ 49 minutes)
7. When porting a CUDA kernel to MI300X, besides `hipify`, what three things do you need to watch for?

---

## 7. Sources

Checked on: 2026-12-05.

**Products**

- [NVIDIA H100](https://www.nvidia.com/en-us/data-center/h100/) · [DGX B200](https://www.nvidia.com/en-us/data-center/dgx-b200/) · [GB200 NVL72](https://www.nvidia.com/en-us/data-center/gb200-nvl72/)
- [AMD Instinct MI300X](https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html) · [MI355X](https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html) · [MI455X](https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html) · [MI400 / Helios](https://www.amd.com/en/products/accelerators/instinct/mi400.html)

**Slurm and clusters**

- [Slurm GRES](https://slurm.schedmd.com/gres.html) · [sbatch](https://slurm.schedmd.com/sbatch.html) · [srun](https://slurm.schedmd.com/srun.html) · [Topology](https://slurm.schedmd.com/topology.html)
- [NVIDIA Pyxis](https://github.com/NVIDIA/pyxis) · [DCGM diagnostics](https://docs.nvidia.com/datacenter/dcgm/latest/user-guide/dcgm-diagnostics.html) · [ROCm Validation Suite](https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/)
- [NCCL environment variables](https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html) · [RCCL](https://rocm.docs.amd.com/projects/rccl/en/latest/) · [nccl-tests busbw](https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md) · [rccl-tests](https://github.com/ROCm/rccl-tests)
- [PyTorch DDP (gradient buckets)](https://docs.pytorch.org/docs/stable/notes/ddp.html)

**Learning resources**

- [The Ultra-Scale Playbook: Training LLMs on GPU Clusters](https://huggingface.co/spaces/nanotron/ultrascale-playbook) (Hugging Face nanotron team) · [Picotron](https://github.com/huggingface/picotron) · [Nanotron](https://github.com/huggingface/nanotron)
- [awesome-cuda-books](https://github.com/alternbits/awesome-cuda-books) (MIT)
- [hello-gpu](https://github.com/datawhalechina/hello-gpu) (CC BY-NC-SA 4.0) · [Read online](https://datawhalechina.github.io/hello-gpu/)
- [GPU Gems 2 · Chapter 35: GPU Program Optimization](https://developer.nvidia.com/gpugems/gpugems2/part-iv-general-purpose-computation-gpus-primer/chapter-35-gpu-program-optimization)
- [AMD ROCm](https://www.amd.com/en/products/software/rocm.html) · [AMD Developer Central](https://www.amd.com/en/developer.html)
