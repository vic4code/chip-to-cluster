---
type: learning
status: active
created: 2026-11-30
updated: 2026-11-30
tags:
  - learning
  - systems
  - gpu
  - llm-inference
---

# High Performance Computing — CPU to GPU

Use this note as the syllabus and review sheet. Open the [interactive diagrams in the repository](https://github.com/vic4code/high-performance-computing) and work through one lesson at a time. Run the animation, then answer the checkpoint before opening the answer.

## 1. CPU, RAM and threads

**Goal.** Explain how a computer can do other work while an app waits for a reply.

**Mental model.** One desk is a logical CPU. Each workbook is an OS thread with its own bookmark. A process groups a program's resources and one or more threads. Threads in the same process typically share its address space, with their own stacks and execution state.

**Follow the diagram.** Thread A uses the desk, then blocks waiting for a reply. B can use the desk. When A is ready again, the OS can schedule it and restore the execution state needed to resume. With two available logical CPUs, both ready threads can run at once. A Tokio task is runtime work that can wait without holding a worker thread the whole time.

> [!question]- Checkpoint · Who decides what runs next?
> The app or runtime decides which work to advance. The OS scheduler decides which runnable OS thread gets a logical CPU.

[Tokio Runtime](https://docs.rs/tokio/latest/tokio/runtime/)

## 2. One OpenBot request

**Goal.** Tell the difference between elapsed time and local CPU time.

**Follow the diagram.** Send a prompt → the local client packages an API request → the network carries it → the serving engine runs the model → the reply arrives in chunks. A tool call can add another round trip. While the client waits, its state can stay in RAM and another thread can use the CPU.

**Read the timeline.** Elapsed time includes network, queueing, inference, tools and other waits. Local CPU time is time spent executing local threads, summed over the scope you measure. A process snapshot cannot show the route of one individual request.

> [!question]- Checkpoint · You wait two seconds for the first reply. Did your CPU run for two seconds?
> The elapsed time is two seconds. Local CPU time depends on the local work done during that interval.

## 3. From an inference engine to a GPU

**Goal.** Identify the layer that nvdriver replaces.

| Layer | NVIDIA path | AMD path |
| --- | --- | --- |
| App / inference engine | PyTorch or vLLM build for CUDA | PyTorch or vLLM build for ROCm |
| GPU software platform | CUDA libraries and runtime | ROCm libraries and runtime, including HIP |
| Linux kernel driver | NVIDIA GPU kernel module | amdgpu with compute support |
| Hardware | An NVIDIA GPU and its GPU memory | An AMD GPU and its GPU memory |

**Follow the diagram.** The request enters the server. CPU-side software prepares and submits work. The GPU reads model data from VRAM, processes the prompt during prefill, then generates tokens during decode. The serving engine streams the result to the client. Many GPU operations can run asynchronously after submission.

**nvdriver.** QuixiAI's third-party Linux kernel driver aims to replace the main NVIDIA kernel module while keeping the compatible NVIDIA user-space components. Its README reports physical V100 testing and lists several other families as awaiting real hardware validation. Its reported V100 prompt-processing benchmark covers one stage of inference.

> [!question]- Checkpoint · Which row changes when you switch from NVIDIA's driver to nvdriver?
> The Linux kernel-driver row. Switching from NVIDIA hardware to AMD also requires the matching framework build, runtime and driver.

[nvdriver README](https://github.com/QuixiAI/nvdriver#readme) · [CUDA](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html) · [ROCm](https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html) · [amdgpu](https://docs.kernel.org/gpu/amdgpu/index.html)

## 4. NVIDIA and AMD generations

**Goal.** Look up a GPU model and tell which specification matters for your workload.

- **NVIDIA data center** — Volta V100 → Ampere A100 → Hopper H100/H200 → Blackwell B200 → Blackwell Ultra B300 → Rubin.
- **AMD data center** — CDNA 2 MI210/MI250X → CDNA 3 MI300X/MI325X → CDNA 4 MI350/MI355X → CDNA 5 MI455X.
- **Desktop examples** — NVIDIA RTX 4090 and 5090, AMD Radeon RX 7900 XTX and RX 9070 XT. Check the exact GPU, software version, and precision your framework supports.

| When you ask… | Start with… |
| --- | --- |
| Will the model and its runtime state fit? | VRAM capacity in GB |
| Can the GPU feed data to its cores fast enough? | Memory bandwidth in TB/s and measured performance |
| Can the math use fewer bits? | Supported FP8/FP4 formats, kernels and measured output quality |
| Can several accelerators share work efficiently? | Topology and GPU links, plus libraries such as NCCL or RCCL |
| Will a user notice a difference? | Time to first token, output tokens/s, and throughput at representative concurrency |

**Worked example.** A 70B model at 2 bytes per parameter needs roughly 140 GB for weights alone. Allow additional memory for the KV cache and runtime. For RAG, break apart retrieval latency, time to first token and generation speed before attributing a speed change to the GPU.

> [!question]- Checkpoint · The model does not fit. Which number do you read first, GB or TB/s?
> GB. Capacity determines what fits. Bandwidth describes how quickly data can be moved.

[NVIDIA HGX specs](https://docs.nvidia.com/enterprise-reference-architectures/hgx-ai-factory-h100-h200-b200/latest/components.html) · [Rubin architecture](https://developer.nvidia.com/blog/inside-nvidia-rubin-gpu-architecture-powering-the-era-of-agentic-ai/) · [AMD CDNA](https://www.amd.com/en/technologies/cdna.html)

## Related notes

- [HPC knowledge map 2026](HPC-Knowledge-Map-2026.md)
- [LLM serving state of the art](LLM-Serving-State-of-the-Art.md)
- [Rust and HPC languages](Rust-and-HPC-Languages.md)
- [AI hardware 2026 and DGX Spark](AI-Hardware-2026-DGX-Spark.md)
- [Learning Cookbook](Learning%20Cookbook.md)
- [Learning Recipe Template](Learning%20Recipe%20Template.md)
