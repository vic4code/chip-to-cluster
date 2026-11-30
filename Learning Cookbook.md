---
type: learning
status: active
created: 2026-11-30
updated: 2026-11-30
tags:
  - learning
  - systems
  - gpu
  - security
---

# Learning Cookbook

Start with one question. Read one primary source, watch one mechanism, predict what happens in one new case, and answer one checkpoint without opening the answer. Add each finished recipe to the relevant track.

Use the [Learning Recipe Template](Learning%20Recipe%20Template.md). The first worked example is [Systems Anatomy — CPU to GPU](Systems%20Anatomy%20-%20CPU%20to%20GPU.md).

## Track 1 · CPU and operating systems

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | Process, thread, scheduler, context switch | Explain the desk example and predict when A can resume. |
| 2 | Address space, stack, RAM, files and I/O | Draw where one thread's state lives before and after a switch. |
| 3 | Linux operations | Explain what a process and resource snapshot can tell you and what needs a trace. |

Read the free chapters in [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/) in this order: processes and CPU scheduling, address spaces, then threads. Use [Nand to Tetris](https://www.nand2tetris.org/) for digital logic and CPU construction. The [Linux Foundation Certified System Administrator blueprint](https://training.linuxfoundation.org/certification/linux-foundation-certified-sysadmin-lfcs/) is an optional Linux administration milestone.

## Track 2 · GPU and AI infrastructure

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | Host CPU, kernel driver, runtime, GPU and VRAM | Map one request to the right layer and locate nvdriver. |
| 2 | Model generations, HBM, matrix cores, precision and interconnects | Compare exact NVIDIA and AMD models for one workload. |
| 3 | Prefill, decode, KV cache and serving | Write a small benchmark plan using time to first token, output tokens per second and concurrency. |

Use the [NVIDIA NCA-AIIO exam blueprint](https://www.nvidia.com/en-gb/learn/certification/ai-infrastructure-operations-associate/) for architecture, software, and infrastructure operations, and the [AMD ROCm Associate curriculum](https://www.amd.com/en/developer/resources/technical-articles/2026/announcing-the-rocm-certification-program.html) for HIP, profiling and multi-GPU programming. Consult the [CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html) and the [ROCm documentation](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html) while working through the diagrams.

## Track 3 · Security foundations and defense

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | OS and network boundaries, HTTP, DNS, TCP and TLS | Draw the trust boundaries in a client-to-API request and label what each layer can see. |
| 2 | Identity, authentication, authorization and least privilege | Write a role-to-action matrix for a small document service. |
| 3 | Web application controls | Select relevant ASVS requirements and document evidence for each control. |
| 4 | Security operations and incident response | Write a tabletop response for an unexpected access alert and map the owners and recovery checks. |

Start with the public [Stanford CS144 course materials](https://cs144.github.io/) and [OSTEP](https://pages.cs.wisc.edu/~remzi/OSTEP/). The [ISC2 CC exam outline](https://www.isc2.org/certifications/cc/cc-certification-exam-outline) organizes baseline security knowledge. Use the [OWASP ASVS](https://asvs.owasp.org/) to verify web application controls. Use [NIST CSF 2.0](https://www.nist.gov/cyberframework) and [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) for risk and incident response. The [NICE Framework](https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center) can help map the results to skills after completing the foundation.

## First review

1. Can you explain what changes when a thread waits?
2. Can you locate the GPU driver in a CUDA or ROCm stack?
3. Can you label the trust boundaries crossed by a user request?

Materials and published exam objectives checked on 2026-11-30. Use the curriculum to guide the study sequence, then compare exam requirements if you decide to pursue a credential.
