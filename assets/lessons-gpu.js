/* GPU track: software stack, memory and precision, prefill and decode, GPU links.
   All quantities are fixed teaching examples unless a source is linked. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    cudaAsync: ["CUDA Programming Guide · Asynchronous execution", "https://docs.nvidia.com/cuda/cuda-programming-guide/02-basics/asynchronous-execution.html"],
    hipAsync: ["HIP documentation · Asynchronous concurrent execution", "https://rocm.docs.amd.com/projects/HIP/en/latest/how-to/hip_runtime_api/asynchronous.html"],
    cudaCompat: ["CUDA Compatibility · user-mode driver and runtime", "https://docs.nvidia.com/deploy/cuda-compatibility/why-cuda-compatibility.html"],
    amdgpu: ["Linux kernel documentation · drm/amdgpu", "https://docs.kernel.org/gpu/amdgpu/index.html"],
    nvKernel: ["NVIDIA open GPU kernel modules", "https://github.com/NVIDIA/open-gpu-kernel-modules"],
    nvdriver: ["nvdriver README (third-party project)", "https://github.com/QuixiAI/nvdriver#readme"],
    rocm: ["What is ROCm?", "https://rocm.docs.amd.com/en/latest/about/what-is-rocm.html"],
    perf: ["NVIDIA · GPU Performance Background", "https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/index.html"],
    trtQuant: ["TensorRT · Quantization schemes", "https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/quantized-types-schemes.html"],
    mig: ["NVIDIA MIG User Guide", "https://docs.nvidia.com/datacenter/tesla/mig-user-guide/"],
    llm: ["NVIDIA · Mastering LLM Techniques: Inference Optimization", "https://developer.nvidia.com/blog/mastering-llm-techniques-inference-optimization/"],
    nvlink: ["NVIDIA NVLink", "https://www.nvidia.com/en-us/data-center/nvlink/"],
    nccl: ["NCCL · Collective operations", "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/usage/collectives.html"],
    rccl: ["RCCL documentation", "https://rocm.docs.amd.com/projects/rccl/en/latest/"],
  };

  /* ---------------------------------------------------------------- 05 · Stack */
  const vendors = {
    nvidia: { name: "NVIDIA", fw: "PyTorch · torch.matmul", libs: "cuBLAS · CUDA runtime · libcuda", drv: "nvidia.ko kernel module", dev: "NVIDIA GPU", units: "SMs", lib: "cuBLAS", runtime: "CUDA runtime" },
    amd: { name: "AMD", fw: "PyTorch · torch.matmul", libs: "hipBLAS · HIP runtime · ROCr", drv: "amdgpu in the Linux kernel", dev: "AMD Instinct GPU", units: "CUs", lib: "hipBLAS", runtime: "HIP runtime" },
  };
  const tokenAt = [
    [157, 12, 426], [157, 12, 311], [29, 81, 54], [205, 105, 86], [70, 149, 54], [70, 149, 54],
  ];
  const jobState = ["Not launched yet", "Queued · in a stream", "Queued · submitted to the device", "Running", "Completed", "Completed"];
  const hostState = ["Calling torch.matmul", "Launch returned · next line", "Running other Python code", "Running other Python code", "Waits on the event, then reads", "Unchanged"];
  const focus = [["fw"], ["libs"], ["drv", "libs"], ["dev"], ["dev", "fw"], ["drv"]];

  L.stack = {
    id: "stack",
    title: "CUDA, ROCm, and drivers",
    goal: "Follow one GPU job down the software stack and see when it is queued, running, and completed.",
    viewBox: "-420 -500 900 790",
    compactViewBox: "-200 -480 510 770",
    toggles: [{ id: "vendor", label: "Platform", options: [["nvidia", "NVIDIA"], ["amd", "AMD"]] }],
    steps: [
      { name: "Call", tag: "Framework", title: "The framework receives the call",
        copy: "Your Python code calls torch.matmul(a, b). Both tensors already sit in GPU memory. The framework checks shapes and data types, then asks a GPU library for a matrix-multiply routine." },
      { name: "Queue", tag: "User space", title: "A library picks a GPU kernel and the runtime queues it",
        copy: (c) => `A GPU kernel is a function that runs on the GPU. ${vendors[c.vendor].lib} picks one for this matrix shape. The ${vendors[c.vendor].runtime} puts the launch on a stream, and the call returns to Python right away. The work is queued, not done.`,
        note: ["Term check", "A GPU kernel is the function the GPU runs. It is not the Linux kernel and not the kernel-mode driver."] },
      { name: "Submit", tag: "Driver", title: "The work is submitted to the device",
        copy: (c) => `User-space driver code writes the launch into a command queue that the GPU reads. The kernel-mode driver (${vendors[c.vendor].drv}) set up that queue, maps memory, and manages device resources. It does not run the matrix multiply.`,
        note: ["Submitted ≠ completed", "The launch call returned before the GPU started. Submission only means the device can now see the work."] },
      { name: "Run", tag: "Device", title: "The GPU runs the kernel",
        copy: (c) => `The device takes the work from its queue. Many threads on the ${vendors[c.vendor].units} read a and b from HBM and compute the product. Meanwhile, the host thread keeps running other code.` },
      { name: "Complete", tag: "Device → host", title: "Completion is signalled",
        copy: "When the kernel finishes, the GPU signals completion. Code that needs the result first waits on an event or synchronizes, for example before copying the result to the CPU." },
      { name: "Swap driver", tag: "Kernel mode", title: "Only the kernel-mode layer changes",
        copy: (c) => c.vendor === "nvidia"
          ? "nvdriver is a third-party project that aims to replace NVIDIA's main kernel module while keeping compatible NVIDIA user-space libraries. Your framework, the libraries, and the GPU stay the same. Check its README for which GPUs it has been tested on."
          : "On AMD, amdgpu is the driver inside the Linux kernel itself. The HIP runtime and libraries in user space talk to it. Your framework code does not change when the kernel-mode layer is updated, as long as the versions are compatible." },
    ],
    status: (c) => "GPU kernel · " + jobState[c.step],
    draw(p, c) {
      const v = vendors[c.vendor];
      const lit = focus[c.step];
      const swapped = c.step === 5;
      // Device: the base board. Software layers float above it as shelves along the back edge.
      p.block({ key: "dev", x: 0, y: 0, z: 0, w: 340, d: 200, h: 46, tone: lit.includes("dev") ? "active" : "base", label: ["Device · " + v.dev], fs: 14 });
      const shelves = [
        { id: "drv", z: 150, label: ["Kernel-mode driver", c.step === 5 && c.vendor === "nvidia" ? "nvdriver (third-party module)" : v.drv] },
        { id: "libs", z: 265, label: ["User-space libraries + runtime", v.libs] },
        { id: "fw", z: 380, label: ["Framework", v.fw] },
      ];
      for (const s of shelves) p.block({ key: s.id, x: 0, y: 0, z: s.z, w: 340, d: 50, h: 46, tone: lit.includes(s.id) ? "active" : "base", label: s.label, fs: 12.5 });
      // Device contents: command queue, compute units, HBM, completed tray.
      for (let i = 0; i < 3; i += 1) p.block({ key: "slot" + i, x: 24 + i * 42, y: 76, z: 46, w: 36, d: 36, h: 8, tone: c.step === 2 && i === 0 ? "kv" : "base" });
      p.caption({ key: "q-cap", at: [24, 120, 46], text: "command queue", fs: 12, anchor: "end" });
      p.block({ key: "tray", x: 24, y: 140, z: 46, w: 120, d: 44, h: 8, tone: c.step >= 4 ? "pass" : "base" });
      p.caption({ key: "t-cap", at: [24, 190, 46], text: "completed", fs: 12, anchor: "end" });
      p.block({ key: "units", x: 176, y: 76, z: 46, w: 84, d: 84, h: 40, tone: c.step === 3 ? "ink" : "base", top: v.units, fs: 14 });
      p.block({ key: "hbm0", x: 280, y: 76, z: 46, w: 36, d: 40, h: 30, tone: c.step === 3 ? "kv" : "base", top: "HBM", fs: 11 });
      p.block({ key: "hbm1", x: 280, y: 136, z: 46, w: 36, d: 40, h: 30, tone: c.step === 3 ? "kv" : "base", top: "HBM", fs: 11 });
      if (c.step === 3) {
        p.wire({ key: "hbm-w0", path: [[280, 96, 64], [260, 104, 64]], state: "kv", width: "wide" });
        p.wire({ key: "hbm-w1", path: [[280, 156, 64], [260, 140, 64]], state: "kv", width: "wide" });
      }
      // Host thread lane, beside the framework shelf.
      p.pill({ key: "host", at: [340, 25, 410], dx: 70, dy: -70, anchor: "start", text: ["Host thread", hostState[c.step]], tone: c.step === 4 ? "active" : "dark", fs: 13 });
      if (c.step === 4) {
        p.wire({ key: "event", path: [[330, 200, 90], [330, 200, 380]], state: "soft" });
        p.pill({ key: "event-pill", at: [330, 200, 220], dx: 36, dy: 0, anchor: "start", text: ["completion", "event"], tone: "pass", fs: 12 });
      }
      if (c.step === 2) p.pill({ key: "drv-note", at: [340, 25, 172], dx: 40, dy: 0, anchor: "start", text: ["sets up queues", "maps memory", "does not run the kernel"], tone: "light", fs: 12 });
      if (swapped) p.pill({ key: "swap", at: [340, 25, 172], dx: 40, dy: 0, anchor: "start", text: c.vendor === "nvidia" ? ["only this layer", "is replaced"] : ["upstream Linux", "kernel driver"], tone: "active", fs: 12 });
      // The job token travels down a channel in front of the shelves.
      const [x, y, z] = tokenAt[c.step];
      const [px, py, pz] = tokenAt[Math.max(0, c.step - 1)];
      const tone = c.step >= 4 ? "pass" : c.step === 3 ? "active" : c.step === 0 ? "active" : "kv";
      p.block({ key: "token", x, y, z, w: 26, d: 26, h: 26, tone, sig: "t" + c.step, dim: swapped });
      if (c.step > 0 && c.step <= 4) p.travel({ path: [[px + 13, py + 13, pz + 13], [px + 13, 230, pz + 13], [x + 13, 230, z + 13], [x + 13, y + 13, z + 13]], tone: c.step >= 4 ? "pass" : "kv", duration: 1300, keep: false });
      const label = c.step === 0 ? ["matmul(a, b)", "not launched yet"] : ["GPU kernel", jobState[c.step]];
      p.pill({ key: "job", at: [x + 13, y + 13, z + 26], dx: -150, dy: -20, anchor: "end", text: label, tone: c.step === 0 ? "dark" : tone, fs: 13 });
    },
    readouts(c) {
      const v = vendors[c.vendor];
      const done = c.step >= 4;
      return [
        ["Platform", v.name],
        ["Layer in focus", ["Framework", "User-space libraries + runtime", "Kernel-mode driver (with user-space submit)", "Device", "Device → host", "Kernel-mode driver"][c.step]],
        ["GPU kernel", jobState[c.step], done ? "pass" : c.step === 0 ? null : "log"],
        ["Host thread", hostState[c.step]],
        ["Safe to read result?", done ? "Yes, after waiting on the event" : "No · not completed yet", done ? "pass" : "stop"],
        ["Kernel-mode driver", c.step === 5 && c.vendor === "nvidia" ? "nvdriver · same role, other source" : v.drv],
      ];
    },
    quiz: [
      { q: "torch.matmul returned on the host. What do you know?",
        options: ["The matrix multiply has finished.", "The work may still be queued or running. Wait on an event or synchronize before reading the result.", "The Linux kernel driver computed the result."],
        answer: 1, why: "Kernel launches are asynchronous with respect to the host. Returning only means the work was queued." },
      { q: "Which layer changes when you install nvdriver?",
        options: ["The framework", "The user-space CUDA libraries", "The kernel-mode driver", "The GPU"],
        answer: 2, why: "nvdriver aims to replace NVIDIA's main kernel module. Framework, user-space libraries and device stay the same." },
    ],
    sources: [SRC.cudaAsync, SRC.hipAsync, SRC.cudaCompat, SRC.nvKernel, SRC.amdgpu, SRC.nvdriver],
  };

  /* ------------------------------------------------- 07 · Memory, bandwidth, precision */
  const WORK = { weights: 8, kv: 3, work: 1 }; // GB, fixed teaching example
  const TRANSFER = 4; // GB
  const weights = [0.82, -0.41, 0.07, -0.96];
  const inputs = [1.0, 0.5, -1.0, 2.0];
  // Round to IEEE binary16 (round to nearest, ties to even), as an FP16 register would.
  const half = (x) => {
    if (!x) return 0;
    const sign = Math.sign(x), a = Math.abs(x);
    let e = Math.floor(Math.log2(a));
    if (2 ** e > a) e -= 1;
    if (2 ** (e + 1) <= a) e += 1;
    const ulp = 2 ** (Math.max(e, -14) - 10);
    const m = a / ulp;
    let r = Math.floor(m);
    const frac = m - r;
    if (frac > 0.5 || (frac === 0.5 && r % 2)) r += 1;
    return sign * r * ulp;
  };
  const fp16w = weights.map(half);                       // FP16 weights as stored
  const scale = half(0.96 / 7);                          // symmetric INT4, one FP16 scale for this group of four
  const q = weights.map((w) => Math.max(-8, Math.min(7, Math.round(w / scale))));
  const deq = q.map((n) => half(n * scale));             // unpacked operand, computed in FP16
  // Products and running sum kept in an FP32 accumulator.
  const dot = (ws) => ws.reduce((sum, w, i) => Math.fround(sum + Math.fround(w * inputs[i])), 0);
  const f3 = (n) => (n < 0 ? "−" : "") + Math.abs(n).toFixed(3);
  const f4 = (n) => (n < 0 ? "−" : "") + Math.abs(n).toFixed(4);
  const fp16Text = "0.07 → " + fp16w[2].toFixed(7) + " · error " + Math.abs(fp16w[2] - 0.07).toFixed(7);
  const int4Text = "0.07 → " + q[2] + " × " + f4(scale) + " = " + f4(deq[2]) + " · error " + f4(Math.abs(deq[2] - 0.07));

  L["memory-precision"] = {
    id: "memory-precision",
    title: "Memory, bandwidth, and precision",
    goal: "Check whether work fits, what bandwidth changes, and what storing weights in fewer bits really saves.",
    viewBox: (c) => (c.step <= 1 ? "-440 -260 900 540" : c.step <= 3 ? "-520 -230 960 500" : "-360 -200 720 480"),
    compactViewBox: (c) => (c.step <= 1 ? "-240 -260 480 740" : c.step <= 3 ? "-300 -200 560 560" : "-300 -180 600 460"),
    legend: [["Weights", "#a84028"], ["KV cache", "#356283"], ["Workspace", "#a87a25"]],
    toggles: [
      { id: "mem", label: "GPU memory", steps: [0, 1], options: [["8", "8 GB"], ["16", "16 GB"]] },
      { id: "bw", label: "Memory bandwidth", steps: [0, 1], options: [["100", "100 GB/s"], ["200", "200 GB/s"]] },
      { id: "fmt", label: "Weight storage", steps: [2, 3], options: [["fp16", "FP16"], ["int4", "Packed INT4"]] },
      { id: "part", label: "Layout", steps: [4], options: [["whole", "Whole GPU"], ["split", "Three instances"]] },
    ],
    steps: [
      { name: "Does it fit?", tag: "Capacity", title: "Does the working set fit?",
        copy: "This example job needs 12 GB at once: 8 GB of weights, 3 GB of KV cache and 1 GB of workspace. Switch the GPU memory. Only the answer to “Does it fit?” changes.",
        note: ["Fixed example", "The 12 GB working set and the 4 GB transfer are teaching numbers, not measurements of a real model."] },
      { name: "Move 4 GB", tag: "Bandwidth", title: "Bandwidth sets the ideal transfer time",
        copy: "Moving 4 GB at 100 GB/s takes at least 40 ms. At 200 GB/s it takes 20 ms. Switch the bandwidth: only the ideal transfer time changes. More bandwidth never makes a job fit in less memory.",
        note: ["Ideal, not measured", "Size ÷ bandwidth is a lower bound for one transfer. Real inference time also depends on compute, overlap and software."] },
      { name: "Fewer bits", tag: "Weight storage", title: "Store four weights in fewer bits",
        copy: (c) => c.fmt === "fp16"
          ? `Four FP16 weights take 2 bytes each: 8 bytes. FP16 already rounds a little: 0.07 is stored as ${fp16w[2].toFixed(7)}.`
          : `Packed INT4 puts two weights in each byte, so the four weights take 2 bytes. One FP16 scale (2 bytes, ${f4(scale)}) maps the integers back to real values. Rounding is coarser: 0.07 becomes ${q[2]} × ${f4(scale)} = ${f4(deq[2])}.`,
        note: ["Weights only", "This shrinks weight storage. The KV cache, activations and workspace keep their size, and real formats add scales, so the whole model does not drop by exactly 4×."] },
      { name: "Compute", tag: "Compute / accumulation", title: "Storage format and compute format differ",
        copy: (c) => c.fmt === "fp16"
          ? `The kernel multiplies the FP16 weights by the inputs [1, 0.5, −1, 2] and adds the products in an FP32 accumulator: ${f3(dot(fp16w))}.`
          : `The kernel unpacks each INT4 value and multiplies it by the FP16 scale in FP16, then adds the products in an FP32 accumulator. The rounded weights give ${f3(dot(deq))} instead of ${f3(dot(fp16w))}.`,
        note: ["Measure it", "Accuracy and speed depend on the model, the kernels and hardware support. Check quality on your own workload."] },
      { name: "Share one GPU", tag: "Partitioning", title: "Split one GPU into isolated instances",
        copy: (c) => c.part === "whole"
          ? "One job owns the whole GPU: all compute and all memory."
          : "With MIG on supported NVIDIA GPUs, the GPU is split into isolated instances, each with dedicated compute and memory. AMD Instinct GPUs offer their own compute and memory partition modes." },
    ],
    status: (c) => {
      if (c.step <= 1) return Number(c.mem) >= 12 ? "Does it fit? Yes" : "Does it fit? No";
      if (c.step <= 3) return c.fmt === "fp16" ? "Weights · 8 bytes" : "Weights · 2 bytes + 2-byte scale";
      return c.part === "whole" ? "1 job · whole GPU" : "3 jobs · 3 isolated instances";
    },
    draw(p, c) {
      if (c.step <= 1) return drawCapacity(p, c);
      if (c.step <= 3) return drawPrecision(p, c);
      return drawPartition(p, c);
    },
    readouts(c) {
      const mem = Number(c.mem), bw = Number(c.bw);
      if (c.step <= 1) {
        const fits = mem >= 12;
        return [
          ["Working set (fixed)", "12 GB = 8 weights + 3 KV + 1 workspace"],
          ["GPU memory", mem + " GB"],
          ["Does it fit?", fits ? "Yes · " + (mem - 12) + " GB free" : "No · " + (12 - mem) + " GB short", fits ? "pass" : "stop"],
          ["Transfer (fixed)", TRANSFER + " GB"],
          ["Bandwidth", bw + " GB/s"],
          ["Ideal transfer time", (TRANSFER / bw * 1000) + " ms · size ÷ bandwidth, not measured"],
        ];
      }
      if (c.step <= 3) {
        const int4 = c.fmt === "int4";
        return [
          ["Weight storage", int4 ? "2 bytes (4 × 4-bit, packed)" : "8 bytes (4 × FP16)"],
          ["Scale overhead", int4 ? "+2 bytes · one FP16 scale for this group of 4" : "None"],
          ["Group size in practice", int4 ? "One scale per block, e.g. 64 or 128 weights (TensorRT INT4)" : "—"],
          ["Rounding · 0.07", (int4 ? int4Text : fp16Text).replace("0.07 ", ""), int4 ? "stop" : null],
          ["Compute / accumulation", int4 ? "Unpack → FP16 multiply → FP32 sum" : "FP16 multiply → FP32 sum"],
          ["Dot product result", int4 ? f3(dot(deq)) + " (FP16 weights: " + f3(dot(fp16w)) + ")" : f3(dot(fp16w))],
        ];
      }
      const split = c.part === "split";
      return [
        ["Layout", split ? "3 isolated instances" : "Whole GPU"],
        ["Jobs running", split ? "3 (A, B, C)" : "1 (A)"],
        ["Memory", split ? "Each instance has its own slice" : "All memory for job A"],
        ["Isolation", split ? "A busy job cannot use B's memory" : "—"],
      ];
    },
    quiz: [
      { q: "A 12 GB working set does not fit in 8 GB. You choose a GPU with twice the bandwidth and the same 8 GB. Does it fit now?",
        options: ["Yes, faster memory makes room.", "No. Bandwidth changes transfer time, not capacity.", "Only if the transfer is under 20 ms."],
        answer: 1, why: "Capacity decides what fits. Bandwidth only changes how fast bytes move." },
      { q: "Four FP16 weights become packed INT4 with one FP16 scale. What is accurate?",
        options: ["The weights use 2 bytes plus a 2-byte scale, values are rounded, and accuracy must be measured.", "The whole model now needs exactly 4× less GPU memory.", "Inference is guaranteed to run 4× faster."],
        answer: 0, why: "Only weight storage shrinks, scales add overhead, and rounding can change results." },
    ],
    sources: [SRC.perf, SRC.trtQuant, SRC.llm, SRC.mig],
  };

  function drawCapacity(p, c) {
    const mem = Number(c.mem), bw = Number(c.bw);
    const k = 11;
    const focusFit = c.step === 0;
    // Desktop: memory on the left, transfer on the right. Phone: transfer below.
    const box = p.snapStation(S.place(p.narrow ? -80 : -230, p.narrow ? -20 : 70, 120, 120, 0));
    let z = 0;
    const segs = [["weights", WORK.weights, "Weights · 8 GB"], ["kv", WORK.kv, "KV cache · 3 GB"], ["work", WORK.work, "Workspace · 1 GB"]];
    segs.forEach(([tone, gb, text], i) => {
      p.block({ key: "seg-" + tone, x: box.x + 14, y: box.y + 14, z, w: 92, d: 92, h: gb * k, tone, dim: !focusFit });
      p.pill({ key: "seg-l-" + tone, at: [box.x + 106, box.y + 60, z + gb * k / 2], dx: 60, dy: (1 - i) * 22, anchor: "start", text, tone: "light", fs: 13 });
      z += gb * k;
    });
    const fits = mem >= 12;
    p.block({ key: "vram", x: box.x, y: box.y, z: 0, w: 120, d: 120, h: mem * k, tone: "glass", sig: "vram" + mem });
    p.caption({ key: "vram-cap", at: [box.x + 120, box.y + 120, 0], text: "GPU memory · " + mem + " GB", tone: "strong", fs: 15 });
    if (!fits) p.line([box.x, box.y + 120, mem * k], [box.x + 120, box.y + 120, mem * k], { key: "cap-line", cls: "sa-wire", sig: "cap" + mem });
    p.pill({ key: "fit", at: [box.x + 60, box.y + 60, 12 * k], dx: 0, dy: -70, text: ["Does it fit?", fits ? "Yes · " + (mem - 12) + " GB free" : "No · " + (12 - mem) + " GB short"], tone: fits ? "pass" : "stop", fs: 14, sig: "fit" + fits });
    // Transfer: HBM → compute, fixed 4 GB.
    const hb = p.snapStation(S.place(p.narrow ? -150 : 120, p.narrow ? 330 : 70, 70, 70, 54));
    const cu = p.snapStation(S.place(p.narrow ? 60 : 330, p.narrow ? 330 : 70, 80, 80, 54));
    p.sprite({ key: "hbm", kind: "hbm", ...hb, z: 0, tone: c.step === 1 ? "kv" : "base", state: c.step === 1 ? "busy" : undefined, label: "HBM", fs: 14, dim: focusFit });
    p.sprite({ key: "compute", kind: "chip", ...cu, h: 40, z: 0, tone: c.step === 1 ? "active" : "base", state: c.step === 1 ? "busy" : undefined, label: "Compute", fs: 14, dim: focusFit });
    const pipe = [[hb.x + 35, hb.y + 35, 27], [cu.x + 40, cu.y + 40, 27]];
    p.wire({ key: "pipe", path: pipe, state: c.step === 1 ? "kv" : "idle", width: bw === 200 ? "wide" : null, sig: "pipe" + bw + c.step });
    if (c.step === 1) {
      // Always four 1 GB packets; only their speed depends on the bandwidth.
      const each = bw === 200 ? 700 : 1400;
      for (let i = 0; i < 4; i += 1) p.travel({ path: pipe, tone: "kv", label: "1GB", delay: i * each / 4, duration: each, keep: false, r: 13 });
    }
    const [mu, mv] = S.P((hb.x + cu.x) / 2 + 37, (hb.y + cu.y) / 2 + 37, 54);
    p.pill({ key: "xfer", at: [mu, mv], dx: 0, dy: -100, text: ["4 GB at " + bw + " GB/s", "ideal " + (TRANSFER / bw * 1000) + " ms"], tone: c.step === 1 ? "active" : "muted", fs: 14, sig: "x" + bw + c.step });
    p.caption({ key: "xfer-cap", at: [mu, mv + 172], text: "size ÷ bandwidth · ideal, not measured", fs: 13 });
  }

  function drawPrecision(p, c) {
    const int4 = c.fmt === "int4";
    const compute = c.step === 3;
    const left = p.narrow ? -150 : -250;
    p.caption({ key: "h-store", at: [left - 30, -150], text: "WEIGHT STORAGE", tone: "strong", fs: 15, anchor: "middle" });
    p.caption({ key: "h-comp", at: [p.narrow ? 120 : 230, -150], text: "COMPUTE / ACCUMULATION", tone: "strong", fs: 15, anchor: "middle" });
    const cube = (u, v, key, tone, top, sig) => p.block({ key, ...S.place(u, v, 30, 30, 18), z: 0, tone, top, fs: 10, dim: compute, sig });
    const rowV = (row) => -80 + row * 62;
    weights.forEach((w, row) => {
      if (!int4) {
        cube(left, rowV(row), `b${row}-0`, "weights", null, "fp16");
        cube(left + 54, rowV(row), `b${row}-1`, "weights", null, "fp16");
      } else if (row % 2 === 0) {
        cube(left + 27, rowV(row) + 31, `b${row}-0`, "weights", row ? "w3|w4" : "w1|w2", "int4");
      }
      const text = int4 ? (row === 2 ? `0.07 → ${q[2]} × ${f4(scale)} = ${f4(deq[2])}` : f3(w).replace("−", "-") + " → " + q[row]) : (row === 2 ? "0.07 → " + fp16w[2].toFixed(7) : f3(w).replace("−", "-") + " · FP16");
      p.pill({ key: "w" + row, at: [left - 30, rowV(row) - 9], dx: -14, dy: 0, anchor: "end", text, tone: row === 2 ? (int4 ? "stop" : "active") : "light", fs: 13, leader: false, sig: c.fmt + row });
    });
    if (int4) {
      cube(left, rowV(4) + 10, "scale0", "work", null, "s");
      cube(left + 54, rowV(4) + 10, "scale1", "work", null, "s");
      p.pill({ key: "scale-l", at: [left - 30, rowV(4)], dx: -14, dy: 0, anchor: "end", text: ["scale · FP16 · 2 bytes"], tone: "light", fs: 12, leader: false });
    }
    p.caption({ key: "bytes", at: [left + 27, rowV(4) + 70], text: int4 ? "2 bytes + 2-byte scale" : "8 bytes · 4 × 2 bytes", tone: "active", fs: 15 });
    // Compute column.
    const mul = p.snapStation(S.place(p.narrow ? 120 : 150, p.narrow ? -40 : 30, 90, 90, 46));
    const acc = p.snapStation(S.place(p.narrow ? 120 : 320, p.narrow ? 150 : 30, 70, 70, 46));
    p.sprite({ key: "mul", kind: "chip", ...mul, h: 30, z: 0, tone: compute ? "active" : "base", state: compute ? "busy" : undefined, label: "× FP16", labelIcon: "matrix", fs: 14, dim: !compute });
    p.sprite({ key: "acc", kind: "chip", ...acc, h: 30, z: 0, tone: compute ? "ink" : "base", state: compute ? "busy" : undefined, label: "Σ FP32", labelIcon: "chip", fs: 14, dim: !compute });
    const from = [...S.iso(left + 90, 40), 9];
    const m = [mul.x + 45, mul.y + 45, 15], a = [acc.x + 35, acc.y + 35, 15];
    p.wire({ key: "w-mul", path: [from, m], state: compute ? "flow" : "idle" });
    p.wire({ key: "w-acc", path: [m, a], state: compute ? "flow" : "idle" });
    if (compute) {
      p.travel({ path: [from, m], tone: int4 ? "stop" : "kv", label: int4 ? "4b" : "16", duration: 1000, keep: false });
      p.travel({ path: [m, a], delay: 900, duration: 700, keep: false });
      if (int4) p.pill({ key: "unpack", at: S.P(...from), dx: 60, dy: -70, text: ["unpack × scale"], tone: "light", fs: 12 });
      p.pill({ key: "result", at: [acc.x + 35, acc.y + 35, 30], dx: 0, dy: -80, text: ["sum = " + f3(int4 ? dot(deq) : dot(fp16w)), int4 ? "FP16 weights: " + f3(dot(fp16w)) : "inputs [1, 0.5, −1, 2]"], tone: int4 ? "stop" : "pass", fs: 13 });
    }
  }

  function drawPartition(p, c) {
    const split = c.part === "split";
    const board = S.place(0, 60, 300, 300, 26);
    p.block({ key: "board", ...board, z: 0, tone: "base", label: ["One physical GPU"], fs: 14 });
    if (!split) {
      p.block({ key: "inst-a", ...S.place(0, -30, 180, 180, 46), z: 26, tone: "active", top: "Job A · all compute", fs: 15, sig: "whole" });
      p.block({ key: "mem-0", ...S.place(0, 130, 150, 40, 16), z: 26, tone: "kv", sig: "whole" });
      p.pill({ key: "mem-a", at: [0, 250], dy: 0, leader: false, text: "all memory → job A", tone: "kv", fs: 13 });
    } else {
      ["A", "B", "C"].forEach((name, i) => {
        p.block({ key: "inst-" + i, ...S.place(-150 + i * 150, 30, 90, 90, 46), z: 26, tone: i === 0 ? "active" : "ink", top: "Job " + name, fs: 14, sig: "split" });
        p.block({ key: "mem-" + i, ...S.place(-150 + i * 150, 130, 70, 40, 16), z: 26, tone: "kv", sig: "split" });
        p.pill({ key: "mem-l" + i, at: [-150 + i * 150, 250], dy: 0, leader: false, text: "memory " + name, tone: "kv", fs: 12 });
      });
      p.pill({ key: "iso", at: [-150, -60], dx: 0, dy: -70, text: ["isolated instance", "own compute + memory"], tone: "dark", fs: 13 });
    }
  }

  /* --------------------------------------------------------- 08 · Prefill and decode */
  const prompt = ["The", "GPU", "is"];
  const outputs = [
    { token: "fast", dist: [["fast", 0.46], ["busy", 0.21], ["ready", 0.12]] },
    { token: "for", dist: [["for", 0.38], ["at", 0.22], ["and", 0.15]] },
    { token: "math", dist: [["math", 0.41], ["AI", 0.27], ["games", 0.09]] },
  ];
  const TTFT = 180, TBT = 30; // ms, illustrative

  L["prefill-decode"] = {
    id: "prefill-decode",
    title: "Prefill and decode",
    goal: "Watch one request turn three prompt tokens into a first token, then add one position per decode step.",
    viewBox: "-420 -300 900 620",
    compactViewBox: "-290 -300 580 760",
    legend: [["Prompt token", "#efe3d3"], ["Output token", "#a84028"], ["KV cache position", "#356283"]],
    toggles: [{ id: "batch", label: "Requests decoding together", steps: [5], options: [["1", "1 request"], ["32", "32 requests"]] }],
    steps: [
      { name: "Send", tag: "Request", title: "Send three prompt tokens",
        copy: "The prompt “The GPU is” becomes three tokens. The clock for time to first token starts when the request is sent, so it includes any waiting in a queue.",
        note: ["One request", "This lesson follows a single autoregressive request. Timings are illustrative."] },
      { name: "Prefill", tag: "Prefill", title: "Prefill processes all prompt tokens together",
        copy: "The model processes the three prompt positions in one pass. For each layer it stores the keys and values of every position in the KV cache: positions 1 to 3.",
        note: ["Not cached answers", "The KV cache holds keys and values computed for earlier positions, so later steps do not recompute them."] },
      { name: "First token", tag: "Prefill output", title: "Prefill ends with the first token",
        copy: `The last position produces a probability distribution over the vocabulary. The sampler picks “fast”. This is the first output token, at ${TTFT} ms after the request was sent: the time to first token.` },
      { name: "Decode 1", tag: "Decode", title: "Decode step: one new position",
        copy: "Only the new token “fast” goes in. Attention reads the keys and values of positions 1 to 3 from the KV cache, adds position 4, and yields the next distribution. The sampler picks “for”." },
      { name: "Decode 2", tag: "Decode", title: "Each step adds one position and one token",
        copy: `“for” goes in, the step reads positions 1 to 4, stores position 5, and yields “math”. The gap between output tokens, here ${TBT} ms, is the time between tokens.` },
      { name: "What limits it?", tag: "Bottlenecks", title: "What limits each phase depends on the batch",
        copy: (c) => c.batch === "1"
          ? "Prefill does a lot of math per weight it reads. A single decode step reads all the weights and the KV cache to produce one token, so at small batch sizes decode is often limited by memory bandwidth."
          : "With 32 requests decoding together, each weight read serves 32 tokens, so the work shifts toward compute. Longer contexts add KV cache reads. Measure your own model, batch size and hardware.",
        note: ["Not always", "“Decode is bandwidth-bound” is a common case, not a rule. Batch size, context length, model and hardware change the balance."] },
    ],
    status: (c) => ["Waiting · 0 KV positions", "Prefill · 3 KV positions", "First token · TTFT " + TTFT + " ms", "Decode · 4 KV positions", "Decode · 5 KV positions", c.batch === "1" ? "Batch 1 · 1 token per weight read" : "Batch 32 · 32 tokens per weight read"][c.step],
    draw(p, c) {
      const kvCount = [0, 3, 3, 4, 5, 5][c.step];
      const outCount = [0, 0, 1, 2, 3, 3][c.step];
      // Screen-aligned rows: KV cache (top), model (middle), tokens (bottom). Column i = position i + 1.
      const U = (i) => -200 + i * 80;
      const KV_V = -205, TOK_V = 205, M_V = 10;
      const busy = c.step >= 1 && c.step <= 4;
      const cube = (key, u, v, h, tone, top, sig) => p.block({ key, ...S.place(u, v, 44, 44, h), z: 0, tone, top, fs: 11, sig });
      p.caption({ key: "kv-cap", at: p.narrow ? [U(0) - 30, KV_V - 50] : [U(0) - 60, KV_V - 6], text: "KV CACHE", tone: "kv", fs: 14, anchor: p.narrow ? "start" : "end" });
      for (let i = 0; i < 6; i += 1) {
        const on = i < kvCount;
        cube("kv" + i, U(i), KV_V, on ? 26 : 3, on ? "kv" : "ghost", on ? "p" + (i + 1) : null, on ? "on" : "off");
      }
      p.sprite({ key: "model", kind: "server", ...S.place(0, M_V, 230, 230, 44), z: 0, tone: busy ? "active" : "base", state: busy ? "busy" : "idle", top: "Model · all layers", fs: 15, sig: "m" + busy });
      const tokens = [...prompt, ...outputs.slice(0, outCount).map((o) => o.token)];
      for (let i = 0; i < 6; i += 1) {
        const has = i < tokens.length;
        cube("tok" + i, U(i), TOK_V, has ? 16 : 2, has ? (i < 3 ? "base" : "active") : "ghost", has ? tokens[i] : null, has ? tokens[i] : "none");
      }
      p.caption({ key: "tok-cap", at: p.narrow ? [U(0) - 30, TOK_V + 50] : [U(0) - 60, TOK_V - 4], text: "TOKENS", tone: "strong", fs: 14, anchor: p.narrow ? "start" : "end" });
      const tokTop = (i) => [...S.iso(U(i), TOK_V), 16];
      const modelTop = (i) => [...S.iso(U(i) * 0.55, M_V), 44];
      const kvTop = (i) => [...S.iso(U(i), KV_V), 26];
      if (c.step === 1) {
        prompt.forEach((_, i) => {
          p.travel({ path: [tokTop(i), modelTop(i)], tone: "active", duration: 900, keep: false });
          p.travel({ path: [modelTop(i), kvTop(i)], tone: "kv", delay: 950, duration: 800, keep: false });
        });
        p.pill({ key: "pf", at: [U(1), TOK_V - 70], dy: 0, leader: false, text: ["prefill · 3 positions in one pass"], tone: "active", fs: 13 });
      }
      if (c.step >= 3 && c.step <= 4) {
        const input = kvCount - 1; // the newest token is the only input
        p.travel({ path: [tokTop(input), modelTop(input)], tone: "active", duration: 800, keep: false });
        p.wire({ key: "kv-read", path: [[...S.iso(U(0), KV_V + 40), 1], [...S.iso(U(input - 1), KV_V + 40), 1], [...S.iso(U(input - 1) * 0.55, M_V - 60), 1]], state: "kv", sig: "r" + c.step });
        p.travel({ path: [modelTop(input), kvTop(input)], tone: "kv", delay: 850, duration: 700, keep: false });
        p.pill({ key: "kv-read-l", at: [U(5) + 70, KV_V - 10], dy: 0, leader: false, anchor: "start", text: ["reads p1–p" + input, "adds p" + kvCount], tone: "kv", fs: 13, sig: "r" + c.step });
      }
      // Next-token distribution beside the token row.
      if (c.step >= 2 && c.step <= 4) {
        const o = outputs[c.step - 2];
        const bx = p.narrow ? -300 : U(5) + 60, by = p.narrow ? TOK_V + 150 : TOK_V - 80;
        p.caption({ key: "dist-cap", at: [bx, by - 12], text: "next token · pick “" + o.token + "”", fs: 12, anchor: "start", sig: o.token });
        o.dist.forEach(([word, prob], i) => {
          p.rect({ key: "bar" + i, x: bx, y: by + i * 26, w: 40 + prob * 200, h: 20, tone: i === 0 ? "active" : "base", text: word + " " + prob.toFixed(2), fs: 12, sig: word });
        });
        p.travel({ path: [[...S.iso(120, M_V), 44], [...S.iso(bx, by + 10), 0]], delay: c.step === 2 ? 0 : 1300, duration: 600, keep: false });
      }
      if (c.step === 5) {
        const n = c.batch === "1" ? 1 : 32;
        for (let i = 0; i < n; i += 1) {
          const col = i % 8, row = Math.floor(i / 8);
          p.block({ key: "req" + i, ...S.place(U(5) + 90 + col * 13 - row * 6, TOK_V - 60 + row * 13, 9, 9, 10), z: 0, tone: "active", sig: "b" });
        }
        p.pill({ key: "batch-l", at: p.narrow ? [U(1), TOK_V + 150] : [U(5) + 140, TOK_V - 110], dy: 0, leader: false, text: [n + (n === 1 ? " token" : " tokens") + " per", "weight read"], tone: n === 1 ? "kv" : "active", fs: 13, sig: "n" + n });
      }
      // Timeline below the token row.
      const y0 = TOK_V + 70, x0 = -300, scaleX = 1.7;
      p.rect({ key: "tl-track", x: x0, y: y0, w: 300 * scaleX, h: 10, tone: "track" });
      p.caption({ key: "tl-send", at: [x0, y0 - 8], text: "request sent · t = 0", fs: 12, anchor: "start" });
      if (c.step >= 2) {
        p.rect({ key: "tl-ttft", x: x0, y: y0, w: TTFT * scaleX, h: 10, tone: "active", sig: "ttft" });
        p.caption({ key: "tl-ttft-l", at: [x0, y0 + 28], text: "time to first token · " + TTFT + " ms", tone: "active", fs: 12, anchor: "start" });
      }
      for (let i = 1; i < outCount; i += 1) {
        const start = x0 + (TTFT + (i - 1) * TBT) * scaleX;
        p.rect({ key: "tl-tbt" + i, x: start + 2, y: y0, w: TBT * scaleX - 2, h: 10, tone: "kv", sig: "tbt" });
      }
      if (outCount >= 2) p.caption({ key: "tl-tbt-l", at: [x0 + TTFT * scaleX + 10, y0 + 28], text: "time between tokens · " + TBT + " ms", tone: "kv", fs: 12, anchor: "start" });
    },
    readouts(c) {
      const kv = [0, 3, 3, 4, 5, 5][c.step];
      const out = [0, 0, 1, 2, 3, 3][c.step];
      return [
        ["Phase", ["Queued", "Prefill", "Prefill → first token", "Decode", "Decode", "Compare"][c.step]],
        ["KV cache positions", String(kv)],
        ["Output tokens", out ? outputs.slice(0, out).map((o) => o.token).join(" ") : "none yet"],
        ["This step reads", ["—", "3 prompt tokens + weights", "last prompt position", "token “fast” + KV p1–p3 + weights", "token “for” + KV p1–p4 + weights", c.batch === "1" ? "weights once per token" : "weights once per 32 tokens"][c.step]],
        ["Time to first token", c.step >= 2 ? TTFT + " ms from request send (illustrative)" : "—"],
        ["Time between tokens", out >= 2 ? TBT + " ms (illustrative)" : "—"],
      ];
    },
    quiz: [
      { q: "What does the KV cache hold?",
        options: ["Answers to earlier questions, ready to reuse", "Keys and values computed for earlier positions, reused by each decode step", "A copy of the model weights"],
        answer: 1, why: "Each new token attends to the keys and values of all earlier positions. Caching them avoids recomputing them." },
      { q: "Which statement about decode is accurate?",
        options: ["All remaining tokens appear in one step.", "Each step adds one position and yields one token. At small batch it is often memory-bandwidth-limited, but batch, context and hardware change that.", "Decode is always bandwidth-bound."],
        answer: 1, why: "Decode is autoregressive. Its bottleneck depends on how many tokens share each weight read and on context length." },
    ],
    sources: [SRC.llm, SRC.perf],
  };

  /* ------------------------------------------------------------- 09 · GPU links */
  const linkNames = {
    nvidia: { link: "NVLink", lib: "NCCL", name: "NVIDIA" },
    amd: { link: "Infinity Fabric", lib: "RCCL", name: "AMD" },
  };

  // The selected GPU-to-GPU path; the PCIe choice only exists on the scaling step.
  const pathName = (c) => (c.step === 5 && c.path === "pcie" ? "PCIe" : linkNames[c.vendor].link);

  L["gpu-links"] = {
    id: "gpu-links",
    title: "Two GPUs, one job",
    goal: "Separate each GPU's path to its own memory from the link between GPUs, then watch an all-reduce.",
    viewBox: "-280 -290 840 620",
    compactViewBox: "-180 -280 650 700",
    floorTile: 300 / 8, // Eight cells between the two cards' matching corners.
    legend: [["Local memory path", "#356283"], ["GPU-to-GPU link", "#a84028"]],
    toggles: [
      { id: "vendor", label: "Platform", options: [["nvidia", "NVIDIA"], ["amd", "AMD"]] },
      { id: "path", label: "GPU-to-GPU path", steps: [5], options: [["fast", "Direct GPU link"], ["pcie", "Through PCIe"]] },
    ],
    steps: [
      { name: "Own memory", tag: "Memory", title: "Each GPU has its own memory",
        copy: "GPU 0 holds the partial sum 2 in its HBM. GPU 1 holds 3 in its own HBM. Two cards are two separate memories, not one big shared memory.",
        note: ["No merging", "Two 80 GB GPUs do not become one 160 GB GPU. Data on GPU 1 has to be sent before GPU 0 can use it."] },
      { name: "Local path", tag: "Local", title: "Compute reads its own HBM",
        copy: "Each GPU's compute reads its own memory over a short, wide local path. The link between the GPUs is idle." },
      { name: "Call all-reduce", tag: "Software", title: "The library plans the exchange",
        copy: (c) => `Both processes call all-reduce(sum). ${linkNames[c.vendor].lib} is a software library: it decides which data moves where and launches the transfers. It is not a cable.` },
      { name: "Exchange", tag: "Link", title: "Values cross the GPU-to-GPU link",
        copy: (c) => `GPU 0 sends 2 to GPU 1 and GPU 1 sends 3 to GPU 0 over ${linkNames[c.vendor].link}. The local memory paths are separate from this link.` },
      { name: "Both hold 5", tag: "Result", title: "Every GPU ends with the same sum",
        copy: "Each GPU adds what it received to its own value. Both now hold 5 in their own memory: all-reduce leaves an identical result on every GPU." },
      { name: "Speed-up?", tag: "Scaling", title: "Two GPUs are not automatically twice as fast",
        copy: (c) => c.path === "fast"
          ? "Splitting the work halves the compute time in this example, but the exchange adds time and every GPU waits for the slowest. 100 ms becomes 58 ms: 1.72×, not 2×."
          : "Over a slower path the same exchange takes longer: 100 ms becomes 80 ms, only 1.25×. Measure scaling on your own system.",
        note: ["Illustrative timings", "These millisecond values are a teaching example. Real results depend on the model split, link, topology and software."] },
    ],
    status: (c) => ["GPU 0 = 2 · GPU 1 = 3", "Local reads · link idle", "all-reduce(sum) called", "Link carrying 2 and 3", "GPU 0 = 5 · GPU 1 = 5", c.path === "fast" ? "58 ms · 1.72×" : "80 ms · 1.25×"][c.step],
    draw(p, c) {
      const n = linkNames[c.vendor];
      const after = c.step >= 4;
      const cards = [{ x: 0, val: after ? 5 : 2 }, { x: 300, val: after ? 5 : 3 }];
      cards.forEach((card, i) => {
        const x = card.x;
        p.block({ key: "board" + i, x, y: 0, z: 0, w: 220, d: 160, h: 16, tone: "pass", label: ["GPU " + i + " card"], fs: 11 });
        const hot = c.step === 1 || c.step === 4;
        p.sprite({ key: "die" + i, kind: "chip", x: x + 70, y: 22, z: 16, w: 80, d: 70, h: 36, tone: hot ? "active" : "base", state: hot ? "busy" : undefined, top: "GPU " + i, fs: 14, sig: "d" + hot });
        p.sprite({ key: "hbmA" + i, kind: "hbm", x: x + 60, y: 112, z: 16, w: 40, d: 36, h: 30, tone: "kv", state: c.step === 1 ? "busy" : undefined, sig: "h" + (c.step === 1) });
        p.sprite({ key: "hbmB" + i, kind: "hbm", x: x + 120, y: 112, z: 16, w: 40, d: 36, h: 30, tone: "kv", state: c.step === 1 ? "busy" : undefined, sig: "h" + (c.step === 1) });
        const local = [[x + 110, 118, 26], [x + 110, 92, 26]]; // HBM → compute (a read)
        p.wire({ key: "local" + i, path: local, state: c.step === 1 ? "kv" : "idle", width: "wide", sig: "l" + (c.step === 1) });
        if (c.step === 1) p.travel({ path: local, tone: "kv", duration: 700, keep: false, r: 8 });
        p.pill({ key: "val" + i, at: [x + 110, 130, 46], dx: i ? 80 : -80, dy: i ? 40 : 30, anchor: i ? "start" : "end", text: ["GPU " + i + " memory", "holds " + card.val], tone: after ? "pass" : "kv", fs: 13, sig: "v" + card.val });
      });
      // GPU-to-GPU link (physical).
      const link = [[220, 80, 10], [300, 80, 10]];
      const linkState = c.step === 3 ? "flow" : c.step === 5 ? "done" : "idle";
      p.wire({ key: "link", path: link, state: linkState, width: c.step === 5 && c.path === "pcie" ? "thin" : "wide", sig: linkState + c.path });
      p.pill({ key: "link-l", at: [260, 80, 10], dx: -10, dy: 92, text: [pathName(c), "GPU ↔ GPU path"], tone: c.step === 3 ? "active" : "light", fs: 13, sig: n.link + c.path + c.step });
      if (c.step === 3) {
        p.travel({ path: [[110, 57, 52], [220, 80, 10], [300, 80, 10], [410, 57, 52]], tone: "active", label: "2", duration: 1400, keep: false, r: 13 });
        p.travel({ path: [[410, 57, 52], [300, 80, 10], [220, 80, 10], [110, 57, 52]], tone: "active", label: "3", duration: 1400, keep: false, r: 13 });
      }
      // Library = software on top, with control lines (not a cable).
      p.block({ key: "lib", x: 0, y: -40, z: 130, w: 520, d: 50, h: 22, tone: c.step === 2 ? "active" : "ghost", label: [n.lib + " · software library"], fs: 13, sig: n.lib + (c.step === 2) });
      if (c.step === 2 || c.step === 3) {
        p.wire({ key: "ctl0", path: [[110, -15, 130], [110, 57, 52]], state: "soft" });
        p.wire({ key: "ctl1", path: [[410, -15, 130], [410, 57, 52]], state: "soft" });
        p.pill({ key: "ctl-l", at: [260, -15, 152], dx: 0, dy: -46, text: ["all-reduce(sum)", "plans + launches transfers"], tone: "dark", fs: 13 });
      }
      if (after) p.pill({ key: "sum", at: [260, 80, 60], dx: 0, dy: -120, text: ["2 + 3 = 5 on both"], tone: "pass", fs: 14 });
      // Scaling bars (screen space).
      if (c.step === 5) {
        const y = p.narrow ? 380 : -250, x = p.narrow ? -260 : 150, k = 3.4;
        const comm = c.path === "fast" ? 8 : 30;
        // Rows grow with the label size, so captions and bars never run into each other.
        const L = p.sz(12), bh = Math.max(18, L * 1.4), gap = Math.max(10, L * 0.6);
        const y1 = y, y2 = y1 + bh + gap + L, y3 = y2 + bh + gap + L * 0.9;
        p.caption({ key: "sc1", at: [x, y1 - gap * 0.6], text: "1 GPU", fs: 12, anchor: "start" });
        p.rect({ key: "one", x, y: y1, w: 100 * k, h: 18, tone: "ink", text: "compute 100 ms" });
        p.caption({ key: "sc2", at: [x, y2 - gap * 0.6], text: "2 GPUs", fs: 12, anchor: "start" });
        p.rect({ key: "two", x, y: y2, w: 50 * k, h: 18, tone: "active", text: "compute 50" });
        p.rect({ key: "comm", x: x + 50 * k + 2, y: y2, w: comm * k, h: 18, tone: "kv", text: comm >= 20 ? "exchange " + comm : "", sig: "c" + comm });
        const result = (50 + comm) + " ms · " + (100 / (50 + comm)).toFixed(2).replace(/0$/, "") + "×";
        if (p.narrow || p.min > 13) p.caption({ key: "sc3", at: [x, y3], text: result, tone: "active", fs: 13, anchor: "start" });
        else p.caption({ key: "sc3", at: [x + (50 + comm) * k + 10, y2 + 14], text: result, tone: "active", fs: 13, anchor: "start" });
      }
    },
    readouts(c) {
      const n = linkNames[c.vendor];
      const after = c.step >= 4;
      return [
        ["GPU 0 memory", after ? "5" : "2", after ? "pass" : null],
        ["GPU 1 memory", after ? "5" : "3", after ? "pass" : null],
        ["Local memory paths", c.step === 1 ? "Busy · each GPU reads its own HBM" : "Separate from the link"],
        ["GPU-to-GPU path", pathName(c) + " · " + (c.step === 3 ? "carrying 2 → GPU 1 and 3 → GPU 0" : c.step === 5 ? "exchange " + (c.path === "fast" ? 8 : 30) + " ms (illustrative)" : "idle"), c.step === 3 ? "log" : null],
        ["Collective library", n.lib + " · software, not a wire"],
        ["Speed-up", c.step === 5 ? (c.path === "fast" ? "1.72× (58 ms vs 100 ms, illustrative)" : "1.25× (80 ms vs 100 ms, illustrative)") : "Not guaranteed · measure"],
      ];
    },
    quiz: [
      { q: "GPU 0 holds 2 and GPU 1 holds 3. After all-reduce(sum), what does each GPU hold?",
        options: ["GPU 0 holds 5, GPU 1 still holds 3.", "Both hold 5, each in its own memory.", "One value of 5 in a memory shared by both cards."],
        answer: 1, why: "All-reduce leaves the identical reduced result on every GPU. Each card keeps its own memory." },
      { q: "Does a second GPU guarantee a 2× speed-up?",
        options: ["Yes, the work is split in half.", "No. Exchanges over the link and waiting reduce scaling, so measure it."],
        answer: 1, why: "Communication and synchronization add time that a single GPU does not pay." },
    ],
    sources: [SRC.nccl, SRC.rccl, SRC.nvlink, SRC.llm],
  };
})();
