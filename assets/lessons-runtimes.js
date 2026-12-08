/* Choosing an inference tool: llama.cpp, CTranslate2, vLLM, DeepSpeed and LLaMA-Factory side by side,
   and how each one reaches the GPU through CUDA (or Metal, or a CPU math library).
   Every product fact is quoted from the project's own README or docs (checked 2026-12-09) and linked in
   the lesson's sources. Nothing here ranks the tools by speed: no project publishes a current comparison
   with stated hardware. The drawing is a schematic, not to scale. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    llama: ["llama.cpp · README (LLM inference in C/C++)", "https://github.com/ggml-org/llama.cpp/blob/master/README.md"],
    llamaBuild: ["llama.cpp · Build guide (CPU, Metal, CUDA, HIP, Vulkan, SYCL backends)", "https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md"],
    llamaQuant: ["llama.cpp · quantize tool (GGUF quantization types and sizes)", "https://github.com/ggml-org/llama.cpp/blob/master/tools/quantize/README.md"],
    llamaServer: ["llama.cpp · server README (slots, continuous batching, --n-gpu-layers)", "https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md"],
    ct2: ["CTranslate2 · README (optimizations, supported models)", "https://github.com/OpenNMT/CTranslate2/blob/master/README.md"],
    ct2Install: ["CTranslate2 · Installation (CUDA 12.x, cuBLAS, cuDNN, CPU backends)", "https://github.com/OpenNMT/CTranslate2/blob/master/docs/installation.md"],
    ct2Hw: ["CTranslate2 · Hardware support", "https://github.com/OpenNMT/CTranslate2/blob/master/docs/hardware_support.md"],
    ct2Quant: ["CTranslate2 · Quantization (compute types and model sizes)", "https://github.com/OpenNMT/CTranslate2/blob/master/docs/quantization.md"],
    ct2Par: ["CTranslate2 · Multithreading and parallelism", "https://github.com/OpenNMT/CTranslate2/blob/master/docs/parallel.md"],
    vllm: ["vLLM · README (features and supported hardware)", "https://github.com/vllm-project/vllm/blob/main/README.md"],
    vllmCuda: ["vLLM · GPU installation (pre-compiled CUDA binaries, fresh environment)", "https://github.com/vllm-project/vllm/blob/main/docs/getting_started/installation/gpu.cuda.inc.md"],
    vllmOpt: ["vLLM · Optimization and tuning (gpu_memory_utilization)", "https://github.com/vllm-project/vllm/blob/main/docs/configuration/optimization.md"],
    vllmPar: ["vLLM · Parallelism and scaling (--tensor-parallel-size)", "https://github.com/vllm-project/vllm/blob/main/docs/serving/parallelism_scaling.md"],
    vllmQs: ["vLLM · Quickstart (vllm serve, OpenAI-compatible server)", "https://github.com/vllm-project/vllm/blob/main/docs/getting_started/quickstart.md"],
    ds: ["DeepSpeed · README (training focus, supported hardware)", "https://github.com/deepspeedai/DeepSpeed/blob/master/README.md"],
    dsInf: ["DeepSpeed · Inference tutorial (init_inference, kernel injection)", "https://github.com/deepspeedai/DeepSpeed/blob/master/docs/_tutorials/inference-tutorial.md"],
    dsZero: ["DeepSpeed · ZeRO-Inference (GPU, CPU and NVMe memory tiers)", "https://github.com/deepspeedai/DeepSpeedExamples/blob/master/inference/huggingface/zero_inference/README.md"],
    mii: ["DeepSpeed-MII · README (serving features)", "https://github.com/deepspeedai/DeepSpeed-MII/blob/main/README.md"],
    miiRel: ["DeepSpeed-MII · v0.3.3 release (2025-03-25)", "https://github.com/deepspeedai/DeepSpeed-MII/releases/tag/v0.3.3"],
    lf: ["LLaMA-Factory · README (tuning methods, memory table, inference backends)", "https://github.com/hiyouga/LlamaFactory/blob/main/README.md"],
    lfEx: ["LLaMA-Factory · Examples (export, API server)", "https://github.com/hiyouga/LlamaFactory/blob/main/examples/README.md"],
    tgi: ["Hugging Face TGI · README (maintenance mode notice)", "https://github.com/huggingface/text-generation-inference/blob/main/README.md"],
    stack: ["Course lesson · The AI software stack, layer by layer", "https://vic4code.github.io/high-performance-computing/#/ai-software-stack/1"],
  };

  /* ------------------------------------------------------------------ data: one entry per tool */
  const TOOLS = {
    llama: {
      name: "llama.cpp", kind: "Inference runtime", kindTone: "pass",
      job: "run one model on almost any machine, from a laptop to a server",
      cook: "a food truck: small, starts anywhere, cooks on whatever stove it finds",
      file: "GGUF file", fileNote: "llama.cpp loads one GGUF file. You convert a Hugging Face model with convert_hf_to_gguf.py, then llama-quantize shrinks it.",
      backend: "ggml", backendNote: "It is built on ggml, its own C/C++ math library, so it does not need PyTorch.",
      path: {
        nvidia: ["CUDA backend", "pass", "The CUDA build uses llama.cpp's own matrix kernels for quantized models and can also call NVIDIA's cuBLAS."],
        apple: ["Metal", "pass", "On macOS, Metal is enabled by default, which puts the computation on the Apple GPU."],
        cpu: ["CPU build", "pass", "A plain CPU build is the default; nothing else to install."],
      },
      versions: "You pick the backend when you build (or download a build made for it). The build guide lists CPU, Metal, CUDA, HIP for AMD, Vulkan, SYCL for Intel and more.",
      fit: ["GGUF quantization", "Llama 3.1 8B: 14.96 GiB (F16) → 4.58 GiB (Q4_K_M)", "--n-gpu-layers N keeps N layers in GPU memory and leaves the rest in normal RAM, so a model larger than the GPU still runs, just slower."],
      offload: true,
      batch: ["Server slots", "-np sets the number of slots; continuous batching is on by default.", "pass"],
      serve: ["Built-in server", "llama-server speaks the OpenAI API, so existing apps can point at it.", "pass"],
      status: "v1.1.1 (2026-12-04), MIT",
      trace: ["llama-server -hf <user>/<model>:<tag>", "# llama.cpp: inference only, C/C++, MIT", "python convert_hf_to_gguf.py model_dir  # → model.gguf", "cmake -B build -DGGML_CUDA=ON  # or Metal (default on macOS), Vulkan, HIP", "# one binary per backend: pick it at build time", "llama-quantize model-f16.gguf model-Q4_K_M.gguf Q4_K_M; llama-server -m model-Q4_K_M.gguf -ngl 20", "llama-server -m model.gguf -np 4  # 4 slots, continuous batching on", "curl localhost:9931/v1/chat/completions  # default port", "# small machine or a Mac → llama.cpp"],
    },
    ct2: {
      name: "CTranslate2", kind: "Inference runtime", kindTone: "pass",
      job: "run translation, speech and other Transformer models fast, also on a plain CPU",
      cook: "a sushi counter: a short menu, every move tuned for it",
      file: "Converted model", fileNote: "CTranslate2 loads its own optimized format. Converters exist for Transformers, OpenNMT, Fairseq, Marian and OPUS-MT models.",
      backend: "C++ engine", backendNote: "It is a custom C++ runtime (with a Python wrapper) that applies layer fusion, padding removal, batch reordering, in-place operations and caching.",
      path: {
        nvidia: ["CUDA 12.x", "pass", "GPU wheels need CUDA 12.x; the Docker image ships NVIDIA's cuBLAS and cuDNN, and cuDNN is needed for models with convolution layers such as speech."],
        apple: ["MPS (experimental)", "work", "An experimental Metal backend exists: you must choose device=\"mps\" yourself; \"auto\" still picks the CPU."],
        cpu: ["Intel MKL / OpenBLAS", "pass", "CPU is a first-class target: x86-64 with Intel MKL by default, and ARM64 with other math backends such as OpenBLAS, Ruy or Apple Accelerate."],
      },
      versions: "Install CUDA 12.x for the GPU wheels. On CPU the math library is chosen at build time (Intel MKL by default).",
      fit: ["compute_type", "base Transformer: 364 MB (float32) → 95 MB (int8_float16)", "compute_type picks the number format at load time: int8, int8_float16, float16 and others. If the device cannot run a type, CTranslate2 falls back to one it can."],
      offload: false,
      batch: ["Batches + worker threads", "translate_batch splits and length-sorts inputs (max_batch_size); inter_threads runs several batches in parallel, also across GPUs.", "work"],
      serve: ["Library", "You call it from Python or C++. The README points to a separate community web server for an HTTP API.", "work"],
      status: "v4.9.2 (2026-12-04), MIT",
      trace: ["translator = ctranslate2.Translator(model_path)", "# CTranslate2: inference only, C++ and Python, MIT", "ct2-transformers-converter --model <hf_model> --output_dir ct2_model", "ctranslate2.Translator(path, device=\"cuda\")  # or \"cpu\", \"mps\"", "ctranslate2.get_supported_compute_types(\"cuda\")", "ctranslate2.Translator(path, compute_type=\"int8_float16\")", "ctranslate2.Translator(path, device=\"cpu\", inter_threads=4, intra_threads=1)", "results = translator.translate_batch(batch, max_batch_size=32)", "# translation, speech, CPU serving → CTranslate2"],
    },
    vllm: {
      name: "vLLM", kind: "Inference server", kindTone: "pass",
      job: "serve one model to many users at once on data-center GPUs",
      cook: "a banquet kitchen: built to feed hundreds of tables at the same time",
      file: "Hugging Face model", fileNote: "vLLM loads models straight from Hugging Face; no conversion step. It can also read several quantized formats.",
      backend: "PyTorch + kernels", backendNote: "It runs on PyTorch and adds its own compiled C++ and CUDA code.",
      path: {
        nvidia: ["CUDA binaries", "pass", "vLLM ships pre-compiled C++ and CUDA binaries. They are tied to one CUDA version and one PyTorch build."],
        apple: ["Hardware plugin", "work", "The README lists Apple Silicon among hardware plugins, not as a built-in target."],
        cpu: ["CPU build", "pass", "The README lists x86, ARM and PowerPC CPUs as supported."],
      },
      versions: "vLLM's docs say its compiled kernels are not compatible with other CUDA or PyTorch versions, so install it into a fresh environment.",
      fit: ["Quantization + multi-GPU split", "FP8, INT4, AWQ / GPTQ and more; FP8 KV cache", "gpu_memory_utilization sets the share of GPU memory vLLM takes; --tensor-parallel-size splits a model that does not fit across several GPUs."],
      offload: false,
      batch: ["Continuous batching", "PagedAttention, continuous batching, chunked prefill and prefix caching.", "pass"],
      serve: ["Built-in server", "vllm serve <model> starts an OpenAI-compatible server (also Anthropic Messages and gRPC).", "pass"],
      status: "v0.35.0 (2026-12-08), Apache-2.0",
      trace: ["vllm serve <model>", "# vLLM: inference and serving, Python, Apache-2.0", "vllm serve Qwen/Qwen2.5-1.5B-Instruct  # loads from Hugging Face", "uv pip install vllm --torch-backend=auto", "# fresh environment: kernels are tied to one CUDA + PyTorch build", "vllm serve <model> --tensor-parallel-size 4", "# continuous batching, chunked prefill, prefix caching", "curl localhost:8000/v1/chat/completions", "# many users on data-center GPUs → vLLM"],
    },
    ds: {
      name: "DeepSpeed", kind: "Training library", kindTone: "work",
      job: "train very large models across many GPUs; inference is a side feature",
      cook: "a kitchen-fitting crew: it makes big kitchens work, it is not the restaurant",
      file: "PyTorch model", fileNote: "DeepSpeed wraps a PyTorch or Hugging Face model you already loaded: its tutorial says no export or model change is needed.",
      backend: "PyTorch + injected kernels", backendNote: "It sits on top of PyTorch. replace_with_kernel_inject=True swaps in DeepSpeed's own kernels for models it supports.",
      path: {
        nvidia: ["CUDA", "pass", "The README lists NVIDIA Pascal, Volta, Ampere and Hopper GPUs, and AMD MI100 and MI200."],
        apple: ["Test badge only", "stop", "The README shows an Apple MPS test badge but documents no Apple setup for inference."],
        cpu: ["Intel Xeon (contributed)", "work", "The README lists Intel Xeon processors under contributed hardware support."],
      },
      versions: "DeepSpeed installs into your PyTorch environment, so it follows the CUDA version PyTorch was built for.",
      fit: ["ZeRO-Inference", "weights spread over GPU, CPU and NVMe; 4-bit weights", "ZeRO-Inference keeps most of a huge model in CPU memory or on NVMe and pulls pieces into the GPU when needed. It targets throughput, not fast replies."],
      offload: true,
      batch: ["DeepSpeed-MII", "MII lists continuous batching, Dynamic SplitFuse and blocked KV caching. Its last release is v0.3.3 (2025-03-25).", "work"],
      serve: ["DeepSpeed-MII (gRPC)", "mii.serve starts a lightweight gRPC server; a REST endpoint is optional.", "work"],
      status: "v0.20.2 (2026-11-28), Apache-2.0",
      trace: ["import deepspeed", "# DeepSpeed: mainly a training library, Python, Apache-2.0", "model = AutoModelForCausalLM.from_pretrained(name)  # no export", "ds = deepspeed.init_inference(model, dtype=torch.half, replace_with_kernel_inject=True)", "# follows the CUDA build of your PyTorch", "# ZeRO-Inference: weights live on GPU + CPU + NVMe", "client = mii.serve(\"<hf_model>\", tensor_parallel=2)", "client.generate(prompts)  # gRPC under the hood", "# training at scale → DeepSpeed; serving → a serving engine"],
    },
    lf: {
      name: "LLaMA-Factory", kind: "Fine-tuning toolkit", kindTone: "work",
      job: "fine-tune a model without writing code, then run or export the result",
      cook: "a cooking school: it teaches the chef a new cuisine, then sends them to a real kitchen",
      file: "Model + LoRA adapter", fileNote: "LLaMA-Factory starts from a Hugging Face model and produces a small adapter (LoRA). Export merges the adapter back into the model.",
      backend: "PyTorch (Transformers)", backendNote: "Training runs on PyTorch. For inference it uses Hugging Face Transformers by default, or hands the model to a vLLM or SGLang worker (infer_backend).",
      path: {
        nvidia: ["CUDA", "pass", "The README documents NVIDIA CUDA, AMD ROCm and Huawei Ascend NPU."],
        apple: ["Not in the README", "stop", "The README does not document Apple Silicon."],
        cpu: ["Not in the README", "stop", "The README does not document CPU-only use."],
      },
      versions: "It installs on top of PyTorch, so it follows the CUDA version PyTorch was built for; choosing the vLLM or SGLang worker adds that engine's own requirements.",
      fit: ["QLoRA", "7B model: 120 GB full tuning → 16 GB LoRA → 6 GB 4-bit QLoRA (README estimate)", "QLoRA trains a small adapter on top of a model stored in 2 to 8 bits, which is why fine-tuning can fit on one consumer GPU."],
      offload: false,
      batch: ["Optional vLLM / SGLang worker", "The default backend is Hugging Face Transformers; infer_backend=vllm hands requests to a vLLM worker instead.", "work"],
      serve: ["OpenAI-style API", "llamafactory-cli api starts an OpenAI-style API; behind it runs Transformers by default, or a vLLM or SGLang worker.", "work"],
      status: "v0.9.5 (2026-05-30), Apache-2.0",
      trace: ["llamafactory-cli webui", "# LLaMA-Factory: fine-tuning toolkit, Python, Apache-2.0", "llamafactory-cli train examples/train_lora/qwen3_lora_sft.yaml", "# trains on PyTorch + CUDA (ROCm and Ascend also documented)", "# follows the CUDA build of your PyTorch", "quantization_bit: 4  # QLoRA", "llamafactory-cli api examples/inference/qwen3.yaml infer_backend=vllm", "llamafactory-cli export examples/merge_lora/qwen3_lora_sft.yaml", "# fine-tune here, then serve the merged model with a serving engine"],
    },
  };
  const DEVICES = {
    nvidia: { name: "NVIDIA GPU", short: "NVIDIA GPU", kind: "gpu-board", mem: "GPU memory", lib: "CUDA" },
    apple: { name: "Apple Silicon", short: "Apple Silicon", kind: "laptop", mem: "unified memory", lib: "Metal" },
    cpu: { name: "CPU only", short: "CPU", kind: "chip", mem: "RAM", lib: "CPU math library" },
  };
  /* Short forms for the labels painted on the two slabs; the card keeps the full name. */
  const SHORT = {
    "PyTorch + kernels": "PyTorch", "PyTorch + injected kernels": "PyTorch", "PyTorch (Transformers)": "PyTorch",
    "CUDA binaries": "CUDA", "CUDA backend": "CUDA", "CUDA 12.x": "CUDA", "Hardware plugin": "Plugin", "MPS (experimental)": "MPS",
    "Intel MKL / OpenBLAS": "MKL", "CPU build": "CPU", "Test badge only": "No path", "Not in the README": "No path", "Intel Xeon (contributed)": "CPU",
  };
  const RT_STEPS = ["Five tools", "What it is", "Model file", "To the chip", "Versions", "Fit in memory", "Many users", "Serve", "Recap"];

  function rtModel(c) {
    const t = TOOLS[c.tool], d = DEVICES[c.device];
    const [lib, tone, note] = t.path[c.device];
    return { t, d, lib, tone, note, ok: tone !== "stop" };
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

  function rtGeo(p, c) {
    const dk = DEVICES[c.device].kind;
    const box = { w: 120, d: 80, h: 44 }, slab = { w: 160, d: 80, h: 16 };
    if (p.narrow) {
      return {
        user: put("person", -150, -350), file: put("database", 110, -330, { h: 50 }), tool: put("server", -40, -200, box),
        backend: put("tray", 90, -70, slab), lib: put("tray", -80, 50, slab),
        device: put(dk, 70, 190), ram: put("dimm", -130, 300),
      };
    }
    return {
      user: put("person", -450, 40), file: put("database", -330, -170, { h: 50 }), tool: put("server", -230, 10, box),
      backend: put("tray", -50, -90, slab), lib: put("tray", 120, 20, slab),
      device: put(dk, 310, 130), ram: put("dimm", 40, 210),
    };
  }

  function rtSheet(c, m) {
    const t = m.t, d = m.d;
    switch (c.step) {
      case 0: return ["Same model, five tools", [["llama.cpp", "any machine"], ["CTranslate2", "translation, speech"], ["vLLM", "many users"], ["DeepSpeed", "training", "work"], ["LLaMA-Factory", "fine-tuning", "work"]]];
      case 1: return [t.name, [["Kind", t.kind, t.kindTone], ["Built for", t.job.split(/[,;]/)[0]], ["Latest", t.status]]];
      case 2: return ["Model file", [["Loads", t.file, "kv"], ["Tool", t.name]]];
      case 3: return ["Path to the chip", [["1 · Tool", t.name], ["2 · Math layer", t.backend], ["3 · Device library", m.lib, m.tone], ["4 · Driver + chip", d.name]]];
      case 4: return ["What must match", [["Driver", "installed first"], ["Device library", m.lib, m.tone], ["Tool build", "made for that library"], [t.name + " on " + d.short, m.ok ? (m.tone === "work" ? "limited" : "documented") : "not documented", m.tone]]];
      case 5: return ["Fit in memory", [["Lever", t.fit[0], "kv"], ["Spill outside the GPU", c.device !== "nvidia" ? "no separate GPU memory" : t.offload ? "yes" : "no", t.offload && c.device === "nvidia" ? "pass" : null]]];
      case 6: return ["Many users at once", [["How", t.batch[0], t.batch[2]], ["Slots or batch", "set by you"]]];
      case 7: return ["How apps talk to it", [["Interface", t.serve[0], t.serve[2]], ["Tool", t.name]]];
      default: return [t.name + " in one card", [["Kind", t.kind, t.kindTone], ["Model file", t.file], ["Reaches " + d.short + " via", m.lib, m.tone], ["Serve", t.serve[0]]]];
    }
  }

  const rtSteps = [
    {
      name: "Five tools", tag: "Analogy",
      title: "Five tools that sound alike do five different jobs",
      copy: (c) => { const t = TOOLS[c.tool]; return `All five names show up when people talk about making models fast, so they get compared as if they were the same thing. They are not. Picture five food businesses. llama.cpp is a food truck, CTranslate2 a sushi counter, vLLM a banquet kitchen, DeepSpeed a kitchen-fitting crew and LLaMA-Factory a cooking school. You picked ${t.name}: ${t.cook}. Use the Tool toggle to switch, and the Device toggle to change the stove.`; },
      note: ["How to read this lesson", "Every statement about a tool comes from its own README or docs, checked 2026-12-09. The lesson does not rank the tools by speed."],
    },
    {
      name: "What it is", tag: "Kind",
      title: (c) => `${TOOLS[c.tool].name} is ${/^[AEIOU]/.test(TOOLS[c.tool].kind) ? "an" : "a"} ${TOOLS[c.tool].kind.toLowerCase()}`,
      copy: (c) => { const t = TOOLS[c.tool]; return `${t.name} is built to ${t.job}. Three of the five run a finished model (inference): llama.cpp, CTranslate2 and vLLM. DeepSpeed is mainly for training: its README headline is about training speed and scale, and its inference pieces live in a tutorial and a separate project, DeepSpeed-MII. LLaMA-Factory is for fine-tuning: it changes a model, and can hand the result to a serving engine such as vLLM. (llama.cpp also ships a small server; vLLM is built around serving.) So the first question is not “which is fastest” but “which job do I have”.`; },
      note: ["Do not compare across jobs", "Asking whether LLaMA-Factory is faster than llama.cpp is like asking whether a cooking school is faster than a food truck."],
    },
    {
      name: "Model file", tag: "Format",
      title: (c) => `${TOOLS[c.tool].name} loads: ${TOOLS[c.tool].file}`,
      copy: (c) => { const t = TOOLS[c.tool]; return `A model is a big file of numbers (weights), and each tool wants it packed its own way, like a recipe book printed in a format its kitchen can read. ${t.fileNote} A file packed for one tool does not load in another, so the format is often the first thing that decides your choice.`; },
      note: ["Formats in one line", "llama.cpp: GGUF. CTranslate2: its own converted format. vLLM, DeepSpeed, LLaMA-Factory: Hugging Face / PyTorch models."],
    },
    {
      name: "To the chip", tag: "CUDA's role",
      title: (c) => { const m = rtModel(c); return m.ok ? `${m.t.name} on ${m.d.name}: ${m.lib}` : `${m.t.name} on ${m.d.name}: not documented`; },
      copy: (c) => { const m = rtModel(c); return `No tool talks to the chip directly. The request passes down a chain: the tool decides what to compute, a math layer turns that into matrix operations, a device library turns those into programs the chip can run, and the driver hands them to the hardware. On NVIDIA that device library is CUDA: the compiler, runtime and ready-made libraries such as cuBLAS (matrix math) and cuDNN (neural network layers). On a Mac the same role is played by Metal, and on a plain CPU by a math library. ${m.t.backendNote} ${m.note}`; },
      note: ["CUDA in one sentence", "CUDA is the layer that lets ordinary programs run work on an NVIDIA GPU; the tools above it decide which work to run and in what order."],
    },
    {
      name: "Versions", tag: "Setup",
      title: "The driver, the device library and the tool's build have to match",
      copy: (c) => { const m = rtModel(c); return `Most “it installed but will not start” problems are a mismatch in this chain. The driver must be new enough for the device library, and the tool must have been built for that library version. ${m.t.versions} A simple rule: install the driver first, then use the tool's own recommended install (wheel, container or build flag) instead of mixing pieces by hand.`; },
      note: ["Why containers are popular", "A container image ships the tool together with the exact library versions it was built for; only the driver stays on the host."],
    },
    {
      name: "Fit in memory", tag: "Memory",
      title: (c) => `${TOOLS[c.tool].name}: ${TOOLS[c.tool].fit[0]} makes the model fit`,
      copy: (c) => { const m = rtModel(c), t = m.t; return `The chip's memory is a hard limit: weights plus the working notes for each user (the KV cache) must fit, or the tool stops with an out-of-memory error. Each tool has its own lever. ${t.fit[2]} Official example: ${t.fit[1]}.${t.offload && c.device === "nvidia" ? " Here part of the model sits outside the GPU, shown as the RAM stick: it works, but every trip to slower memory costs time." : ""}`; },
      note: ["Sizes are the projects' own", "The sizes come from each project's README or docs for the model named there; they are examples, not a ranking."],
    },
    {
      name: "Many users", tag: "Batching",
      title: (c) => `Many requests at once: ${TOOLS[c.tool].batch[0]}`,
      copy: (c) => { const t = TOOLS[c.tool]; return `One user at a time wastes most of a GPU. Serving many means putting several requests through the chip in the same step, like cooking several orders in one pan. ${t.batch[1]} vLLM is designed around this, with a paged KV cache so requests of different lengths share memory. llama.cpp serves a set number of slots. CTranslate2 batches what you hand it and runs batches on worker threads; its docs do not describe request-by-request (continuous) batching.`; },
      note: ["Where to go deeper", "The lesson “Inside a serving engine” shows continuous batching, chunked prefill and prefix caching step by step."],
    },
    {
      name: "Serve", tag: "Interface",
      title: (c) => `How apps reach ${TOOLS[c.tool].name}: ${TOOLS[c.tool].serve[0]}`,
      copy: (c) => { const t = TOOLS[c.tool]; return `Finally, how does an app reach the model? ${t.serve[1]} Many tools copy the OpenAI web API on purpose: an app written for one can be pointed at another by changing only the address. A library with no server is not worse; it means you (or a wrapper project) write the small web layer around it.`; },
      note: ["Status check, 2026-12", "Hugging Face TGI, a once-common server, is in maintenance mode and its README recommends vLLM, SGLang, llama.cpp or MLX instead."],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => { const m = rtModel(c); return `${m.t.name}: ${m.t.kind.toLowerCase()}; on ${m.d.name}: ${m.ok ? m.lib : "no documented path"}`; },
      copy: (c) => { const t = TOOLS[c.tool]; return `Pick by job first. One user or a small machine, including a Mac: llama.cpp. Translation, speech or CPU serving: CTranslate2. Many users on data-center GPUs: vLLM (or SGLang, TensorRT-LLM). Training huge models: DeepSpeed. Fine-tuning: LLaMA-Factory, then a serving engine for the result. Underneath, all of them go tool → math layer → device library (CUDA, Metal or a CPU library) → driver → chip. You picked ${t.name}: built to ${t.job}. Click any object to revisit its step.`; },
      note: ["Interview line", "They are not five competitors: three run models at different scales, one trains them and one fine-tunes them; CUDA sits under all of them on NVIDIA."],
    },
  ];

  function rtDraw(p, c) {
    const m = rtModel(c), t = m.t, d = m.d, G = rtGeo(p, c), s = c.step, nar = p.narrow, recap = s === 8;
    const sig = (k) => [k, s, c.tool, c.device].join("|");
    const link = (n) => (recap ? n : undefined);
    const chain = s >= 3, live = m.ok;
    const toolTop = topOf(G.tool, 4), fileTop = topOf(G.file, 2), backTop = topOf(G.backend, 6), libTop = topOf(G.lib, 6), devTop = topOf(G.device, 4), ramTop = topOf(G.ram, 2), userTop = topOf(G.user, -24);
    const spill = (s === 5 || recap) && t.offload && c.device === "nvidia";
    const answer = s >= 6 && live;

    quiet(p.wire({ key: "w-req", path: [userTop, toolTop], state: s === 0 || s === 7 ? "flow" : "idle", sig: "wreq" + s }));
    quiet(p.wire({ key: "w-file", path: [fileTop, toolTop], state: s === 2 ? "kv" : "idle", width: "wide", sig: "wfile" + (s === 2) }));
    quiet(p.wire({ key: "w-b", path: [toolTop, backTop], state: chain ? "flow" : "idle", sig: "wb" + s }));
    quiet(p.wire({ key: "w-l", path: [backTop, libTop], state: chain && live ? "flow" : "idle", sig: "wl" + live + s }));
    quiet(p.wire({ key: "w-d", path: [libTop, devTop], state: chain && live ? "flow" : "idle", sig: "wd" + live + s }));
    if (spill) quiet(p.wire({ key: "w-ram", path: [devTop, ramTop], state: "kv", sig: "wram" + s }));

    const items = [
      { ...G.user, draw: () => p.sprite({ key: "user", ...G.user, kind: "person", tone: s === 0 || s === 7 ? "active" : "base", label: s >= 6 ? "Users" : "You", fs: 13, link: link(8), sig: sig("user") }) },
      { ...G.file, draw: () => p.sprite({ key: "file", ...G.file, kind: "database", tone: s === 2 ? "kv" : "base", label: t.file, fs: 12, link: link(3), sig: sig("file") }) },
      { ...G.tool, draw: () => p.sprite({ key: "tool", ...G.tool, kind: "server", tone: s <= 1 ? "active" : recap ? "pass" : "base", state: "busy", label: t.name, fs: 13, link: link(2), sig: sig("tool") }) },
    ];
    {
      items.push({ ...G.backend, draw: () => p.block({ key: "backend", ...G.backend, tone: !chain ? "ghost" : s === 3 ? "work" : "base", label: chain ? SHORT[t.backend] ?? t.backend : "Math layer", fs: 12, link: link(4), sig: sig("backend") }) });
      items.push({ ...G.lib, draw: () => p.block({ key: "lib", ...G.lib, tone: !chain ? "ghost" : !live ? "stop" : s === 3 || s === 4 ? (m.tone === "work" ? "work" : "active") : "base", label: chain ? SHORT[m.lib] ?? m.lib : "Library", fs: 12, link: link(5), sig: sig("lib") }) });
      items.push({ ...G.device, draw: () => p.sprite({ key: "device", ...G.device, kind: d.kind, tone: !live ? "base" : s === 5 ? "kv" : recap ? "pass" : "base", dim: !live || !chain, state: live && chain ? "busy" : "off", label: d.name, fs: 13, link: link(6), sig: sig("device") }) });
    }
    if (spill) items.push({ ...G.ram, draw: () => p.sprite({ key: "ram", ...G.ram, kind: "dimm", tone: "kv", label: "RAM", fs: 12, sig: sig("ram") }) });
    for (const it of byDepth(items)) it.draw();

    if (s === 0 || s === 7) p.flow({ path: [userTop, toolTop], tone: "active", count: s === 7 ? 3 : 1, period: 1600 });
    if (s === 2) p.flow({ path: [fileTop, toolTop], tone: "kv", count: 3, period: 1500 });
    if (chain && live) {
      p.flow({ path: [toolTop, backTop], tone: "work", count: s === 6 ? 4 : 2, period: 1500 });
      p.flow({ path: [backTop, libTop], tone: "work", count: s === 6 ? 4 : 2, period: 1500 });
      p.flow({ path: [libTop, devTop], tone: "active", count: s === 6 ? 4 : 2, period: 1500 });
    } else if (chain) {
      p.flow({ path: [toolTop, backTop], tone: "work", count: 1, period: 1800 });
    }
    if (spill) p.flow({ path: [devTop, ramTop], tone: "kv", count: 2, period: 1700 });
    if (answer && s === 7) p.flow({ path: [toolTop, userTop], tone: "pass", count: 2, period: 1900 });

    const pill = {
      0: [t.name + ": " + t.cook.split(":")[0], "dark"],
      1: [t.kind, t.kindTone === "pass" ? "pass" : "work"],
      2: [t.file, "kv"],
      3: [live ? "via " + m.lib : "no documented path", live ? "active" : "stop"],
      4: [live ? "versions must match" : "not documented", live ? "work" : "stop"],
      5: [t.fit[0], "kv"],
      6: [t.batch[0], t.batch[2] === "pass" ? "pass" : "work"],
      7: [t.serve[0], t.serve[2] === "pass" ? "pass" : "work"],
      8: [t.kind, "pass"],
    }[s];
    const pillAt = s === 2 ? fileTop : s === 3 || s === 4 ? libTop : toolTop;
    const far = s === 3 || s === 4;
    p.pill({ key: "p-step", at: pillAt, dx: nar ? 0 : s === 2 ? 120 : far ? 80 : -60, dy: nar ? (far ? 70 : -70) : s === 2 ? -50 : far ? -70 : 150, text: pill[0], tone: pill[1], fs: 13, sig: sig("pill") });

    const [title, rows] = rtSheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", sig: sig("sheet") });
  }

  L["inference-runtimes"] = {
    id: "inference-runtimes",
    title: "Choosing an inference tool: llama.cpp, vLLM and three look-alikes",
    goal: "Tell five often-confused tools apart by the job each one does, and follow how each reaches the GPU through CUDA, Metal or a CPU math library.",
    viewBox: "-540 -335 1080 600",
    compactViewBox: "-300 -470 600 920",
    legend: [["Request / device library", "#a84028"], ["Model file / memory", "#356283"], ["Math layer", "#a87a25"], ["Documented and working", "#2e7556"]],
    toggles: [
      { id: "tool", label: "Tool", options: [["llama", "llama.cpp"], ["ct2", "CTranslate2"], ["vllm", "vLLM"], ["ds", "DeepSpeed"], ["lf", "LLaMA-Factory"]] },
      { id: "device", label: "Device", options: [["nvidia", "NVIDIA GPU"], ["apple", "Apple Silicon"], ["cpu", "CPU only"]] },
    ],
    steps: rtSteps,
    status: (c) => `${TOOLS[c.tool].name} · ${DEVICES[c.device].name} · ${RT_STEPS[c.step]}`,
    draw: rtDraw,
    readouts(c) {
      const m = rtModel(c), t = m.t, s = c.step;
      return [
        ["Tool", t.name + " · " + t.kind.toLowerCase(), t.kindTone],
        ["Model file", s >= 2 ? t.file : "—"],
        ["Path to the chip", s >= 3 ? (m.ok ? t.backend + " → " + m.lib + " → " + m.d.short : "not documented for " + m.d.short) : "—", s >= 3 ? m.tone : null],
        ["Memory lever", s >= 5 ? t.fit[0] : "—"],
        ["Many users", s >= 6 ? t.batch[0] : "—"],
        ["Interface", s >= 7 ? t.serve[0] : "—"],
        ["Latest release", t.status + " · checked 2026-12-09", "log"],
      ];
    },
    quiz: [
      {
        q: "A teammate asks: “Is LLaMA-Factory or vLLM faster for serving our chatbot?” What is the best answer?",
        options: ["LLaMA-Factory, because it supports more models", "They do different jobs: LLaMA-Factory fine-tunes a model and can hand it to a vLLM worker", "vLLM, because it is written in C++"],
        answer: 1,
        why: "LLaMA-Factory is a fine-tuning toolkit; for inference it uses Transformers by default or a vLLM or SGLang worker. vLLM is the serving engine. (vLLM is mostly Python on PyTorch, with compiled C++ and CUDA parts.)",
      },
      {
        q: "On an NVIDIA GPU, what does CUDA do for a tool such as vLLM or llama.cpp?",
        options: ["It decides which user's request runs first", "It is the layer that lets the tool's math run on the GPU, with libraries such as cuBLAS", "It converts the model file to GGUF"],
        answer: 1,
        why: "The tool decides what to compute and in which order; CUDA (compiler, runtime and libraries) is how that work actually runs on the GPU. On a Mac, Metal plays the same role.",
      },
      {
        q: "A model needs more memory than your GPU has. Which documented llama.cpp setting lets it run anyway?",
        options: ["--n-gpu-layers, which keeps only some layers on the GPU", "--tensor-parallel-size, which adds GPUs", "inter_threads, which adds worker threads"],
        answer: 0,
        why: "--n-gpu-layers N stores N layers in GPU memory and leaves the rest in normal RAM. --tensor-parallel-size is vLLM's option for several GPUs; inter_threads is CTranslate2's worker count.",
      },
    ],
    sources: [SRC.llama, SRC.llamaBuild, SRC.llamaQuant, SRC.llamaServer, SRC.ct2, SRC.ct2Install, SRC.ct2Hw, SRC.ct2Quant, SRC.ct2Par, SRC.vllm, SRC.vllmCuda, SRC.vllmOpt, SRC.vllmPar, SRC.vllmQs, SRC.ds, SRC.dsInf, SRC.dsZero, SRC.mii, SRC.miiRel, SRC.lf, SRC.lfEx, SRC.tgi, SRC.stack],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "inference-runtimes": {
      minutes: 14, level: "Beginner",
      metrics: ["Tool", "Path to the chip", "Memory lever"],
      learn: [
        ["Which of the five tools run, train or fine-tune a model", 1],
        ["Which model file each tool loads", 2],
        ["What CUDA does between a tool and the GPU", 3],
        ["Which setting makes a model fit in memory in each tool", 5],
        ["How to pick a tool for a given job", 8],
      ],
      ideas: [
        "Five tools that sound alike do five jobs: food truck, sushi counter, banquet kitchen, kitchen fitters, cooking school.",
        "llama.cpp, CTranslate2 and vLLM run models; DeepSpeed mainly trains them; LLaMA-Factory fine-tunes them.",
        "Each tool wants its own file: GGUF, a converted CTranslate2 model, or a Hugging Face / PyTorch model.",
        "Tool → math layer → device library → driver → chip. On NVIDIA the device library is CUDA.",
        "Driver, device library and the tool's build must match; use the tool's own recommended install.",
        "Memory is the hard limit: quantize, keep some layers in RAM, or split the model across GPUs.",
        "Serving many users means batching requests; vLLM is built around it, llama.cpp offers slots.",
        "A built-in OpenAI-style server lets apps switch tools by changing an address; a library needs a wrapper.",
        "Pick by job first, then by hardware; CUDA sits under all of them on NVIDIA.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "inference-runtimes": [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (c) => TOOLS[c.tool].trace[i]),
  });
})();
