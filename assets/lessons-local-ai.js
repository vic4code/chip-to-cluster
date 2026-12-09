/* Serving & hardware in 2026, part 2: DGX Spark on the desk, the 2026 accelerator map, and Rust in
   the serving path. Facts come from the repo notes AI-Hardware-2026-DGX-Spark.md and
   Rust-and-HPC-Languages.md and the official pages they cite (checked 2026-12-07/08). Vendor
   benchmark figures are marked vendor-reported; teaching numbers are marked illustrative in the
   step notes. Drawings are schematic: object sizes and positions are not to scale. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  /* ------------------------------------------------------------------ shared helpers */
  const TILE = 40;
  const snap = (n) => Math.round(n / TILE) * TILE;
  // A floor footprint whose centre projects near screen point (u, v), snapped to the 40-unit grid.
  const put = (u, v, w, d) => { const [cx, cy] = S.iso(u, v); return { x: snap(cx - w / 2), y: snap(cy - d / 2), w, d }; };
  const topOf = (b, h, dz = 0) => [b.x + b.w / 2, b.y + b.d / 2, h + dz];
  const frontOf = (b, z = 0) => [b.x + b.w / 2, b.y + b.d, z];
  const int = (n) => Math.round(n).toLocaleString("en-US");
  const gb = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1)) + " GB";
  const tok = (x) => (x >= 20 ? int(x) : x.toFixed(1));
  // Wires are decoration: clicks pass through them to linked objects underneath.
  const quiet = (node) => { if (node) node.style.pointerEvents = "none"; return node; };

  const SRC = {
    sparkHw: ["NVIDIA · DGX Spark hardware (GB10, 128 GB LPDDR5x, 273 GB/s, ConnectX-7)", "https://docs.nvidia.com/dgx/dgx-spark/hardware.html"],
    sparkOs: ["NVIDIA · DGX OS for DGX Spark", "https://docs.nvidia.com/dgx/dgx-spark/dgx-os.html"],
    sparkStore: ["NVIDIA Marketplace · DGX Spark (list price at marketplace.nvidia.com, checked 2026-12)", "https://marketplace.nvidia.com/en-us/enterprise/personal-ai-supercomputers/dgx-spark/"],
    sparkPrice: ["NVIDIA Developer Forums · 2026-02 price change announcement", "https://forums.developer.nvidia.com/t/2-23-2026-price-change-announcement/361713"],
    spark64: ["NVIDIA blog · DGX Spark 64 GB (2026-10-02)", "https://blogs.nvidia.com/blog/local-ai-dgx-spark-64gb-sync/"],
    sparkPerf: ["NVIDIA Developer blog · DGX Spark performance, prefill and decode table (vendor-reported, 2025-10-24)", "https://developer.nvidia.com/blog/how-nvidia-dgx-sparks-performance-enables-intensive-ai-tasks/"],
    sparkLlama: ["NVIDIA blog · llama.cpp speed-up on DGX Spark (2026-01-05)", "https://blogs.nvidia.com/blog/dgx-spark-and-station-open-source-frontier-models/"],
    sparkVllm: ["NVIDIA Developer blog · vLLM NVFP4 + MTP and multi-node clustering on DGX Spark (2026-06-01)", "https://developer.nvidia.com/blog/run-local-ai-agents-with-faster-models-and-multi-node-clustering-on-nvidia-dgx-spark/"],
    spark8: ["NVIDIA blog · Sync clusters of up to 8 DGX Spark units (2026-12-01)", "https://blogs.nvidia.com/blog/local-ai-openshell-rtx-spark-gtc-dc/"],
    sparkLink: ["NVIDIA build · Playbook: connect multiple DGX Spark units", "https://build.nvidia.com/spark/connect-multiple-sparks"],
    sparkPair: ["NVIDIA build · Playbook: PAIR (spreads requests, no memory pooling)", "https://build.nvidia.com/spark/pair"],
    gptoss: ["OpenAI · Introducing gpt-oss (117B total, 5.1B active parameters)", "https://openai.com/index/introducing-gpt-oss/"],
    gb300: ["NVIDIA · GB300 NVL72", "https://www.nvidia.com/en-us/data-center/gb300-nvl72/"],
    rubin: ["NVIDIA · Vera Rubin NVL72 (per-GPU and per-rack specifications)", "https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/"],
    nvQ3: ["NVIDIA · Q3 FY2027 financial results (Vera Rubin shipping, 2026-11-17)", "https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-third-quarter-fiscal-2027"],
    lpx: ["NVIDIA blog · Groq 3 LPX in full production (2026-08-24)", "https://blogs.nvidia.com/blog/vera-rubin-lpx-spectrum-x-nvlink-fusion/"],
    dynamo16: ["NVIDIA Dynamo · v1.6.0 release notes (LPX on Kubernetes)", "https://github.com/ai-dynamo/dynamo/releases/tag/v1.6.0"],
    mi455x: ["AMD · Instinct MI455X specifications", "https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html"],
    mi400: ["AMD · Instinct MI400 series and Helios", "https://www.amd.com/en/products/accelerators/instinct/mi400.html"],
    helios: ["AMD blog · Helios rack-scale launch (2.9 EF dense FP4, 260 TB/s scale-up)", "https://www.amd.com/en/blogs/2026/amd-launches-helios-the-highest-performing-rackscale-ai-infrastructure-solution.html"],
    amdQ3: ["AMD · Q3 2026 financial results (MI450 series launch, Helios ramp)", "https://ir.amd.com/news-events/press-releases/detail/1303/amd-reports-third-quarter-2026-financial-results"],
    tpu: ["Google Cloud · TPU (Ironwood: 9,216 chips per pod, 42.5 EF, GA)", "https://cloud.google.com/tpu"],
    tpu7x: ["Google Cloud · TPU7x (Ironwood) specifications (192 GiB HBM per chip)", "https://docs.cloud.google.com/tpu/docs/tpu7x"],
    next26: ["Google Cloud blog · AI infrastructure at Next '26 (TPU 8t, TPU 8i)", "https://cloud.google.com/blog/products/compute/ai-infrastructure-at-next26"],
    tpu8max: ["Google · TPU 8i Max and 8tx (2026-11-09)", "https://blog.google/innovation-and-ai/infrastructure-and-cloud/global-network/tpu-8i-max-and-8tx/"],
    trn3: ["AWS · EC2 Trn3 UltraServers (Trainium3)", "https://aws.amazon.com/ec2/instance-types/trn3/"],
    trn3chip: ["AWS Neuron docs · Trainium3 chip (2,517 MXFP8 TFLOPS, 144 GiB, 4.9 TB/s)", "https://awsdocs-neuron.readthedocs-hosted.com/en/latest/about-neuron/arch/neuron-hardware/trainium3.html"],
    trn3sr: ["Amazon · Trainium3SR inference system (2026-12-01)", "https://www.aboutamazon.com/news/aws/aws-trainium3sr-ai-inference-chip"],
    top500: ["TOP500 · November 2026 list", "https://www.top500.org/lists/top500/2026/11/"],
    station: ["NVIDIA · DGX Station (GB300)", "https://www.nvidia.com/en-us/products/workstations/dgx-station/"],
    mac: ["Apple Newsroom · Mac Studio with M5 Max and M5 Ultra (2026-08-25)", "https://www.apple.com/newsroom/2026/08/apple-introduces-new-mac-studio-with-m5-max-and-m5-ultra/"],
    strix: ["AMD · Ryzen AI Max+ 395", "https://www.amd.com/en/products/processors/desktops/ryzen/ryzen-ai-halo/ryzen-ai-max-plus-395.html"],
    tokenizers: ["Hugging Face · tokenizers (Rust core)", "https://github.com/huggingface/tokenizers"],
    safetensors: ["Hugging Face · safetensors", "https://github.com/safetensors/safetensors"],
    llguidance: ["guidance-ai · llguidance", "https://github.com/guidance-ai/llguidance"],
    vllmRust: ["vLLM · rust/ (vllm-frontend-rs, experimental)", "https://github.com/vllm-project/vllm/tree/main/rust"],
    vllmRouter: ["vllm-project · router", "https://github.com/vllm-project/router"],
    sglang: ["SGLang · sglang-server and sgl-router", "https://github.com/sgl-project/sglang"],
    dynamo: ["NVIDIA · Dynamo (Rust runtime and router)", "https://github.com/ai-dynamo/dynamo"],
    pyo3: ["PyO3 user guide", "https://pyo3.rs"],
    maturin: ["maturin", "https://www.maturin.rs"],
    tokio: ["tokio", "https://tokio.rs"],
    gil: ["Python docs · Glossary (global interpreter lock)", "https://docs.python.org/3/glossary.html"],
    freeThread: ["Python docs · Free-threaded CPython", "https://docs.python.org/3/howto/free-threading-python.html"],
    triton: ["Triton", "https://github.com/triton-lang/triton"],
  };

  /* ================================================================== DGX Spark */
  const SPARK = { mem: 128, bw: 273, link: 25 };
  // FP4 weights: parameters × 0.5 byte. GPT-OSS-120B: 117B total (about 60 GB at 4 bits with scales),
  // 5.1B active per token (about 2.7 GB read per token), as in the repo note's worked example.
  const SM = {
    m8: { name: "8B dense", params: "8B", weights: 4, read: 4, math: "8B × 0.5 B", measured: ["Llama 3.1 8B NVFP4", 38.7] },
    m70: { name: "70B dense", params: "70B", weights: 35, read: 35, math: "70B × 0.5 B", measured: null },
    oss: { name: "GPT-OSS-120B", params: "117B (5.1B active)", weights: 60, read: 2.7, math: "117B × ~0.5 B", moe: true, measured: ["GPT-OSS-120B", 55.4] },
    m405: { name: "405B dense", params: "405B", weights: 202.5, read: 202.5, math: "405B × 0.5 B", measured: null },
  };
  const SPARK_TABLE = [
    ["GPT-OSS-20B", "llama.cpp", 3670, 82.7],
    ["GPT-OSS-120B", "llama.cpp", 1725, 55.4],
    ["Llama 3.1 8B NVFP4", "TRT-LLM", 10257, 38.7],
    ["Qwen3 14B NVFP4", "TRT-LLM", 5929, 22.7],
    ["Qwen3 235B, 2 units", "TRT-LLM", 23477, 11.7],
  ];
  const SPARK_NAMES = ["Desk box", "Analogy", "GB10", "Fit", "Decode", "Measured", "Link units", "Buy?", "Recap"];

  function spark(c) {
    const m = SM[c.model];
    const units = c.step >= 6 ? Number(c.units) : 1;
    const pool = units * SPARK.mem;
    const fits = m.weights <= pool;
    const left = pool - m.weights;
    const ceiling = fits ? SPARK.bw / m.read : null;
    return { m, units, pool, fits, left, ceiling };
  }

  const sparkSteps = [
    {
      name: "Desk box", tag: "Setup",
      title: "DGX Spark shrinks a Grace Blackwell node into a 150 mm box",
      copy: "DGX Spark puts NVIDIA's GB10 Grace Blackwell Superchip, 128 GB of memory and a 1 or 4 TB SSD into a box 150 × 150 × 50.5 mm that runs from a 240 W adapter on an ordinary socket. It runs DGX OS (based on Ubuntu), CUDA and NGC containers: the same software stack as a data-center DGX. The idea is to build and tune your model, containers and code on the desk, then move them unchanged to DGX Cloud or a GB300 rack. It is a developer machine, not a replacement for an inference server.",
      note: ["Spec sheet", "NVIDIA's DGX Spark hardware page: 150 × 150 × 50.5 mm, 1.2 kg, 240 W external supply, GB10 SoC TDP 140 W, 10 GbE, ConnectX-7 (2 × QSFP, 200 GbE) and Wi-Fi 7."],
    },
    {
      name: "Analogy", tag: "Intuition",
      title: "A big fridge with a medium stove",
      copy: "Picture a kitchen. A gaming graphics card is a hot stove with a small fridge: lots of compute, little memory. DGX Spark is the opposite: a big fridge (128 GB that holds large models), a medium stove (up to 1 PFLOP of FP4, counting sparsity) and an ordinary corridor between them (273 GB/s). Work that keeps walking back to the fridge, such as generating tokens one at a time, is limited by the corridor, not by the stove.",
      note: ["Read the spec honestly", "1 PFLOP FP4 is a 'with sparsity' figure. NVIDIA does not publish a dense FP4 number for DGX Spark; expect less than 1 PFLOP."],
    },
    {
      name: "GB10", tag: "Hardware",
      title: "One package: a 20-core Arm CPU and a Blackwell GPU share 128 GB",
      copy: "The GB10 Superchip joins a 20-core Arm CPU (10 Cortex-X925 + 10 Cortex-A725) and a Blackwell GPU with 6,144 CUDA cores and 5th-generation Tensor Cores through NVLink-C2C. Both read the same 128 GB of LPDDR5x over a 256-bit bus at 273 GB/s, so nothing is copied between system RAM and VRAM. The catch is speed: a GB300 NVL72 GPU reads its HBM at about 8 TB/s (576 TB/s ÷ 72), roughly 30× faster. The CPU is Arm (aarch64), so some Python wheels and self-built packages need an Arm build.",
      note: ["Unified, not fast", "Unified memory removes copies; it does not add bandwidth. 273 GB/s is the number that sets decode speed in the next steps."],
    },
    {
      name: "Fit", tag: "Sizing",
      title: "Weights = parameters × bytes per parameter",
      copy: (c) => {
        const r = spark(c), m = r.m;
        const verdict = r.fits
          ? `fits in 128 GB with ${gb(r.left)} left for the KV cache, the OS and the runtime.`
          : "is more than one unit's 128 GB. No amount of compute helps: the model does not fit, so step 7 links a second unit.";
        return `${m.name} in FP4 is ${m.math} ≈ ${gb(m.weights)}, which ${verdict} BF16 costs 2 bytes per parameter and FP8 1 byte, so a 70B model needs 140 GB or 70 GB instead of 35 GB. NVIDIA quotes models of up to about 200B parameters for one unit and about 405B for two, which matches 4-bit weights.`;
      },
      note: ["Illustrative sizing", "Weights only. Real use adds the KV cache, activations, the OS and the runtime. Reading NVIDIA's 200B limit as 4-bit weights is an inference, not an NVIDIA statement."],
    },
    {
      name: "Decode", tag: "Bandwidth",
      title: "Decode ceiling = 273 GB/s ÷ bytes read per token",
      copy: (c) => {
        const r = spark(c), m = r.m;
        if (!r.fits) return "At batch 1, every generated token reads every active weight once. 405B dense does not fit on one unit, so there is no single-unit ceiling to compute; with two units it would read 202.5 GB per token, about 1.3 tok/s at best. Compare GPT-OSS-120B: a mixture of experts activates about 5.1B of its 117B parameters per token, reads about 2.7 GB and can reach about 101 tok/s.";
        if (m.moe) return "At batch 1, every generated token reads every active weight once. GPT-OSS-120B is a mixture of experts: each token activates about 5.1B of its 117B parameters, so it reads about 2.7 GB and the ceiling is 273 ÷ 2.7 ≈ 101 tok/s, faster than a far smaller dense model. On a big-fridge, narrow-corridor machine, MoE models are the sweet spot.";
        return `At batch 1, every generated token reads every weight once. ${m.name} in FP4 reads ${gb(m.read)} per token, so the ceiling is 273 ÷ ${m.read} ≈ ${tok(r.ceiling)} tok/s, however fast the Tensor Cores are. A mixture of experts such as GPT-OSS-120B reads only its active experts (about 2.7 GB per token) and can reach about 101 tok/s.`;
      },
      note: ["Illustrative ceiling", "Batch 1, weights only, perfect use of bandwidth. Real kernels reach less than peak, and the KV cache adds bytes as the context grows."],
    },
    {
      name: "Measured", tag: "Vendor-reported",
      title: "NVIDIA's own numbers: prefill is fast, decode is slow",
      copy: "NVIDIA's developer blog measured 2,048 input and 128 output tokens at batch 1. Prefill handles thousands of prompt tokens per pass over the weights, so it is compute-bound: 10,257 tok/s for Llama 3.1 8B NVFP4. Decode is bandwidth-bound: 38.7 tok/s for the same model, while GPT-OSS-120B (MoE) decodes faster (55.4) than dense Qwen3 14B (22.7). Even prefill is far from peak: 10,257 × 2 × 8B ≈ 164 TFLOP/s, about 16% of the 1 PFLOP sparse figure and about 33% of the roughly 0.5 PFLOP dense one.",
      note: ["Vendor-reported", "Measured by NVIDIA (2025-10-24), not independently reproduced. Later updates are vendor-reported too: llama.cpp about 35% faster on average (2026-01) and vLLM with NVFP4 + MTP up to 2.6× for Qwen3.6-35B (2026-06). The 16% uses 2 FLOPs per parameter per token (illustrative)."],
    },
    {
      name: "Link units", tag: "Scale out",
      title: "Link 2–8 units over ConnectX-7 and split the model into a pipeline",
      copy: (c) => {
        const r = spark(c);
        const here = r.units === 1
          ? (r.fits ? "With one unit the model already fits; extra units would serve other requests." : "With one unit, 405B does not fit: pick 2 or 4 units.")
          : `${r.units} units pool ${r.pool} GB, so ${r.m.name} ${r.fits ? "fits as " + r.units + " pipeline stages of about " + gb(r.m.weights / r.units) + " each" : "still does not fit"}.`;
        return `Each unit has a ConnectX-7 NIC with two QSFP ports at 200 GbE: two units connect with one cable, more go through a switch. NVIDIA's playbook covers 2–4 units and NVIDIA Sync supports clusters of up to 8 (2026-12-01). 200 GbE is about 25 GB/s, an order of magnitude below the 273 GB/s inside a unit, so pipeline parallelism, which sends one small activation per stage boundary, suits the link better than tensor parallelism, which talks at every layer. ${here} NVIDIA PAIR is different: it spreads separate requests across units and does not pool memory.`;
      },
      note: ["Inference, not a benchmark", "Pipeline stages run one after another, so at batch 1 linking units adds memory, not decode speed: 405B stays near 273 ÷ 202.5 ≈ 1.3 tok/s (illustrative). The link carries activations, not weights."],
    },
    {
      name: "Buy?", tag: "Trade-off",
      title: "Good for building and private work, bad for serving crowds",
      copy: "Price: US$3,999 at launch, US$4,699 from February 2026 (NVIDIA cited tight global memory supply) and US$6,950 for the 4 TB Founders Edition (list price at marketplace.nvidia.com, checked 2026-12). A 64 GB DGX Spark with the same GB10 and software, good for about 100B parameters per unit, launched on 2026-10-23 from US$4,999 through OEMs only. Good fits: 70B–200B 4-bit models for development, LoRA and QLoRA fine-tuning, CUDA, NVFP4 or vLLM code that moves unchanged to the data center, data that must stay on site, and MoE agents. Bad fits: high-concurrency serving, fast decode on big dense models, pre-training, and small models (14B or less), where a gaming GPU is usually faster and cheaper.",
      note: ["Prices change", "List price at marketplace.nvidia.com, checked 2026-12; the date of the move to US$6,950 is not confirmed. The small-model comparison is an inference, not a measurement."],
    },
    {
      name: "Recap", tag: "Recap",
      title: "Big fridge, medium stove: size by memory, speed by bandwidth",
      copy: "Fit = parameters × bytes against 128 GB per unit. Decode ceiling = 273 GB/s ÷ bytes read per token, which is why MoE models shine and 70B dense crawls. Prefill is compute-bound and fast, but still well below the sparse peak. When a model does not fit, link units over 200 GbE with pipeline parallelism, and treat the box as a desk-side copy of the data center, not a production server. Click an object to revisit its step.",
      note: ["Rule of thumb", "tok/s ≤ 273 ÷ (active parameters × bytes per parameter). Check the sparse or dense label before comparing any FLOPS figure."],
    },
  ];

  function sparkSheet(c, r) {
    const m = r.m;
    switch (c.step) {
      case 0: return ["DGX Spark", [["Chip", "GB10 Grace Blackwell"], ["Memory", "128 GB unified"], ["Size", "150 × 150 × 50.5 mm"], ["Power", "240 W adapter"], ["Software", "DGX OS · CUDA · NGC", "pass"]]];
      case 1: return ["The kitchen", [["Fridge (memory)", "128 GB"], ["Stove (FP4, sparse)", "1 PFLOP"], ["Stove (FP4, dense)", "not published"], ["Corridor", "273 GB/s", "stop"]]];
      case 2: return ["GB10 Superchip", [["CPU", "20 Arm cores"], ["GPU", "Blackwell · 6,144 CUDA"], ["Link", "NVLink-C2C"], ["Memory", "128 GB LPDDR5x"], ["Bus", "256-bit · 273 GB/s", "kv"]]];
      case 3: return ["Weights = params × bytes", [["Model", m.name], ["FP4", m.math], ["Weights", "≈ " + gb(m.weights)], [r.fits ? "128 − " + m.weights : "Short by", r.fits ? "= " + gb(r.left) + " left" : gb(-r.left), r.fits ? "pass" : "stop"]]];
      case 4: return ["Decode ceiling, batch 1", [["Read per token", r.fits ? gb(m.read) : "does not fit"], ["Bandwidth", "273 GB/s"], ["Ceiling", r.fits ? "≈ " + tok(r.ceiling) + " tok/s" : "—", r.fits ? "kv" : "stop"], ["MoE GPT-OSS-120B", "2.7 GB → ≈ 101"]]];
      case 5: return ["Prefill vs peak", [["Llama 3.1 8B prefill", "10,257 tok/s"], ["× 2 × 8B FLOP", "≈ 164 TFLOP/s"], ["÷ 1 PFLOP sparse", "≈ 16%", "work"]]];
      case 6: return ["Link arithmetic", [["Inside a unit", "273 GB/s"], ["ConnectX-7 200 GbE", "≈ 25 GB/s", "stop"], ["Units · pooled", r.units + " · " + r.pool + " GB"], [m.name, r.fits ? (r.units > 1 ? "≈ " + gb(m.weights / r.units) + " per unit" : "fits on one") : "does not fit", r.fits ? "pass" : "stop"]]];
      case 7: return ["Price history", [["Launch", "US$3,999"], ["From 2026-02", "US$4,699"], ["List price, 2026-12", "US$6,950", "work"], ["64 GB model (OEM)", "from US$4,999"]]];
      default: return ["Takeaways", [["Fit", "params × bytes ≤ 128 GB"], ["Decode", "273 ÷ bytes per token", "kv"], ["Prefill", "≈ 16% of sparse peak"], ["Too big", "link units, pipeline"], ["Role", "desk copy of the DC", "pass"]]];
    }
  }

  // Screen positions (u, v) of each object's footprint centre: wide desktop and portrait phone.
  const SPOS = {
    wide: { person: [-450, 230], desk: [-290, 190], col: [-30, 210], chip: [260, 140], hall: [280, 60], bars: [-500, -120], barW: 300, crowd: [[-20, 330], [100, 290], [220, 330]] },
    narrow: { person: [-190, -150], desk: [20, -130], col: [-110, 230], chip: [130, 330], hall: [90, 290], bars: [-250, -240], barW: 480, crowd: [[-210, 150], [-120, 130], [-200, 250]] },
  };
  const COL_K = 1.25; // column height per GB (128 GB = 160 units)

  function drawColumn(p, box, r, s, link) {
    // The "fridge": one unit's 128 GB drawn as a column. Weights fill from the bottom; free memory is
    // left for the KV cache and the OS; anything that does not fit sticks out in red.
    const filled = s >= 3;
    const wH = filled ? Math.max(6, Math.min(r.m.weights, 128) * COL_K) : 0;
    const over = filled && !r.fits ? (r.m.weights - 128) * COL_K : 0;
    const base = 10;
    p.block({ key: "col-base", ...box, h: base, tone: "ink", sig: "colbase" });
    if (wH) p.block({ key: "col-w", ...box, x: box.x + 8, y: box.y + 8, w: box.w - 16, d: box.d - 16, z: base, h: wH, tone: s === 4 ? "active" : "weights", sig: "colw" + c4(r) + s });
    const freeH = 128 * COL_K - wH;
    if (freeH > 0) p.block({ key: "col-free", ...box, x: box.x + 8, y: box.y + 8, w: box.w - 16, d: box.d - 16, z: base + wH, h: freeH, tone: filled ? "glass" : "kv", label: filled ? null : ["128 GB"], fs: 14, link, sig: "colf" + filled + freeH.toFixed(1) });
    if (over) p.block({ key: "col-over", ...box, x: box.x + 8, y: box.y + 8, w: box.w - 16, d: box.d - 16, z: base + wH, h: over, tone: "stop", sig: "colo" + over.toFixed(1) });
    return { top: topOf(box, base + 128 * COL_K + over), wTop: topOf(box, base + Math.max(wH, 6)), side: [box.x + box.w, box.y + box.d / 2, base + 128 * COL_K * 0.5] };
  }
  const c4 = (r) => r.m.name + r.units;

  function drawSpark(p, c) {
    const s = c.step, r = spark(c), m = r.m;
    const Q = p.narrow ? SPOS.narrow : SPOS.wide;
    const sig = (k) => [k, s, c.model, c.units].join("|");
    const showPerson = s <= 1 || s === 7 || s === 8;
    const showDesk = s !== 5 && s !== 6;
    const showCol = s >= 1 && s <= 5 || s === 8;
    const showChip = s >= 1 && s <= 5 || s === 8;
    const recap = s === 8;

    const person = put(...Q.person, 40, 40);
    const desk = put(...Q.desk, 120, 120);
    // Step 6 moves the memory and the chip right to make room for the benchmark bars.
    const shift = s === 5 && !p.narrow ? 100 : 0, drop = s === 5 && p.narrow ? 60 : 0;
    const col = put(Q.col[0] + shift, Q.col[1] + drop, 120, 120);
    const chipBox = put(Q.chip[0] + shift * 0.7, Q.chip[1] + drop, 160, 160);
    const deskTop = topOf(desk, 48);

    if (showPerson) p.sprite({ key: "you", kind: "person", ...person, label: "You", tone: "kv", sig: "you" });
    if (showPerson && showDesk) {
      quiet(p.wire({ key: "w-you", path: [topOf(person, 40), deskTop], state: s === 0 ? "flow" : "idle", sig: "wyou" + (s === 0) }));
    }
    if (showDesk) {
      const deskTone = s === 0 ? "active" : s === 7 ? "pass" : "base";
      p.sprite({ key: "desk", kind: "desktop", ...desk, h: 48, tone: deskTone, state: s === 0 || s === 7 ? "busy" : "idle", label: "DGX Spark", fs: 13, link: s === 0 ? undefined : 1, sig: "desk" + deskTone });
    }
    // Step 1 and 8: the same software stack runs in the data center.
    if (s === 0 || s === 7) {
      const hall = put(...Q.hall, 240, 160);
      p.sprite({ key: "hall", kind: "datahall", ...hall, h: 80, tone: s === 7 ? "pass" : "base", label: "DGX Cloud", fs: 13, sig: "hall" + s });
      quiet(p.wire({ key: "w-hall", path: [deskTop, topOf(hall, 80)], state: s === 7 ? "flow" : "soft", sig: "whall" + s }));
      p.flow({ path: [deskTop, topOf(hall, 80)], tone: "pass", count: 2, period: 2600 });
      p.pill({ key: "p-same", at: topOf(hall, 80), dx: p.narrow ? 0 : -40, dy: -70, text: s === 0 ? ["Same DGX OS, CUDA,", "NGC containers"] : ["Good fit: build here,", "deploy there unchanged"], tone: "pass", fs: 13, sig: sig("psame") });
    }
    let C = null;
    if (showCol) C = drawColumn(p, col, r, s, recap ? 4 : undefined);
    if (showChip) {
      const hot = s === 5;
      p.sprite({ key: "gb10", kind: "chip", ...chipBox, h: 24, tone: hot ? "active" : "ink", state: hot || s === 4 ? "busy" : "idle", label: "GB10", fs: 13, link: recap ? 3 : undefined, sig: "gb10" + hot + s });
      if (s >= 2) {
        // Two dies on the package: the Arm CPU and the Blackwell GPU, joined by NVLink-C2C.
        p.block({ key: "die-cpu", x: chipBox.x + 20, y: chipBox.y + 24, z: 24, w: 52, d: 112, h: 14, tone: "kv", top: "CPU", fs: 12, sig: "diecpu" });
        p.block({ key: "die-gpu", x: chipBox.x + 88, y: chipBox.y + 24, z: 24, w: 52, d: 112, h: 14, tone: "active", top: "GPU", fs: 12, sig: "diegpu" });
      }
    }
    const chipTop = topOf(chipBox, 38);
    if (C && showChip) {
      const live = s === 1 || s === 4 || s === 5;
      quiet(p.wire({ key: "w-mem", path: [C.side, chipTop], state: live ? "kv" : "idle", width: "wide", sig: "wmem" + live }));
      if (s === 1) {
        p.pill({ key: "p-fridge", at: C.top, dx: p.narrow ? 0 : -110, dy: -40, text: ["Big fridge", "128 GB"], tone: "kv", fs: 13, sig: "pfridge" });
        p.pill({ key: "p-stove", at: chipTop, dx: p.narrow ? 0 : 40, dy: -90, text: ["Medium stove", "1 PFLOP FP4 sparse"], tone: "active", fs: 13, sig: "pstove" });
        p.flow({ path: [C.side, chipTop], tone: "kv", count: 3, period: 2400 });
      }
      if (s === 2) p.pill({ key: "p-bus", at: chipTop, dx: p.narrow ? 0 : 30, dy: -100, text: ["128 GB LPDDR5x", "256-bit · 273 GB/s"], tone: "kv", fs: 13, sig: "pbus" });
      if (s === 3) {
        p.gauge({ key: "g-used", at: C.top, dx: p.narrow ? 0 : -60, dy: -40, label: "Weights", value: Math.min(m.weights, 128), max: 128, text: gb(m.weights) + (r.fits ? "" : " > 128"), tone: r.fits ? "auto" : "stop", sig: sig("gused") });
      }
      if (s === 4) {
        p.flow({ path: [C.wTop, C.side, chipTop], tone: "weights", count: m.moe ? 1 : 4, period: m.moe ? 1300 : 2600 });
        p.gauge({ key: "g-bus", at: chipTop, dx: p.narrow ? 0 : 20, dy: -100, label: "Bus", value: 100, text: "273 GB/s", tone: "stop", sig: sig("gbus") });
        p.pill({ key: "p-read", at: C.top, dx: p.narrow ? 0 : -110, dy: -40, text: r.fits ? ["Reads " + gb(m.read), "per token"] : ["Does not fit", "on one unit"], tone: r.fits ? "kv" : "stop", fs: 13, sig: sig("pread") });
      }
      if (s === 5) p.gauge({ key: "g-peak", at: chipTop, dx: p.narrow ? 0 : 20, dy: -100, label: "Prefill vs sparse peak", value: 16, text: "≈ 16%", tone: "work", sig: "gpeak" });
    }
    // Step 6: NVIDIA's published table as bars (decode tok/s), vendor-reported.
    if (s === 5) {
      const [bx, by] = Q.bars, full = Q.barW;
      SPARK_TABLE.forEach(([name, engine, pre, dec], i) => {
        const y = by + i * (p.narrow ? 52 : 60);
        const mine = m.measured && m.measured[0] === name;
        p.caption({ key: "mb-l" + i, at: [bx, y - 8], text: name + " · " + int(pre) + " / " + dec, fs: 13, anchor: "start", tone: mine ? "active" : undefined, sig: "mbl" + i + mine });
        p.rect({ key: "mb" + i, x: bx, y, w: Math.max(8, full * dec / 90), h: 16, tone: mine ? "active" : "kv", sig: "mb" + i + mine });
      });
      p.caption({ key: "mb-note", at: [bx, by + 5 * (p.narrow ? 52 : 60) - 6], text: "prefill / decode tok/s · vendor-reported", fs: 13, anchor: "start", tone: "kv", sig: "mbnote" });
    }
    // Step 7: linked units.
    if (s === 6) {
      const n = r.units;
      const wide = { 1: [[-90, 190]], 2: [[-230, 190], [130, 190]], 4: [[-350, 230], [-130, 230], [90, 230], [310, 230]] };
      const tall = { 1: [[0, 60]], 2: [[0, -100], [0, 220]], 4: [[-120, -100], [120, -100], [-120, 260], [120, 260]] };
      const size = n === 4 ? 80 : 120;
      const spots = (p.narrow ? tall : wide)[n].map(([u, v]) => put(u, v, size, size));
      const tops = spots.map((b) => topOf(b, n === 4 ? 36 : 48));
      const shard = r.fits && n > 1 ? m.weights / n : r.fits ? m.weights : m.weights / n;
      spots.forEach((b, i) => {
        const stage = r.fits && n > 1 ? "Stage " + (i + 1) : "Unit " + (i + 1);
        p.sprite({ key: "u" + i, kind: "desktop", ...b, h: n === 4 ? 36 : 48, tone: r.fits ? (i === 0 ? "active" : "base") : "stop", state: r.fits ? "busy" : "hot", label: stage, fs: 13, sig: sig("u" + i) });
        p.gauge({ key: "gu" + i, at: tops[i], dx: 0, dy: n === 4 ? -64 : -70, label: n === 4 ? "" : "Holds", value: Math.min(shard, 128), max: 128, text: r.fits || n > 1 ? gb(shard) : gb(m.weights) + " > 128", tone: shard > 128 ? "stop" : "auto", sig: sig("gu" + i) });
      });
      if (n === 2) {
        quiet(p.wire({ key: "w-link", path: [tops[0], tops[1]], state: "flow", width: "wide", sig: "wlink2" }));
        p.flow({ path: [tops[0], tops[1]], tone: "active", count: 2, period: 1800 });
        p.pill({ key: "p-link", at: [(tops[0][0] + tops[1][0]) / 2, (tops[0][1] + tops[1][1]) / 2, 48], dx: 0, dy: p.narrow ? 0 : 70, text: ["QSFP cable · 200 GbE", "≈ 25 GB/s"], tone: "dark", fs: 13, sig: "plink2" });
      }
      if (n === 4) {
        const sw = put(p.narrow ? 0 : -20, p.narrow ? 80 : 60, 120, 40);
        const swTop = topOf(sw, 20);
        p.sprite({ key: "sw", kind: "switch", ...sw, h: 20, tone: "pass", label: null, sig: "sw4" });
        tops.forEach((t, i) => quiet(p.wire({ key: "w-sw" + i, path: [t, swTop], state: "flow", sig: "wsw" + i })));
        for (let i = 0; i < 3; i += 1) p.flow({ path: [tops[i], swTop, tops[i + 1]], tone: "active", count: 1, period: 2100 + i * 200 });
        p.pill({ key: "p-link", at: swTop, dx: p.narrow ? 0 : 0, dy: -70, text: ["200 GbE switch", "≈ 25 GB/s per unit"], tone: "dark", fs: 13, sig: "plink4" });
      }
      if (n === 1) p.pill({ key: "p-link", at: tops[0], dx: p.narrow ? 0 : 200, dy: -60, text: r.fits ? ["One unit is enough", "for " + m.name] : ["405B needs", "2 or more units"], tone: r.fits ? "pass" : "stop", fs: 13, sig: sig("plink1") });
    }
    // Step 8: the bad fit, a crowd of users hitting one box.
    if (s === 7) {
      const crowd = Q.crowd.map(([u, v]) => put(u, v, 40, 40));
      crowd.forEach((b, i) => p.sprite({ key: "crowd" + i, kind: "person", ...b, tone: "work", state: "busy", sig: "crowd" + i }));
      const ct = topOf(crowd[0], 40);
      quiet(p.wire({ key: "w-crowd", path: [ct, deskTop], state: "stop", sig: "wcrowd" }));
      p.flow({ path: [ct, deskTop], tone: "stop", count: 4, period: 1500 });
      const [cx, cy] = p.narrow ? ct : topOf(crowd[crowd.length - 1], 40);
      p.pill({ key: "p-bad", at: [cx, cy, 30], dx: p.narrow ? 0 : 180, dy: p.narrow ? 0 : 20, text: ["Bad fit: many users,", "273 GB/s ceiling"], tone: "stop", fs: 13, sig: "pbad" });
    }
    if (recap) {
      if (C) p.pill({ key: "p-r1", at: C.top, dx: p.narrow ? 0 : -110, dy: -40, text: ["Fit: params × bytes"], tone: "kv", fs: 13, sig: "pr1" });
      p.pill({ key: "p-r2", at: chipTop, dx: p.narrow ? 0 : 40, dy: -90, text: ["Decode: 273 ÷ bytes/token"], tone: "active", fs: 13, sig: "pr2" });
    }

    const [title, rows] = sparkSheet(c, r);
    const corner = [3, 4, 5, 6].includes(s) ? "tr" : "tl";
    p.card({ key: "sheet", title, rows, corner, sig: "sheet" + s + c.model + r.units });
  }

  L["dgx-spark"] = {
    id: "dgx-spark",
    title: "DGX Spark: a data center on your desk",
    goal: "Size models for 128 GB of unified memory, estimate decode speed from 273 GB/s, read NVIDIA's own benchmark table, and see when to link several units.",
    viewBox: "-520 -250 1040 580",
    compactViewBox: "-280 -260 560 740",
    legend: [["Weights", "#c4603f"], ["Memory / KV room", "#356283"], ["Does not fit", "#9f2b26"], ["Software path", "#2e7556"]],
    toggles: [
      { id: "model", label: "Model", steps: [3, 4, 5, 6, 7, 8], options: [["m8", "8B dense FP4"], ["m70", "70B dense FP4"], ["oss", "GPT-OSS-120B MoE"], ["m405", "405B dense FP4 (two units)"]] },
      { id: "units", label: "Units linked", steps: [6, 7, 8], options: [["1", "1"], ["2", "2"], ["4", "4"]] },
    ],
    steps: sparkSteps,
    status: (c) => { const r = spark(c); return `DGX Spark · ${SPARK_NAMES[c.step]}` + (c.step >= 3 ? ` · ${r.m.name} FP4 · ${r.units} unit${r.units > 1 ? "s" : ""}` : ""); },
    draw: drawSpark,
    readouts(c) {
      const r = spark(c), s = c.step, m = r.m;
      const fit = s < 3 ? "—" : r.fits ? `Yes · ${gb(m.weights).replace(" GB", "")} of ${r.pool} GB` : `No · needs ${gb(m.weights)}`;
      const dec = s < 2 ? "—" : s < 4 ? "≤ 273 GB/s ÷ bytes" : r.fits ? `≈ ${tok(r.ceiling)} tok/s` : "— (does not fit)";
      const left = s === 0 ? "—" : s < 3 ? "128 GB" : r.fits ? `${gb(r.left)} of ${r.pool} GB` : `short by ${gb(-r.left)}`;
      const measured = s < 5 ? "—" : m.measured ? `${m.measured[0]}: ${m.measured[1]} tok/s` : "not in NVIDIA's table";
      return [
        ["Fits?", fit, s >= 3 ? (r.fits ? "pass" : "stop") : null],
        ["Decode ceiling", dec],
        ["Memory left", left],
        ["Model (FP4)", s < 3 ? "—" : `${m.name} · ${m.params} params`],
        ["Units linked", s < 6 ? "1 (linking in step 7)" : `${r.units} · ${r.pool} GB pooled`, "log"],
        ["Measured decode (vendor-reported)", measured],
      ];
    },
    quiz: [
      {
        q: "One DGX Spark runs a 70B dense model in FP4 at batch 1. Roughly what is the decode ceiling?",
        options: ["≈ 7.8 tok/s", "≈ 68 tok/s", "≈ 1,000 tok/s"],
        answer: 0,
        why: "70B × 0.5 byte = 35 GB read per token; 273 GB/s ÷ 35 GB ≈ 7.8 tok/s. The Tensor Cores are not the limit; the memory bus is.",
      },
      {
        q: "Two units are linked at 200 GbE (about 25 GB/s). Which way of splitting a model that does not fit usually suits the link better?",
        options: ["Pipeline parallel: whole layers per unit, one activation per stage boundary", "Tensor parallel: every layer split, communicating at every layer", "NVIDIA PAIR, because it pools the memory of both units"],
        answer: 0,
        why: "The link is about 10× slower than memory inside a unit, so the split that talks least wins. PAIR spreads separate requests and does not pool memory.",
      },
    ],
    sources: [SRC.sparkHw, SRC.sparkOs, SRC.sparkPerf, SRC.gptoss, SRC.sparkLlama, SRC.sparkVllm, SRC.sparkLink, SRC.spark8, SRC.sparkPair, SRC.sparkStore, SRC.sparkPrice, SRC.spark64, SRC.gb300],
  };

  /* ================================================================== AI hardware 2026 */
  const GB300 = { name: "GB300 NVL72", hbm: "20 TB HBM3e · 576 TB/s", fp: "1,080 PF FP4 dense" };
  const HW = {
    nvidia: {
      short: "NVIDIA Rubin", system: "Vera Rubin NVL72", tag: "Rubin NVL72", kind: "rack", chip: "Rubin GPU", chips: "72 Rubin GPUs + 36 Vera CPUs",
      hbm: 288, hbmText: "288 GB HBM4 · 19.2 TB/s", rackMem: "20.7 TB HBM4 · 1,400 TB/s",
      compute: "2,520 PF FP4 dense", computeNote: "3,600 PF NVFP4 sparse (inference) · 2,520 PF dense (training)",
      up: "3 TB/s per GPU · 216 TB/s rack", fabric: "NVLink 6", switchName: "NVLink 6",
      status: "Shipping and ramping (results, 2026-11-17)",
      key: ["20.7 TB · 1,400 TB/s", "288 GB · 19.2 TB/s", "2,520 PF FP4 dense", "3 TB/s per GPU", "256 LPUs per rack"],
      prefill: "Rubin GPUs", decode: "Groq 3 LPX", decodeLabel: ["Groq 3", "LPX"], decodeWhat: "256 LP30 LPUs per rack", decodeStatus: "full production, 2026-08",
    },
    amd: {
      short: "AMD Helios", system: "Helios rack", tag: "Helios", kind: "rack", chip: "MI455X", chips: "72 MI455X GPUs",
      hbm: 432, hbmText: "432 GB HBM4 · 23.3 TB/s", rackMem: "31 TB HBM4 · 1.7 PB/s",
      compute: "2.9 EF FP4 dense", computeNote: "2.9 EF FP4 dense per rack · 40.3 PF MXFP4 per GPU",
      up: "3.6 TB/s per GPU · 260 TB/s rack", fabric: "UALink over Ethernet", switchName: "UALoE",
      status: "MI450 series launched Q3 2026; Helios ramp in Q4",
      key: ["31 TB · 1.7 PB/s", "432 GB · 23.3 TB/s", "2.9 EF FP4 dense", "3.6 TB/s per GPU", "P/D split in software"],
      prefill: "Helios", decode: null, decodeWhat: "no separate decode chip in our sources", decodeStatus: "",
    },
    google: {
      short: "Google TPU", system: "Ironwood pod", tag: "Ironwood pod", kind: "datahall", chip: "TPU 8i", chips: "9,216 Ironwood chips per pod",
      hbm: 288, hbmText: "TPU 8i: 288 GB HBM + 384 MB SRAM", rackMem: "per-pod memory not in our sources",
      compute: "42.5 EF per pod", computeNote: "42.5 EF per Ironwood pod; the product page does not state the precision",
      up: "Ironwood: 9,216 chips per pod", fabric: "ICI", switchName: "ICI fabric",
      status: "Ironwood GA; 8th-gen TPUs coming soon",
      key: ["9,216 chips per pod", "288 GB + 384 MB SRAM", "42.5 EF, precision n/a", "8i ICI: 19.2 Tb/s", "384 MB SRAM + 288 GB"],
      prefill: "Ironwood", decode: "TPU 8i", decodeLabel: ["TPU", "8i"], decodeWhat: "288 GB HBM + 384 MB SRAM", decodeStatus: "coming soon",
    },
    aws: {
      short: "AWS Trainium", system: "Trn3 UltraServer", tag: "UltraServer", kind: "rack", chip: "Trainium3", chips: "up to 144 Trainium3 chips",
      hbm: 144, hbmText: "144 GiB HBM3e · 4.9 TB/s", rackMem: "20.7 TB HBM3e · 706 TB/s",
      compute: "362 PF FP8 (sparsity unstated)", computeNote: "2.52 PF MXFP8 per chip (AWS Neuron docs: 2,517 TFLOPS), 362 PF per UltraServer; listed without a sparse label (AWS labels its sparse figures separately)",
      up: "2 TB/s per chip · up to 144", fabric: "NeuronLink-v4", switchName: "NeuronSwitch",
      status: "Trn3 GA; Trainium4 planned for 2027",
      key: ["20.7 TB · 706 TB/s", "144 GiB · 4.9 TB/s", "2.52 PF MXFP8 per chip", "2 TB/s per chip", "SRAM chip + Trainium3"],
      prefill: "Trainium3", decode: "Trainium3SR", decodeLabel: ["Trainium", "3SR"], decodeWhat: "Trn3 + SRAM-based chip", decodeStatus: "preview, 2026-12-01",
    },
  };
  const HBM_ROWS = [["nvidia", "Rubin GPU", 288, "19.2 TB/s"], ["amd", "MI455X", 432, "23.3 TB/s"], ["google", "TPU 8i (coming soon)", 288, "bw not listed"], ["aws", "Trainium3", 144, "4.9 TB/s"]];
  const FLOP_ROWS = [["nvidia", "Rubin NVL72 · NVFP4 sparse", 3600, "ghost"], ["nvidia", "Rubin NVL72 · NVFP4 dense", 2520, "dense"], ["amd", "Helios · FP4 dense", 2900, "dense"], ["gb300", "GB300 NVL72 · FP4 dense", 1080, "dense"]];
  const TOP5 = [["LineShine · CPU only", 2.198], ["El Capitan", 1.809], ["Frontier", 1.353], ["Aurora", 1.012], ["JUPITER Booster", 1.0]];
  const HW_NAMES = ["Rack", "2026 racks", "HBM", "FLOPS", "Scale-up", "Inference chips", "TOP500", "Desk tier", "Recap"];

  const hwSteps = [
    {
      name: "Rack", tag: "Big picture",
      title: "The rack is the new computer",
      copy: "A frontier model no longer fits one server, so vendors sell a whole rack as one machine. GB300 NVL72, shipping today, joins 72 Blackwell Ultra GPUs and 36 Grace CPUs with NVLink at 130 TB/s, so any GPU reads any other GPU's memory as one scale-up domain: 20 TB of HBM in total at up to 576 TB/s. Serving tricks such as wide expert parallelism are designed for exactly this kind of rack. Its FP4 rating is 1,440 PF with sparsity and 1,080 PF dense.",
      note: ["Read every FLOPS figure twice", "Which precision (FP4, FP8, FP64)? Sparse or dense? GB300 NVL72: 1,440 PF FP4 sparse, 1,080 PF FP4 dense."],
    },
    {
      name: "2026 racks", tag: "Landscape",
      title: (c) => `2026's new scale-up systems: ${HW[c.vendor].system}`,
      copy: (c) => {
        const v = HW[c.vendor];
        const more = {
          nvidia: "Vera Rubin NVL72 keeps the 72-GPU rack shape (NVIDIA's current name; early roadmaps said NVL144) and is shipping and ramping, live at CoreWeave, Google Cloud, Azure, OCI and Nebius.",
          amd: "AMD's Helios rack packs 72 MI455X GPUs into one scale-up domain over UALink-over-Ethernet. AMD says Anthropic, Meta, Microsoft, OpenAI and Oracle Cloud Infrastructure already run workloads on the first Helios racks.",
          google: "Google builds pods instead of racks: an Ironwood (7th-generation TPU) pod links 9,216 liquid-cooled chips and is generally available. The 8th generation (8t for training, 8i for inference) is still listed as coming soon.",
          aws: "AWS's Trn3 UltraServer links up to 144 Trainium3 chips through NeuronSwitch-v1 and is generally available; Trainium4 is planned for 2027 with 10× the compute of Trainium3 (vendor claim).",
        }[c.vendor];
        return `${more} The building block is ${v.chips}. Status: ${v.status}.`;
      },
      note: ["Naming", "Vendors count differently: NVIDIA and AMD count GPUs per rack (72), Google counts chips per pod (9,216) and AWS chips per UltraServer (up to 144). Compare the domain size, not the marketing name."],
    },
    {
      name: "HBM", tag: "Memory",
      title: "HBM per chip sets how big a model shard and KV cache can be",
      copy: (c) => `Each accelerator sits next to stacks of high-bandwidth memory. In 2026 per-chip capacity ranges from 144 GiB (Trainium3, HBM3e) to 432 GB (MI455X, HBM4), and HBM4 pushes per-chip bandwidth to 19.2 TB/s (Rubin) and 23.3 TB/s (MI455X). ${HW[c.vendor].chip}: ${HW[c.vendor].hbmText}. Capacity decides how many GPUs one model needs; bandwidth decides how fast each decode step can read weights and KV cache.`,
      note: ["Schematic package", "The drawing shows a die with HBM stacks around it, not the real stack count (MI455X lists 12 stacks). The Google row uses TPU 8i; the TPU lesson covers Ironwood (TPU7x), whose spec page lists 192 GiB of HBM per chip. AMD's MI455X page compares against \"Vera Rubin 288GB · 22.0 TB/s\", while NVIDIA's own page lists 19.2 TB/s; this lesson uses NVIDIA's figure for NVIDIA's part."],
    },
    {
      name: "FLOPS", tag: "Read the label",
      title: "Compare dense with dense: Rubin's 2,520 PF vs Helios's 2.9 EF",
      copy: (c) => `Vendors headline their biggest number. Vera Rubin NVL72's 3,600 PF NVFP4 is a sparse inference figure; its dense figure is 2,520 PF. AMD's Helios rack is rated 2.9 EF of dense FP4 (72 × 40.3 PF MXFP4). Dense against dense, Helios is about 15% higher on paper; sparse Rubin against dense Helios would wrongly flip the answer. ${c.vendor === "google" ? "Google's 42.5 EF per Ironwood pod covers 9,216 chips and the page does not state the precision, so it cannot be placed on this chart." : c.vendor === "aws" ? "AWS rates Trainium3 at 2.52 PF FP8 per chip (362 PF per UltraServer) without saying dense or sparse, so it cannot be placed on this FP4 chart." : "Peak FLOPS are vendor ratings, not measured throughput."}`,
      note: ["Same precision, same sparsity, same scope", "Per GPU, Rubin is 50 PF NVFP4 sparse or 35 PF dense; MI455X is 40.3 PF MXFP4 dense. Never compare a sparse number with a dense one, a pod with a rack, or FP8 with FP4."],
    },
    {
      name: "Scale-up", tag: "Interconnect",
      title: (c) => `Scale-up bandwidth: ${HW[c.vendor].fabric}`,
      copy: (c) => {
        const t = {
          nvidia: "6th-generation NVLink gives each Rubin GPU 3 TB/s and the rack 216 TB/s (GB300 NVL72: about 1.8 TB/s per GPU, 130 TB/s per rack).",
          amd: "Each MI455X has 3.6 TB/s of bi-directional scale-up bandwidth over UALink over Ethernet (UALoE), 260 TB/s across the Helios rack.",
          google: "TPUs connect over Google's inter-chip interconnect (ICI): 9,216 Ironwood chips form one pod, and TPU 8i doubles ICI bandwidth to 19.2 Tb/s per chip.",
          aws: "Trainium3 uses NeuronLink-v4 through NeuronSwitch-v1, an all-to-all fabric with 2 TB/s per chip, across up to 144 chips.",
        }[c.vendor];
        return `Inside a scale-up domain, accelerators read each other's memory at near-memory speeds, which tensor and expert parallelism need at every layer. ${t} Outside the domain, traffic drops to the scale-out network, an order of magnitude slower, so engineers place the chattiest parallelism inside the domain.`;
      },
      note: ["Units", "TB/s is terabytes per second; Tb/s (TPU 8i's ICI) is terabits. Divide bits by 8 before comparing."],
    },
    {
      name: "Inference chips", tag: "Specialisation",
      title: "Inference chips mirror prefill/decode disaggregation in hardware",
      copy: (c) => {
        const v = HW[c.vendor];
        const t = {
          nvidia: "NVIDIA pairs Vera Rubin racks with Groq 3 LPX (256 LP30 LPUs per rack, in full production since 2026-08): Rubin GPUs handle large-context processing (prefill) while LPX accelerates latency-sensitive decode. Nebius adopted it first, and Dynamo 1.6 supports it.",
          amd: "Our sources list no separate AMD decode chip: Helios racks run both prefill and decode, and software (P/D disaggregation across GPU pools) does the split.",
          google: "Google's TPU 8i is built for inference and reinforcement learning, with 288 GB of HBM and 384 MB of on-chip SRAM to keep large KV caches on silicon. It is listed as coming soon; Ironwood, which covers both training and inference, is the TPU available today.",
          aws: "AWS's Trainium3SR (limited preview since 2026-12-01) pairs Trainium3 with a new SRAM-based chip, because even the fastest HBM limits how fast a model can generate tokens.",
        }[c.vendor];
        return `Prefill is compute-bound and decode is bandwidth-bound, so serving software already runs them on separate GPU pools. 2026 hardware does the same: big on-chip SRAM or special decode silicon for token generation, big compute for the prompt. ${t}`;
      },
      note: ["Same idea, two layers", "Software disaggregation (separate prefill and decode workers) and hardware specialisation (Groq 3 LPX, Trainium3SR, TPU 8i) solve the same mismatch. Rubin CPX, a long-context prefill part, is not on NVIDIA's latest POD product list (unconfirmed)."],
    },
    {
      name: "TOP500", tag: "Benchmarks",
      title: "TOP500 November 2026: the #1 machine is a CPU system, and HPL is FP64",
      copy: "LineShine, at China's National Supercomputing Centre in Shenzhen, stays #1 with 2.198 EF on HPL; it entered in June 2026 and is the first Chinese #1 since Sunway TaihuLight in 2017. It uses 304-core LX2 CPUs and the LingQi interconnect, no GPUs. El Capitan (1.809 EF), Frontier (1.353), Aurora (1.012) and JUPITER Booster (1.000, Europe's first exascale system) follow. HPL measures FP64, so an exaflop here is not the same unit as a rack's FP4 'exaflops'.",
      note: ["Do not mix units", "2.198 EF FP64 (HPL, measured) and 2.9 EF FP4 dense (Helios, peak rating) differ in precision and in measured vs peak. Rankings in AI and in HPL answer different questions."],
    },
    {
      name: "Desk tier", tag: "Desktop",
      title: "The desk tier: DGX Station, Mac Studio M5 Ultra, Strix Halo, DGX Spark",
      copy: "Below the rack sits a desk tier, and memory bandwidth separates it. DGX Station (GB300) pairs 252 GB of HBM3e at 7.1 TB/s with 496 GB of LPDDR5X, 748 GB coherent; partners ship it, without a public NVIDIA price. Mac Studio M5 Ultra offers up to 512 GB of unified memory at 1.2 TB/s from US$5,499, with MLX and llama.cpp but no CUDA. AMD Ryzen AI Max+ 395 (Strix Halo) gives x86 and ROCm with up to 128 GB at 256 GB/s. DGX Spark has 128 GB at 273 GB/s and the full CUDA stack.",
      note: ["Sparse again", "DGX Station's 'up to 20 PF FP4' follows NVIDIA's convention that Tensor Core figures include sparsity unless noted. The decode ceiling of each box scales with its bandwidth: 7.1 TB/s vs 273 GB/s is about 26×."],
    },
    {
      name: "Recap", tag: "Recap",
      title: "Racks, memory, labels and specialised chips",
      copy: (c) => `The rack (or pod) is the unit of compute: ${HW[c.vendor].system} for ${HW[c.vendor].short}. HBM4 sets capacity and speed per chip; scale-up fabrics set how far tensor and expert parallelism can stretch. Always compare dense with dense, FP4 with FP4, rack with rack. Inference silicon (Groq 3 LPX, Trainium3SR, TPU 8i) splits prefill and decode the way software already does. TOP500's FP64 crown is a different contest, and the desk tier trades bandwidth for price. Click an object to revisit its step.`,
      note: ["One-line test", "Before quoting a number, say its precision, sparsity, scope (chip, rack, pod) and whether it is measured or a peak rating."],
    },
  ];

  function hwSheet(c) {
    const v = HW[c.vendor];
    switch (c.step) {
      case 0: return ["GB300 NVL72", [["GPUs + CPUs", "72 + 36 Grace"], ["HBM3e", "20 TB · 576 TB/s"], ["NVLink", "130 TB/s"], ["FP4 sparse", "1,440 PF", "stop"], ["FP4 dense", "1,080 PF", "pass"]]];
      case 1: return [v.system, [["Domain", v.chips], ["Memory", v.rackMem], ["Compute", v.compute, "pass"], ["Status", v.status.split(";")[0]]]];
      case 2: return ["HBM per chip · " + v.chip, [["Capacity", v.hbm + " GB", "kv"], ["Detail", v.hbmText.replace(/^TPU 8i: /, "")], v.short === "Google TPU" ? ["Ironwood today (TPU7x)", "192 GiB per chip"] : ["vs GB300 NVL72", "20 TB per rack"]]];
      case 3: return ["Dense vs dense (FP4)", [["Rubin NVL72 sparse", "3,600 PF", "stop"], ["Rubin NVL72 dense", "2,520 PF"], ["Helios dense", "2,900 PF", "pass"], ["Helios ÷ Rubin (dense)", "≈ 1.15×"]]];
      case 4: return ["Scale-up · " + v.fabric, [["Per chip / domain", v.up, "pass"], ["GB300 NVL72", "≈ 1.8 TB/s · 130 TB/s"], ["Scale-out", "much slower", "work"]]];
      case 5: return ["Split by phase", [["Prefill (compute)", v.prefill], ["Decode (bandwidth)", v.decode ?? "same GPUs", v.decode ? "kv" : "work"], ["What", v.decodeWhat], ...(v.decodeStatus ? [["Status", v.decodeStatus]] : [])]];
      case 6: return ["TOP500 · Nov 2026", [["#1 LineShine", "2.198 EF FP64", "work"], ["Processors", "304-core LX2 CPUs"], ["Benchmark", "HPL = FP64"], ["Not comparable to", "FP4 rack ratings", "stop"]]];
      case 7: return ["Desk tier memory", [["DGX Station", "748 GB · 7.1 TB/s GPU", "pass"], ["Mac Studio M5 Ultra", "512 GB · 1.2 TB/s"], ["Strix Halo", "128 GB · 256 GB/s"], ["DGX Spark", "128 GB · 273 GB/s"]]];
      default: return ["Takeaways", [["Unit of compute", "rack / pod"], ["Per chip", "HBM GB · TB/s", "kv"], ["FLOPS", "dense vs dense", "stop"], ["Inference chips", "hardware P/D", "pass"], ["TOP500", "FP64 ≠ FP4"]]];
    }
  }

  function drawVendorSystem(p, key, box, v, opts = {}) {
    const kind = v.kind;
    const h = kind === "datahall" ? 90 : opts.h ?? 200;
    p.sprite({ key, kind, ...box, h, tone: opts.tone ?? "base", dim: opts.dim, state: opts.state ?? "busy", label: opts.label ?? v.tag, fs: 13, link: opts.link, sig: opts.sig ?? key + v.system + (opts.tone ?? "") });
    return topOf(box, h);
  }

  const HPOS = {
    wide: { person: [-460, 220], main: [-120, 160], old: [-330, 180], next: [80, 160], bars: [40, -60], barW: 400, pkg: [-260, 150], sw: [-20, 30], boards: [[-320, 70], [280, 70], [-180, 230], [140, 230]], pre: [-260, 170], dec: [100, 170], users: [[300, 230], [350, 200], [350, 260]], hall: [-260, 150], desk: [[-360, 170], [-150, 190], [40, 190], [230, 190]] },
    narrow: { person: [-190, 120], main: [40, 120], old: [-150, 20], next: [60, 220], bars: [-250, 190], barW: 470, pkg: [0, -40], sw: [0, 140], boards: [[-130, -40], [130, -40], [-130, 330], [130, 330]], pre: [-80, 40], dec: [80, 300], users: [[-120, 430], [-60, 460], [-180, 460]], hall: [0, -60], desk: [[-120, -80], [120, -80], [-120, 260], [120, 260]] },
  };

  function drawHw(p, c) {
    const s = c.step, v = HW[c.vendor];
    const Q = p.narrow ? HPOS.narrow : HPOS.wide;
    const sig = (k) => [k, s, c.vendor].join("|");
    const recap = s === 8;
    const box = (uv, w, d) => put(...uv, w, d);

    if (s === 0) {
      const rk = box(Q.main, 120, 120);
      const person = box(Q.person, 40, 40);
      p.sprite({ key: "you", kind: "person", ...person, tone: "kv", sig: "person" });
      const t = topOf(rk, 220);
      p.sprite({ key: "rack-gb300", kind: "rack", ...rk, h: 220, tone: "active", state: "busy", label: "GB300 NVL72", fs: 13, sig: "gb300a" });
      p.pill({ key: "p-dom", at: t, dx: p.narrow ? 0 : 150, dy: -10, text: ["72 GPUs, one", "NVLink domain"], tone: "active", fs: 13, sig: "pdom" });
    }
    if (s === 1) {
      const old = box(Q.old, 80, 80);
      const nb = v.kind === "datahall" ? box(Q.next, 240, 160) : box(Q.next, 120, 120);
      p.sprite({ key: "rack-gb300", kind: "rack", ...old, h: 150, tone: "base", dim: true, state: "idle", label: "GB300", fs: 13, sig: "gb300dim" });
      const t = drawVendorSystem(p, "sys", nb, v, { tone: "active", label: v.tag, sig: sig("sys") });
      quiet(p.wire({ key: "w-gen", path: [topOf(old, 150), t], state: "soft", sig: "wgen" }));
      p.pill({ key: "p-sys", at: t, dx: p.narrow ? 0 : 120, dy: -40, text: [v.chips, v.status.split(";")[0].replace(/ \(.*\)/, "")], tone: "active", fs: 13, sig: sig("psys") });
    }
    if (s === 2) {
      // A schematic package: die in the middle, HBM stacks around it.
      const pk = box(Q.pkg, 200, 200);
      p.sprite({ key: "pkg", kind: "chip", ...pk, h: 20, tone: "base", label: v.chip, fs: 13, sig: sig("pkg") });
      p.block({ key: "die", x: pk.x + 60, y: pk.y + 50, z: 20, w: 80, d: 100, h: 16, tone: "active", top: "die", fs: 12, sig: "die" });
      [[14, 30], [14, 110], [154, 30], [154, 110]].forEach(([dx, dy], i) => p.sprite({ key: "hbm" + i, kind: "hbm", x: pk.x + dx, y: pk.y + dy, z: 20, w: 32, d: 60, h: 34, tone: "kv", sig: "hbm" + i }));
      const t = topOf(pk, 40);
      p.flow({ path: [[pk.x + 30, pk.y + 60, 54], t], tone: "kv", count: 2, period: 1400 });
      p.flow({ path: [[pk.x + 170, pk.y + 140, 54], t], tone: "kv", count: 2, period: 1600 });
      const [bx, by] = Q.bars, full = Q.barW;
      HBM_ROWS.forEach(([id, name, cap, bw], i) => {
        const y = by + i * 62, mine = id === c.vendor;
        p.caption({ key: "hb-l" + i, at: [bx, y - 8], text: name + " · " + cap + " GB · " + bw, fs: 13, anchor: "start", tone: mine ? "kv" : undefined, sig: "hbl" + i + mine });
        p.rect({ key: "hb" + i, x: bx, y, w: full * cap / 432, h: 16, tone: mine ? "kv" : "track", sig: "hb" + i + mine });
      });
    }
    if (s === 3) {
      const a = box(p.narrow ? [-110, 0] : [-380, 170], 80, 80), b = box(p.narrow ? [110, 0] : [-200, 190], 80, 80);
      p.sprite({ key: "r-rubin", kind: "rack", ...a, h: 170, tone: c.vendor === "nvidia" ? "active" : "base", state: "busy", label: "Rubin", fs: 13, sig: "rr" + (c.vendor === "nvidia") });
      p.sprite({ key: "r-helios", kind: "rack", ...b, h: 170, tone: c.vendor === "amd" ? "active" : "base", state: "busy", label: "Helios", fs: 13, sig: "rh" + (c.vendor === "amd") });
      const [bx, by] = Q.bars, full = Q.barW;
      FLOP_ROWS.forEach(([id, name, pf, kind], i) => {
        const y = by + i * 62, mine = id === c.vendor;
        p.caption({ key: "fl-l" + i, at: [bx, y - 8], text: name + " · " + int(pf) + " PF", fs: 13, anchor: "start", tone: kind === "ghost" ? "stop" : mine ? "pass" : undefined, sig: "fll" + i + mine });
        p.rect({ key: "fl" + i, x: bx, y, w: full * pf / 3600, h: 16, tone: kind === "ghost" ? "track" : mine ? "active" : "kv", sig: "fl" + i + mine });
      });
      if (c.vendor === "google" || c.vendor === "aws") p.caption({ key: "fl-x", at: [bx, by + 4 * 62 - 6], text: c.vendor === "google" ? "Ironwood pod: 42.5 EF, precision n/a" : "Trn3: FP8, dense/sparse not stated", fs: 13, anchor: "start", tone: "stop", sig: sig("flx") });
    }
    if (s === 4) {
      const sw = box(Q.sw, 160, 40);
      const swTop = topOf(sw, 24);
      p.sprite({ key: "sw", kind: "switch", ...sw, h: 24, tone: "pass", state: "busy", label: v.switchName, fs: 12, sig: sig("sw") });
      Q.boards.forEach((uv, i) => {
        const bd = box(uv, 160, 120);
        const t = topOf(bd, 30);
        p.sprite({ key: "bd" + i, kind: "gpu-board", ...bd, h: 30, tone: "active", state: "busy", label: v.kind === "datahall" ? "TPU tray" : v.chip, fs: 12, sig: sig("bd" + i) });
        quiet(p.wire({ key: "w-bd" + i, path: [t, swTop], state: "flow", width: "wide", sig: "wbd" + i }));
        p.flow({ path: [t, swTop, topOf(box(Q.boards[(i + 1) % 4], 160, 120), 30)], tone: "active", count: 1, period: 2000 + i * 150 });
      });
      p.pill({ key: "p-up", at: swTop, dx: 0, dy: p.narrow ? -60 : -90, text: [v.fabric, v.up], tone: "pass", fs: 13, sig: sig("pup") });
    }
    if (s === 5) {
      const pre = box(Q.pre, 120, 120), dec = box(Q.dec, 120, 120);
      const pt = drawVendorSystem(p, "pre", pre, { ...v, kind: "rack" }, { h: 180, tone: "active", label: v.prefill, sig: sig("pre") });
      const decOn = Boolean(v.decode);
      p.sprite({ key: "dec", kind: decOn ? "rack" : "rack", ...dec, h: decOn ? 150 : 150, tone: decOn ? "kv" : "ghost", dim: !decOn, state: decOn ? "busy" : "off", label: decOn ? v.decode : "Same GPUs", fs: 13, sig: sig("dec") });
      const dt = topOf(dec, 150);
      quiet(p.wire({ key: "w-pd", path: [pt, dt], state: decOn ? "kv" : "soft", width: decOn ? "wide" : undefined, sig: sig("wpd") }));
      if (decOn) p.flow({ path: [pt, dt], tone: "kv", count: 3, period: 1600 });
      const users = Q.users.map((uv) => S.iso(...uv));
      users.forEach(([x, y], i) => p.person({ key: "user" + i, x, y, tone: "pass", sig: "user" + i }));
      const from = decOn ? dt : pt;
      quiet(p.wire({ key: "w-out", path: [from, [users[0][0], users[0][1], 20]], state: "flow", sig: sig("wout") }));
      p.flow({ path: [from, [users[0][0], users[0][1], 20]], tone: "pass", count: 3, period: 1300 });
      p.pill({ key: "p-kv", at: [(pt[0] + dt[0]) / 2, (pt[1] + dt[1]) / 2, (pt[2] + dt[2]) / 2], dx: 0, dy: p.narrow ? 0 : -80, text: decOn ? ["prefill → decode", "KV cache handoff"] : ["Split in software:", "prefill / decode pools"], tone: decOn ? "kv" : "dark", fs: 13, sig: sig("pkv") });
    }
    if (s === 6) {
      const hall = box(Q.hall, 240, 160);
      p.sprite({ key: "hall", kind: "datahall", ...hall, h: 90, tone: "work", state: "busy", label: "LineShine", fs: 13, sig: "lineshine" });
      p.pill({ key: "p-fp64", at: topOf(hall, 90), dx: p.narrow ? 0 : 60, dy: -60, text: ["CPU only · HPL = FP64", "2.198 EF measured"], tone: "dark", fs: 13, sig: "pfp64" });
      const [bx, by] = p.narrow ? [-250, 170] : [80, -50], full = p.narrow ? 470 : 380;
      TOP5.forEach(([name, ef], i) => {
        const y = by + i * 58;
        p.caption({ key: "t5-l" + i, at: [bx, y - 8], text: "#" + (i + 1) + " " + name + " · " + ef.toFixed(3) + " EF", fs: 13, anchor: "start", tone: i === 0 ? "active" : undefined, sig: "t5l" + i });
        p.rect({ key: "t5" + i, x: bx, y, w: full * ef / 2.2, h: 16, tone: i === 0 ? "active" : "kv", sig: "t5" + i });
      });
    }
    if (s === 7) {
      const items = [["station", "workstation", 80, 120, 120, "DGX Station", 7.1, "7.1 TB/s"], ["mac", "desktop", 80, 80, 40, "Mac Studio", 1.2, "1.2 TB/s"], ["spark", "desktop", 80, 80, 40, "DGX Spark", 0.273, "273 GB/s"], ["strix", "desktop", 80, 80, 40, "Strix Halo", 0.256, "256 GB/s"]];
      items.forEach(([key, kind, w, d, h, label, tbs, text], i) => {
        const b = box(Q.desk[i], w, d);
        p.sprite({ key, kind, ...b, h, tone: i === 0 ? "pass" : "base", state: "busy", label, fs: i === 0 ? 12 : 13, sig: "desk-" + key });
        p.gauge({ key: "g-" + key, at: topOf(b, h), dx: 0, dy: i === 0 ? -50 : i === 2 ? -110 : -60, value: Math.max(3, tbs / 7.1 * 100), text, label: "", tone: i === 0 ? "pass" : "kv", sig: "gd" + key });
      });
    }
    if (recap) {
      const main = v.kind === "datahall" ? box(p.narrow ? [0, 40] : [-160, 150], 240, 160) : box(p.narrow ? [-80, 60] : [-180, 160], 120, 120);
      const t = drawVendorSystem(p, "sys", main, v, { tone: "active", label: v.tag, link: 2, sig: sig("sys") });
      const dec = box(p.narrow ? [110, 300] : [160, 170], 80, 80);
      p.sprite({ key: "dec", kind: "rack", ...dec, h: 130, tone: v.decode ? "kv" : "ghost", dim: !v.decode, label: v.decode ?? "Same GPUs", fs: 13, link: 6, sig: sig("recdec") });
      quiet(p.wire({ key: "w-pd", path: [t, topOf(dec, 130)], state: v.decode ? "kv" : "soft", sig: sig("rwpd") }));
      p.flow({ path: [t, topOf(dec, 130)], tone: "kv", count: 2, period: 1800 });
      const st = box(p.narrow ? [-150, 340] : [-390, 220], 80, 120);
      p.sprite({ key: "station", kind: "workstation", ...st, h: 110, tone: "pass", label: "Desk tier", fs: 13, link: 8, sig: "recst" });
    }

    const [title, rows] = hwSheet(c);
    const corner = [1, 2, 3, 6].includes(s) ? "tl" : "tr";
    p.card({ key: "sheet", title, rows, corner, sig: "sheet" + s + c.vendor });
  }

  L["ai-hardware-2026"] = {
    id: "ai-hardware-2026",
    title: "AI hardware in 2026: racks, HBM4 and inference chips",
    goal: "Compare Vera Rubin, Helios, TPU and Trainium by memory, bandwidth, FLOPS and scale-up domain, read sparse and dense labels correctly, and see why the rack is the new computer.",
    viewBox: "-520 -250 1040 580",
    compactViewBox: "-280 -260 560 740",
    legend: [["Compute", "#a84028"], ["Memory / KV", "#356283"], ["Fabric / switch", "#2e7556"], ["Sparse or not comparable", "#9f2b26"]],
    toggles: [
      { id: "vendor", label: "Vendor system", steps: [1, 2, 3, 4, 5, 8], options: [["nvidia", "NVIDIA Rubin"], ["amd", "AMD Helios"], ["google", "Google TPU"], ["aws", "AWS Trainium"]] },
    ],
    steps: hwSteps,
    status: (c) => `AI hardware 2026 · ${HW_NAMES[c.step]}` + ([1, 2, 3, 4, 5, 8].includes(c.step) ? " · " + HW[c.vendor].short : ""),
    draw: drawHw,
    readouts(c) {
      const s = c.step, v = HW[c.vendor];
      const focus = [GB300.name, v.system, v.chip, v.system, v.fabric, v.decode ?? "Helios (both phases)", "LineShine", "DGX Station", v.system][s];
      const key = ["1,080 PF FP4 dense", v.key[0], v.key[1], v.key[2], v.key[3], v.key[4], "2.198 EF on HPL", "7.1 TB/s vs 273 GB/s", v.key[2]][s];
      const read = ["1,440 PF is sparse", "rack = one computer", "capacity · bandwidth", c.vendor === "google" || c.vendor === "aws" ? "not comparable to FP4" : "dense vs dense", "inside the domain", "hardware P/D split", "FP64, not FP4", "bandwidth sets decode", "check the label"][s];
      return [
        ["In focus", focus],
        ["Key number", key],
        ["Read it as", read, s === 3 ? "stop" : null],
        ["Vendor system", `${v.system} · ${v.chips}`],
        ["Per-chip memory", v.hbmText],
        ["Compute (as rated)", v.computeNote, "log"],
      ];
    },
    quiz: [
      {
        q: "Vera Rubin NVL72 lists 3,600 PF NVFP4 (sparse) and 2,520 PF (dense); Helios lists 2.9 EF dense FP4. Which comparison is fair?",
        options: ["2,520 PF vs 2,900 PF: Helios is about 15% higher on paper", "3,600 PF vs 2,900 PF: Rubin is about 24% higher", "Neither: racks cannot be compared at all"],
        answer: 0,
        why: "Compare dense with dense, same precision, same scope. Putting Rubin's sparse figure against Helios's dense figure flips the answer.",
      },
      {
        q: "LineShine is #1 on the November 2026 TOP500 with 2.198 EF. Why is that not comparable to a rack's '2.9 EF FP4'?",
        options: ["HPL measures FP64 on a CPU system; the rack figure is a peak FP4 rating", "TOP500 counts only GPUs", "Both are FP4, but LineShine is in China"],
        answer: 0,
        why: "Different precision (FP64 vs FP4) and measured vs peak. LineShine uses 304-core LX2 CPUs, no GPUs.",
      },
    ],
    sources: [SRC.gb300, SRC.rubin, SRC.nvQ3, SRC.lpx, SRC.dynamo16, SRC.mi455x, SRC.mi400, SRC.helios, SRC.amdQ3, SRC.tpu, SRC.tpu7x, SRC.next26, SRC.tpu8max, SRC.trn3, SRC.trn3chip, SRC.trn3sr, SRC.top500, SRC.station, SRC.mac, SRC.strix, SRC.sparkHw],
  };

  /* ================================================================== Rust in the serving path */
  // Illustrative CPU milliseconds per request for each chore, in Python and in Rust.
  const STAGES = [
    { id: "http", name: "HTTP", rustName: "axum HTTP", py: 1.0, rs: 0.2 },
    { id: "tok", name: "Tokenize", rustName: "tokenizers", py: 1.5, rs: 0.3 },
    { id: "route", name: "Route", rustName: "router", py: 0.6, rs: 0.1 },
    { id: "gram", name: "Grammar", rustName: "llguidance", py: 1.2, rs: 0.2 },
    { id: "stream", name: "Stream", rustName: "stream", py: 1.0, rs: 0.2 },
  ];
  const LOAD = { light: { name: "Light", rps: 100, conns: 100 }, heavy: { name: "Heavy", rps: 1000, conns: 1000 } };
  const CORES = 8; // illustrative: Rust work spreads over 8 cores; Python code holds one GIL
  const RUST_NAMES = ["Request", "CPU work", "GIL", "Rust libs", "Frontend", "Router", "PyO3", "tokio", "Recap"];

  // The frontend toggle only takes effect from step 5 (index 4); before that every lesson view is the Python baseline.
  // Drawing, status, readouts and copy all read the frontend through rustFrontend() so they always agree.
  const rustFrontend = (c) => (c.frontend === "rust" && c.step >= 4 ? "rust" : "python");
  function rustImpl(c, id) {
    const s = c.step, rust = rustFrontend(c) === "rust";
    if (s < 3) return "py";
    if (id === "tok" || id === "gram") return "rs";
    if ((id === "http" || id === "stream") && s >= 4 && rust) return "rs";
    if (id === "route" && s >= 5 && rust) return "rs";
    return "py";
  }
  function rustModel(c) {
    const ld = LOAD[c.load];
    let py = 0, rs = 0;
    for (const st of STAGES) { if (rustImpl(c, st.id) === "rs") rs += st.rs; else py += st.py; }
    const total = py + rs;
    const busy = ld.rps * (py + rs / CORES) / 1000;
    const idle = busy > 1 ? Math.round((1 - 1 / busy) * 100) : 0;
    return { ld, py, rs, total, busy, idle };
  }
  const ms = (x) => x.toFixed(1) + " ms";

  const rustSteps = [
    {
      name: "Request", tag: "Setup",
      title: "A chat request crosses a CPU before it reaches the GPU",
      copy: "A user sends a prompt over HTTP. Before any GPU kernel runs, a CPU process accepts the connection, parses the request and turns text into token ids; after the GPU produces tokens, the CPU turns them back into text and streams them out. The GPU does the heavy matrix maths, but every request also needs this CPU work around it.",
      note: ["Builds on", "The serving-engines lesson showed the engine and its scheduler. This lesson looks at the CPU work around the engine, where Rust has been taking over."],
    },
    {
      name: "CPU work", tag: "Anatomy",
      title: "Five CPU chores surround every GPU step",
      copy: (c) => `HTTP (accept, parse, validate), tokenize (apply the chat template, text to ids), route (pick a worker, ideally one that already caches this prefix), structured output (mask tokens so the output matches a JSON schema or grammar) and stream (ids back to text, sent as server-sent events). In this pure-Python baseline they cost about ${ms(rustModel(c).total)} of CPU per request (illustrative). The GPU part stays in CUDA, Triton or tile-DSL kernels whatever language the server is written in.`,
      note: ["Illustrative numbers", "Per-chore CPU times in this lesson are teaching numbers, not measurements: Python 1.0 / 1.5 / 0.6 / 1.2 / 1.0 ms, Rust 0.2 / 0.3 / 0.1 / 0.2 / 0.2 ms. Real servers already use Rust tokenizers; steps 2–3 show a pure-Python baseline on purpose."],
    },
    {
      name: "GIL", tag: "Problem",
      title: "One Python thread at a time: the GIL caps CPU throughput",
      copy: (c) => {
        const m = rustModel(c);
        return `Standard CPython has a global interpreter lock: only one thread runs Python bytecode at a time, however many cores the server has. With ${ms(m.py)} of Python per request, one core can serve about ${int(1000 / m.py)} requests per second. At ${int(m.ld.rps)} req/s (${m.ld.name.toLowerCase()} load) ${m.idle ? `the CPU side falls behind and the GPU waits about ${m.idle}% of the time` : "the CPU keeps up and the GPU is not starved"}. As GPUs get faster, CPU chores start to make the GPU wait. CPython now has an optional free-threaded build, but the ecosystem is still moving to it.`;
      },
      note: ["Illustrative model", "GPU waiting = 1 − 1 ÷ (load × CPU time on the GIL), when that product exceeds 1. Real servers overlap work across processes; the point is the trend, not the exact percentage."],
    },
    {
      name: "Rust libs", tag: "Technique",
      title: "Tokenizers, safetensors and llguidance were Rust first",
      copy: (c) => `Hugging Face tokenizers has a Rust core with Python, Node and WASM wrappers, and encodes large batches in parallel across threads inside Rust. safetensors is a tensor file format that is safe (unlike pickle) and zero-copy, so weights load without running code. llguidance constrains output to a grammar or JSON schema in about 50 μs of CPU per token and is integrated into vLLM, SGLang and llama.cpp. Called from Python, they release the interpreter for the heavy part: CPU time per request drops to about ${ms(rustModel(c).total)} here.`,
      note: ["Project figures", "llguidance's ~50 μs per token is the project's own figure. Versions on 2026-12-07: tokenizers 0.23.3 (1.0.0-rc.5), safetensors 0.8.0, llguidance 1.9.1."],
    },
    {
      name: "Frontend", tag: "Technique",
      title: (c) => (c.frontend === "rust" ? "A Rust frontend takes HTTP and streaming out of Python" : "The Python frontend still runs HTTP and streaming on the GIL"),
      copy: (c) => {
        const m = rustModel(c);
        return `vLLM 0.34.0 ships an experimental OpenAI-compatible Rust frontend, vllm-frontend-rs, enabled with VLLM_USE_RUST_FRONTEND=1: it rebuilds the northbound serving layer in Rust and talks to the Python engine over ZMQ. SGLang 1.0.0 has sglang-server, an experimental Rust HTTP frontend (off by default) that moves latency-sensitive work out of Python. ${c.frontend === "rust" ? `With the Rust frontend, HTTP and streaming leave the GIL: CPU time ≈ ${ms(m.total)} per request and the GPU waits ${m.idle}%.` : `With the Python frontend, HTTP and streaming still hold the GIL (${ms(m.py)} of Python per request); try the Rust toggle.`}`;
      },
      note: ["Experimental", "Both Rust frontends are marked experimental by their projects. The engine core, scheduler and model code stay in Python and call GPU kernels as before."],
    },
    {
      name: "Router", tag: "Technique",
      title: "KV-aware routers in Rust pick the worker that already has your prefix",
      copy: (c) => `With many GPU workers, a router in front picks one per request. Sending a request to the worker that already holds its prefix in KV cache skips that prefill. SGLang's sgl-router (0.1.0) is a lean KV-aware router; vllm-project/router (0.1.18, forked from SGLang Model Gateway) adds cache-aware load balancing and prefill/decode routing; NVIDIA Dynamo (1.7.1) builds its runtime, router, frontend and KV index in Rust ("Built in Rust for performance, Python for extensibility"; about 47% of the repo). ${c.frontend === "rust" ? "Routing moves to Rust too: CPU time ≈ " + ms(rustModel(c).total) + " per request." : "Here routing stays in Python."}`,
      note: ["Why Rust here", "The projects give the same reasons: no GIL or interpreter overhead on the hot path, memory safety, a small single binary, and tokio + axum for high-concurrency I/O (summary of their READMEs)."],
    },
    {
      name: "PyO3", tag: "Bridge",
      title: "PyO3 and maturin: a Python package with a Rust core",
      copy: "PyO3 (0.30.1) turns a Rust function into one Python can import: mark it #[pyfunction] and add it to a #[pymodule]. maturin (1.16.0) builds that crate into an ordinary wheel configured in pyproject.toml, so pip install brings a compiled Rust binary. tokenizers, safetensors, Dynamo, vllm-router and mistral.rs ship this way: Python keeps the friendly API and the extensibility, Rust does the hot loop without the GIL.",
      note: ["Minimal example", "#[pyfunction] fn count_tokens(text: &str) -> usize { text.split_whitespace().count() } → import fasttok; fasttok.count_tokens(\"hello rust world\") returns 3. PyO3 needs Rust 1.85+ and CPython 3.9+."],
    },
    {
      name: "tokio", tag: "Concurrency",
      title: "tokio: a few threads hold thousands of waiting connections",
      copy: (c) => `A router spends most of its time waiting on the network, not computing. One OS thread per connection would mean ${int(LOAD[c.load].conns)} threads and constant context switches, as the OS basics lesson showed. tokio, Rust's async runtime, runs a handful of worker threads: a connection whose data has arrived gets a thread for a moment, and waiting connections hold none. axum builds HTTP on top; Dynamo, vLLM's Rust frontend, sgl-router, vllm-router and mistral.rs all use tokio + axum.`,
      note: ["Illustrative counts", "8 worker threads (one per core) for 100 or 1,000 open connections are teaching numbers. A thread-per-connection server would need one OS thread, with its own stack, for every open connection."],
    },
    {
      name: "Recap", tag: "Recap",
      title: "Rust took the CPU hot path; GPU kernels stayed in CUDA and Triton",
      copy: (c) => `Around every GPU step sit five CPU chores. Under load, Python's GIL and interpreter overhead make the GPU wait. Rust took the hot path piece by piece: tokenizers, safetensors and llguidance first, then frontends (vllm-frontend-rs, sglang-server), routers (sgl-router, vllm-project/router) and Dynamo's runtime, shipped to Python through PyO3 and maturin and run on tokio. The GPU kernels themselves stay in CUDA C++, Triton and tile DSLs. In this illustrative model the ${c.frontend === "rust" ? "Rust" : "Python"} frontend needs ${ms(rustModel(c).total)} of CPU per request. Click an object to revisit its step.`,
      note: ["One sentence", "Rust won the work around the GPU (tokenize, route, constrain, stream); the work on the GPU still belongs to CUDA, Triton and tile DSLs."],
    },
  ];

  function rustSheet(c, m) {
    const s = c.step;
    const row = (st) => { const i = rustImpl(c, st.id); return [st.name + (i === "rs" ? " (Rust)" : " (Python)"), ms(i === "rs" ? st.rs : st.py), i === "rs" ? "pass" : false]; };
    switch (s) {
      case 0: return ["One request", [["In", "HTTP + prompt text"], ["CPU", "parse, tokenize"], ["GPU", "prefill + decode"], ["Out", "tokens streamed back", "pass"]]];
      case 1: case 3: case 4: case 5: return ["CPU per request (illustr.)", [...STAGES.map(row), ["Total", ms(m.total), "work"]]];
      case 2: return ["GIL arithmetic (illustr.)", [["Python per request", ms(m.py)], ["One GIL → max", "≈ " + int(1000 / m.py) + " req/s"], ["Load", int(m.ld.rps) + " req/s"], ["GPU waiting", m.idle + "%", m.idle ? "stop" : "pass"]]];
      case 6: return ["PyO3 + maturin", [["Rust fn", "#[pyfunction]"], ["Module", "#[pymodule]"], ["Build", "maturin build → wheel"], ["Use", "pip install · import", "pass"]]];
      case 7: return ["Threads (illustr.)", [["Open connections", int(m.ld.conns)], ["Thread per connection", int(m.ld.conns) + " threads", "stop"], ["tokio workers", String(CORES), "pass"]]];
      default: return ["Takeaways", [["Rust", "tokenize · route · stream", "pass"], ["Rust libs", "tokenizers · llguidance"], ["Bridge", "PyO3 + maturin"], ["Async", "tokio + axum"], ["GPU kernels", "CUDA · Triton · tile DSLs", "kv"]]];
    }
  }

  const RPOS = {
    wide: { person: [-460, 110], fe: [-250, 60], router: [10, 30], gpu: [270, 60], gpus: [[300, -80], [320, 100]], stages: [[-320, 240], [-160, 240], [0, 240], [160, 240], [330, 290]], disk: [470, 180], lanes: [-500, -200], laneW: 300, tokio: [-200, 210], wheel: [-330, -120], crowd: [[-470, 40], [-470, 140], [-420, 220]] },
    narrow: { person: [-190, -130], fe: [30, -110], router: [0, 90], gpu: [40, 120], gpus: [[-110, 240], [130, 240]], stages: [[-170, 380], [0, 380], [170, 380], [-90, 480], [90, 480]], disk: [180, 30], lanes: [-250, 560], laneW: 300, tokio: [-250, 400], wheel: [-40, 480], crowd: [[-200, -200], [-230, -110], [-160, -60]] },
  };

  function drawRust(p, c) {
    const s = c.step, m = rustModel(c);
    const Q = p.narrow ? RPOS.narrow : RPOS.wide;
    const sig = (k) => [k, s, c.load, rustFrontend(c)].join("|");
    const recap = s === 8;
    const rustFe = rustFrontend(c) === "rust";

    const person = put(...Q.person, 40, 40);
    const fe = put(...Q.fe, 120, 120);
    const feTop = topOf(fe, 60);
    const pTop = topOf(person, 44);
    if (s !== 7) p.sprite({ key: "user", kind: "person", ...person, label: s === 6 && !p.narrow ? null : "User", tone: "kv", sig: "user" });
    else Q.crowd.forEach(([u, v], i) => p.sprite({ key: "conn" + i, kind: "person", ...put(u, v, 40, 40), tone: "kv", state: "busy", sig: "conn" + i }));

    const feLabel = rustFe ? "Rust frontend" : "Py frontend";
    p.sprite({ key: "fe", kind: "server", ...fe, h: 60, tone: rustFe ? "active" : s >= 1 ? "work" : "base", state: m.idle ? "hot" : "busy", label: feLabel, fs: 13, link: recap ? 5 : undefined, sig: sig("fe") + rustFe });

    // GPU workers: one board, or two behind a router from step 6.
    const routed = s >= 5;
    const boards = routed ? Q.gpus.map((uv) => put(...uv, 160, 120)) : [put(...Q.gpu, 160, 120)];
    const bTops = boards.map((b) => topOf(b, 30));
    boards.forEach((b, i) => p.sprite({ key: "gpu" + i, kind: "gpu-board", ...b, h: 30, tone: "ink", state: m.idle > 30 ? "idle" : "busy", label: routed ? "GPU " + (i + 1) : "GPU", fs: 13, sig: sig("gpu" + i) }));
    let hop = feTop;
    if (routed) {
      const rt = put(...Q.router, 120, 120);
      const rTop = topOf(rt, 40);
      const rRust = rustFrontend(c) === "rust";
      p.sprite({ key: "router", kind: "router", ...rt, h: 40, tone: rRust ? "active" : "work", state: "busy", label: rRust ? "Rust router" : "Py router", fs: 13, link: recap ? 6 : undefined, sig: sig("router") });
      quiet(p.wire({ key: "w-fr", path: [feTop, rTop], state: "flow", sig: "wfr" }));
      bTops.forEach((t, i) => quiet(p.wire({ key: "w-rg" + i, path: [rTop, t], state: i === 0 ? "kv" : "flow", sig: "wrg" + i })));
      p.flow({ path: [pTop, feTop, rTop, bTops[0]], tone: "active", count: 3, period: 2600 });
      p.flow({ path: [bTops[1], rTop, feTop, pTop], tone: "pass", count: 2, period: 2600 });
      if (s === 5) p.pill({ key: "p-route", at: rTop, dx: p.narrow ? 0 : 0, dy: -80, text: ["Prefix cached here", "→ skip its prefill"], tone: "kv", fs: 13, sig: sig("proute") });
      hop = rTop;
    } else {
      quiet(p.wire({ key: "w-fg", path: [feTop, bTops[0]], state: "flow", width: s === 4 ? "wide" : undefined, sig: "wfg" + s }));
      p.flow({ path: [pTop, feTop, bTops[0]], tone: "active", count: 3, period: 2400 });
      p.flow({ path: [bTops[0], feTop, pTop], tone: "pass", count: 2, period: 2400 });
    }
    quiet(p.wire({ key: "w-in", path: [pTop, feTop], state: "flow", sig: "win" }));
    if (s === 1) p.pill({ key: "p-kern", at: bTops[0], dx: p.narrow ? 0 : 40, dy: p.narrow ? 60 : -150, text: ["GPU work stays in", "CUDA / Triton kernels"], tone: "kv", fs: 13, sig: "pkern" });
    if (s === 0) p.pill({ key: "p-req", at: pTop, dx: p.narrow ? 0 : 60, dy: -80, text: ["prompt in,", "tokens out"], tone: "active", fs: 13, sig: "preq" });
    if (s === 4) p.pill({ key: "p-zmq", at: [(feTop[0] + bTops[0][0]) / 2, (feTop[1] + bTops[0][1]) / 2, 50], dx: 0, dy: -70, text: rustFe ? ["VLLM_USE_RUST_FRONTEND=1", "ZMQ → Python engine"] : ["Python HTTP + streaming", "on the GIL"], tone: rustFe ? "active" : "dark", fs: 13, sig: sig("pzmq") });

    // GPU waiting gauge.
    if (s >= 1) p.gauge({ key: "g-idle", at: bTops[0], dx: p.narrow ? 0 : 40, dy: p.narrow ? -60 : -70, label: "GPU waits", value: Math.max(2, m.idle), text: m.idle + "%", tone: m.idle > 30 ? "stop" : m.idle > 0 ? "work" : "pass", sig: sig("gidle") + m.idle });

    // The five CPU chores, from step 2.
    if (s >= 1 && s !== 6 && s !== 7) {
      const tops = [];
      STAGES.forEach((st, i) => {
        const b = put(...Q.stages[i], 80, 80);
        const impl = rustImpl(c, st.id);
        const focus = (s === 3 && (st.id === "tok" || st.id === "gram")) || (s === 4 && (st.id === "http" || st.id === "stream")) || (s === 5 && st.id === "route");
        const h = focus ? 30 : 20;
        tops.push(topOf(b, h));
        p.block({ key: "st-" + st.id, ...b, h, tone: impl === "rs" ? "active" : "work", top: impl === "rs" && s >= 3 ? st.rustName : st.name, fs: 12, sig: "st" + st.id + impl + focus });
      });
      quiet(p.wire({ key: "w-stages", path: tops, state: "soft", sig: "wstages" }));
      p.flow({ path: tops, tone: "work", count: 3, period: 3000 });
      quiet(p.wire({ key: "w-fe-st", path: [feTop, tops[0]], state: "soft", sig: "wfest" }));
    }
    if (s === 3) {
      const d = put(...Q.disk, 80, 80);
      p.sprite({ key: "disk", kind: "storage", ...d, h: 70, tone: "kv", label: "safetensors", fs: 12, sig: "disk" });
      quiet(p.wire({ key: "w-disk", path: [topOf(d, 70), bTops[0]], state: "kv", sig: "wdisk" }));
      p.flow({ path: [topOf(d, 70), bTops[0]], tone: "kv", count: 2, period: 1800 });
    }

    // Threads: abstract lanes. GIL (step 3): one thread runs Python, others wait. tokio (step 8): few workers.
    if (s === 2 || s === 7) {
      const [lx, ly] = s === 2 ? Q.lanes : Q.tokio, W = Q.laneW;
      const n = s === 2 ? 4 : CORES;
      for (let i = 0; i < n; i += 1) {
        const y = ly + i * (s === 2 ? 34 : 14);
        const runs = s === 2 ? i === 0 : true;
        const text = s === 2 ? (i === 0 ? "thread 1 · holds the GIL" : "thread " + (i + 1) + " · waits") : "";
        p.rect({ key: "lane" + i, x: lx, y, w: s === 2 ? W : W * 0.7, h: s === 2 ? 24 : 9, tone: s === 2 ? (runs ? "active" : "track") : "active", text: text || undefined, fs: 13, sig: "lane" + s + i + runs });
      }
      p.caption({ key: "lane-cap", at: [lx, ly - 12], text: s === 2 ? "Python threads, one GIL" : CORES + " tokio workers, " + int(m.ld.conns) + " connections", fs: 13, anchor: "start", tone: s === 2 ? "stop" : "pass", sig: sig("lanecap") });
      if (s === 7) {
        Q.crowd.forEach(([u, v], i) => { const t = topOf(put(u, v, 40, 40), 44); p.flow({ path: [t, feTop], tone: "kv", count: 2, period: 1600 + i * 200 }); });
        p.caption({ key: "lane-wait", at: [lx + W * 0.7 + 20, ly + 56], text: "waiting connections hold no thread", fs: 13, anchor: "start", tone: "kv", sig: "lanewait" });
      }
    }
    if (s === 6) {
      // A wheel with a Rust core: abstract boxes, not a real object.
      const wb = put(...Q.wheel, 160, 80);
      p.block({ key: "wheel", ...wb, h: 26, tone: "work", label: ["Python wheel"], fs: 13, sig: "wheel" });
      p.block({ key: "core", x: wb.x + 40, y: wb.y + 12, z: 26, w: 80, d: 56, h: 24, tone: "active", top: "Rust core", fs: 12, sig: "core" });
      quiet(p.wire({ key: "w-wheel", path: [topOf(wb, 50), feTop], state: "flow", sig: "wwheel" }));
      p.pill({ key: "p-pyo3", at: topOf(wb, 50), dx: p.narrow ? 0 : 220, dy: -20, text: ["#[pyfunction] → import", "maturin build → pip"], tone: "active", fs: 13, sig: "ppyo3" });
    }

    const [title, rows] = rustSheet(c, m);
    const corner = s === 2 ? "tr" : s === 6 ? "bl" : "tl";
    p.card({ key: "sheet", title, rows, corner, sig: "sheet" + s + c.load + rustFrontend(c) });
  }

  L["rust-serving"] = {
    id: "rust-serving",
    title: "Rust in the serving path: routers, tokenizers and frontends",
    goal: "See which CPU chores surround every GPU step, why Python's GIL makes the GPU wait under load, which parts moved to Rust, and how Python and Rust talk to each other.",
    viewBox: "-520 -250 1040 580",
    compactViewBox: "-280 -260 560 800",
    legend: [["Rust", "#a84028"], ["Python", "#a87a25"], ["GPU / KV", "#356283"], ["Response tokens", "#2e7556"]],
    toggles: [
      { id: "load", label: "Request load (illustrative)", steps: [1, 2, 3, 4, 5, 7, 8], options: [["heavy", "Heavy · 1,000 req/s"], ["light", "Light · 100 req/s"]] },
      { id: "frontend", label: "Frontend", steps: [4, 5, 7, 8], options: [["rust", "Rust"], ["python", "Python"]] },
    ],
    steps: rustSteps,
    status: (c) => `Rust serving · ${RUST_NAMES[c.step]}` + (c.step === 0 ? " · Python frontend" : ` · ${LOAD[c.load].name} load · ${rustFrontend(c) === "rust" ? "Rust" : "Python"} frontend`),
    draw: drawRust,
    readouts(c) {
      const s = c.step, m = rustModel(c);
      const rustThreads = rustFrontend(c) === "rust";
      return [
        ["CPU time / request", s === 0 ? "—" : ms(m.total) + " (illustrative)"],
        ["GPU idle", s === 0 ? "—" : m.idle + "% waiting on CPU", s === 0 ? null : m.idle > 30 ? "stop" : m.idle > 0 ? null : "pass"],
        ["Threads", s < 2 ? "—" : rustThreads ? CORES + " tokio workers" : "1 runs Python (GIL)"],
        ["Python CPU on the GIL", s === 0 ? "—" : ms(m.py)],
        ["Load (illustrative)", s === 0 ? "—" : `${int(m.ld.rps)} req/s · ${int(m.ld.conns)} connections`],
        ["Moved to Rust", s < 3 ? "nothing yet (baseline)" : STAGES.filter((st) => rustImpl(c, st.id) === "rs").map((st) => st.rustName).join(", "), "log"],
      ];
    },
    quiz: [
      {
        q: "Why can rewriting the tokenizer and router in Rust raise GPU utilisation even though the GPU kernels do not change?",
        options: ["The CPU chores no longer queue behind the GIL, so requests reach the GPU without waiting", "Rust code runs on the GPU instead of the CPU", "Rust makes CUDA kernels compile to faster machine code"],
        answer: 0,
        why: "Under load the CPU side becomes the bottleneck: one Python thread at a time cannot feed the GPU. Rust runs those chores in parallel without an interpreter; the kernels stay in CUDA and Triton.",
      },
      {
        q: "A router holds 10,000 open connections that mostly wait on upstream workers. What does tokio change compared with one OS thread per connection?",
        options: ["A few worker threads serve whichever connection is ready; waiting connections hold no thread", "It gives every connection its own core", "It removes the need for a network card"],
        answer: 0,
        why: "Async I/O parks waiting connections without a thread, so a handful of workers replace 10,000 threads and their context switches.",
      },
    ],
    sources: [SRC.gil, SRC.freeThread, SRC.tokenizers, SRC.safetensors, SRC.llguidance, SRC.vllmRust, SRC.sglang, SRC.vllmRouter, SRC.dynamo, SRC.pyo3, SRC.maturin, SRC.tokio, SRC.triton],
  };

  /* ------------------------------------------------------------------ coach data and traces */
  Object.assign(window.SystemsAnatomyMeta, {
    "dgx-spark": {
      minutes: 14, level: "Intermediate",
      metrics: ["Fits?", "Decode ceiling", "Memory left"],
      learn: [
        ["What DGX Spark is and what it is for", 0],
        ["Why 128 GB at 273 GB/s is a big fridge with a medium stove", 1],
        ["How to check whether a model fits: parameters × bytes", 3],
        ["How to estimate decode speed, and why MoE wins", 4],
        ["When to link units, and why pipeline parallel suits 200 GbE", 6],
      ],
      ideas: [
        "DGX Spark is a Grace Blackwell node shrunk to a desk box running the same software as the data center.",
        "Lots of memory, moderate compute, a narrow memory bus: decode is limited by the bus, not the compute.",
        "CPU and GPU share 128 GB of LPDDR5x at 273 GB/s: no copies, but about 30× less bandwidth than data-center HBM.",
        "Weights = parameters × bytes per parameter; FP4 is half a byte, so 70B needs 35 GB.",
        "Batch-1 decode ceiling = 273 GB/s ÷ bytes read per token; MoE reads only its active experts.",
        "NVIDIA's own table: prefill in thousands of tokens per second, decode in tens; even prefill uses about 16% of the sparse peak.",
        "200 GbE is about 25 GB/s, so split big models into pipeline stages that exchange only activations.",
        "Great for building, fine-tuning and private data; poor for serving many users or fast dense decode.",
        "Size by memory, speed by bandwidth, and read every FLOPS label for sparsity.",
      ],
    },
    "ai-hardware-2026": {
      minutes: 14, level: "Intermediate",
      metrics: ["In focus", "Key number", "Read it as"],
      learn: [
        ["Why the 72-GPU rack is the new unit of compute", 0],
        ["How per-chip HBM capacity and bandwidth compare in 2026", 2],
        ["How to compare FLOPS fairly: dense with dense", 3],
        ["How inference chips mirror prefill/decode disaggregation", 5],
        ["Why TOP500's FP64 crown is a different contest", 6],
      ],
      ideas: [
        "A 72-GPU rack with one NVLink domain behaves like one computer; GB300 NVL72 is the baseline.",
        "Vera Rubin NVL72, Helios, Ironwood pods and Trn3 UltraServers are 2026's scale-up systems.",
        "HBM per chip ranges from 144 GiB to 432 GB; HBM4 reaches 19.2 to 23.3 TB/s per chip.",
        "Rubin's 3,600 PF is sparse; compare its 2,520 PF dense with Helios's 2.9 EF dense.",
        "Scale-up bandwidth sets where tensor and expert parallelism can run; scale-out is far slower.",
        "Groq 3 LPX, Trainium3SR and TPU 8i give decode its own silicon, like software P/D disaggregation.",
        "LineShine is #1 on HPL with a CPU-only system; HPL is FP64, not AI FP4.",
        "Desk machines trade bandwidth for price: 7.1 TB/s, 1.2 TB/s, 273 GB/s, 256 GB/s.",
        "Before quoting a number, state precision, sparsity, scope and whether it was measured.",
      ],
    },
    "rust-serving": {
      minutes: 13, level: "Intermediate",
      metrics: ["CPU time / request", "GPU idle", "Threads"],
      learn: [
        ["Which CPU chores surround every GPU step", 1],
        ["Why Python's GIL makes the GPU wait under load", 2],
        ["What moved to Rust: libraries, frontends and routers", 5],
        ["How PyO3 and maturin ship Rust inside Python packages", 6],
        ["Why tokio serves many connections with few threads", 7],
      ],
      ideas: [
        "Every request crosses a CPU process before and after the GPU does its work.",
        "HTTP, tokenize, route, structured output and stream are CPU work; GPU kernels stay in CUDA, Triton and tile DSLs.",
        "The GIL lets one thread run Python at a time, so under load the CPU side starves the GPU.",
        "tokenizers, safetensors and llguidance moved the heaviest chores to Rust first.",
        "vLLM's vllm-frontend-rs and SGLang's sglang-server take HTTP and streaming out of Python (experimental).",
        "KV-aware Rust routers (sgl-router, vllm-project/router, Dynamo) send requests where the prefix is cached.",
        "PyO3 exposes Rust functions to Python and maturin builds them into ordinary wheels.",
        "tokio's few worker threads serve thousands of waiting connections without a thread each.",
        "Rust owns the CPU hot path around the GPU; the GPU kernels themselves did not change language.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "dgx-spark": [
      "spark = {chip: 'GB10', mem_gb: 128, bw_gbs: 273, os: 'DGX OS'}",
      "fridge, stove, corridor = 128, '1 PF FP4 (sparse)', 273",
      "gb10 = cpu(20, 'Arm') + gpu('Blackwell') via nvlink_c2c; share(lpddr5x_128gb)",
      (c) => `weights_gb = ${SM[c.model].math.replace(" B", "")} * 0.5  # ≈ ${gb(SM[c.model].weights)}`,
      (c) => `tok_s_max = 273 / ${SM[c.model].read}  # GB read per token, batch 1`,
      "flops = 10_257 * 2 * 8e9  # ≈ 164 TFLOP/s ≈ 16% of 1 PF sparse",
      (c) => `pipeline = split_layers(model, units=${c.units})  # 200 GbE ≈ 25 GB/s`,
      "fit = 'build, fine-tune, private' if users < few else 'use the data center'",
      "tok_s <= bandwidth / (active_params * bytes_per_param)",
    ],
    "ai-hardware-2026": [
      "rack = NVL72(gpus=72, cpus=36)  # one NVLink domain",
      (c) => `system = '${HW[c.vendor].system}'  # ${HW[c.vendor].chips}`,
      (c) => `hbm_per_chip = '${HW[c.vendor].hbmText}'`,
      "fair = rubin.dense_pf(2520) vs helios.dense_pf(2900)  # not sparse 3600",
      (c) => `scale_up = '${HW[c.vendor].fabric}: ${HW[c.vendor].up}'`,
      (c) => `prefill_on, decode_on = '${HW[c.vendor].prefill}', '${HW[c.vendor].decode ?? HW[c.vendor].prefill}'`,
      "top500[0] = ('LineShine', 2.198, 'FP64 HPL', cpu_only=True)",
      "desk = {'DGX Station': 7.1, 'Mac Studio M5 Ultra': 1.2, 'DGX Spark': 0.273}  # TB/s",
      "assert label(fig) in {'dense', 'sparse'} and precision(fig) == precision(other)",
    ],
    "rust-serving": [
      "resp = gpu.generate(tokenize(parse(http_request)))",
      "for chore in [http, tokenize, route, grammar, stream]: cpu(chore)",
      "with GIL: run_python()  # one thread at a time",
      "ids = tokenizers.encode_batch(texts)  # Rust core, parallel",
      (c) => (c.frontend === "rust" ? "VLLM_USE_RUST_FRONTEND=1 vllm serve ...  # experimental" : "uvicorn api_server:app  # Python HTTP on the GIL"),
      (c) => (c.frontend === "rust" ? "worker = router.pick(prefix_hash(req))  # sgl-router / vllm-router" : "worker = pick_worker(req)  # Python router"),
      "#[pyfunction] fn count_tokens(text: &str) -> usize  // maturin build",
      "#[tokio::main] async fn main() { axum::serve(listener, app).await }",
      "cpu_hot_path = 'Rust'; gpu_kernels = 'CUDA / Triton / tile DSLs'",
    ],
  });
})();
