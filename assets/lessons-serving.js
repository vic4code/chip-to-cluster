/* LLM serving in 2026: inside a serving engine, disaggregated serving at rack scale, speculative decoding.
   Versions, features and vendor-reported figures come from the repo note LLM-Serving-State-of-the-Art.md
   (checked 2026-12-07) and the primary sources it cites. KV sizes use 2 × layers × KV heads × head_dim ×
   bytes. Latencies, GPU busy shares, hit rates and acceptance rates are teaching numbers, labelled
   illustrative in each step note. Drawings are schematics, not to scale. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    note: ["Course note · LLM serving state of the art (2026-12)", "https://github.com/vic4code/high-performance-computing/blob/main/LLM-Serving-State-of-the-Art.md"],
    vRel: ["vLLM · GitHub releases (0.31 to 0.34)", "https://github.com/vllm-project/vllm/releases"],
    vDocs: ["vLLM · Documentation", "https://docs.vllm.ai/en/latest/"],
    vPrefix: ["vLLM · Prefix caching design (full blocks are hashed and reused)", "https://docs.vllm.ai/en/latest/design/prefix_caching.html"],
    vRust: ["vLLM · Rust frontend (vllm-frontend-rs, experimental)", "https://github.com/vllm-project/vllm/tree/main/rust"],
    vRouter: ["vLLM · router (Rust)", "https://github.com/vllm-project/router"],
    vWideEp: ["vLLM blog · DeepSeek-V4.1-Flash with P/D and Wide-EP on GB300 NVL72 (vendor-reported)", "https://vllm.ai/blog/2026-10-23-deepseek-v41-flash-pd-wide-ep"],
    vElastic: ["vLLM blog · Elastic EP with near-zero downtime (vendor-reported)", "https://vllm.ai/blog/2026-10-19-elastic-ep-near-zero-downtime"],
    vTiered: ["vLLM blog · Tiered KV cache offloading", "https://vllm.ai/blog/2026-09-10-tiered-kv-offloading"],
    vSuffix: ["vLLM blog · Suffix decoding on Model Runner V2 (vendor-reported)", "https://vllm.ai/blog/2026-11-30-suffix-decoding-mrv2"],
    sgl: ["SGLang · v1.0.0 release notes", "https://github.com/sgl-project/sglang/releases/tag/v1.0.0"],
    sglDeep: ["LMSYS blog · SGLang vs DeepInfer on DeepSeek-V4.1-Flash (vendor-reported)", "https://lmsys.org/blog/2026-10-24-dsv41-deepinfer"],
    sglPaper: ["Zheng et al. · SGLang and RadixAttention (arXiv 2312.07104)", "https://arxiv.org/abs/2312.07104"],
    paged: ["Kwon et al. · PagedAttention / vLLM (arXiv 2309.06180)", "https://arxiv.org/abs/2309.06180"],
    trt: ["TensorRT-LLM · GitHub releases (1.3)", "https://github.com/NVIDIA/TensorRT-LLM/releases"],
    dynamo: ["NVIDIA Dynamo (GitHub)", "https://github.com/ai-dynamo/dynamo"],
    nixl: ["NIXL · NVIDIA Inference Xfer Library (GitHub)", "https://github.com/ai-dynamo/nixl"],
    llmd: ["llm-d · GitHub releases", "https://github.com/llm-d/llm-d/releases"],
    gie: ["Kubernetes · Gateway API Inference Extension", "https://github.com/kubernetes-sigs/gateway-api-inference-extension"],
    mooncake: ["Mooncake (GitHub)", "https://github.com/kvcache-ai/Mooncake"],
    mooncakePaper: ["Qin et al. · Mooncake (FAST '25)", "https://www.usenix.org/system/files/fast25-qin.pdf"],
    lmcache: ["LMCache (GitHub)", "https://github.com/LMCache/LMCache"],
    cmx: ["NVIDIA · CMX context memory storage", "https://www.nvidia.com/en-us/data-center/ai-storage/cmx/"],
    distserve: ["Zhong et al. · DistServe (arXiv 2401.09670)", "https://arxiv.org/abs/2401.09670"],
    splitwise: ["Patel et al. · Splitwise (arXiv 2311.18677)", "https://arxiv.org/abs/2311.18677"],
    deepep: ["DeepSeek · DeepEP (GitHub)", "https://github.com/deepseek-ai/DeepEP"],
    nvl72: ["NVIDIA · GB300 NVL72", "https://www.nvidia.com/en-us/data-center/gb300-nvl72/"],
    eagle3: ["Li et al. · EAGLE-3 (arXiv 2503.01840)", "https://arxiv.org/abs/2503.01840"],
    dsv3: ["DeepSeek-AI · DeepSeek-V3 and MTP (arXiv 2412.19437)", "https://arxiv.org/abs/2412.19437"],
    dflash: ["DFlash · block diffusion drafter (arXiv 2602.06036)", "https://arxiv.org/abs/2602.06036"],
    dspark: ["DSpark · semi-autoregressive drafter (arXiv 2607.05147)", "https://arxiv.org/abs/2607.05147"],
    mlperf60: ["MLCommons · MLPerf Inference v6.0 results", "https://mlcommons.org/2026/04/mlperf-inference-v6-0-results/"],
    mlRules: ["MLCommons · MLPerf Inference rules (latency limits)", "https://github.com/mlcommons/inference_policies/blob/master/inference_rules.adoc"],
    agentx: ["SemiAnalysis · InferenceX and AgentX", "https://github.com/SemiAnalysisAI/InferenceX"],
  };

  /* ------------------------------------------------------------------ shared helpers */
  const snap = (value) => Math.round(value / 40) * 40;
  // Place an object so its footprint centre lands near screen point (u, v), snapped to the 40-unit floor grid.
  function put(kind, u, v, size = {}) {
    const spec = S.SPRITES[kind] ?? { w: 80, d: 80, h: 40 };
    const w = size.w ?? spec.w, d = size.d ?? spec.d, h = size.h ?? spec.h;
    const [cx, cy] = S.iso(u, v);
    return { kind, x: snap(cx - w / 2), y: snap(cy - d / 2), w, d, h };
  }
  const topOf = (o, dz = 0) => [o.x + o.w / 2, o.y + o.d / 2, o.h + dz];
  const midOf = (o, dz = 0) => [o.x + o.w / 2, o.y + o.d / 2, o.h / 2 + dz];
  const int = (n) => Math.round(n).toLocaleString("en-US");
  const msText = (ms) => (ms >= 1000 ? (ms / 1000).toFixed(ms >= 10000 ? 0 : 2).replace(/0$/, "") + " s" : Math.round(ms) + " ms");
  const gib = (bytes) => { const g = bytes / 2 ** 30; return g >= 10 ? g.toFixed(1) + " GiB" : g >= 1 ? g.toFixed(2) + " GiB" : Math.round(bytes / 2 ** 20) + " MiB"; };
  // Draw back-to-front: objects farther from the viewer (smaller x + y) first.
  const byDepth = (list) => list.slice().sort((a, b) => (a.x + a.y + a.w / 2 + a.d / 2) - (b.x + b.y + b.w / 2 + b.d / 2));
  const quiet = (node) => { if (node) node.style.pointerEvents = "none"; return node; };

  /* ================================================================== 1 · Inside a serving engine */
  // Llama 3.1 8B: 32 layers, 8 KV heads, head_dim 128, BF16 (2 bytes): the note's worked example.
  const KV_TOKEN = 2 * 32 * 8 * 128 * 2; // 131,072 bytes = 128 KiB per token
  const BLOCK = 64; // tokens per KV block: vLLM 0.34 default on CUDA (16 on ROCm)
  const PREFILL_RATE = 20000; // tokens/s for one request's prefill (illustrative)
  const Q_STATIC = 400, Q_CONT = 20, ROUTE = 1, TOKENIZE = 2, TPOT = 20; // ms, illustrative
  const ENGINES = {
    vllm: {
      name: "vLLM 0.34", short: "vLLM", router: "vllm-project/router", routerNote: "the Rust vllm-project/router (0.1.18), forked from SGLang Model Gateway",
      front: "Python API server", frontNote: "The OpenAI-compatible API server tokenizes in Python; a Rust frontend, vllm-frontend-rs (axum, talking to the Python EngineCore over ZMQ), is experimental behind VLLM_USE_RUST_FRONTEND=1.",
      sched: "vLLM 0.31 added --max-num-active-seqs and an adaptive --long-prefill-token-threshold; 0.34 adds optional cache-aware admission, which lets requests with cache hits in first.",
      kv: "paged, 64-token blocks", kvNote: "vLLM 0.34 raised the default block size from 16 to 64 tokens (still 16 on ROCm), turned on the extensible KV cache and set gpu_memory_utilization to 1.0 by default. vLLM reports MiniMax-M3 on H200 going from 433K to 672K cacheable tokens, with TPOT 6–18 % slower on some models (vendor-reported).",
      prefix: "automatic prefix caching", prefixNote: "vLLM hashes each full block together with every token before it, so a new request with the same opening finds those blocks and skips their prefill.",
      decode: "Model Runner V2 is now vLLM's only execution core. For Qwen3.5, 0.34 adds breakable CUDA graphs without torch.compile and reports 3.0–8.8 % lower inter-token latency (vendor-reported).",
      trace: ["vllm serve meta-llama/Llama-3.1-8B-Instruct", "router.pick(replicas, policy='cache_aware')", "VLLM_USE_RUST_FRONTEND=1  # experimental", "--max-num-active-seqs 256", "--long-prefill-token-threshold auto", "--block-size 64  # 0.34 default on CUDA", "--enable-prefix-caching", "stream = client.chat.completions.create(..., stream=True)"],
    },
    sglang: {
      name: "SGLang 1.0", short: "SGLang", router: "sgl-router", routerNote: "sgl-router, a lean Rust router that replaced sgl-model-gateway in SGLang 1.0",
      front: "HTTP server", frontNote: "SGLang's HTTP server applies the chat template and tokenizes; a Rust HTTP frontend is experimental. SGLang 1.0 is about API stability: old flags now fail at startup and print the new name.",
      sched: "SGLang's scheduler also forms a new batch every step and can mix prefill chunks with decodes; in 1.0, settings that used to be silently ignored are rejected.",
      kv: "radix tree of KV pages", kvNote: "SGLang 1.0 keeps KV in a radix tree; the default UnifiedRadixTree manages full attention, sliding-window and Mamba-style state in one tree.",
      prefix: "RadixAttention", prefixNote: "RadixAttention walks the radix tree to find the longest cached prefix; since 0.5.21 that prefix-cache core is written in Rust by default.",
      decode: "SGLang 1.0 promises no feature removal without a deprecation first during 1.x; admin APIs now need --admin-api-key.",
      trace: ["python -m sglang.launch_server --model meta-llama/Llama-3.1-8B-Instruct", "sgl_router.route(req, policy='cache_aware')", "tokens = tokenizer.apply_chat_template(messages)", "--attn-dp-size 1  # 1.0 name for --enable-dp-attention", "--chunked-prefill-size 2048", "tree = UnifiedRadixTree()  # default in 1.0", "node = tree.match_prefix(tokens)  # RadixAttention", "for chunk in stream: yield chunk  # SSE"],
    },
    trtllm: {
      name: "TensorRT-LLM 1.3", short: "TRT-LLM", router: "Dynamo router", routerNote: "a router in front of the engines, such as NVIDIA Dynamo's Rust KV-aware router, a common pairing for TensorRT-LLM",
      front: "trtllm-serve API", frontNote: "TensorRT-LLM 1.3 serves OpenAI-style APIs and also Anthropic's /v1/messages. It runs on the PyTorch backend only: the TensorRT backend and trtllm-build are gone, so there is no engine-building step before serving.",
      sched: "TensorRT-LLM's scheduler also adds and retires requests at every step, so the batch is never left half empty.",
      kv: "KV Cache Manager V2", kvNote: "TensorRT-LLM 1.3 ships KV Cache Manager V2 and NVFP4 KV, which stores each value in about 4 bits, about a quarter of BF16.",
      prefix: "KV block reuse", prefixNote: "TensorRT-LLM keeps filled KV blocks after a request ends and hands them to later requests that start with the same tokens.",
      decode: "TensorRT-LLM 1.3 runs decode on the PyTorch backend; NVFP4 KV shrinks the bytes every decode step must read.",
      trace: ["trtllm-serve meta-llama/Llama-3.1-8B-Instruct  # PyTorch backend", "dynamo_router.pick(workers, kv_overlap=True)", "POST /v1/messages  # Anthropic API, new in 1.3", "scheduler.add_new_requests(free_slots)", "max_num_tokens = 2048  # prefill chunk budget", "kv_cache_manager = KVCacheManagerV2()", "kv_cache_config.enable_block_reuse = True", "for out in llm.generate_async(prompt, streaming=True): send(out)"],
    },
  };
  const WORK = {
    chat: { name: "Chat", lower: "chat", prompt: 1500, shared: 500, out: 300, what: "system prompt" },
    agent: { name: "Agent", lower: "agent", prompt: 30000, shared: 28000, out: 200, what: "tool schemas and history" },
  };
  const SE_STEPS = ["Kitchen", "Router", "Tokenize", "Batching", "Chunking", "Paged KV", "Prefix hit", "Decode", "Recap"];

  function seModel(c) {
    const e = ENGINES[c.engine], w = WORK[c.workload], s = c.step;
    const blocks = Math.ceil(w.prompt / BLOCK);
    const sharedBlocks = Math.floor(w.shared / BLOCK);
    const reused = sharedBlocks * BLOCK;
    const hit = reused / w.prompt;
    const prefillCold = w.prompt / PREFILL_RATE * 1000;
    const prefillWarm = (w.prompt - reused) / PREFILL_RATE * 1000;
    const front = ROUTE + TOKENIZE;
    const ttftNaive = front + Q_STATIC + prefillCold;
    const ttftCold = front + Q_CONT + prefillCold;
    const ttftWarm = front + Q_CONT + prefillWarm;
    const chunks = Math.ceil(w.prompt / 2048);
    const finalBlocks = Math.ceil((w.prompt + w.out) / BLOCK);
    const busy = s <= 2 ? 40 : s === 3 ? 85 : 90;
    return { e, w, s, blocks, sharedBlocks, reused, hit, prefillCold, prefillWarm, ttftNaive, ttftCold, ttftWarm, chunks, finalBlocks, busy };
  }

  function seGeo(p) {
    const box = { w: 120, d: 80, h: 44 };
    if (p.narrow) {
      return {
        user: put("person", -150, -330), router: put("router", 90, -290), front: put("server", -120, -170, box),
        sched: put("server", 110, -90, box), queue: put("tray", -100, 0, { w: 120, d: 40, h: 12 }),
        gpu: put("gpu-board", 80, 130), kv: put("tray", -110, 260, { w: 160, d: 80, h: 16 }),
      };
    }
    return {
      user: put("person", -440, -20), router: put("router", -300, -100), front: put("server", -130, -20, box),
      sched: put("server", 50, -110, box), queue: put("tray", 120, -10, { w: 120, d: 40, h: 12 }),
      gpu: put("gpu-board", 250, 110), kv: put("tray", -20, 170, { w: 160, d: 80, h: 16 }),
    };
  }

  function seSheet(c, m) {
    const w = m.w;
    switch (c.step) {
      case 0: return ["One " + w.lower + " request", [["Prompt", int(w.prompt) + " tokens"], ["Shared opening", int(w.shared) + " tokens"], ["Answer", int(w.out) + " tokens"], ["TTFT clock", "starts now", "work"]]];
      case 1: return ["Router", [["Replicas", "3 (illustrative)"], ["Policy", c.workload === "agent" ? "KV-aware + session" : "least loaded"], ["Router", m.e.router], ["TTFT so far", "≈ " + ROUTE + " ms", "work"]]];
      case 2: return ["Frontend", [["Chat template", "applied"], ["Text → tokens", int(w.prompt)], ["Grammar mask", "if JSON asked"], ["TTFT so far", "≈ " + (ROUTE + TOKENIZE) + " ms", "work"]]];
      case 3: return ["Wait for a GPU slot", [["Static batch", "≈ " + Q_STATIC + " ms", "stop"], ["Continuous", "≤ 1 step ≈ " + Q_CONT + " ms", "pass"], ["GPU busy", "40 % → 85 %"], ["TTFT so far", "≈ " + (ROUTE + TOKENIZE + Q_CONT) + " ms", "work"]]];
      case 4: return ["Chunked prefill", [["Prompt", int(w.prompt) + " tokens"], ["Chunk budget", "2,048 tokens/step"], ["Chunks", int(m.chunks)], ["Prefill at 20K tok/s", "≈ " + msText(m.prefillCold)], ["TTFT", "≈ " + msText(m.ttftCold), "work"]]];
      case 5: return ["KV bytes · Llama 3.1 8B", [["2 × 32 layers × 8 heads", "× 128 × 2 B"], ["Per token", "= 131,072 B (128 KiB)"], ["× 64 tokens", "= 8 MiB per block"], ["⌈" + int(w.prompt) + " ÷ 64⌉", "= " + int(m.blocks) + " blocks", "kv"], ["KV for this prompt", gib(m.blocks * BLOCK * KV_TOKEN)]]];
      case 6: return ["Prefix cache hit", [["Shared opening", int(w.shared) + " tokens"], ["Full blocks", "⌊" + int(w.shared) + " ÷ 64⌋ = " + int(m.sharedBlocks)], ["Reused", int(m.reused) + " tokens", "pass"], ["Hit rate", Math.round(m.hit * 100) + " %", "pass"], ["TTFT", msText(m.ttftCold) + " → " + msText(m.ttftWarm), "work"]]];
      case 7: return ["Decode and stream", [["First token", "≈ " + msText(m.ttftWarm)], ["Then every", "≈ " + TPOT + " ms (TPOT)"], ["Answer", int(w.out) + " tokens"], ["Last token", "≈ " + msText(m.ttftWarm + w.out * TPOT), "kv"], ["KV now", int(m.finalBlocks) + " blocks"]]];
      default: return ["Before → after · " + w.name, [["GPU busy", "40 % → 90 %", "pass"], ["Wait for a slot", Q_STATIC + " → " + Q_CONT + " ms"], ["Prefix hit", "0 → " + Math.round(m.hit * 100) + " %", "pass"], ["TTFT", msText(m.ttftNaive) + " → " + msText(m.ttftWarm), "work"]]];
    }
  }

  const seSteps = [
    {
      name: "Kitchen", tag: "Analogy",
      title: "A serving engine is a restaurant kitchen with one very fast stove",
      copy: (c) => `Picture a busy restaurant. A host seats you, a waiter writes your order in kitchen shorthand, a head chef decides which dishes go on the stove together, the cooks keep a notebook page per table, and plates go out one course at a time. A serving engine does the same with your prompt: route it, tokenize it, batch it with other users, keep its KV cache in GPU memory, and stream tokens back. We follow one ${WORK[c.workload].lower} request through ${ENGINES[c.engine].name}, starting from a naive server that keeps the GPU only 40 % busy.`,
      note: ["Illustrative numbers", "The GPU busy share, latencies and the prefill speed of 20,000 tokens/s in this lesson are teaching numbers, not measurements. The engine toggle changes names and features; the numbers stay the same on purpose, because no like-for-like benchmark of the three engines is cited here."],
    },
    {
      name: "Router", tag: "Route",
      title: "The router picks which engine replica gets the request",
      copy: (c) => { const e = ENGINES[c.engine]; return `Large services run several copies (replicas) of the engine. The router in front, here ${e.routerNote}, picks one. For short chat turns the least-busy replica is fine; ${c.workload === "agent" ? "for an agent it matters more where the session's KV cache already lives, so a KV-aware router with session affinity sends each turn back to the replica that holds its 28,000-token history" : "for agents with long histories a KV-aware router would send each turn back to the replica that already holds its KV cache"}. Routers in 2026 are mostly written in Rust.`; },
      note: ["Illustrative", "Three replicas and the 1 ms routing time are illustrative. The next lesson scales this up to whole GPU pools."],
    },
    {
      name: "Tokenize", tag: "Frontend",
      title: "The frontend turns text into tokens the model can read",
      copy: (c) => { const e = ENGINES[c.engine], w = WORK[c.workload]; return `The frontend applies the model's chat template (who said what), splits the text into ${int(w.prompt)} tokens and, if you asked for JSON, prepares a grammar mask that forbids invalid tokens. ${e.frontNote}`; },
      note: ["Data-science view", "Tokens are what you pay for and what fills memory: every later number in this lesson is counted per token, not per character."],
    },
    {
      name: "Batching", tag: "Scheduler",
      title: "Continuous batching refills the batch at every step",
      copy: (c) => `A static batch starts together and ends together: a new request waits until the slowest answer in the current batch is finished, and the GPU idles as early finishers leave. Continuous batching schedules one step (one token per running request) at a time; when a request finishes, a waiting one joins on the very next step. The wait drops from about ${Q_STATIC} ms to under one step, and the GPU stays busy. ${ENGINES[c.engine].sched}`,
      note: ["Illustrative numbers", "40 % → 85 % GPU busy and the 400 ms vs 20 ms wait are teaching numbers that show the direction of the effect."],
    },
    {
      name: "Chunking", tag: "Scheduler",
      title: "Chunked prefill cuts a long prompt into slices that share each step",
      copy: (c) => { const m = seModel(c); return `Prefill reads the whole prompt at once and is compute-heavy; decode makes one token per user and is memory-bound. A ${int(m.w.prompt)}-token prompt processed in one go would freeze every other user's token stream while it runs. Chunked prefill cuts it into ${m.chunks > 1 ? int(m.chunks) + " slices" : "slices (here one)"} of up to 2,048 tokens and mixes each slice with the other users' decode tokens in the same step, so nobody stutters. This request's own prefill still takes about ${msText(m.prefillCold)} at 20,000 tokens/s.`; },
      note: ["Illustrative numbers", "The 2,048-token chunk budget and the 20,000 tokens/s prefill speed are illustrative; engines expose the chunk budget as a setting."],
    },
    {
      name: "Paged KV", tag: "Memory",
      title: "The KV cache is stored in fixed-size blocks, like pages of a notebook",
      copy: (c) => { const m = seModel(c); return `While it reads the prompt, the model writes a key and a value for every token in every layer: the KV cache, the notebook that lets later tokens skip rereading the whole prompt. Llama 3.1 8B needs 2 × 32 layers × 8 KV heads × 128 × 2 bytes = 128 KiB per token, so this prompt fills ${int(m.blocks)} blocks of 64 tokens (${gib(m.blocks * BLOCK * KV_TOKEN)}). Blocks need not sit next to each other, so almost no memory is wasted. ${m.e.kvNote}`; },
      note: ["Formula", "KV bytes per token = 2 (K and V) × layers × KV heads × head_dim × bytes per value. Blocks are counted in 64-token blocks for every engine so the numbers compare."],
    },
    {
      name: "Prefix hit", tag: "Memory",
      title: "Requests with the same opening reuse its KV blocks instead of recomputing them",
      copy: (c) => { const m = seModel(c); return `Most requests start the same way: a system prompt, tool schemas, a long chat or agent history. ${m.e.prefixNote} Here ${int(m.sharedBlocks)} full blocks (${int(m.reused)} of ${int(m.w.shared)} shared tokens; the partly filled last block is recomputed) are found, a ${Math.round(m.hit * 100)} % hit, and only ${int(m.w.prompt - m.reused)} tokens still need prefill. Time to first token falls from about ${msText(m.ttftCold)} to ${msText(m.ttftWarm)}${c.workload === "agent" ? ": for agents, the cache hit rate is the main driver of TTFT" : ""}.`; },
      note: ["Illustrative", "Token counts per workload are illustrative; the full-block rule follows vLLM's prefix caching design. TTFT here = 1 ms route + 2 ms tokenize + 20 ms wait + uncached tokens ÷ 20,000 tokens/s."],
    },
    {
      name: "Decode", tag: "Stream",
      title: "Decode writes one token per step and streams each one back right away",
      copy: (c) => { const m = seModel(c); return `After prefill, every step adds one token per running request: the GPU rereads the weights and this request's KV blocks, picks the next token and appends one more K,V entry. Each token is sent back immediately over a stream (server-sent events), so you see text after about ${msText(m.ttftWarm)} and then a new token every ${TPOT} ms or so, about ${msText(m.ttftWarm + m.w.out * TPOT)} for all ${int(m.w.out)} tokens. ${m.e.decode}`; },
      note: ["Illustrative", "20 ms per output token (TPOT) is a teaching number. The speculative decoding lesson shows how to get more than one token per weight read."],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => { const m = seModel(c); return `${m.e.name}, ${m.w.lower}: TTFT ${msText(m.ttftNaive)} → ${msText(m.ttftWarm)}, GPU busy 40 % → 90 %`; },
      copy: (c) => { const m = seModel(c); return `The router picks a replica (KV-aware for agents), the frontend makes tokens, continuous batching and chunked prefill keep the GPU full without freezing anyone, paged blocks store the KV cache with little waste, the prefix cache skips ${Math.round(m.hit * 100)} % of the prompt, and decode streams one token per step. vLLM, SGLang and TensorRT-LLM all build this same pipeline; they differ in defaults and in how they store the cache. Click any object to revisit its step.`; },
      note: ["Choosing (the note's rule of thumb, not official advice)", "Unsure: vLLM. Heavy prefix reuse (agents, RAG) or structured output: SGLang, or vLLM with prefix caching, and try both. All-NVIDIA and squeezing the last 10–20 %: TensorRT-LLM, or Dynamo with any engine."],
    },
  ];

  function seDraw(p, c) {
    const m = seModel(c), G = seGeo(p), s = c.step, e = m.e, w = m.w;
    const recap = s === 8;
    const sig = (k) => [k, s, c.engine, c.workload].join("|");
    const on = { router: s >= 1, front: s >= 2, sched: s >= 3, kv: s >= 5 };
    const focus = { user: s === 0 || s === 7, router: s === 1, front: s === 2, sched: s === 3 || s === 4, gpu: s === 0 || s === 4 || s === 7, kv: s === 5 || s === 6 };
    const tone = (k, hot = "active") => (recap ? "pass" : focus[k] ? hot : "base");
    const link = (n) => (recap ? n : undefined);

    // The request path: user → router → frontend → scheduler → GPU.
    const chain = [G.user, on.router && G.router, on.front && G.front, on.sched && G.sched, G.gpu].filter(Boolean);
    const pathPts = chain.map((o) => topOf(o, o === G.user ? -24 : 4));
    quiet(p.wire({ key: "w-main", path: pathPts, state: s === 7 ? "kv" : "flow", sig: "wm" + chain.length + (s === 7) }));
    if (on.kv) quiet(p.wire({ key: "w-kv", path: [midOf(G.gpu, 8), topOf(G.kv, 6)], state: s === 5 || s === 6 ? "kv" : "idle", sig: "wkv" + (s === 5 || s === 6) }));
    if (on.sched) quiet(p.wire({ key: "w-q", path: [topOf(G.queue, 2), topOf(G.sched, 2)], state: s === 3 || s === 4 ? "flow" : "idle", sig: "wq" + (s === 3 || s === 4) }));

    const items = [
      { ...G.user, key: "user", draw: () => p.sprite({ key: "user", kind: "person", ...G.user, tone: tone("user", "kv"), label: "You", fs: 13, link: link(1), sig: sig("user") }) },
      { ...G.gpu, key: "gpu", draw: () => p.sprite({ key: "gpu", kind: "gpu-board", ...G.gpu, tone: tone("gpu"), state: m.busy >= 85 ? "busy" : "idle", label: s === 0 ? "GPU · the stove" : "GPU · " + e.short, fs: 13, link: link(5), sig: sig("gpu") + m.busy }) },
    ];
    if (on.router) items.push({ ...G.router, draw: () => p.sprite({ key: "router", kind: "router", ...G.router, tone: tone("router", "work"), label: "Router", fs: 13, link: link(2), sig: sig("router") }) });
    if (on.front) items.push({ ...G.front, draw: () => p.sprite({ key: "front", kind: "server", ...G.front, tone: tone("front", "work"), label: "Frontend", fs: 13, link: link(3), sig: sig("front") }) });
    if (on.sched) {
      items.push({ ...G.sched, draw: () => p.sprite({ key: "sched", kind: "server", icon: "gear", ...G.sched, tone: tone("sched", "work"), label: "Scheduler", fs: 13, link: link(4), sig: sig("sched") }) });
      items.push({ ...G.queue, draw: () => drawQueue(p, G.queue, c, m) });
    }
    if (on.kv) items.push({ ...G.kv, draw: () => drawKv(p, G.kv, c, m) });
    for (const it of byDepth(items)) it.draw();

    // Traffic: prompts travel in, tokens stream out.
    const first = pathPts[0], last = pathPts[pathPts.length - 1];
    if (s === 7 || recap) {
      p.flow({ path: pathPts.slice().reverse(), tone: "pass", count: 4, period: 2600 });
      p.flow({ path: [topOf(G.kv, 6), midOf(G.gpu, 8)], tone: "kv", count: 2, period: 1200 });
    } else {
      const upTo = s === 0 ? pathPts.length : Math.min(pathPts.length, s + 1);
      p.travel({ path: pathPts.slice(0, Math.max(2, upTo)), tone: "active", label: s >= 2 ? "tok" : "req", duration: 900 + 250 * upTo, keep: false, r: 13 });
      if (s >= 3) p.flow({ path: [topOf(G.sched, 4), last], tone: "active", count: 3, period: 1500 });
      if (s === 5 || s === 6) p.flow({ path: [midOf(G.gpu, 8), topOf(G.kv, 6)], tone: "kv", count: 3, period: 1400 });
    }
    void first;

    // Gauges: GPU busy always; prefix hit once the cache exists.
    const nar = p.narrow;
    p.gauge({ key: "g-busy", at: topOf(G.gpu, 4), dx: nar ? 60 : 60, dy: nar ? -110 : 120, label: "GPU busy", value: m.busy, text: m.busy + " %", sig: sig("gb") + m.busy });
    if (s >= 6) p.gauge({ key: "g-hit", at: topOf(G.kv, 14), dx: nar ? 0 : -150, dy: nar ? 90 : 80, label: "Prefix hit", value: Math.round(m.hit * 100), text: Math.round(m.hit * 100) + " %", tone: "pass", sig: sig("gh") });

    // One callout per step.
    const callout = {
      0: [G.user, ["1 diner, 1 order:", int(w.prompt) + "-token prompt"], "kv"],
      1: [G.router, [c.workload === "agent" ? "Back to the replica" : "Least-busy replica", c.workload === "agent" ? "with this session" : "of 3"], "work"],
      2: [G.front, [int(w.prompt) + " tokens", "chat template applied"], "work"],
      3: [G.sched, ["New request joins", "on the next step"], "pass"],
      4: [G.queue, [m.chunks > 1 ? int(m.chunks) + " prefill slices" : "1 prefill slice", "+ other users' decodes"], "work"],
      5: [G.kv, [int(m.blocks) + " blocks × 8 MiB", "not contiguous"], "kv"],
      6: [G.kv, [int(m.sharedBlocks) + " blocks reused", "skip " + int(m.reused) + " tokens"], "pass"],
      7: [G.user, ["Token by token", "first ≈ " + msText(m.ttftWarm)], "pass"],
      8: [G.gpu, ["TTFT " + msText(m.ttftNaive) + " → " + msText(m.ttftWarm)], "pass"],
    }[s];
    if (callout) {
      const [obj, text, t] = callout;
      // Desktop offsets per object keep callouts out of the worksheet corner (top right).
      const off = nar ? (obj === G.kv ? [0, 90] : [0, -80])
        : obj === G.kv ? [-230, -50] : obj === G.queue ? [170, -30] : obj === G.gpu ? [0, -110] : obj === G.user ? [30, -100] : [0, -100];
      p.pill({ key: "p-step", at: topOf(obj, 4), dx: off[0], dy: off[1], text, tone: t, fs: 13, sig: sig("pill") });
    }

    const [title, rows] = seSheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", sig: sig("sheet") });
  }

  // Requests waiting for the scheduler, then prefill slices mixed with decode tokens.
  function drawQueue(p, q, c, m) {
    const s = c.step;
    p.block({ key: "queue", ...q, tone: "base", label: "Queue", fs: 11, sig: "queue" });
    const n = 4;
    for (let i = 0; i < n; i += 1) {
      let tone = "ghost", h = 3;
      if (s === 3) { tone = i === 0 ? "active" : "kv"; h = 14; }
      else if (s === 4) { tone = i < Math.min(3, m.chunks) ? "work" : "kv"; h = 14; }
      else if (s > 4) { tone = "kv"; h = 8; }
      p.block({ key: "q" + i, x: q.x + 6 + i * 28, y: q.y + 8, z: q.h, w: 24, d: 24, h, tone, sig: ["q", i, tone, h].join("|") });
    }
  }

  // The KV block pool: 12 slots shown (schematic); shared prefix blocks turn green at the prefix step.
  function drawKv(p, k, c, m) {
    const s = c.step;
    p.block({ key: "kvpool", ...k, tone: s === 5 || s === 6 ? "kv" : "base", label: "KV blocks", fs: 12, link: s === 8 ? 6 : undefined, sig: "kvpool" + (s === 5 || s === 6) });
    const slots = 12;
    const used = c.workload === "agent" ? 11 : 4;
    const shared = s >= 6 ? (c.workload === "agent" ? 10 : 1) : 0;
    for (let i = 0; i < slots; i += 1) {
      const col = i % 6, row = Math.floor(i / 6);
      let tone = "ghost", h = 3;
      if (i < shared) { tone = "pass"; h = 14; }
      else if (i < used) { tone = s === 5 ? "active" : "kv"; h = 14; }
      else if (s === 7 && i === used) { tone = "kv"; h = 10; }
      const node = p.block({ key: "kb" + i, x: k.x + 6 + col * 25, y: k.y + 8 + row * 34, z: k.h, w: 22, d: 28, h, tone, sig: ["kb", i, tone, h].join("|") });
      quiet(node);
    }
  }

  L["serving-engines"] = {
    id: "serving-engines",
    title: "Inside a serving engine: vLLM, SGLang, TensorRT-LLM",
    goal: "Follow one request through a modern serving engine and see how batching, paged KV and prefix caching keep the GPU busy and the first token fast.",
    viewBox: "-520 -270 1040 560",
    compactViewBox: "-300 -440 600 860",
    legend: [["Request / step in focus", "#a84028"], ["Control path", "#a87a25"], ["KV cache", "#356283"], ["Reused prefix / output", "#2e7556"]],
    toggles: [
      { id: "engine", label: "Engine", options: [["vllm", "vLLM 0.34"], ["sglang", "SGLang 1.0"], ["trtllm", "TensorRT-LLM 1.3"]] },
      { id: "workload", label: "Workload", options: [["chat", "Chat"], ["agent", "Agent, long shared prefix"]] },
    ],
    steps: seSteps,
    status: (c) => `${ENGINES[c.engine].name} · ${WORK[c.workload].name} · ${SE_STEPS[c.step]}`,
    draw: seDraw,
    readouts(c) {
      const m = seModel(c), s = c.step;
      const ttft = s === 0 ? "—" : s === 1 ? "≈ 1 ms so far" : s === 2 ? "≈ 3 ms so far" : s === 3 ? "≈ 23 ms so far" : s <= 5 ? "≈ " + msText(m.ttftCold) : s <= 7 ? "≈ " + msText(m.ttftWarm) : msText(m.ttftNaive) + " → " + msText(m.ttftWarm);
      const blocks = s < 5 ? "—" : s === 5 ? int(m.blocks) + " × 64 tokens" : s === 6 ? int(m.blocks - m.sharedBlocks) + " new + " + int(m.sharedBlocks) + " reused" : int(m.finalBlocks) + " blocks";
      const hit = s < 6 ? (s === 5 ? "0 % (cold)" : "—") : Math.round(m.hit * 100) + " %";
      const feature = [
        "naive server · static batches",
        m.e.router,
        m.e.front,
        "continuous batching",
        "chunked prefill",
        m.e.kv,
        m.e.prefix,
        "token streaming",
        "all of the above",
      ][s];
      return [
        ["GPU busy", s === 8 ? "40 % → 90 %" : m.busy + " %", m.busy >= 85 ? "pass" : "stop"],
        ["KV blocks", blocks],
        ["Prefix hit", hit, s >= 6 ? "pass" : null],
        ["TTFT", ttft],
        ["In focus", feature],
        ["Engine · workload", `${m.e.name} · ${m.w.name}, ${int(m.w.prompt)}-token prompt (illustrative)`, "log"],
      ];
    },
    quiz: [
      {
        q: "An agent's prompt is 30,000 tokens and the first 28,000 match a cached session. With 64-token KV blocks, how many tokens can be reused?",
        options: ["28,000", "27,968", "30,000"],
        answer: 1,
        why: "Only full blocks are reused: ⌊28,000 ÷ 64⌋ = 437 blocks = 27,968 tokens. The partly filled last block and the 2,000 new tokens are prefilled again.",
      },
      {
        q: "What does continuous batching change compared with a static batch?",
        options: ["A finished request's slot is refilled on the very next step", "Each request gets its own GPU", "Prompts are cut into 2,048-token chunks"],
        answer: 0,
        why: "Continuous batching schedules one step at a time, so a waiting request joins as soon as any running request finishes. Chunking long prompts is chunked prefill, a separate technique.",
      },
    ],
    sources: [SRC.note, SRC.vRel, SRC.vDocs, SRC.vPrefix, SRC.vRust, SRC.vRouter, SRC.paged, SRC.sgl, SRC.sglPaper, SRC.trt, SRC.dynamo],
  };

  /* ================================================================== 2 · stub (being built) */
  L["disaggregated-serving"] = {
    id: "disaggregated-serving",
    title: "Serving at rack scale: P/D split, wide EP and KV tiers",
    goal: "See how prefill and decode pools, expert parallelism and a tiered KV cache serve one model across a 72-GPU rack.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "rack", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  L["speculative-decoding"] = {
    id: "speculative-decoding",
    title: "Speculative decoding: guess cheaply, verify in one pass",
    goal: "Learn how drafters such as EAGLE-3, MTP and suffix decoding let one weight read produce several tokens.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "chip", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "serving-engines": {
      minutes: 14, level: "Intermediate",
      metrics: ["GPU busy", "KV blocks", "Prefix hit", "TTFT"],
      learn: [
        ["What the router and frontend do before the GPU sees a request", 2],
        ["How continuous batching and chunked prefill keep the GPU busy", 4],
        ["How paged KV blocks are sized and stored", 5],
        ["Why prefix caching cuts time to first token, above all for agents", 6],
        ["How vLLM, SGLang and TensorRT-LLM differ in 2026", 8],
      ],
      ideas: [
        "A serving engine is a kitchen: route, write the order down, batch dishes, keep notes per table, plate one course at a time.",
        "The router picks a replica; for agents a KV-aware router sends each turn back to the replica that holds its history.",
        "The frontend applies the chat template and turns text into tokens; tokens are the unit of cost and memory.",
        "Continuous batching refills a finished request's slot on the next step, so nobody waits for a whole batch.",
        "Chunked prefill slices a long prompt so it shares steps with other users' decodes instead of freezing them.",
        "KV bytes per token = 2 × layers × KV heads × head_dim × bytes; paged blocks store them with little waste.",
        "A prefix cache hit reuses full KV blocks of a shared opening and skips their prefill.",
        "Decode adds one token per step and streams it at once, so text appears long before the answer is done.",
        "All three engines build the same pipeline; defaults and cache structures differ, so measure on your workload.",
      ],
    },
    "disaggregated-serving": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
    "speculative-decoding": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
  });
  Object.assign(lessonTraces, {
    "serving-engines": [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (c) => ENGINES[c.engine].trace[i]).concat([
      (c) => `ttft = route + tokenize + wait + uncached_tokens / prefill_rate  # ${WORK[c.workload].lower}`,
    ]),
    "disaggregated-serving": ["draft()", "recap()"],
    "speculative-decoding": ["draft()", "recap()"],
  });
})();
