# Labs: AI Infra / FAE Hands-On Practice

These are 9 small experiments you can run yourself, meant to go with the [interview question bank](../AI-Infra-Interview-Prep.md). When a README says "notes §8.2 Qn", it means the 10 questions in §8.2 of [NVIDIA-AMD-AI-Stack-Notes.md](../NVIDIA-AMD-AI-Stack-Notes.md); the question bank itself numbers its questions A1–I8. Each lab maps to one skill that AI application engineer interviews (FAE, Solutions Engineer, AI Infra) commonly test. The question bank covers "how to answer"; the labs cover "I have actually done this".

> **Principle:** In an interview, quoting numbers you measured yourself is far more convincing than reciting a spec sheet. Except for 03 and 04, which need a GPU, every README includes output from an actual run on an Apple Silicon Mac. Run it once yourself and replace them with your own numbers.

## Overview

| # | Lab | What it proves you can do | Environment needed | Verification status in this repo |
| --- | --- | --- | --- | --- |
| 01 | [Memory calculator](01-memory-calculator/) | Training/inference memory estimates, ZeRO, KV cache, choosing a GPU | Any Python 3.9+ | ✓ Run on Mac |
| 02 | [GEMM and bandwidth microbenchmark](02-microbench/) | Measured TFLOPS / GB/s, Roofline, efficiency vs the spec sheet | PyTorch (CPU / MPS / CUDA / ROCm) | ✓ Mac CPU and MPS |
| 03 | [Triton fused softmax](03-triton-kernel/) | Kernel fusion, memory-bound optimization, cross-vendor kernels | GPU (Colab or AMD Developer Cloud) | — Syntax check only, needs GPU |
| 04 | [CUDA → HIP port](04-hipify-port/) | HIPIFY workflow, the warp 32 vs wavefront 64 pitfall | NVIDIA or AMD GPU | — Not compiled, needs GPU |
| 05 | [Distributed: all-reduce and DDP/FSDP](05-distributed/) | NCCL/RCCL busbw, DDP vs FSDP memory difference | PyTorch, CPU is enough | ✓ Mac, 4 CPU ranks |
| 06 | [Slurm cluster in Docker](06-slurm-docker/) | sbatch, multi-node torchrun, requeue, drain | Docker | ✓ Every step run on 2 nodes |
| 07 | [Profiling: reading a trace](07-profiling/) | Use a trace to find compute / communication / idle time | PyTorch, CPU is enough | ✓ Mac |
| 08 | [Inference benchmark](08-inference-bench/) | TTFT / TPOT / throughput vs concurrency, picking the SLA point | Fake server (CPU) or vLLM (GPU) | ✓ Fake server; vLLM needs GPU |
| 09 | [POC report and TCO](09-poc-report/) | Turn numbers into a report customers understand, cost per million tokens | Any Python 3.9+ | ✓ Run on Mac |

## Suggested order (about 2 weeks, 1–2 hours a day)

1. **01 → 02**: Learn to "estimate" before you learn to "measure". These two are the foundation of every performance conversation.
2. **05 → 07**: Distributed training and profiling, all doable on a Mac.
3. **06**: Slurm. HPC customers will always ask about it.
4. **08 → 09**: Inference benchmark and POC report, the closest to an FAE's daily work.
5. **03 → 04**: Do these once you have a GPU (free T4 on Colab, or AMD Developer Cloud).

## Environment setup

```sh
# Python 3.10 or later is easier (torchrun on 3.9 needs importlib_metadata installed separately)
python3 -m venv ~/labs-venv && source ~/labs-venv/bin/activate
pip install torch            # The Mac / CPU build is enough for 01, 02, 05, 07
```

- **Free NVIDIA GPU:** Pick the T4 runtime on [Google Colab](https://colab.research.google.com/). It can run 02, 03, 04 (CUDA version).
- **AMD Instinct GPU:** Members of the [AMD AI Developer Program](https://www.amd.com/en/developer/ai-dev-program.html) can apply for trial credits on [AMD Developer Cloud](https://www.amd.com/en/developer/resources/cloud-access/amd-developer-cloud.html) (MI300X machines). It can run 02, 03, 04 (HIP version), 05 (RCCL), 08 (vLLM). Check the official site for current credits and eligibility.
- **Docker:** 06 needs Docker Desktop or any environment that can run `docker run`.

## Structure of each README

1. **Goal**: what you can talk about once you finish
2. **Interview skills covered**
3. **Steps**: commands you can copy directly
4. **Reference output**: measured locally (hardware noted), or marked "not tested in this repo"
5. **How to say it in an interview**: a 30-second answer
6. **Further exercises**
