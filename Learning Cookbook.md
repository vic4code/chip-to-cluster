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

## Interactive course order

Work through the [interactive course](https://vic4code.github.io/systems-anatomy/) in this order. Each lesson has steps, a live state panel, a self-test and primary sources.

| Order | Lesson | Track |
| --- | --- | --- |
| 01 | [One desk, two workbooks](https://vic4code.github.io/systems-anatomy/#/cpu/1) | CPU and OS |
| 02 | [What does the CPU save?](https://vic4code.github.io/systems-anatomy/#/context-switch/1) | CPU and OS |
| 03 | [Follow one AI request](https://vic4code.github.io/systems-anatomy/#/openbot/1) | GPU and AI infrastructure |
| 04 | [Watch work reach the GPU](https://vic4code.github.io/systems-anatomy/#/gpu/1) | GPU and AI infrastructure |
| 05 | [CUDA, ROCm, and drivers](https://vic4code.github.io/systems-anatomy/#/stack/1) | GPU and AI infrastructure |
| 06 | [NVIDIA and AMD generations](https://vic4code.github.io/systems-anatomy/#/products/1) | GPU and AI infrastructure |
| 07 | [Memory, bandwidth, and precision](https://vic4code.github.io/systems-anatomy/#/memory-precision/1) | GPU and AI infrastructure |
| 08 | [Prefill and decode](https://vic4code.github.io/systems-anatomy/#/prefill-decode/1) | GPU and AI infrastructure |
| 09 | [Two GPUs, one job](https://vic4code.github.io/systems-anatomy/#/gpu-links/1) | GPU and AI infrastructure |
| 10 | [Where trust changes](https://vic4code.github.io/systems-anatomy/#/trust-boundaries/1) | Security and defense |
| 11 | [Sign-in and permission](https://vic4code.github.io/systems-anatomy/#/access-control/1) | Security and defense |
| 12 | [In transit, in use, at rest](https://vic4code.github.io/systems-anatomy/#/data-protection/1) | Security and defense |
| 13 | [From alert to recovery](https://vic4code.github.io/systems-anatomy/#/incident-response/1) | Security and defense |
| 14 | [Keep RAG answers inside permissions](https://vic4code.github.io/systems-anatomy/#/rag-isolation/1) | Security and defense |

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
| 1 | Host CPU, kernel-mode driver, runtime, GPU and VRAM (lessons 04–05) | Map one GPU job to its layer and say when it is queued, running and completed. Locate nvdriver. |
| 2 | Model generations, capacity, bandwidth and precision (lessons 06–07) | Check whether one workload fits, its ideal transfer time, and what INT4 weights save and cost. |
| 3 | Prefill, decode and KV cache (lesson 08) | Write a small benchmark plan using time to first token, time between tokens and concurrency. |
| 4 | GPU-to-GPU links and collectives (lesson 09) | Explain an all-reduce and estimate why two GPUs give less than 2×. |

Use the [NVIDIA NCA-AIIO exam blueprint](https://www.nvidia.com/en-gb/learn/certification/ai-infrastructure-operations-associate/) for architecture, software, and infrastructure operations, and the [AMD ROCm Associate curriculum](https://www.amd.com/en/developer/resources/technical-articles/2026/announcing-the-rocm-certification-program.html) for HIP, profiling and multi-GPU programming. Consult the [CUDA Programming Guide](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html) and the [ROCm documentation](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html) while working through the diagrams.

## Track 3 · Security foundations and defense

| Order | Learn | Produce |
| --- | --- | --- |
| 1 | OS and network boundaries, HTTP, DNS, TCP and TLS (lessons 10, 12) | Draw the trust boundaries in a client-to-API request and label what each layer can see. |
| 2 | Identity, authentication, authorization and least privilege (lesson 11) | Write a role-to-action matrix for a small document service. |
| 3 | Web application controls | Select relevant ASVS requirements and document evidence for each control. |
| 4 | Security operations and incident response (lesson 13) | Write a tabletop response for an unexpected access alert and map the owners and recovery checks. |
| 5 | Retrieval-augmented generation and tenant isolation (lesson 14) | List where permissions are checked between a question and the model context, and what happens after access is revoked. |

Start with the public [Stanford CS144 course materials](https://cs144.github.io/) and [OSTEP](https://pages.cs.wisc.edu/~remzi/OSTEP/). The [ISC2 CC exam outline](https://www.isc2.org/certifications/cc/cc-certification-exam-outline) organizes baseline security knowledge. Use the [OWASP ASVS](https://asvs.owasp.org/) to verify web application controls. Use [NIST CSF 2.0](https://www.nist.gov/cyberframework) and [NIST SP 800-61 Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) for risk and incident response. The interactive lessons also cite [NIST SP 800-207](https://csrc.nist.gov/pubs/sp/800/207/final), [NIST SP 800-63B-4](https://csrc.nist.gov/pubs/sp/800/63/b/4/final), the OWASP [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html), [Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html) and [Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) cheat sheets, [RFC 9846 (TLS 1.3)](https://www.rfc-editor.org/rfc/rfc9846) and [OWASP LLM08:2025](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/). These lessons are defensive only and use invented data. The [NICE Framework](https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center) can help map the results to skills after completing the foundation.

## First review

1. Can you explain what changes when a thread waits?
2. Can you locate the GPU driver in a CUDA or ROCm stack?
3. Can you label the trust boundaries crossed by a user request?
4. Can you say why a hidden button, an internal network or a valid certificate does not grant access?

Materials and published exam objectives checked on 2026-11-30. Use the curriculum to guide the study sequence, then compare exam requirements if you decide to pursue a credential.
