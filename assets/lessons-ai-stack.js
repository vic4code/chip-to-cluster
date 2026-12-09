/* AI software stack track: CUDA vs ROCm frameworks, distributed training, and inference optimization.
   All timings and example counts are fixed teaching illustrations unless a source is linked. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    cuda: ["NVIDIA · CUDA Programming Guide", "https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/cuda-platform.html"],
    cudnn: ["NVIDIA · cuDNN Documentation", "https://docs.nvidia.com/deeplearning/cudnn/latest/"],
    cutlass: ["NVIDIA · CUTLASS (GitHub)", "https://github.com/NVIDIA/cutlass"],
    te: ["NVIDIA · Transformer Engine (GitHub)", "https://github.com/NVIDIA/TransformerEngine"],
    nccl: ["NVIDIA · NCCL User Guide", "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/index.html"],
    nvshmem: ["NVIDIA · NVSHMEM Documentation", "https://docs.nvidia.com/nvshmem/api/index.html"],
    nemo: ["NVIDIA · NeMo Framework User Guide", "https://docs.nvidia.com/nemo-framework/user-guide/latest/index.html"],
    megatron: ["NVIDIA · Megatron-LM / Megatron-Core (GitHub)", "https://github.com/NVIDIA/Megatron-LM"],
    modelopt: ["NVIDIA · Model Optimizer (GitHub)", "https://github.com/NVIDIA/Model-Optimizer"],
    trtllm: ["NVIDIA · TensorRT-LLM (GitHub)", "https://github.com/NVIDIA/TensorRT-LLM"],
    dynamo: ["NVIDIA · Dynamo Distributed Inference (GitHub)", "https://github.com/ai-dynamo/dynamo"],
    nixl: ["NIXL · Inference Transfer Library (GitHub)", "https://github.com/ai-dynamo/nixl"],
    rocm: ["AMD · What is ROCm?", "https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html"],
    hipblaslt: ["AMD · hipBLASLt Documentation", "https://rocm.docs.amd.com/projects/hipBLASLt/en/latest/"],
    miopen: ["AMD · MIOpen Documentation", "https://rocm.docs.amd.com/projects/MIOpen/en/latest/"],
    ck: ["AMD · Composable Kernel Documentation", "https://rocm.docs.amd.com/projects/composable_kernel/en/latest/"],
    aiter: ["AMD · AITER (AI Tensor Engine for ROCm)", "https://github.com/ROCm/aiter"],
    rccl: ["AMD · RCCL Documentation", "https://rocm.docs.amd.com/projects/rccl/en/latest/"],
    rocshmem: ["AMD · rocSHMEM Documentation", "https://rocm.docs.amd.com/projects/rocSHMEM/en/latest/"],
    primus: ["AMD · ROCm Primus Training Framework (GitHub)", "https://github.com/AMD-AGI/Primus"],
    quark: ["AMD · Quark Quantization Documentation", "https://quark.docs.amd.com/latest/"],
    vllm: ["vLLM Documentation", "https://docs.vllm.ai/en/latest/"],
    sglang: ["SGLang Documentation", "https://docs.sglang.io/"],
    mooncake: ["Mooncake · KV-Cache Transfer Engine (GitHub)", "https://github.com/kvcache-ai/Mooncake"],
    nvfp4: ["NVIDIA · Introducing NVFP4 for efficient and accurate low-precision inference", "https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/"],
    mx: ["OCP · Microscaling Formats (MX) v1.0 specification (PDF)", "https://www.opencompute.org/documents/ocp-microscaling-formats-mx-v1-0-spec-final-pdf"],
    blackwell: ["NVIDIA · Blackwell architecture", "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/"],
    mi355x: ["AMD · Instinct MI355X (MXFP4 / MXFP6 10.1 PFLOPs, 288 GB, 8 TB/s)", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
  };

  /* --------------------------------------------------- 10 · AI software stack */
  const stackVendor = {
    nvidia: {
      name: "NVIDIA · CUDA stack",
      fw: "PyTorch · NeMo · TensorRT-LLM",
      kern: "CUTLASS · Triton · Transformer Engine",
      math: "cuBLASLt · cuDNN · NCCL · NVSHMEM",
      rt: "CUDA Runtime · libcuda · nvidia.ko",
      dev: "NVIDIA GPU · Blackwell / Rubin",
      core: "Tensor",
      link: "NVLink",
      fusion: "Transformer Engine + CUTLASS fuse norm, GEMM, and attention",
      comm: "cuBLASLt runs GEMMs; NCCL & NVSHMEM handle multi-GPU collectives",
      driver: "CUDA Runtime queues streams; nvidia.ko maps device memory",
    },
    amd: {
      name: "AMD · ROCm stack",
      fw: "PyTorch · Primus · vLLM / SGLang",
      kern: "Composable Kernel · Triton · AITER",
      math: "hipBLASLt · MIOpen · RCCL · rocSHMEM",
      rt: "HIP Runtime · ROCr · amdgpu",
      dev: "AMD Instinct · MI300X / MI355X",
      core: "Matrix",
      link: "xGMI",
      fusion: "AITER & Composable Kernel supply pre-fused attention and MoE ops",
      comm: "hipBLASLt & MIOpen run math; RCCL & rocSHMEM handle collectives",
      driver: "HIP Runtime & ROCr queue work; upstream amdgpu manages the GPU",
    },
  };
  const stackFocus = [["fw"], ["kern"], ["math"], ["rt"], ["dev"]];
  const stackTokenZ = [455, 360, 265, 170, 74];

  L["ai-software-stack"] = {
    id: "ai-software-stack",
    title: "AI software stack: CUDA vs ROCm",
    goal: "Map every software layer from PyTorch to GPU silicon and compare NVIDIA CUDA with AMD ROCm.",
    viewBox: "-360 -510 850 820",
    compactViewBox: "-210 -500 570 810",
    legend: [["Active layer", "#a84028"], ["Math / kernel path", "#356283"], ["Collective / link", "#2e7556"]],
    toggles: [{ id: "vendor", label: "Ecosystem", options: [["nvidia", "NVIDIA · CUDA"], ["amd", "AMD · ROCm"]] }],
    steps: [
      {
        name: "PyTorch",
        tag: "Top layer",
        title: "Same Python model, vendor-specific backend",
        copy: (c) => `Your model code calls a Transformer block in PyTorch. Above the runtime, ${c.vendor === "nvidia" ? "NVIDIA pairs PyTorch with NeMo for training and TensorRT-LLM for serving" : "AMD pairs PyTorch with ROCm Primus for training and vLLM or SGLang for serving"}.`,
        note: ["Portability boundary", "High-level PyTorch and Triton code can stay shared; vendor-tuned kernels, warp/wavefront width (32 vs 64), and profilers (Nsight vs rocprofv3) diverge beneath it."],
      },
      {
        name: "Fused ops",
        tag: "Kernels & GenAI",
        title: "Fused operator engines cut memory round trips",
        copy: (c) => `${stackVendor[c.vendor].fusion}. Fusing adjacent ops keeps intermediate tensors in fast on-chip SRAM instead of writing back to HBM.`,
      },
      {
        name: "Math & comm",
        tag: "Core libraries",
        title: "Dense math and multi-GPU collectives live in core libraries",
        copy: (c) => `${stackVendor[c.vendor].comm}. Every upper training and serving framework delegates heavy linear algebra and inter-GPU sync to these libraries.`,
      },
      {
        name: "Runtime",
        tag: "Platform & driver",
        title: "Runtime queues kernels asynchronously to the driver",
        copy: (c) => `${stackVendor[c.vendor].driver}. Launches enqueue on streams without blocking Python until a sync or memory read is needed.`,
      },
      {
        name: "Silicon",
        tag: "Hardware",
        title: "Matrix engines compute while links synchronize",
        copy: (c) => `On the physical die, ${stackVendor[c.vendor].core} Cores execute low-precision matrix math (FP8, and FP4 on the newest parts) from HBM, while ${stackVendor[c.vendor].link} carries collective traffic between GPUs.`,
      },
    ],
    status: (c) => `${stackVendor[c.vendor].name} · ${["Framework", "Fused kernels", "Math & comm", "Runtime & driver", "Silicon"][c.step]}`,
    draw(p, c) {
      const v = stackVendor[c.vendor];
      const lit = stackFocus[c.step];
      // Ground device base: 360x200 at (0,0,0) -> clean multiple of 40.
      p.block({ key: "dev", x: 0, y: 0, z: 0, w: 360, d: 200, h: 40, tone: lit.includes("dev") ? "active" : "base", label: [v.dev], fs: 13.5, sig: v.dev + lit.includes("dev") });
      p.sprite({ key: "core", kind: "chip", x: 24, y: 80, z: 40, w: 120, d: 88, h: 28, tone: c.step === 4 ? "ink" : "base", state: c.step === 4 ? "busy" : undefined, top: v.core + " Cores", fs: 11.5, sig: v.core + (c.step === 4) });
      p.sprite({ key: "hbm", kind: "hbm", x: 164, y: 80, z: 40, w: 72, d: 88, h: 28, tone: c.step === 4 || c.step === 1 ? "kv" : "base", state: c.step === 4 ? "busy" : undefined, top: "HBM", fs: 11.5, sig: "h" + (c.step === 4 || c.step === 1) });
      p.sprite({ key: "link", kind: "switch", x: 256, y: 80, z: 40, w: 80, d: 88, h: 28, tone: c.step === 4 || c.step === 2 ? "pass" : "base", top: v.link, fs: 11, sig: v.link + (c.step === 4 || c.step === 2) });

      if (c.step === 4) {
        p.wire({ key: "w-hbm", path: [[164, 124, 56], [144, 124, 56]], state: "kv", width: "wide" });
        p.wire({ key: "w-link", path: [[256, 124, 56], [236, 124, 56]], state: "flow", width: "wide" });
      }

      const shelves = [
        { id: "rt", z: 120, label: ["Runtime & driver", v.rt] },
        { id: "math", z: 215, label: ["Math & collective libs", v.math] },
        { id: "kern", z: 310, label: ["Kernel templates & GenAI ops", v.kern] },
        { id: "fw", z: 405, label: ["Frameworks & suites", v.fw] },
      ];
      for (const s of shelves) {
        const isLit = lit.includes(s.id);
        const tone = isLit ? "active" : s.id === "math" && c.step === 4 ? "kv" : "base";
        p.block({ key: s.id, x: 0, y: 0, z: s.z, w: 360, d: 52, h: 46, tone, label: s.label, fs: 12.2, sig: v.name + s.id + tone });
      }

      // Vertical dispatch guide along the front-left channel.
      const tz = stackTokenZ[c.step];
      const pz = stackTokenZ[Math.max(0, c.step - 1)];
      const tone = c.step === 4 ? "pass" : c.step === 2 ? "kv" : "active";
      p.block({ key: "op", x: 24, y: 12, z: tz, w: 24, d: 24, h: 24, tone, sig: "op" + c.step + c.vendor });
      if (c.step > 0) {
        p.travel({ path: [[36, 24, pz + 12], [36, 196, pz + 12], [36, 196, tz + 12], [36, 24, tz + 12]], tone, duration: 1100, keep: false });
      }

      const sideNotes = [
        ["Transformer block", "PyTorch / Triton entry"],
        c.vendor === "nvidia" ? ["CUTLASS + TE", "fuses ops in SRAM"] : ["AITER + CK", "fuses ops in SRAM"],
        c.vendor === "nvidia" ? ["cuBLASLt + NCCL", "GEMM & collectives"] : ["hipBLASLt + RCCL", "GEMM & collectives"],
        c.vendor === "nvidia" ? ["Async CUDA stream", "non-blocking submit"] : ["Async HIP stream", "upstream amdgpu"],
        [v.core + " Cores + " + v.link, "executes on die"],
      ];
      p.pill({ key: "side", at: [360, 26, tz - 10], dx: 36, dy: -18, anchor: "start", text: sideNotes[c.step], tone: c.step === 4 ? "pass" : c.step === 2 ? "kv" : "active", fs: 12.5, sig: c.vendor + c.step });
      p.pill({ key: "op-l", at: [24, 24, tz + 14], dx: -120, dy: -8, anchor: "end", text: ["Attention + GEMM", "step " + (c.step + 1) + " of 5"], tone: "dark", fs: 12, sig: "l" + c.step });
    },
    readouts(c) {
      const v = stackVendor[c.vendor];
      return [
        ["Ecosystem", v.name],
        ["Active layer", ["Frameworks & suites", "Kernel templates & GenAI ops", "Math & collective libraries", "Runtime & kernel driver", "GPU silicon"][c.step]],
        ["Key components", [v.fw, v.kern, v.math, v.rt, v.dev][c.step], c.step === 4 ? "pass" : "log"],
        ["1:1 counterpart", [
          c.vendor === "nvidia" ? "AMD: PyTorch · Primus · vLLM / SGLang" : "NVIDIA: PyTorch · NeMo · TensorRT-LLM",
          c.vendor === "nvidia" ? "AMD: Composable Kernel · Triton · AITER" : "NVIDIA: CUTLASS · Triton · Transformer Engine",
          c.vendor === "nvidia" ? "AMD: hipBLASLt · MIOpen · RCCL · rocSHMEM" : "NVIDIA: cuBLASLt · cuDNN · NCCL · NVSHMEM",
          c.vendor === "nvidia" ? "AMD: HIP Runtime · ROCr · amdgpu" : "NVIDIA: CUDA Runtime · libcuda · nvidia.ko",
          c.vendor === "nvidia" ? "AMD: Matrix Cores · Infinity Fabric" : "NVIDIA: Tensor Cores · NVLink",
        ][c.step]],
        ["Why this layer matters", [
          "Defines the model graph and training/serving orchestration",
          "Fuses adjacent ops so tensors stay in SRAM instead of HBM",
          "Delivers hardware-tuned GEMMs and multi-GPU collectives",
          "Queues work asynchronously and manages GPU memory",
          "Executes low-precision matrix math and inter-GPU transfers",
        ][c.step]],
      ];
    },
    quiz: [
      {
        q: "Which AMD ROCm component plays the same template-based kernel authoring role as NVIDIA CUTLASS?",
        options: ["RCCL", "Composable Kernel (CK)", "amdgpu"],
        answer: 1,
        why: "Composable Kernel (CK) is AMD's C++ template library for generating fused GEMM and attention kernels, mirroring CUTLASS.",
      },
      {
        q: "Why do both ecosystems invest heavily in fused operator engines (Transformer Engine / AITER)?",
        options: ["To replace the Linux kernel driver", "To keep intermediate values in fast on-chip SRAM and cut HBM reads and writes", "To avoid using GPUs during inference"],
        answer: 1,
        why: "Fusing ops like RMSNorm, RoPE, and attention eliminates redundant round trips to off-chip HBM.",
      },
    ],
    sources: [SRC.cuda, SRC.cudnn, SRC.cutlass, SRC.te, SRC.nccl, SRC.nvshmem, SRC.rocm, SRC.hipblaslt, SRC.miopen, SRC.ck, SRC.aiter, SRC.rccl, SRC.rocshmem],
  };

  /* --------------------------------------------------- 11 · Model & data parallelism */
  const mpVendor = {
    nvidia: { name: "NVIDIA · NVLink + IB", intra: "NVLink (intra-node)", inter: "InfiniBand / RDMA", comm: "NCCL", moe: "DeepEP / NVSHMEM" },
    amd: { name: "AMD · xGMI + RoCEv2", intra: "Infinity Fabric (xGMI)", inter: "RoCEv2 / UEC RDMA", comm: "RCCL", moe: "RCCL / rocSHMEM" },
  };

  L["model-parallelism"] = {
    id: "model-parallelism",
    title: "Model & data parallelism: DP, TP, PP, CP, EP",
    goal: "See exactly what each parallelism dimension slices—batches, weight matrices, layers, sequence tokens, or MoE experts—and which interconnect it needs.",
    viewBox: "-240 -290 790 680",
    compactViewBox: "-190 -290 690 780",
    legend: [["Active compute / shard", "#a84028"], ["Cross-GPU collective", "#356283"], ["Synced / sharded state", "#2e7556"]],
    toggles: [
      { id: "vendor", label: "Interconnect", options: [["nvidia", "NVIDIA · NVLink + IB"], ["amd", "AMD · xGMI + RoCEv2"]] },
      { id: "dpMode", label: "Data parallel mode", steps: [0], options: [["ddp", "DDP (replicated)"], ["fsdp", "ZeRO-3 / FSDP (sharded)"]] },
    ],
    steps: [
      {
        name: "Data DP",
        tag: "Batch slice",
        title: "Slice the batch across replicas; optionally shard state",
        copy: (c) => c.dpMode === "ddp"
          ? `In DDP, every GPU holds a full copy of the model and processes a different micro-batch, then averages gradients via ${mpVendor[c.vendor].comm} All-Reduce.`
          : `In ZeRO-3 / FSDP, weights, gradients, and optimizer states are sharded 1/N per GPU. Layers run All-Gather on demand before compute and Reduce-Scatter after backward.`,
        note: ["Data vs Model Parallel", "Data Parallel splits input samples. Model Parallel (TP, PP, EP) splits the model's parameters themselves when a model is too big or slow for one GPU."],
      },
      {
        name: "Tensor (TP)",
        tag: "Matrix slice",
        title: "Slice every weight matrix inside a single node",
        copy: (c) => `Tensor Parallelism splits each MLP and attention matrix across GPUs (column-parallel then row-parallel). Because every layer needs an All-Reduce, TP stays inside one node over ${mpVendor[c.vendor].intra}.`,
      },
      {
        name: "Pipeline (PP)",
        tag: "Layer slice",
        title: "Slice consecutive layers into stages across nodes",
        copy: (c) => `Pipeline Parallelism puts early layers on Node 0 and later layers on Node 1, sending only activations point-to-point over ${mpVendor[c.vendor].inter}. More micro-batches per batch shrink the idle bubble (about (stages − 1) ÷ micro-batches); interleaved schedules shrink it further.`,
      },
      {
        name: "Context CP",
        tag: "Sequence slice",
        title: "Slice long token sequences across GPUs",
        copy: "When prompts reach 128K+ tokens, activations and KV blocks explode. Sequence and Context Parallelism split tokens across ranks and pass KV blocks in a ring (Ring Attention) or exchange heads (Ulysses).",
      },
      {
        name: "Expert EP",
        tag: "Expert slice",
        title: "Keep sparse MoE experts on separate GPUs",
        copy: (c) => `In Mixture-of-Experts models, each GPU hosts a subset of experts. A router dispatches tokens across GPUs with All-to-All (${mpVendor[c.vendor].moe}) and returns each expert's output to its originating rank.`,
      },
    ],
    status: (c) => [
      c.dpMode === "ddp" ? "DP · batch sliced, full weights per GPU" : "FSDP / ZeRO-3 · batch + state sharded 1/4",
      "TP · weight matrix split inside node",
      "PP · layers split across nodes (P2P)",
      "CP / SP · token sequence split across GPUs",
      "EP · sparse MoE experts via All-to-All",
    ][c.step],
    draw(p, c) {
      const v = mpVendor[c.vendor];
      const nodes = [{ key: "node0", x: 0, title: "Node 0" }, { key: "node1", x: 280, title: "Node 1" }];
      const labels = [
        c.dpMode === "ddp" ? ["B0·Full", "B1·Full", "B2·Full", "B3·Full"] : ["B0·1/4", "B1·1/4", "B2·1/4", "B3·1/4"],
        ["W col0", "W col1", "W col0", "W col1"],
        ["L1–40", "L1–40", "L41–80", "L41–80"],
        ["Tok 1", "Tok 2", "Tok 3", "Tok 4"],
        ["Exp 0", "Exp 1", "Exp 2", "Exp 3"],
      ][c.step];

      nodes.forEach((n, ni) => {
        p.sprite({ key: n.key, kind: "server", x: n.x, y: 0, z: 0, w: 200, d: 160, h: 18, tone: "base", label: [n.title], labelAt: "face", fs: 11, sig: n.key + c.step });
        [0, 1].forEach((gi) => {
          const idx = ni * 2 + gi;
          const gx = n.x + 20 + gi * 92;
          const tone = c.step === 0 ? (c.dpMode === "fsdp" ? "pass" : "active")
            : c.step === 1 ? "active"
            : c.step === 2 ? (ni === 0 ? "active" : "kv")
            : c.step === 3 ? "kv"
            : (idx % 2 === 0 ? "active" : "pass");
          p.sprite({ key: "g" + idx, kind: "gpu-card", x: gx, y: 36, z: 18, w: 68, d: 84, h: 42, tone, state: tone === "active" ? "busy" : undefined, top: labels[idx], fs: 11, sig: tone + labels[idx] });
        });
        const tpWire = [[n.x + 88, 78, 36], [n.x + 112, 78, 36]];
        p.wire({ key: "intra" + ni, path: tpWire, state: c.step === 1 ? "flow" : c.step === 0 || c.step === 3 ? "kv" : "idle", width: "wide", sig: "i" + c.step });
      });

      p.wire({ key: "inter", path: [[200, 80, 12], [280, 80, 12]], state: c.step === 2 || c.step === 3 || c.step === 4 ? "kv" : c.step === 0 ? "done" : "idle", width: "wide", sig: "e" + c.step });

      const shelfTitles = [
        c.dpMode === "ddp" ? "Data Parallel (DDP) · slice batch only" : "ZeRO-3 / FSDP · slice batch + shard weights/grads/Adam",
        "Tensor Parallel (TP) · Y = X[W0 | W1] → All-Reduce every layer",
        "Pipeline Parallel (PP) · Stages 0 → 1 with micro-batches",
        "Sequence & Context Parallel (SP / CP) · slice long token sequence",
        "Expert Parallel (MoE EP) · router dispatches tokens All-to-All",
      ];
      p.block({ key: "slice", x: 0, y: -40, z: 148, w: 480, d: 44, h: 36, tone: c.step === 1 || c.step === 4 ? "active" : "kv", label: [shelfTitles[c.step]], fs: 11.8, sig: shelfTitles[c.step] });

      if (c.step === 0) {
        p.travel({ path: [[54, 78, 60], [200, 80, 12], [280, 80, 12], [334, 78, 60]], tone: c.dpMode === "fsdp" ? "pass" : "kv", label: c.dpMode === "fsdp" ? "AG" : "AR", duration: 1050, keep: false, r: 12 });
        p.pill({ key: "mp-p", at: [240, 80, 12], dx: 0, dy: 84, text: c.dpMode === "fsdp" ? ["All-Gather weights", "Reduce-Scatter grads"] : [v.comm + " All-Reduce grads", "every GPU keeps full weights"], tone: c.dpMode === "fsdp" ? "pass" : "kv", fs: 12, sig: c.dpMode + c.vendor });
      }
      if (c.step === 1) {
        p.travel({ path: [[54, 78, 60], [146, 78, 60]], tone: "active", label: "AR", duration: 800, keep: false, r: 12 });
        p.travel({ path: [[334, 78, 60], [426, 78, 60]], tone: "active", label: "AR", duration: 800, keep: false, r: 12 });
        p.pill({ key: "mp-p", at: [100, 160, 18], dx: -24, dy: 44, anchor: "end", text: [v.intra, "stay inside node!"], tone: "active", fs: 12, sig: "tp" + c.vendor });
      }
      if (c.step === 2) {
        p.travel({ path: [[146, 78, 60], [200, 80, 12], [280, 80, 12], [334, 78, 60]], tone: "kv", label: "act", duration: 1000, keep: false, r: 12 });
        p.pill({ key: "mp-p", at: [240, 80, 12], dx: 0, dy: 84, text: ["P2P Send/Recv activations", v.inter], tone: "kv", fs: 12, sig: "pp" + c.vendor });
      }
      if (c.step === 3) {
        p.travel({ path: [[54, 78, 60], [146, 78, 60], [200, 80, 12], [280, 80, 12], [334, 78, 60], [426, 78, 60]], tone: "kv", label: "KV", duration: 1300, keep: false, r: 12 });
        p.pill({ key: "mp-p", at: [240, 80, 12], dx: 0, dy: 84, text: ["Ring Attention / Ulysses", "splits 128K+ context"], tone: "kv", fs: 12 });
      }
      if (c.step === 4) {
        p.travel({ path: [[54, 78, 60], [200, 80, 12], [280, 80, 12], [426, 78, 60]], tone: "active", label: "tok", duration: 1050, keep: false, r: 12 });
        p.travel({ path: [[334, 78, 60], [280, 80, 12], [200, 80, 12], [146, 78, 60]], tone: "pass", label: "tok", delay: 220, duration: 1050, keep: false, r: 12 });
        p.pill({ key: "mp-p", at: [240, 80, 12], dx: 0, dy: 84, text: ["Sparse All-to-All", v.moe], tone: "active", fs: 12, sig: "ep" + c.vendor });
      }
    },
    readouts(c) {
      const v = mpVendor[c.vendor];
      return [
        ["Parallel dimension", [c.dpMode === "fsdp" ? "Data Parallel (ZeRO-3 / FSDP)" : "Data Parallel (DDP)", "Tensor Parallel (TP · intra-layer)", "Pipeline Parallel (PP · inter-layer)", "Sequence & Context Parallel (SP / CP)", "Expert Parallel (MoE EP)"][c.step], c.step === 1 || c.step === 4 ? "log" : "pass"],
        ["What gets sliced", ["Input batch" + (c.dpMode === "fsdp" ? " + sharded weights/grads/Adam" : " (weights replicated)"), "Single-layer MLP & attention matrices (W)", "Consecutive Transformer layers (stages)", "Input sequence length (tokens)", "Mixture-of-Experts FFN sub-networks"][c.step]],
        ["Collective primitive", [c.dpMode === "fsdp" ? "All-Gather + Reduce-Scatter" : "All-Reduce (gradients)", "All-Reduce every layer (high frequency)", "Point-to-point Send / Recv (activations)", "Ring P2P KV or Ulysses All-to-All", "Sparse All-to-All (" + v.moe + ")"][c.step]],
        ["Recommended domain", ["Across nodes (" + v.inter + ")", "Strictly inside 1 node (" + v.intra + ")", "Across nodes (" + v.inter + ")", "Intra-node or high-BW RDMA", "Scale-up domain or low-latency RDMA"][c.step]],
        ["Primary trade-off", [
          c.dpMode === "fsdp" ? "Huge memory savings; adds weight All-Gather to overlap" : "Simplest scaling, but entire model must fit on 1 GPU",
          "Cuts per-GPU weights & latency; breaks down over slow cross-node links",
          "Tiny network traffic, but leaves pipeline bubbles (more micro-batches or interleaving shrink them)",
          "Enables 128K–1M contexts; must overlap KV ring transfers with attention",
          "Scales trillion-param MoEs; sensitive to expert load imbalance & All-to-All latency",
        ][c.step]],
      ];
    },
    quiz: [
      {
        q: "How do Tensor Parallelism (TP) and Pipeline Parallelism (PP) differ?",
        options: ["TP splits individual weight matrices inside each layer; PP assigns different consecutive layers to different GPUs.", "TP splits input batches; PP splits attention heads.", "Both require an All-Reduce inside every layer."],
        answer: 0,
        why: "TP is intra-layer (splitting GEMMs and syncing every layer over NVLink/xGMI), whereas PP is inter-layer (passing activations P2P across stage boundaries).",
      },
      {
        q: "Why does ZeRO-3 / FSDP fit much larger models than classic DDP?",
        options: ["It skips computing gradients.", "It shards weights, gradients, and optimizer states across DP GPUs instead of replicating a full copy on every card.", "It replaces All-Reduce with PCIe."],
        answer: 1,
        why: "Classic DDP replicates the entire model state on every GPU; ZeRO-3/FSDP partitions state 1/N across GPUs and gathers layer weights only when needed.",
      },
    ],
    sources: [SRC.megatron, SRC.nemo, SRC.primus, SRC.nccl, SRC.rccl, SRC.nvshmem, SRC.rocshmem],
  };

  /* --------------------------------------------------- 12 · Training at scale */
  const trainVendor = {
    nvidia: {
      name: "NVIDIA · NeMo + Megatron-Core",
      orch: "NeMo · Megatron-Core · Transformer Engine",
      intra: "NVLink (TP)",
      inter: "InfiniBand / RDMA (PP · DP)",
      moe: "DeepEP · NVSHMEM all-to-all",
      lowp: "Transformer Engine · FP8 / NVFP4",
      rl: "NeMo-RL (GRPO / DPO)",
      comm: "NCCL",
    },
    amd: {
      name: "AMD · ROCm Primus",
      orch: "Primus-LM · Primus-Turbo · Primus-SaFE",
      intra: "Infinity Fabric (TP)",
      inter: "RoCEv2 / InfiniBand (PP · DP)",
      moe: "RCCL · rocSHMEM all-to-all",
      lowp: "Primus-Turbo · FP8 / MXFP4",
      rl: "Primus-LM + Primus-SaFE",
      comm: "RCCL",
    },
  };

  L["training-optimization"] = {
    id: "training-optimization",
    title: "Training at scale: NeMo vs Primus",
    goal: "See how distributed training frameworks shard a giant model across nodes, route MoE experts, and train in FP8/FP4.",
    viewBox: "-230 -290 790 680",
    compactViewBox: "-190 -290 690 780",
    legend: [["Active compute / shard", "#a84028"], ["Collective / activation transfer", "#356283"], ["FP32 master / healthy state", "#2e7556"]],
    toggles: [
      { id: "vendor", label: "Training stack", options: [["nvidia", "NVIDIA · NeMo + Megatron"], ["amd", "AMD · ROCm Primus"]] },
      { id: "prec", label: "Training precision", steps: [3], options: [["bf16", "BF16 mixed"], ["lowp", "FP8 / FP4"]] },
    ],
    steps: [
      {
        name: "Memory wall",
        tag: "Single GPU",
        title: "Training state is far larger than weights alone",
        copy: "Inference mainly stores weights and KV cache. Training also stores gradients, FP32 master weights, Adam momentum/variance, and activations—easily 16+ bytes per parameter—overflowing one GPU.",
        note: ["Illustrative budget", "For a 70B model in mixed-precision Adam, weights + grads + optimizer states alone exceed 1 TB before activations."],
      },
      {
        name: "3D split",
        tag: "TP + PP + DP",
        title: "Keep fast TP inside a node; run PP and DP across nodes",
        copy: (c) => `${trainVendor[c.vendor].name} places Tensor Parallelism across GPUs inside each node over ${trainVendor[c.vendor].intra}, passes stage activations between nodes (Pipeline Parallelism), and shards optimizer states across Data Parallel replicas (FSDP/ZeRO).`,
      },
      {
        name: "CP & MoE EP",
        tag: "5D scaling",
        title: "Context and Expert Parallelism unlock long-context MoE",
        copy: (c) => `Long sequences are split across Context Parallelism ranks, while Mixture-of-Experts layers keep different experts on different GPUs and exchange tokens via ${trainVendor[c.vendor].moe}.`,
      },
      {
        name: "FP8 & FP4",
        tag: "Low precision",
        title: "Low-precision GEMMs paired with FP32 master weights",
        copy: (c) => c.prec === "bf16"
          ? "In BF16 mixed precision, matrix multiplies run in 16-bit while master weights stay in FP32. It is reliable, but FP8 GEMMs on the same GPU have about twice the peak throughput."
          : `${trainVendor[c.vendor].lowp} runs forward and backward GEMMs in FP8 or block-scaled FP4 while keeping FP32 master weights and dynamic scaling factors so training still converges.`,
        note: ["Illustrative bars", "Real step-time gains depend on communication overlap, sequence length, and hardware generation."],
      },
      {
        name: "Ops & RL",
        tag: "Lifecycle & RL",
        title: "Full suites wrap parallelism with RL alignment and recovery",
        copy: (c) => c.vendor === "nvidia"
          ? "NeMo packages Megatron-Core and Transformer Engine into end-to-end recipes—from data curation and pre-training to NeMo-RL post-training (GRPO, DPO)."
          : "ROCm Primus splits the stack into Primus-LM (Megatron/TorchTitan/MaxText orchestration), Primus-Turbo (fused kernels), and Primus-SaFE (topology-aware scheduling and fault tolerance).",
      },
    ],
    status: (c) => `${trainVendor[c.vendor].name} · ${["1 GPU OOM", "TP + PP + DP active", "CP + MoE EP all-to-all", c.prec === "bf16" ? "BF16 mixed precision" : "FP8 / FP4 scaled GEMMs", "End-to-end suite & RL"][c.step]}`,
    draw(p, c) {
      const v = trainVendor[c.vendor];
      // Two nodes on ground z=0, aligned to FLOOR_TILE=40 (x=0..200 and x=280..480, y=0..160).
      const nodes = [{ key: "node0", x: 0, title: "Node 0 · Stage 0" }, { key: "node1", x: 280, title: "Node 1 · Stage 1" }];
      nodes.forEach((n, ni) => {
        const nodeTone = c.step === 0 && ni === 1 ? "ghost" : c.step === 4 ? "pass" : "base";
        p.sprite({ key: n.key, kind: "server", x: n.x, y: 0, z: 0, w: 200, d: 160, h: 20, tone: nodeTone, label: [n.title], labelAt: "face", fs: 11.5, sig: n.key + nodeTone });
        [0, 1].forEach((gi) => {
          const idx = ni * 2 + gi;
          const gx = n.x + 20 + gi * 92;
          const tone = c.step === 0 ? (idx === 0 ? "stop" : "ghost")
            : c.step === 1 ? "active"
            : c.step === 2 ? (idx % 2 === 0 ? "active" : "kv")
            : c.step === 3 ? (c.prec === "lowp" ? "pass" : "work")
            : "pass";
          const topLabel = c.step === 0 && idx === 0 ? "OOM"
            : c.step === 2 ? "Exp " + idx
            : c.step === 3 ? (c.prec === "lowp" ? "FP8/4" : "BF16")
            : "GPU " + idx;
          p.sprite({ key: "g" + idx, kind: "gpu-card", x: gx, y: 36, z: 20, w: 68, d: 84, h: 40, tone, state: tone === "stop" ? "hot" : tone === "ghost" ? "off" : tone === "active" ? "busy" : undefined, top: topLabel, fs: 11.5, sig: tone + topLabel });
        });
        // Intra-node TP wire.
        const tpWire = [[n.x + 88, 78, 36], [n.x + 112, 78, 36]];
        p.wire({ key: "tp" + ni, path: tpWire, state: c.step === 1 ? "flow" : c.step === 2 ? "kv" : "idle", width: "wide", sig: "tp" + c.step });
      });

      // Inter-node wire (PP / EP).
      const inter = [[200, 80, 14], [280, 80, 14]];
      p.wire({ key: "inter", path: inter, state: c.step === 1 || c.step === 2 ? "kv" : c.step === 4 ? "done" : "idle", width: "wide", sig: "in" + c.step });

      // Overhead orchestration shelf.
      const orchTone = c.step === 4 || c.step === 3 ? "active" : c.step === 0 ? "ghost" : "base";
      p.block({ key: "orch", x: 0, y: -40, z: 148, w: 480, d: 44, h: 36, tone: orchTone, label: [v.orch], fs: 12.2, sig: v.orch + orchTone });

      if (c.step === 0) {
        p.pill({ key: "oom-p", at: [54, 78, 60], dx: -40, dy: -66, anchor: "end", text: ["Weights + grads + Adam", "overflows 1 GPU"], tone: "stop", fs: 12.5 });
      }
      if (c.step === 1) {
        p.travel({ path: [[54, 78, 60], [146, 78, 60]], tone: "active", label: "TP", duration: 950, keep: false, r: 12 });
        p.travel({ path: [[146, 78, 60], [200, 80, 14], [280, 80, 14], [334, 78, 60]], tone: "kv", label: "PP", delay: 400, duration: 1100, keep: false, r: 12 });
        p.pill({ key: "tp-l", at: [100, 160, 20], dx: -40, dy: 44, anchor: "end", text: [v.intra, "inside node"], tone: "active", fs: 12, sig: v.intra });
        p.pill({ key: "pp-l", at: [240, 80, 14], dx: 10, dy: 82, text: [v.inter, "between nodes"], tone: "kv", fs: 12, sig: v.inter });
      }
      if (c.step === 2) {
        p.travel({ path: [[54, 78, 60], [200, 80, 14], [280, 80, 14], [426, 78, 60]], tone: "kv", label: "tok", duration: 1100, keep: false, r: 12 });
        p.travel({ path: [[334, 78, 60], [280, 80, 14], [200, 80, 14], [146, 78, 60]], tone: "active", label: "tok", delay: 250, duration: 1100, keep: false, r: 12 });
        p.pill({ key: "moe-l", at: [240, 80, 14], dx: 0, dy: 88, text: [v.moe, "sparse token routing"], tone: "kv", fs: 12, sig: v.moe });
      }
      if (c.step === 3) {
        // Precision comparison bars (illustrative).
        const bx = p.narrow ? -160 : 120, by = p.narrow ? 320 : -260;
        const low = c.prec === "lowp";
        p.caption({ key: "pr-cap", at: [bx, by - 10], text: low ? v.lowp + " (illustrative)" : "BF16 mixed baseline (illustrative)", tone: low ? "pass" : "strong", fs: 12, anchor: "start", sig: c.vendor + c.prec });
        p.rect({ key: "pr-gemm", x: bx, y: by + 4, w: low ? 195 : 290, h: 20, tone: low ? "active" : "ink", text: low ? "GEMM ~0.55×" : "BF16 GEMM 1.00×", fs: 11.5, sig: "g" + low });
        p.rect({ key: "pr-mast", x: bx, y: by + 32, w: 250, h: 20, tone: "kv", text: "FP32 master kept", fs: 11.5, sig: "m" + low });
      }
      if (c.step === 4) {
        p.wire({ key: "c0", path: [[100, -18, 148], [100, 78, 60]], state: "soft" });
        p.wire({ key: "c1", path: [[380, -18, 148], [380, 78, 60]], state: "soft" });
        p.pill({ key: "rl-l", at: [240, -18, 184], dx: 0, dy: -46, text: [v.rl, "pre-train → SFT → RL + fault recovery"], tone: "pass", fs: 12, sig: v.rl });
      }
    },
    readouts(c) {
      const v = trainVendor[c.vendor];
      return [
        ["Training stack", v.name],
        ["Active strategy", ["Single-GPU OOM", "3D Parallelism (TP + PP + DP/FSDP)", "5D Scaling (+ CP + MoE EP)", c.prec === "lowp" ? "FP8 / FP4 scaled GEMMs" : "BF16 mixed precision", "End-to-end suite & RL"][c.step], c.step === 0 ? "stop" : c.step >= 3 ? "pass" : "log"],
        ["Intra-node link", v.intra],
        ["Inter-node fabric", v.inter],
        ["Collective backend", c.step === 0 ? "Not used yet · one GPU" : v.comm + (c.step === 2 ? " + " + v.moe : "")],
        ["Master weights", c.step === 0 ? "Do not fit on one GPU" : c.step === 3 ? "FP32 kept for stable updates" : "Sharded across DP ranks (FSDP / ZeRO)"],
      ];
    },
    quiz: [
      {
        q: "Why does Tensor Parallelism (TP) stay inside a single node while Pipeline Parallelism (PP) crosses nodes?",
        options: ["TP requires frequent high-bandwidth all-reduces every layer, so it relies on NVLink or Infinity Fabric.", "PP cannot run inside a node.", "TP only works with FP32 weights."],
        answer: 0,
        why: "TP synchronizes activations inside every Transformer layer, which needs ultra-fast intra-node interconnects.",
      },
      {
        q: "In FP8 or FP4 training, why do Transformer Engine and Primus-Turbo keep FP32 master weights?",
        options: ["GPUs cannot store 8-bit weights.", "Small gradient updates would underflow or round away without higher-precision master weights and scaling factors.", "FP32 is faster than FP8."],
        answer: 1,
        why: "Low-precision formats speed up GEMMs, while FP32 master weights preserve tiny optimizer updates for convergence.",
      },
    ],
    sources: [SRC.nemo, SRC.megatron, SRC.te, SRC.nccl, SRC.nvshmem, SRC.primus, SRC.rccl, SRC.rocshmem, SRC.aiter],
  };

  /* --------------------------------------------------- 13 · Inference serving */
  const inferVendor = {
    nvidia: {
      name: "NVIDIA · TensorRT-LLM + Dynamo",
      prep: "Model Optimizer (PTQ / QAT)",
      engine: "TensorRT-LLM (PyTorch + CUDA)",
      router: "NVIDIA Dynamo",
      xfer: "NIXL · NVLink / RDMA",
      cache: "Paged KV + Multi-tier offload",
      spec: "EAGLE-3 / Multi-Token Prediction",
    },
    amd: {
      name: "AMD · Quark + AITER + vLLM / SGLang",
      prep: "AMD Quark (PTQ, MXFP4)",
      engine: "vLLM / SGLang + AITER + CK",
      router: "SGLang / vLLM KV Router",
      xfer: "NIXL / Mooncake · RoCEv2",
      cache: "Radix / Paged KV + HiCache",
      spec: "Speculative decoding / MTP",
    },
  };
  const qSpec = {
    nvfp4: {
      name: "NVFP4 (NVIDIA)",
      block: "16 elements / block",
      scale: "FP8 (E4M3) + FP32 tensor scale",
      bits: "~4.5 bits/element",
      hw: "Native on NVIDIA Blackwell",
    },
    mxfp4: {
      name: "MXFP4 (OCP standard)",
      block: "32 elements / block",
      scale: "E8M0 (powers of two only)",
      bits: "4.25 bits/element",
      hw: "Native on AMD MI355X",
    },
  };

  L["inference-optimization"] = {
    id: "inference-optimization",
    title: "Inference serving: TRT-LLM & Dynamo vs ROCm",
    goal: "Follow how quantization, fused serving engines, paged KV cache, and disaggregated Prefill–Decode cut serving latency.",
    viewBox: "-290 -230 760 700",
    compactViewBox: "-240 -240 640 760",
    legend: [["Prefill / active compute", "#a84028"], ["KV transfer / decode", "#356283"], ["Quantized / routed", "#2e7556"]],
    toggles: [
      { id: "vendor", label: "Serving stack", options: [["nvidia", "NVIDIA · TRT-LLM + Dynamo"], ["amd", "AMD · Quark + vLLM / SGLang"]] },
      { id: "qfmt", label: "4-bit format", steps: [0], options: [["nvfp4", "NVFP4 (16·E4M3)"], ["mxfp4", "MXFP4 (32·E8M0)"]] },
    ],
    steps: [
      {
        name: "Quantize",
        tag: "Offline / load",
        title: "Shrink weights with block-scaled 4-bit formats",
        copy: (c) => c.qfmt === "nvfp4"
          ? `${inferVendor[c.vendor].prep} compresses weights before serving. NVFP4 groups 16 values with an FP8 (E4M3) scale plus a global FP32 scale (~4.5 bits/elem), limiting outlier distortion.`
          : `${inferVendor[c.vendor].prep} exports OCP MXFP4: 32 values share one power-of-two E8M0 scale (4.25 bits/elem), which AMD lists as a native format on MI355X.`,
        note: ["Sources", "Block sizes and bits per element come from NVIDIA's NVFP4 blog and the OCP MX v1.0 specification, linked below."],
      },
      {
        name: "Fused engine",
        tag: "Runtime kernels",
        title: "Compiled graphs and fused kernels remove launch overhead",
        copy: (c) => `${inferVendor[c.vendor].engine} fuses RMSNorm, RoPE, FlashAttention/MLA, and MoE GEMMs, then captures decode loops in ${c.vendor === "amd" ? "HIP graphs" : "CUDA graphs"} so the CPU does not bottleneck fast tokens.`,
      },
      {
        name: "Batch & KV",
        tag: "Memory efficiency",
        title: "Continuous batching and paged/radix KV reuse eliminate waste",
        copy: (c) => `In-flight batching adds new requests at every decode step while ${inferVendor[c.vendor].cache} stores KV blocks without contiguous fragmentation and reuses shared prompt prefixes across agent turns.`,
      },
      {
        name: "Split PD",
        tag: "Cluster split",
        title: "Split compute-heavy Prefill from bandwidth-heavy Decode",
        copy: (c) => `A long prompt running Prefill no longer stalls active users in Decode. Prefill GPUs compute the prompt KV cache and stream KV blocks to Decode GPUs over ${inferVendor[c.vendor].xfer}.`,
      },
      {
        name: "Route & draft",
        tag: "Datacenter scale",
        title: "KV-aware routing and speculative decoding push throughput further",
        copy: (c) => `${inferVendor[c.vendor].router} steers follow-up turns to the worker that already holds their warm KV prefix, while ${inferVendor[c.vendor].spec} drafts multiple tokens and verifies them in one GPU pass.`,
      },
    ],
    status: (c) => `${inferVendor[c.vendor].name} · ${[qSpec[c.qfmt].name, "Fused engine & graphs", "Continuous batching + KV reuse", "Disaggregated Prefill → Decode", "KV-aware routing + speculative"][c.step]}`,
    draw(p, c) {
      const v = inferVendor[c.vendor];
      const q = qSpec[c.qfmt];

      // Three ground stations aligned strictly to FLOOR_TILE = 40, with a clear aisle between them:
      // router: (0..120, 0..120), prefill: (240..400, -40..80), decode: (240..400, 240..360).
      const rTone = c.step === 4 ? "pass" : c.step === 2 ? "active" : "base";
      const pTone = c.step === 1 || c.step === 3 ? "active" : c.step === 4 ? "pass" : "base";
      const dTone = c.step === 2 || c.step === 3 ? "kv" : c.step === 4 ? "pass" : "base";

      p.sprite({ key: "router", kind: "server", x: 0, y: 0, z: 0, w: 120, d: 120, h: 36, tone: rTone, state: c.step === 2 || c.step === 4 ? "busy" : "idle", label: [v.router], fs: 12, sig: v.router + rTone });
      p.sprite({ key: "prefill", kind: "gpu-board", x: 240, y: -40, z: 0, w: 160, d: 120, h: 42, tone: pTone, label: ["Prefill pool", "compute-bound"], fs: 12, sig: "pf" + pTone + c.vendor });
      p.sprite({ key: "decode", kind: "gpu-board", x: 240, y: 240, z: 0, w: 160, d: 120, h: 42, tone: dTone, label: ["Decode pool", "often bandwidth-bound"], fs: 12, sig: "dc" + dTone + c.vendor });

      // Overhead offline quantization / engine prep shelf.
      const prepTone = c.step === 0 ? "pass" : c.step === 1 ? "active" : "ghost";
      p.block({ key: "prep", x: 0, y: -40, z: 140, w: 360, d: 44, h: 34, tone: prepTone, label: [c.step === 1 ? v.engine : v.prep], fs: 12, sig: v.prep + v.engine + c.step + c.qfmt });

      // Wires between stations.
      p.wire({ key: "w-rp", path: [[120, 40, 18], [240, 40, 20]], state: c.step === 3 || c.step === 4 ? "flow" : "idle", width: "wide", sig: "rp" + c.step });
      p.wire({ key: "w-pd", path: [[320, 80, 20], [320, 240, 20]], state: c.step === 3 ? "kv" : c.step === 4 ? "done" : "idle", width: "wide", sig: "pd" + c.step });
      p.wire({ key: "w-rd", path: [[60, 120, 18], [60, 300, 18], [240, 300, 20]], state: c.step === 4 ? "kv" : c.step === 2 ? "flow" : "idle", sig: "rd" + c.step });

      if (c.step === 0) {
        p.wire({ key: "w-load", path: [[320, -18, 140], [320, 20, 42]], state: "soft" });
        p.pill({ key: "q-pill", at: [180, -18, 174], dx: 0, dy: -46, text: [q.name + " · " + q.block, q.scale], tone: "pass", fs: 12, sig: c.qfmt });
      }
      if (c.step === 1) {
        p.travel({ path: [[180, -18, 140], [320, 20, 42]], tone: "active", label: "bin", duration: 950, keep: false, r: 12 });
        p.pill({ key: "eng-p", at: p.narrow ? [400, 20, 42] : [60, -18, 174], dx: p.narrow ? 80 : -20, dy: p.narrow ? -85 : -50, anchor: p.narrow ? "start" : "middle", text: [v.engine, "fused ops + GPU graphs"], tone: "active", fs: 12, sig: v.engine });
      }
      if (c.step === 2) {
        // Paged KV blocks held by the decode pool, floating just above its GPUs.
        for (let i = 0; i < 4; i += 1) {
          p.block({ key: "kvb" + i, x: 248 + i * 38, y: 284, z: 58, w: 34, d: 34, h: 18, tone: i < 2 ? "pass" : "kv", sig: "k" + i + c.vendor });
        }
        p.pill({ key: "kv-p", at: [240, 360, 0], dx: -8, dy: 104, anchor: "end", text: [v.cache, "shared prefix reused"], tone: "kv", fs: 12, sig: v.cache });
      }
      if (c.step === 3) {
        p.travel({ path: [[60, 60, 36], [120, 40, 18], [240, 40, 20], [320, 20, 42]], tone: "active", label: "in", duration: 900, keep: false, r: 11 });
        p.travel({ path: [[320, 20, 42], [320, 80, 20], [320, 240, 20], [320, 300, 42]], tone: "kv", label: "KV", delay: 650, duration: 900, keep: false, r: 12 });
        p.pill({ key: "xfer-p", at: [400, 160, 20], dx: 24, dy: 0, anchor: "start", text: [v.xfer, "zero stall on decode"], tone: "kv", fs: 12, sig: v.xfer });
      }
      if (c.step === 4) {
        p.travel({ path: [[60, 120, 18], [60, 300, 18], [240, 300, 20], [320, 300, 42]], tone: "pass", label: "hit", duration: 1000, keep: false, r: 12 });
        p.pill({ key: "rt-p", at: [60, 220, 18], dx: -24, dy: 40, anchor: "end", text: ["KV-aware route", "skips repeat prefill"], tone: "pass", fs: 12 });
        p.pill({ key: "sp-p", at: p.narrow ? [400, 300, 42] : [320, 360, 0], dx: p.narrow ? 24 : 130, dy: p.narrow ? 40 : 60, anchor: "start", text: [v.spec, "verify batch in 1 pass"], tone: "active", fs: 12, sig: v.spec });
      }
    },
    readouts(c) {
      const v = inferVendor[c.vendor];
      const q = qSpec[c.qfmt];
      return [
        ["Serving stack", v.name],
        ["Stage in focus", ["Weight quantization", "Fused engine & GPU graphs", "Batching & KV cache", "Disaggregated Prefill–Decode", "KV-aware routing & speculative"][c.step], c.step === 0 || c.step === 4 ? "pass" : "log"],
        ["Quantization format", c.step === 0 ? `${q.name} · ${q.block} · ${q.bits}` : "FP8 or block-scaled FP4 (NVFP4 / MXFP4)"],
        ["Scale & hardware", c.step === 0 ? `${q.scale} · ${q.hw}` : v.engine],
        ["KV transfer / cache", c.step === 3 ? v.xfer : v.cache],
        ["Latency win", [
          "Cuts weight footprint & HBM traffic about 3.5× vs FP16",
          "Eliminates tiny kernel launch gaps and extra HBM writes",
          "Prevents fragmentation and avoids recomputing shared prefixes",
          "Keeps long prefills from spiking active users' decode latency",
          "Reuses warm KV across turns and emits multiple tokens per pass",
        ][c.step]],
      ];
    },
    quiz: [
      {
        q: "How do NVFP4 and MXFP4 differ in block scaling?",
        options: ["NVFP4 uses 16-element blocks with FP8 (E4M3) + FP32 tensor scale; MXFP4 uses 32-element blocks with power-of-two E8M0 scale.", "NVFP4 is 8-bit while MXFP4 is 4-bit.", "Both use identical 32-element E8M0 blocks."],
        answer: 0,
        why: "Tighter 16-element blocks and fractional E4M3 scales reduce outlier error in NVFP4 (~4.5 b/elem), while OCP MXFP4 (32-elem E8M0, 4.25 b/elem) is the open standard that AMD lists natively on MI355X.",
      },
      {
        q: "Why do large serving fleets separate Prefill and Decode onto different GPU pools?",
        options: ["Prefill uses only CPUs.", "Compute-heavy long prefills would otherwise pause the short, usually bandwidth-bound decode steps and spike time-between-tokens.", "Decode does not use the KV cache."],
        answer: 1,
        why: "Disaggregated PD serving isolates interactive decode latency from heavy prompt prefills by transferring computed KV blocks over high-speed links (NIXL / Mooncake / RDMA).",
      },
    ],
    sources: [SRC.modelopt, SRC.trtllm, SRC.dynamo, SRC.nixl, SRC.quark, SRC.aiter, SRC.vllm, SRC.sglang, SRC.mooncake, SRC.nvfp4, SRC.mx, SRC.blackwell, SRC.mi355x],
  };
})();
