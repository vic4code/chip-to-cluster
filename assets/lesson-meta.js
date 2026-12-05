/* Per-lesson coaching data: lesson chips, the "You'll learn" checklist, one key idea per step,
   and which live-state rows appear as metric cards above the diagram.
   learn: [text, step index at which the item is ticked]. ideas: one per step; a step's own
   `note` (in the scene lessons) is shown instead when it has one. */
(function () {
  "use strict";
  window.SystemsAnatomyMeta = {
    cpu: {
      minutes: 4, level: "Beginner",
      metrics: ["Logical CPU", "Ready queue", "Waiting"],
      learn: [["A logical CPU runs one thread at a time", 0], ["Why a waiting thread gives the CPU away", 1], ["How a thread gets the CPU back when its reply arrives", 2]],
      ideas: [
        "A logical CPU is one desk: one thread writes at a time while ready threads wait in the queue.",
        "Waiting for a reply needs no CPU, so the scheduler hands the desk to a thread that is ready.",
        "When the reply arrives, the waiting thread becomes ready again and gets the next turn.",
      ],
    },
    "context-switch": {
      minutes: 4, level: "Beginner",
      metrics: ["Running thread", "Registers hold"],
      learn: [["What lives in registers and what stays in memory", 0], ["What the OS saves during a switch", 1], ["How a thread resumes at the exact instruction", 2]],
      ideas: [
        "A running thread's live values sit in CPU registers; its stack stays in memory.",
        "A context switch saves the outgoing thread's registers to memory and loads the next thread's saved registers.",
        "Restoring the saved registers, including the program counter, lets A continue exactly where it stopped.",
      ],
    },
    openbot: {
      minutes: 6, level: "Beginner",
      metrics: ["Since send", "Local logical CPU"],
      learn: [["Where the time goes in one AI agent request", 0], ["Why the local CPU idles while the cloud plans", 1], ["How a tool call adds local work and a round trip", 3], ["Why streaming shows text before the answer is done", 5]],
      ideas: [
        "The local app only packages and sends the prompt; that takes very little CPU time.",
        "While the cloud model plans, the local logical CPU is free for other work: waiting is not computing.",
        "The cloud asked for a tool, so a local task becomes ready and waits for the scheduler to give it a thread.",
        "The tool runs on a local logical CPU: this is the request's real local compute.",
        "Sending the tool result back costs another network round trip before the model can continue.",
        "Tokens stream back as they are generated, so text appears before the full answer is done.",
        "Most of the wall-clock time was network and cloud time; the local CPU was busy for only part of it.",
      ],
    },
    gpu: {
      minutes: 5, level: "Beginner",
      metrics: ["Stage", "Route"],
      learn: [["The path of one request from client to GPU", 0], ["What the CPU prepares before the GPU starts", 1], ["Why the GPU computes from its own HBM", 3], ["How results stream back in chunks", 4]],
      ideas: [
        "The request travels over the network to the server; the GPU has not seen anything yet.",
        "The CPU parses the request and prepares the inputs in system RAM before any GPU work starts.",
        "The CPU hands the work to the GPU over PCIe: inputs are copied and kernels are queued.",
        "While computing, the GPU reads weights and data from its own HBM, which is far faster than reaching back to system RAM.",
        "Each finished chunk goes back through the CPU and the network, so the client sees output before the whole job ends.",
      ],
    },
    stack: {
      minutes: 6, level: "Intermediate",
      metrics: ["Layer in focus", "GPU kernel", "Safe to read result?"],
      learn: [["Which layer does what between PyTorch and the GPU", 0], ["Why a kernel launch returns before the GPU finishes", 1], ["When it is safe to read a result", 4], ["What changes when only the driver is swapped", 5]],
      ideas: [
        "The framework turns torch.matmul into a request for a GPU kernel; nothing has run on the GPU yet.",
        "The library picks a kernel and the runtime puts it in a stream queue, then returns at once.",
        "The driver path makes the queued work visible to the device.",
        "The GPU runs the kernel while the host thread keeps executing other Python code.",
        "The host may read the result only after it waits on the completion event.",
        "Swapping the kernel-mode driver changes who manages queues and memory, not what the math libraries compute.",
      ],
    },
    products: {
      minutes: 4, level: "Beginner",
      metrics: ["Model", "Memory", "Weights alone"],
      learn: [["Name the main NVIDIA and AMD data-center GPUs", 0], ["Check whether 70B FP16 weights fit on one GPU", 0], ["Turn memory size into a device count", 0]],
      ideas: ["Weights alone set a floor: 70B parameters × 2 bytes ≈ 140 GB, before the KV cache and workspace."],
    },
    "memory-precision": {
      minutes: 7, level: "Intermediate",
      learn: [["Check whether a working set fits in GPU memory", 0], ["Estimate an ideal transfer time from bandwidth", 1], ["Why fewer bits per weight save memory and bandwidth", 2], ["Why storage format and compute format differ", 3], ["How one GPU is split into isolated instances", 4]],
      ideas: [
        "Capacity is a yes/no gate: if the working set does not fit, nothing else matters yet.",
        "Size ÷ bandwidth gives the best case for one transfer.",
        "Fewer bits per weight shrink both the memory footprint and the bytes moved per token.",
        "Weights can be stored in few bits but are multiplied and summed at higher precision.",
        "Hardware partitioning gives each job its own slice of memory and compute, so one job cannot starve another.",
      ],
    },
    "prefill-decode": {
      minutes: 7, level: "Intermediate",
      metrics: ["Phase", "KV cache positions", "Time to first token", "Time between tokens"],
      learn: [["What the KV cache stores", 1], ["What sets time to first token", 2], ["Why decode adds one token per step", 3], ["Why prefill and decode hit different limits", 5]],
      ideas: [
        "One request arrives with three prompt tokens; nothing is cached yet.",
        "Prefill processes every prompt token together and writes one KV position per token.",
        "Time to first token is set by prefill: the whole prompt is processed before the first output token appears.",
        "Each decode step produces one token and adds one KV position, reading the weights again.",
        "Decode repeats once per token, so time between tokens adds up over a long answer.",
        "Prefill tends to be compute-bound; small-batch decode tends to be memory-bandwidth-bound.",
      ],
    },
    "gpu-links": {
      minutes: 6, level: "Intermediate",
      metrics: ["GPU 0 memory", "GPU 1 memory", "GPU-to-GPU path", "Speed-up"],
      learn: [["Each GPU has its own memory", 0], ["What an all-reduce does", 2], ["When the GPU-to-GPU link is busy", 3], ["Why two GPUs are not automatically 2× faster", 5]],
      ideas: [
        "Two GPUs do not merge into one big memory; each keeps its own HBM.",
        "Compute reads local HBM; the GPU-to-GPU link stays idle during this work.",
        "The collective library (NCCL or RCCL) is software: it plans which values travel over which link.",
        "During the all-reduce, values cross the link so each GPU can add the other's part.",
        "After the all-reduce, every GPU holds the same sum, ready for the next step.",
        "Exchange time is added to compute time, so the speed-up must be measured.",
      ],
    },
    "ai-software-stack": {
      minutes: 8, level: "Advanced",
      metrics: ["Active layer", "Key components", "1:1 counterpart"],
      learn: [["Map each CUDA layer to its ROCm counterpart", 0], ["Why fused kernels save memory bandwidth", 1], ["Which libraries do math and which move data", 2], ["Where the runtime and driver sit", 3], ["What the silicon executes", 4]],
      ideas: [
        "The model code stays the same; the vendor stack below the framework changes.",
        "Fused kernels keep intermediate tensors in on-chip memory, cutting round trips to HBM.",
        "Two pillars: GEMM libraries do the math, collective libraries move data between GPUs.",
        "The runtime queues kernels asynchronously; the driver submits them to hardware queues.",
        "Matrix units do the math while NVLink or Infinity Fabric move data between GPUs.",
      ],
    },
    "model-parallelism": {
      minutes: 9, level: "Advanced",
      metrics: ["What gets sliced", "Collective primitive", "Recommended domain"],
      learn: [["Tell data parallelism from model parallelism", 0], ["Why tensor parallelism stays inside a node", 1], ["What causes pipeline bubbles", 2], ["How long contexts are split across GPUs", 3], ["How MoE experts are spread and routed", 4]],
      ideas: [
        "Data parallelism slices the batch; model parallelism slices the model itself.",
        "Tensor parallelism needs an all-reduce in every layer, so keep it on the fastest link inside a node.",
        "Pipeline parallelism sends only activations between stages, so it tolerates slower links but leaves idle bubbles.",
        "Context parallelism splits a long sequence so each GPU holds only part of the attention state.",
        "Expert parallelism places MoE experts on different GPUs and routes tokens with an all-to-all exchange.",
      ],
    },
    "training-optimization": {
      minutes: 9, level: "Advanced",
      metrics: ["Active strategy", "Collective backend", "Master weights"],
      learn: [["Why training needs far more memory than inference", 0], ["How to place TP, PP and DP on the network", 1], ["When to add context and expert parallelism", 2], ["Why low-precision training keeps FP32 master weights", 3], ["What NeMo and Primus add beyond parallelism", 4]],
      ideas: [
        "Weights, gradients and optimizer states together are many times larger than the weights alone.",
        "Place parallelism by link speed: TP inside a node, PP and DP across nodes.",
        "Long-context and MoE models add context and expert parallelism on top of 3D parallelism.",
        "Low-precision GEMMs run faster, while FP32 master weights keep the updates stable.",
        "At cluster scale a framework also needs checkpoints, health checks and fast restarts, not just fast kernels.",
      ],
    },
    "inference-optimization": {
      minutes: 9, level: "Advanced",
      metrics: ["Stage in focus", "Quantization format", "KV transfer / cache"],
      learn: [["How NVFP4 and MXFP4 differ", 0], ["Why fused engines and GPU graphs cut latency", 1], ["How batching and KV reuse avoid wasted work", 2], ["Why prefill and decode run on separate pools", 3], ["How routing and speculative decoding raise throughput", 4]],
      ideas: [
        "Block-scaled 4-bit formats shrink weights while a shared scale per block limits rounding error.",
        "Graph capture and fused kernels remove the per-kernel launch gaps that dominate small decode steps.",
        "Continuous batching refills free slots every step; paged or radix KV caches avoid waste and repeated prefill.",
        "Separate prefill and decode pools stop long prompts from stalling users who are already decoding.",
        "Sending a follow-up to the node that holds its KV skips prefill; speculative decoding checks several draft tokens in one pass.",
      ],
    },
    "gpu-packages": {
      minutes: 7, level: "Intermediate",
      metrics: ["NVIDIA memory", "AMD memory"],
      learn: [["How chiplets and HBM stacks set capacity and bandwidth", 0], ["What changed from Hopper/CDNA 3 to Blackwell/CDNA 4", 1], ["Switch vs mesh inside an 8-GPU node", 2], ["What a 72-GPU rack-scale domain is", 3]],
      ideas: [
        "Memory per GPU is HBM stacks × stack size; bandwidth grows with the number of stacks.",
        "Both vendors now join several dies into one GPU; software still sees a single device.",
        "A switch gives every pair full speed; a mesh gives each pair one link, so collectives must use all links.",
        "A rack-scale domain lets 72 GPUs share one scale-up fabric, so tensor and expert parallelism can span the rack.",
      ],
    },
    "slurm-cluster": {
      minutes: 8, level: "Advanced",
      metrics: ["Job state", "Nodes", "GPUs (GRES)"],
      learn: [["How sbatch asks for nodes, GPUs and tasks", 0], ["How GRES and topology pick the nodes", 1], ["How srun maps one rank to one GPU", 2], ["How NCCL/RCCL traffic crosses the fabric", 3], ["How checkpoints, health checks and requeue recover a job", 4]],
      ideas: [
        "You ask Slurm for resources (nodes, GPUs, tasks); the scheduler decides which machines.",
        "GPUs are generic resources (GRES); a topology plugin keeps a job's nodes close together.",
        "One rank per GPU: srun starts the tasks, Slurm variables give each its rank, and the script takes the master address from the node list.",
        "Inside a node collectives use NVLink or Infinity Fabric; between nodes they use RDMA over the fabric.",
        "At scale failures are normal: checkpoint, drain unhealthy nodes, requeue, and resume.",
      ],
    },
    "cluster-optimization": {
      minutes: 8, level: "Advanced",
      metrics: ["Focus", "Data path"],
      learn: [["Why CPU, GPU and NIC affinity matters", 0], ["What a rail-optimized fabric is", 1], ["How to read busbw from nccl-tests / rccl-tests", 2], ["How bucketed all-reduce overlaps compute", 3], ["How stragglers and checkpoint intervals affect goodput", 4]],
      ideas: [
        "Keep each rank on the CPU cores, PCIe switch and NIC closest to its GPU.",
        "Rails keep GPU k of every node on the same leaf switch, so collectives take one hop.",
        "Benchmark the fabric first: busbw far below link speed means a hardware or configuration fault.",
        "Start each bucket's all-reduce as soon as it is ready so communication hides under backward compute.",
        "Every collective waits for the slowest rank; check health before jobs and checkpoint on a schedule.",
      ],
    },
  };
})();
