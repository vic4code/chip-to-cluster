/* Google TPU next to NVIDIA and AMD GPUs, and serving an LLM on a TPU with SGLang.
   Every TPU fact is quoted from Google's Cloud TPU documentation, and every SGLang fact from the
   SGLang docs or the sglang-jax / sglang-torchtpu repositories (all checked 2026-12-09) and linked in
   the lesson's sources. The one throughput figure is the project's own measurement and is labelled so.
   Nothing here ranks TPUs against GPUs by speed: no official source publishes that comparison.
   The drawing is a schematic, not to scale. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    arch: ["Google Cloud · TPU architecture (TensorCore, MXU, systolic array, SparseCore)", "https://docs.cloud.google.com/tpu/docs/system-architecture-tpu-vm"],
    intro: ["Google Cloud · Introduction to Cloud TPU (XLA compiler, tensor dimensions)", "https://docs.cloud.google.com/tpu/docs/intro-to-tpu"],
    v6e: ["Google Cloud · TPU v6e (Trillium) specifications", "https://docs.cloud.google.com/tpu/docs/v6e"],
    v7: ["Google Cloud · TPU7x (Ironwood) specifications, memory tiers and chiplets", "https://docs.cloud.google.com/tpu/docs/tpu7x"],
    product: ["Google Cloud · TPU product page (which generations are available)", "https://cloud.google.com/tpu"],
    inference: ["Google Cloud · Inference on Cloud TPU (vLLM and SGLang, JAX or PyTorch backend)", "https://docs.cloud.google.com/tpu/docs/tpu-inference"],
    torchtpu: ["Google Cloud · PyTorch on Cloud TPU (TorchTPU, eager mode, torch.compile through OpenXLA)", "https://docs.cloud.google.com/tpu/docs/pytorch-on-tpu"],
    notes: ["Google Cloud · Cloud TPU release notes (TorchTPU replaces PyTorch/XLA, 2026-10-20)", "https://docs.cloud.google.com/tpu/docs/release-notes"],
    sglTpu: ["SGLang docs · TPU (two backends, hardware scope, feature matrix)", "https://docs.sglang.io/docs/hardware-platforms/tpu"],
    sglJax: ["sglang-jax · README (features and architecture)", "https://github.com/sgl-project/sglang-jax/blob/main/README.md"],
    sglJaxInstall: ["sglang-jax · Install and launch", "https://github.com/sgl-project/sglang-jax/blob/main/docs/get_started/install.md"],
    sglJaxQwen: ["sglang-jax · Qwen3 cookbook (compile cache note, project-measured results)", "https://github.com/sgl-project/sglang-jax/blob/main/docs/cookbook/autoregressive/Qwen/Qwen3.md"],
    sglTorch: ["sglang-torchtpu · README (TPU7x focus, Docker image, contributors)", "https://github.com/sgl-project/sglang-torchtpu/blob/main/README.md"],
    jetstream: ["JetStream · README (archival notice)", "https://github.com/AI-Hypercomputer/JetStream/blob/main/README.md"],
    hgx: ["NVIDIA · HGX reference architecture components (B200: 180 GB)", "https://docs.nvidia.com/enterprise-reference-architectures/hgx-ai-factory-h100-h200-b200/latest/components.html"],
    mi355x: ["AMD · Instinct MI355X (288 GB HBM3E)", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    gpuCores: ["Course lesson · Inside a GPU: thousands of small lanes", "https://vic4code.github.io/high-performance-computing/#/gpu-cores/1"],
    engines: ["Course lesson · Inside a serving engine: vLLM, SGLang, TensorRT-LLM", "https://vic4code.github.io/high-performance-computing/#/serving-engines/1"],
  };

  /* ------------------------------------------------------------------ data */
  const TPUS = {
    v6e: {
      name: "TPU v6e", nick: "Trillium", gen: "6th generation",
      cores: "1 TensorCore, 2 SparseCores",
      coreNote: "Each v6e chip has one TensorCore, and that TensorCore holds two 256 × 256 matrix-multiply units, a vector unit and a scalar unit.",
      bf16: "918 TFLOPs", low: "1,836 TOPs", lowName: "Int8",
      hbm: "32 GB", hbmBw: "1,638 GBps",
      memNote: "A v6e chip has 32 GB of HBM, so one chip holds a small model and larger ones are split across the chips of a slice. Each chip connects to its CPU host through a PCIe Gen5 interface, with 8 chips per host.",
      ici: "800 GBps", ports: "4 ICI ports", topo: "2D torus", pod: "256 chips",
      linkNote: "Each v6e chip has four ICI ports and the chips are wired as a 2D torus; a pod is 256 chips.",
      devices: "1 device per chip",
    },
    v7: {
      name: "TPU7x", nick: "Ironwood", gen: "7th generation",
      cores: "2 TensorCores, 4 SparseCores",
      coreNote: "Each TPU7x chip is two chiplets (two smaller dies in one package) joined by a fast die-to-die link. Each chiplet has one TensorCore, two SparseCores and 96 GiB of HBM, and software sees the two chiplets as two devices.",
      bf16: "2,307 TFLOPs", low: "4,614 TFLOPs", lowName: "FP8",
      hbm: "192 GiB", hbmBw: "7,380 GBps",
      memNote: "A TPU7x chip has 192 GiB of HBM (96 GiB per chiplet); GiB is the binary unit, and 1 GiB is about 1.07 GB. It also has VMEM, a small on-chip SRAM with much higher bandwidth to the matrix unit, used as a scratchpad by custom kernels. Each set of four chips connects to a CPU host over PCIe, which has much lower bandwidth than HBM.",
      ici: "1,200 GBps", ports: "6 ICI links", topo: "3D torus", pod: "9,216 chips",
      linkNote: "Each TPU7x chip has six ICI links of 200 GBps each. Slices of 64 or more chips are built from 4 × 4 × 4 cubes wired as a 3D torus; a pod scales to 9,216 chips (144 cubes). Inside a cube the links are copper; between cubes they pass through optical links and optical circuit switches.",
      devices: "2 devices per chip",
    },
  };
  const ENGINES = {
    jax: {
      name: "SGLang-JAX", math: "JAX", lib: "XLA",
      scope: { v6e: true, v7: true }, scopeText: "TPU v6e and v7",
      what: "SGLang-JAX (the repository calls it SGL-JAX) is an inference engine written in JAX for TPUs.",
      compile: "JAX hands the model graph to XLA, Google's just-in-time compiler, which turns it into TPU machine code. The project's guide mentions Pallas kernels, hand-written TPU kernels that are compiled alongside.",
      features: "Its README lists continuous batching, a radix-tree KV cache that shares common prompt prefixes, a FlashAttention kernel, tensor parallelism and an OpenAI-compatible API. The SGLang docs mark quantization and multi-LoRA as in development.",
      launch: "python -m sgl_jax.launch_server --model-path <model> --device=tpu --tp-size=4",
      trace: ["python -m sgl_jax.launch_server --device=tpu", "# TensorCore: matrix unit + vector unit + scalar unit", "--dtype=bfloat16  # the matrix unit multiplies bfloat16", "--mem-fraction-static=0.8  # share of HBM the server takes", "JAX_COMPILATION_CACHE_DIR=/tmp/jit_cache  # keep compiled programs", "--tp-size=4  # split the model across TPU devices", "uv pip install \"sglang-jax[tpu]\"", "JAX_COMPILATION_CACHE_DIR=/tmp/jit_cache python -u -m sgl_jax.launch_server --model-path Qwen/Qwen-7B-Chat --trust-remote-code --tp-size=4 --device=tpu --dtype=bfloat16 --mem-fraction-static=0.8 --host=0.0.0.0 --port=30000", "curl localhost:30000/v1/chat/completions  # OpenAI-compatible"],
    },
    torch: {
      name: "SGLang-TorchTPU", math: "PyTorch", lib: "OpenXLA",
      scope: { v6e: false, v7: true }, scopeText: "TPU7x (Ironwood)",
      what: "SGLang-TorchTPU runs the SGLang engine on TPUs through torch_tpu, Google's PyTorch backend for TPU.",
      compile: "TorchTPU runs PyTorch operations eagerly by default. For speed, torch.compile captures the graph and compiles it into TPU machine code through OpenXLA; SGLang adds kernels written with Pallas.",
      features: "The SGLang docs list prefix caching, host-memory KV offload, speculative decoding and prefill/decode disaggregation, and say the available combinations depend on the model and topology. Its README says experimental integrations are included.",
      launch: "docker pull lmsysorg/sglang:v0.1.0-tpu",
      trace: ["docker pull lmsysorg/sglang:v0.1.0-tpu", "# TensorCore: matrix unit + vector unit + scalar unit", "# the matrix unit multiplies bfloat16, sums in FP32", "# HBM holds the weights and every user's KV cache", "# torch.compile -> TorchDynamo -> OpenXLA -> TPU machine code", "# multi-host: the model is split across hosts", "docker pull lmsysorg/sglang:v0.1.0-tpu", "python -m benchmark.tpu.launch_server --config recipe/configs/gpt_oss_20b/server.py", "curl http://localhost:30000/v1/chat/completions  # OpenAI-compatible"],
    },
  };
  const TP_STEPS = ["Two designs", "Inside the chip", "Number format", "Memory", "Compiler", "Chip links", "Engine", "First request", "Recap"];

  function tpModel(c) {
    const t = TPUS[c.tpu], e = ENGINES[c.engine];
    return { t, e, ok: e.scope[c.tpu] };
  }

  /* ------------------------------------------------------------------ helpers */
  const snap = (value) => Math.round(value / 40) * 40;
  function put(kind, u, v, size = {}) {
    const spec = S.SPRITES[kind] ?? { w: 80, d: 80, h: 40 };
    const w = size.w ?? spec.w, d = size.d ?? spec.d, h = size.h ?? spec.h;
    const [cx, cy] = S.iso(u, v);
    return { kind, x: snap(cx - w / 2), y: snap(cy - d / 2), w, d, h };
  }
  const topOf = (o, dz = 0) => [o.x + o.w / 2, o.y + o.d / 2, o.h + dz];
  const byDepth = (list) => list.slice().sort((a, b) => (a.x + a.y + a.w / 2 + a.d / 2) - (b.x + b.y + b.w / 2 + b.d / 2));
  const quiet = (node) => { if (node) node.style.pointerEvents = "none"; return node; };

  function tpGeo(p) {
    const box = { w: 120, d: 80, h: 44 }, slab = { w: 160, d: 80, h: 16 };
    if (p.narrow) {
      return {
        user: put("person", -150, -350), model: put("database", 110, -330, { h: 50 }), engine: put("server", -40, -200, box),
        math: put("tray", 90, -70, slab), lib: put("tray", -80, 50, slab),
        chip: put("gpu-board", 70, 190), next: put("chip", -130, 300),
      };
    }
    return {
      user: put("person", -450, 40), model: put("database", -330, -170, { h: 50 }), engine: put("server", -230, 10, box),
      math: put("tray", -50, -90, slab), lib: put("tray", 120, 20, slab),
      chip: put("gpu-board", 310, 130), next: put("chip", 40, 210),
    };
  }

  function tpSheet(c, m) {
    const t = m.t, e = m.e;
    switch (c.step) {
      case 0: return ["Two ways to build an AI chip", [["GPU", "many general lanes"], ["TPU", "a fixed matrix line", "active"], ["Built by", "Google, for its cloud"], ["You picked", t.name + " · " + t.nick]]];
      case 1: return [t.name + " · inside", [["Per chip", t.cores, "active"], ["Matrix unit (MXU)", "256 × 256"], ["NVIDIA name", "Tensor Core in an SM"], ["AMD name", "Matrix Core in a CU"]]];
      case 2: return ["Number format", [["Multiply", "bfloat16 inputs", "work"], ["Accumulate", "FP32"], ["Peak, BF16", t.bf16], ["Peak, " + t.lowName, t.low]]];
      case 3: return ["HBM per chip", [[t.name, t.hbm, "kv"], ["HBM bandwidth", t.hbmBw], ["NVIDIA B200", "180 GB"], ["AMD MI355X", "288 GB"]]];
      case 4: return ["From model to machine code", [["1 · Engine", e.name], ["2 · Framework", e.math], ["3 · Compiler", e.lib, "work"], ["First run", "compiles, then cached"]]];
      case 5: return ["Chip-to-chip links (ICI)", [["Per chip", t.ports, "active"], ["Bandwidth per chip", t.ici], ["Wiring", t.topo], ["Pod", t.pod]]];
      case 6: return ["SGLang on TPU", [["Backend", e.name, m.ok ? "pass" : "stop"], ["Hardware scope", e.scopeText], [t.name, m.ok ? "in scope" : "not in scope", m.ok ? "pass" : "stop"], ["Other engine", "vLLM (JAX or PyTorch)"]]];
      case 7: return ["First request", [["Compile cache", c.engine === "jax" ? "required" : "kept by torch.compile", "work"], ["API", "OpenAI-compatible", "pass"], ["4-chip VM", c.tpu === "v7" ? "8 devices" : "4 devices"]]];
      default: return [t.name + " + " + e.name, [["Chip", t.cores], ["HBM", t.hbm, "kv"], ["Links", t.ports + " · " + t.topo], ["Engine", m.ok ? e.name : "not in scope", m.ok ? "pass" : "stop"]]];
    }
  }

  const tpSteps = [
    {
      name: "Two designs", tag: "Analogy",
      title: "CPU: a few craftsmen. GPU: a workshop of general workers. TPU: an assembly line for one job",
      copy: (c) => { const t = TPUS[c.tpu]; return `Picture three ways to build the same product. A CPU is a small team of master craftsmen: each can do any job, one step at a time, walking to the shelf for every part. A GPU is a huge workshop: thousands of workers who can each do any small task, still fetching parts from shelves as they go. A TPU (Tensor Processing Unit) is an assembly line built for one product, matrix multiplication: parts enter at one end and are passed hand to hand. Google's architecture page puts it this way: a CPU is a general-purpose processor that stores every result back in memory; a GPU packs thousands of arithmetic units but is still a general-purpose processor that reads registers or shared memory for every calculation; inside a TPU's matrix unit no memory access is needed during the multiplication. A chip designed for one kind of work is called an ASIC (application-specific integrated circuit), and that is how Google describes the TPU. TPUs train models as well as serve them; this lesson follows serving. Google designs TPUs for its own cloud. You picked ${t.name} (${t.nick}, ${t.gen}). Use the TPU toggle to switch chips and the Engine toggle to switch the SGLang backend.`; },
      note: ["How to read this lesson", "Every TPU fact is from Google's Cloud TPU docs and every SGLang fact from the SGLang docs or repositories, checked 2026-12-09. The lesson does not rank TPUs against GPUs by speed."],
    },
    {
      name: "Inside the chip", tag: "TensorCore",
      title: (c) => `${TPUS[c.tpu].name}: ${TPUS[c.tpu].cores}`,
      copy: (c) => { const t = TPUS[c.tpu]; return `The working part of a TPU is the TensorCore. It has three pieces: matrix-multiply units (MXUs) that do the bulk of the math, a vector unit for general work such as activations and softmax, and a scalar unit for control flow and memory addresses. An MXU is a grid of multiply-accumulators wired directly to each other, called a systolic array; on TPU v6e and TPU7x the grid is 256 × 256. ${t.coreNote} SparseCores are a separate kind of processor for sparse work such as the embeddings of recommendation models. On a GPU the matching block is the SM (NVIDIA) or CU (AMD), which holds general lanes plus Tensor Cores or Matrix Cores. Mind the names: Google's TensorCore is the whole core, while NVIDIA's Tensor Core is one matrix unit inside an SM, closer to an MXU.`; },
      note: ["Same goal, different balance", "A GPU adds matrix units to a general parallel processor. A TPU puts the matrix unit first and keeps the general parts small."],
    },
    {
      name: "Number format", tag: "Precision",
      title: (c) => `The matrix unit multiplies bfloat16 and sums in FP32: ${TPUS[c.tpu].bf16} peak`,
      copy: (c) => { const t = TPUS[c.tpu]; return `Every multiply in the MXU takes bfloat16 inputs (a 16-bit floating-point format), and the running sums are kept in FP32 so rounding errors do not pile up. Some generations also accept a smaller format: 8-bit integers on v5e and v6e, FP8 on v5p and TPU7x. That is why the spec sheet lists two peak figures for ${t.name}: ${t.bf16} in BF16 and ${t.low} in ${t.lowName}. Peak figures count the matrix units running flat out, so read them as a ceiling, not as serving speed. One practical rule from Google's guide: the compiler tries to fill the MXU using the batch size or a feature dimension, so one of them should be a multiple of 128, otherwise it is padded (the guide states this rule for a 128 × 128 unit).`; },
      note: ["Units", "TFLOPs counts floating-point operations and TOPs counts integer operations, so the two peak figures of v6e are not the same kind of number."],
    },
    {
      name: "Memory", tag: "HBM",
      title: (c) => `${TPUS[c.tpu].name}: ${TPUS[c.tpu].hbm} of HBM per chip at ${TPUS[c.tpu].hbmBw}`,
      copy: (c) => { const t = TPUS[c.tpu]; return `As on a GPU, the weights and each user's KV cache must fit in the chip's high-bandwidth memory (HBM), and how fast that memory can be read sets the pace of decoding. ${t.memNote} For scale, the course's GPU lessons list 180 GB for an NVIDIA B200 and 288 GB for an AMD MI355X. Google's docs note that the TPU runtime reserves part of the physical HBM, so tools report a little less than the headline number.`; },
      note: ["Units as printed", "Google's tables write bandwidth as GBps. The TPU7x page also states the same HBM figure as about 7.37 TB/s, so for HBM it means gigabytes per second."],
    },
    {
      name: "Compiler", tag: "XLA",
      title: (c) => `Code reaches a TPU through a compiler: ${ENGINES[c.engine].math} → ${ENGINES[c.engine].lib}`,
      copy: (c) => { const e = ENGINES[c.engine]; return `A TPU cannot run ordinary programs. Google's guide says code for a TPU must be compiled by XLA (accelerated linear algebra), a just-in-time compiler that takes the graph from the framework and turns its math into TPU machine code; the rest of the program runs on the TPU host machine, an ordinary CPU server. ${e.compile} The cost is the first run: a program is compiled for the tensor shapes it sees, so a new shape means compiling again. Serving engines therefore keep shapes fixed where they can and save compiled programs in a cache. On a GPU, most frameworks call libraries that were compiled ahead of time, so there is less waiting at first use.`; },
      note: ["PyTorch on TPU changed in 2026", "The Cloud TPU release notes of 2026-10-20 say TorchTPU replaces PyTorch/XLA, which is deprecated. TPU7x supports JAX and PyTorch; TensorFlow is not supported on it."],
    },
    {
      name: "Chip links", tag: "ICI",
      title: (c) => `${TPUS[c.tpu].name}: ${TPUS[c.tpu].ports}, ${TPUS[c.tpu].topo}, ${TPUS[c.tpu].pod} per pod`,
      copy: (c) => { const t = TPUS[c.tpu]; return `One chip is rarely enough, so TPUs are joined by Google's inter-chip interconnect (ICI). The wiring is a torus: picture a grid of chips whose edges wrap around to the other side, so there is no edge, and neighbouring chips are linked directly rather than through a central switch box. ${t.linkNote} The per-chip ICI figure in the spec table is ${t.ici} bidirectional. This plays the role that NVLink plays in an NVIDIA rack: it carries the traffic of tensor parallelism, which exchanges data every layer. The difference is the shape. An NVL72 rack links 72 GPUs through switches; a TPU pod links each chip to its neighbours in a grid, and you rent a slice of it.`; },
      note: ["Slices", "You do not rent a whole pod. A slice is a block of chips with a fixed shape; on TPU7x, slices of 64 or more chips are whole 4 × 4 × 4 cubes."],
    },
    {
      name: "Engine", tag: "SGLang",
      title: (c) => { const m = tpModel(c); return m.ok ? `${m.e.name} serves on ${m.t.name}` : `${m.e.name} targets TPU7x, not ${m.t.name}`; },
      copy: (c) => { const m = tpModel(c), e = m.e; return `A serving engine sits above all of this and decides which requests share the chip at each step. Google's inference guide names two open-source engines for Cloud TPU, vLLM and SGLang, each with a JAX backend and a PyTorch backend. ${e.what} ${e.features} Its stated hardware scope is ${e.scopeText}.${m.ok ? "" : " The SGLang docs say its development and testing focus on TPU7x, so for " + m.t.name + " pick SGLang-JAX."} The ideas are the ones from the serving-engine lesson, such as batching requests and reusing the KV cache of a shared prompt prefix; only the layer underneath changed from CUDA kernels to compiled TPU programs.`; },
      note: ["Who builds it", "The sglang-torchtpu README calls it a joint effort of Google, Meta, RadixArk and the SGLang community. An older Google engine, JetStream, announced its archival for February 2026 and points to the vLLM TPU project."],
    },
    {
      name: "First request", tag: "Launch",
      title: (c) => (c.engine === "jax" ? "Launch SGLang-JAX: set the compile cache, or the first request waits minutes" : "Launch SGLang-TorchTPU from its TPU Docker image"),
      copy: (c) => { const t = TPUS[c.tpu]; return c.engine === "jax"
        ? `The install guide starts the server with one command: device tpu, dtype bfloat16, and tp-size to split the model across TPU devices. Note the variable in front, JAX_COMPILATION_CACHE_DIR. The project's Qwen3 guide calls it mandatory: without it the first request blocks for about 4 minutes while the kernels compile again. The cache is keyed on kernel shapes, so changing settings such as tp-size or page size means a new compile. On TPU7x each chip shows up as two devices, so a 4-chip host has eight. ${c.tpu === "v7" ? "The same guide reports, as the project's own measurement, 8,521 output tokens per second for Qwen3-8B on one 4-chip TPU7x host (tensor parallelism 8) at 128 concurrent requests, with a mean time to first token of 943 ms." : "The project's Qwen3 guide validates Qwen3-8B and Qwen3-32B on a 4-chip v6e host with tensor parallelism 4."} After launch, apps call the usual OpenAI-style address on port 30000.`
        : `The sglang-torchtpu README starts from a Docker image that already holds the engine and the TPU plugin, run on a TPU7x host with access to the chips; a pip install from release wheels is the other route. Models are started from recipes in the repository, each with its own server config; the README's first example launches GPT-OSS-20B on a single host of 4 chips and 8 TensorCores. The SGLang docs say multi-host setups use tensor and expert parallelism (splitting each layer, or a mixture-of-experts model's experts, across chips). ${t.name === "TPU7x" ? "" : "This backend is not aimed at " + t.name + ". "}The README publishes no throughput figures. Apps reach the server through SGLang's OpenAI-compatible API, the same as on a GPU.`; },
      note: ["Read the number carefully", "The 8,521 tokens per second is measured by the SGLang-JAX project on its own setup (BF16, 1,024 tokens in and out). No official source compares it with a GPU, so do not use it as a ranking."],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => { const m = tpModel(c); return `${m.t.name}: ${m.t.cores}, ${m.t.hbm} HBM, ${m.t.topo}; engine: ${m.ok ? m.e.name : "use SGLang-JAX"}`; },
      copy: (c) => { const m = tpModel(c), t = m.t; return `A TPU is an AI chip built around the matrix unit: bfloat16 multiplies, FP32 sums, HBM beside it, and ICI links that wire chips into a torus. ${t.name} has ${t.cores}, ${t.hbm} of HBM and ${t.ports} in a ${t.topo}. Code reaches it through a compiler (XLA), so first runs compile and fixed shapes matter. To serve an LLM, Google's guide points to vLLM or SGLang; SGLang has a JAX backend (v6e and v7) and a PyTorch backend (TPU7x). You use TPUs through Google Cloud: Compute Engine, Google Kubernetes Engine or Gemini Enterprise Agent Platform. Ironwood and Trillium are generally available; the product page lists the eighth generation (TPU 8t, 8i and two more) as coming soon. Click any object to revisit its step.`; },
      note: ["Interview line", "GPU: general parallel lanes plus matrix units, programmed through CUDA or ROCm libraries. TPU: matrix units first, programmed through a compiler, wired chip to chip in a torus, and offered through Google Cloud."],
    },
  ];

  function tpDraw(p, c) {
    const m = tpModel(c), t = m.t, e = m.e, G = tpGeo(p), s = c.step, nar = p.narrow, recap = s === 8;
    const sig = (k) => [k, s, c.tpu, c.engine].join("|");
    const link = (n) => (recap ? n : undefined);
    const stack = s >= 4, live = m.ok || s < 6;
    const engTop = topOf(G.engine, 4), modelTop = topOf(G.model, 2), mathTop = topOf(G.math, 6), libTop = topOf(G.lib, 6), chipTop = topOf(G.chip, 4), nextTop = topOf(G.next, 2), userTop = topOf(G.user, -24);
    const linked = s === 5 || recap;
    const serving = s >= 6 && m.ok;

    quiet(p.wire({ key: "w-req", path: [userTop, engTop], state: s === 0 || serving ? "flow" : "idle", sig: "wreq" + s + serving }));
    quiet(p.wire({ key: "w-model", path: [modelTop, engTop], state: s === 3 ? "kv" : "idle", width: "wide", sig: "wmodel" + (s === 3) }));
    quiet(p.wire({ key: "w-m", path: [engTop, mathTop], state: stack && live ? "flow" : "idle", sig: "wm" + s + live }));
    quiet(p.wire({ key: "w-l", path: [mathTop, libTop], state: stack && live ? "flow" : "idle", sig: "wl" + s + live }));
    quiet(p.wire({ key: "w-c", path: [libTop, chipTop], state: (stack && live) || s === 1 || s === 2 ? "flow" : "idle", sig: "wc" + s + live }));
    if (linked) quiet(p.wire({ key: "w-ici", path: [chipTop, nextTop], state: "kv", width: "wide", sig: "wici" + s + c.tpu }));

    const items = [
      { ...G.user, draw: () => p.sprite({ key: "user", ...G.user, kind: "person", tone: s === 0 || s === 7 ? "active" : "base", label: s >= 6 ? "Users" : "You", fs: 13, link: link(8), sig: sig("user") }) },
      { ...G.model, draw: () => p.sprite({ key: "model", ...G.model, kind: "database", tone: s === 3 ? "kv" : "base", label: "Model weights", fs: 12, link: link(4), sig: sig("model") }) },
      { ...G.engine, draw: () => p.sprite({ key: "engine", ...G.engine, kind: "server", tone: s >= 6 ? (m.ok ? (recap ? "pass" : "active") : "stop") : "base", state: serving ? "busy" : "off", dim: s < 4 && s !== 0, label: s >= 4 ? e.name : "Serving engine", fs: 13, link: link(7), sig: sig("engine") }) },
      { ...G.math, draw: () => p.block({ key: "math", ...G.math, tone: !stack ? "ghost" : s === 4 ? "work" : "base", label: stack ? e.math : "Framework", fs: 12, link: link(5), sig: sig("math") }) },
      { ...G.lib, draw: () => p.block({ key: "lib", ...G.lib, tone: !stack ? "ghost" : s === 4 ? "active" : "base", label: stack ? e.lib : "Compiler", fs: 12, link: link(5), sig: sig("lib") }) },
      { ...G.chip, draw: () => p.sprite({ key: "chip", ...G.chip, kind: "gpu-board", tone: s === 1 || s === 2 ? "active" : s === 3 ? "kv" : recap ? "pass" : "base", state: s >= 1 && live ? "busy" : "off", label: t.name, fs: 13, link: link(2), sig: sig("chip") }) },
    ];
    if (linked) items.push({ ...G.next, draw: () => p.sprite({ key: "next", ...G.next, kind: "chip", tone: "kv", label: "Next chip", fs: 12, link: link(6), sig: sig("next") }) });
    for (const it of byDepth(items)) it.draw();

    if (s === 0) p.flow({ path: [userTop, engTop], tone: "active", count: 1, period: 1600 });
    if (s === 1 || s === 2) p.flow({ path: [libTop, chipTop], tone: "active", count: s === 2 ? 3 : 2, period: 1500 });
    if (s === 3) p.flow({ path: [modelTop, engTop], tone: "kv", count: 3, period: 1500 });
    if (stack && live) {
      p.flow({ path: [engTop, mathTop], tone: "work", count: 2, period: 1500 });
      p.flow({ path: [mathTop, libTop], tone: "work", count: 2, period: 1500 });
      p.flow({ path: [libTop, chipTop], tone: "active", count: s === 7 ? 4 : 2, period: 1500 });
    }
    if (linked) p.flow({ path: [chipTop, nextTop], tone: "kv", count: 3, period: 1400 });
    if (serving) p.flow({ path: [userTop, engTop], tone: "active", count: s === 7 ? 3 : 1, period: 1600 });
    if (serving && s === 7) p.flow({ path: [engTop, userTop], tone: "pass", count: 2, period: 1900 });

    const pill = {
      0: ["TPU: built for matrix math", "dark"],
      1: [t.cores.split(",")[0], "active"],
      2: ["bfloat16 in, FP32 sums", "work"],
      3: [t.hbm + " HBM", "kv"],
      4: ["compiled by " + e.lib, "work"],
      5: [t.topo + " · " + t.pod, "kv"],
      6: [m.ok ? e.name : "not in scope", m.ok ? "pass" : "stop"],
      7: [m.ok ? (c.engine === "jax" ? "set the compile cache" : "start from a recipe") : "not in scope", m.ok ? "work" : "stop"],
      8: [t.name + " · " + t.nick, "pass"],
    }[s];
    const onChip = s >= 1 && s <= 3 || s === 5;
    const onLib = s === 4;
    const pillAt = onChip ? chipTop : onLib ? libTop : engTop;
    p.pill({ key: "p-step", at: pillAt, dx: nar ? 0 : onChip ? -40 : onLib ? 80 : -60, dy: nar ? (onChip || onLib ? 70 : -70) : onChip ? -90 : onLib ? -70 : 150, text: pill[0], tone: pill[1], fs: 13, sig: sig("pill") });

    const [title, rows] = tpSheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", sig: sig("sheet") });
  }

  L.tpu = {
    id: "tpu",
    title: "Google TPU next to GPUs: the chip, the pod and SGLang",
    goal: "Explain how a TPU differs from an NVIDIA or AMD GPU in its chip, memory, compiler and links, and follow how SGLang serves a model on one.",
    viewBox: "-540 -335 1080 600",
    compactViewBox: "-300 -470 600 920",
    legend: [["Request / matrix unit", "#a84028"], ["Memory / chip links", "#356283"], ["Framework and compiler", "#a87a25"], ["Supported and working", "#2e7556"]],
    toggles: [
      { id: "tpu", label: "TPU", options: [["v7", "TPU7x (Ironwood)"], ["v6e", "TPU v6e (Trillium)"]] },
      { id: "engine", label: "Engine", options: [["jax", "SGLang-JAX"], ["torch", "SGLang-TorchTPU"]] },
    ],
    steps: tpSteps,
    status: (c) => `${TPUS[c.tpu].name} · ${ENGINES[c.engine].name} · ${TP_STEPS[c.step]}`,
    draw: tpDraw,
    readouts(c) {
      const m = tpModel(c), t = m.t, e = m.e, s = c.step;
      return [
        ["Chip", t.name + " · " + t.nick, "active"],
        ["Inside", s >= 1 ? t.cores : "—"],
        ["Peak compute", s >= 2 ? t.bf16 + " (BF16)" : "—"],
        ["HBM per chip", s >= 3 ? t.hbm + " at " + t.hbmBw : "—", s >= 3 ? "kv" : null],
        ["Path to the chip", s >= 4 ? e.math + " → " + e.lib + " → " + t.name : "—"],
        ["Chip links", s >= 5 ? t.ports + " · " + t.topo + " · " + t.pod : "—"],
        ["Engine", s >= 6 ? (m.ok ? e.name + " · scope " + e.scopeText : e.name + " does not target " + t.name) : "—", s >= 6 ? (m.ok ? "pass" : "stop") : null],
        ["Sources", "Google Cloud and SGLang docs · checked 2026-12-09", "log"],
      ];
    },
    quiz: [
      {
        q: "What is the main design difference between a TPU's matrix unit and a GPU, according to Google's guide?",
        options: ["The TPU has more HBM than any GPU", "The matrix unit is a grid of directly wired multiply-accumulators, so no memory access is needed during the multiplication", "The TPU runs ordinary programs faster than a CPU"],
        answer: 1,
        why: "An MXU is a systolic array: results pass from one multiply-accumulator to the next. A GPU is a general-purpose parallel processor whose lanes read registers or shared memory for each calculation.",
      },
      {
        q: "You start SGLang-JAX on a TPU and the first request hangs for minutes. What is the likely cause?",
        options: ["The compile cache directory was not set, so the kernels are being compiled again", "The OpenAI API is not supported on TPUs", "ICI links are slower than PCIe"],
        answer: 0,
        why: "TPU programs are compiled by XLA for the shapes they see. The project's Qwen3 guide calls JAX_COMPILATION_CACHE_DIR mandatory: without it the first request blocks for about 4 minutes.",
      },
      {
        q: "You have TPU v6e (Trillium) capacity and want SGLang. Which backend fits?",
        options: ["SGLang-TorchTPU, because PyTorch runs everywhere", "SGLang-JAX, whose stated scope is TPU v6e and v7", "Neither: SGLang runs only on NVIDIA GPUs"],
        answer: 1,
        why: "The SGLang docs list SGLang-JAX for TPU v6e and v7, and say SGLang-TorchTPU development and testing focus on TPU7x (Ironwood).",
      },
    ],
    sources: [SRC.arch, SRC.intro, SRC.v6e, SRC.v7, SRC.product, SRC.inference, SRC.torchtpu, SRC.notes, SRC.sglTpu, SRC.sglJax, SRC.sglJaxInstall, SRC.sglJaxQwen, SRC.sglTorch, SRC.jetstream, SRC.hgx, SRC.mi355x, SRC.gpuCores, SRC.engines],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    tpu: {
      minutes: 14, level: "Intermediate",
      metrics: ["Chip", "HBM per chip", "Engine"],
      learn: [
        ["How a TPU's matrix unit differs from a GPU's general lanes", 1],
        ["What is inside a TensorCore", 2],
        ["Why TPU code goes through a compiler and what that costs", 5],
        ["How TPU chips are wired into a torus", 6],
        ["Which SGLang backend fits which TPU", 7],
      ],
      ideas: [
        "A GPU is a workshop of general workers; a TPU is an assembly line built for matrix multiplication.",
        "A TensorCore is matrix-multiply units plus a vector unit and a scalar unit; the matrix unit is a 256 × 256 grid on v6e and TPU7x.",
        "The matrix unit multiplies bfloat16 and sums in FP32; some generations also take Int8 or FP8.",
        "HBM per chip: 32 GB on v6e, 192 GiB on TPU7x (two chiplets of 96 GiB).",
        "TPU code is compiled by XLA: first runs compile, fixed shapes and a compile cache matter.",
        "Chips connect directly through ICI in a 2D or 3D torus; you rent a slice of a pod.",
        "Google's guide names vLLM and SGLang for TPU inference, each with a JAX and a PyTorch backend.",
        "SGLang-JAX needs its compile cache set; published throughput figures are the project's own.",
        "TPUs are offered through Google Cloud; GPUs are programmed through CUDA or ROCm libraries, TPUs through a compiler.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    tpu: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (c) => ENGINES[c.engine].trace[i]),
  });
})();
