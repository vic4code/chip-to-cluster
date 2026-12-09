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
      trace: ["vllm serve meta-llama/Llama-3.1-8B-Instruct", "router.pick(replicas, policy='cache_aware')", "VLLM_USE_RUST_FRONTEND=1  # experimental", "--max-num-active-seqs 256", "--long-prefill-token-threshold 2048  # an integer token count", "--block-size 64  # 0.34 default on CUDA", "--enable-prefix-caching", "stream = client.chat.completions.create(..., stream=True)"],
    },
    sglang: {
      name: "SGLang 1.0", short: "SGLang", router: "sgl-router", routerNote: "sgl-router, a lean Rust router that replaced sgl-model-gateway in SGLang 1.0",
      front: "HTTP server", frontNote: "SGLang's HTTP server applies the chat template and tokenizes; a Rust HTTP frontend is experimental. SGLang 1.0 is about API stability: old flags now fail at startup and print the new name.",
      sched: "SGLang's scheduler also forms a new batch every step and can mix prefill chunks with decodes; in 1.0, settings that used to be silently ignored are rejected.",
      kv: "radix tree of KV pages", kvNote: "SGLang 1.0 keeps KV in a radix tree; its UnifiedRadixTree can manage full attention, sliding-window and Mamba-style state in one tree.",
      prefix: "RadixAttention", prefixNote: "RadixAttention walks the radix tree to find the longest cached prefix; since 0.5.21 that prefix-cache core is written in Rust by default.",
      decode: "SGLang 1.0 promises no feature removal without a deprecation first during 1.x; admin APIs now need --admin-api-key.",
      trace: ["python -m sglang.launch_server --model meta-llama/Llama-3.1-8B-Instruct", "sgl_router.route(req, policy='cache_aware')", "tokens = tokenizer.apply_chat_template(messages)", "--attn-dp-size 1  # 1.0 name for --enable-dp-attention", "--chunked-prefill-size 2048", "tree = UnifiedRadixTree()", "node = tree.match_prefix(tokens)  # RadixAttention", "for chunk in stream: yield chunk  # SSE"],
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
      sched: put("server", 40, -150, box), queue: put("tray", 130, -10, { w: 120, d: 40, h: 12 }),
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
      case 5: return ["KV bytes · Llama 3.1 8B", [["2 × 32 layers", "× 8 heads"], ["× 128 dim × 2 B", "= 128 KiB"], ["× 64 tokens", "= 8 MiB/block"], ["⌈" + int(w.prompt) + " ÷ 64⌉", "= " + int(m.blocks) + " blocks", "kv"], ["KV for this prompt", gib(m.blocks * BLOCK * KV_TOKEN)]]];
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
      { ...G.gpu, key: "gpu", draw: () => p.sprite({ key: "gpu", kind: "gpu-board", ...G.gpu, tone: tone("gpu"), state: m.busy >= 85 ? "busy" : "idle", label: s === 0 ? "GPU (stove)" : "GPU", fs: 13, link: link(5), sig: sig("gpu") + m.busy }) },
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
    p.gauge({ key: "g-busy", at: topOf(G.gpu, 4), dx: nar ? 60 : 190, dy: nar ? -110 : 175, label: "GPU busy", value: m.busy, text: m.busy + " %", sig: sig("gb") + m.busy });
    if (s >= 6) p.gauge({ key: "g-hit", at: topOf(G.kv, 14), dx: nar ? 0 : 40, dy: nar ? 90 : 130, anchor: nar ? "middle" : "start", label: "Prefix hit", value: Math.round(m.hit * 100), text: Math.round(m.hit * 100) + " %", tone: "pass", sig: sig("gh") });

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
      8: [G.user, ["TTFT " + msText(m.ttftNaive) + " → " + msText(m.ttftWarm)], "pass"],
    }[s];
    if (callout) {
      const [obj, text, t] = callout;
      // Desktop offsets per object keep callouts out of the worksheet corner (top right).
      const off = nar ? (obj === G.kv ? [0, 90] : [0, -80])
        : obj === G.kv ? [-230, -125] : obj === G.queue ? [170, -30] : obj === G.gpu ? [0, -110] : obj === G.user ? [30, -100] : [0, -100];
      p.pill({ key: "p-step", at: topOf(obj, 4), dx: off[0], dy: off[1], text, tone: t, fs: 13, sig: sig("pill") });
    }

    const [title, rows] = seSheet(c, m);
    // Bottom left is the empty part of this floor; top right would cover the scheduler.
    p.card({ key: "sheet", title, rows, corner: "bl", sig: sig("sheet") });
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

  /* ================================================================== 2 · Serving at rack scale */
  // The note's self-check model: 64 layers, 8 KV heads, head_dim 128, FP8 KV (1 byte per value).
  const KV_RACK = 2 * 64 * 8 * 128 * 1; // 131,072 bytes = 128 KiB per token
  const LINK_GBS = 50; // GB/s: an illustrative 400 Gb/s RDMA link
  const RECOMPUTE_RATE = 20000; // tokens/s of prefill (illustrative)
  const REPLICAS = 8; // prefill/decode replicas behind the router (illustrative)
  const STACKS = {
    dynamo: {
      name: "NVIDIA Dynamo 1.7", short: "Dynamo", router: "KV-aware router",
      routerNote: "Dynamo's KV-aware router (written in Rust) scores every worker by how much of the prompt it already caches and how loaded it is; a Global Router can route across several pools, and the queue can be ordered by deadline",
      scale: "Dynamo's Planner scales the prefill and decode pools separately to meet latency targets (SLA-driven autoscaling).",
      xfer: "Dynamo moves KV with NIXL, NVIDIA's inference transfer library, over NVLink, RDMA or storage.",
      tiers: "Dynamo deprecated its own KV Block Manager (KVBM) in 1.5 and stopped shipping it in 1.7: offload now uses each engine's native tiers (vLLM tiered offloading, SGLang HiCache) or LMCache and Mooncake.",
      ep: "Dynamo runs Wide-EP through the engine underneath (vLLM, SGLang or TensorRT-LLM).",
      trace: ["python3 -m dynamo.frontend --http-port 8000; python3 -m dynamo.vllm --model <model>  # aggregated: one worker type", "planner.scale(prefill=4, decode=8)  # SLA targets", "nixl.write(kv_blocks, decode_worker)  # NVLink / RDMA", "router.pick(workers, kv_overlap_score, load)", "vllm serve ... --data-parallel-size 32 --enable-expert-parallel --enable-eplb", "kv: engine-native tiers (KVBM deprecated in 1.5, gone in 1.7)", "vllm: elastic EP scale 16 -> 20 GPUs (NIXL EP)", "dynamo: router + planner + NIXL over vLLM / SGLang / TRT-LLM"],
    },
    llmd: {
      name: "llm-d 1.1", short: "llm-d", router: "prefix-aware picker",
      routerNote: "llm-d's router, built around the Endpoint Picker that moved from the Kubernetes Gateway API Inference Extension into llm-d, scores pods by prefix-cache hits and load; 1.1 adds fairer flow control, cache-aware admission and a highly available router",
      scale: "llm-d runs on Kubernetes (a CNCF Sandbox project started by Red Hat, Google Cloud, IBM Research, CoreWeave and NVIDIA), so prefill and decode are separate deployments that scale on their own.",
      xfer: "llm-d uses the engine's KV connector; vLLM's peer-to-peer tier moves KV over RDMA through NIXL, and the router (such as llm-d) decides which peer to pull from.",
      tiers: "llm-d supports tiered KV offload; in vLLM all offloaded KV flows through host DRAM first, then on to file systems, object storage or peers.",
      ep: "llm-d's well-lit paths include P/D disaggregation with Wide-EP for large MoE models.",
      trace: ["kubectl apply -f model-server.yaml  # one pool", "kubectl apply -n <ns> -k guides/pd-disaggregation/modelserver/...  # prefill and decode roles, replicas set per role", "kv_transfer_config = {'kv_connector': 'NixlConnector'}", "epp.pick(pods, scorers=['prefix-cache', 'load'])", "decode: --data-parallel-size 32 --enable-expert-parallel --enable-eplb", "vllm: TieringOffloadingSpec(cpu_bytes_to_use, secondary_tiers)", "vllm: elastic EP scale 16 -> 20 GPUs (NIXL EP)", "llm-d: gateway + endpoint picker + P/D pools on Kubernetes"],
    },
  };
  const TRAFFIC = {
    chat: { name: "Chat", lower: "chat", context: 2000, fresh: 2000, shared: 500, what: "the system prompt" },
    agent: { name: "Agent", lower: "agent", context: 100000, fresh: 2000, shared: 98000, what: "the session's history" },
  };
  const DS_STEPS = ["Busy kitchen", "Split P/D", "KV transfer", "KV router", "Wide EP", "KV tiers", "Elastic EP", "Recap"];

  function dsModel(c) {
    const st = STACKS[c.stack], t = TRAFFIC[c.traffic], s = c.step;
    const kvFull = t.context * KV_RACK, kvFresh = t.fresh * KV_RACK;
    const hitAware = t.shared / t.context;
    // Random routing: the system prompt is warm everywhere; a private session lives on 1 of 8 replicas.
    const hitRandom = c.traffic === "chat" ? hitAware : hitAware / REPLICAS;
    const moved = s >= 3 && c.traffic === "agent" ? kvFresh : kvFull;
    const reloadMs = kvFull / (LINK_GBS * 1e9) * 1000;
    const recomputeMs = t.context / RECOMPUTE_RATE * 1000;
    return { st, t, s, kvFull, kvFresh, hitAware, hitRandom, moved, reloadMs, recomputeMs };
  }
  const pct = (x) => Math.round(x * 100) + " %";

  // Three views: the cluster (steps 1–4 and the recap), inside the decode rack (wide EP, elastic EP), the KV tiers.
  const dsView = (s) => (s === 4 || s === 6 ? "rack" : s === 5 ? "tiers" : "cluster");
  function dsGeo(p) {
    const n = p.narrow;
    return n ? {
      user: put("person", -150, -340), router: put("router", 80, -280), mixed: put("rack", -20, 60),
      pre: put("rack", -110, -90), dec: put("rack", 110, 40), store: put("storage", -120, 250, { h: 80 }),
      pool: put("rack", -130, -320), sw: put("switch", 110, -250),
      chips: [[-140, -60], [100, 0], [-140, 120], [100, 180], [-140, 300]].map(([u, v]) => put("chip", u, v)),
      tiers: [put("hbm", -120, -320, { w: 80, d: 80, h: 56 }), put("dimm", 110, -200), put("nvme", -110, -60, { w: 80, d: 80, h: 16 }), put("storage", 110, 80, { h: 80 }), put("cloud", -90, 250)],
    } : {
      user: put("person", -460, 80), router: put("router", -310, 0), mixed: put("rack", 20, 40),
      pre: put("rack", -90, -60), dec: put("rack", 170, 130), store: put("storage", 400, 190, { h: 80 }),
      pool: put("rack", -440, 20), sw: put("switch", -20, -180),
      chips: [[-250, 70], [-90, 110], [70, 70], [230, 110], [390, 70]].map(([u, v]) => put("chip", u, v)),
      tiers: [put("hbm", -420, -130, { w: 80, d: 80, h: 56 }), put("dimm", -230, -60), put("nvme", -50, 10, { w: 80, d: 80, h: 16 }), put("storage", 140, 70, { h: 80 }), put("cloud", 360, 150)],
    };
  }

  function dsSheet(c, m) {
    const t = m.t;
    switch (c.step) {
      case 0: return ["One mixed pool", [["Prefill", "compute-bound"], ["Decode", "bandwidth-bound"], ["Same GPUs", "they take turns"], ["Long prompt arrives", "streams pause", "stop"]]];
      case 1: return ["Two pools", [["Prefill pool", "big matrix math"], ["Decode pool", "big batches"], ["Scale", "each on its own", "pass"], ["New cost", "move the KV", "work"]]];
      case 2: return ["KV hand-off · 64 layers", [["2 × 64 × 8 heads", "× 128 × 1 B (FP8)"], ["Per token", "= 128 KiB"], ["× " + int(t.context) + " tokens", "= " + gib(m.kvFull), "kv"], ["At 50 GB/s", "≈ " + msText(m.reloadMs)]]];
      case 3: return ["Where to send it", [["Random of " + REPLICAS, pct(m.hitRandom) + " hit", "stop"], ["KV-aware", pct(m.hitAware) + " hit", "pass"], ["KV to move now", gib(m.moved), "kv"], ["Router", m.st.router]]];
      case 4: return ["Wide EP · DeepSeek-V4.1-Flash", [["Routed experts", "384, top-6"], ["Decode GPUs", "32 (DEP32)"], ["Experts per GPU", "384 ÷ 32 = 12", "kv"], ["EPLB balance", "0.35 → 0.94", "pass"]]];
      case 5: return ["Reload or recompute?", [["Session KV", gib(m.kvFull)], ["Reload at 50 GB/s", "≈ " + msText(m.reloadMs), "pass"], ["Recompute at 20K tok/s", "≈ " + msText(m.recomputeMs), "stop"], ["Keep it if", "reload < recompute"]]];
      case 6: return ["Elastic EP · 16 → 20 GB200", [["Restart vLLM", "197 s down", "stop"], ["First Elastic EP", "100 s down"], ["Now, scale up", "0.82 s down", "pass"], ["Now, scale down", "1.96 s down"]]];
      default: return ["Rack-scale recipe · " + t.name, [["Pools", "prefill + decode"], ["KV moved", gib(m.moved), "kv"], ["Prefix hit", pct(m.hitAware), "pass"], ["Decode", "Wide EP, 12 experts/GPU"], ["Idle KV", "G2 → G4, not deleted"]]];
    }
  }

  const dsSteps = [
    {
      name: "Busy kitchen", tag: "Problem",
      title: "One pool of GPUs doing both jobs makes every stream stutter",
      copy: (c) => `Back to the restaurant, now a chain. Reading a long order (prefill) and plating course after course (decode) are different jobs: prefill is heavy math on the whole prompt at once, decode is one token per user and limited by memory bandwidth. When the same GPUs do both, every long prompt that arrives makes all the running token streams pause. With ${TRAFFIC[c.traffic].lower} traffic that happens ${c.traffic === "agent" ? "on almost every turn, because agent prompts are long" : "less often, but a burst of long prompts still shows up as stutter"}.`,
      note: ["Builds on", "The previous lesson's chunked prefill softens this inside one engine. This lesson splits the two jobs across machines, which is how large deployments run in 2026."],
    },
    {
      name: "Split P/D", tag: "Technique",
      title: "Prefill and decode run on separate GPU pools that scale on their own",
      copy: (c) => `Prefill/decode disaggregation gives each job its own pool: the prefill pool is sized for compute, the decode pool for memory bandwidth and huge batches, and each pool grows or shrinks with its own load. DistServe framed the goal as goodput (requests per second that meet the latency target); Splitwise made the same split. ${STACKS[c.stack].scale} vLLM can also split off the encoder for multimodal models (E/P/D), and SGLang 0.5.21 can switch a machine between prefill and decode without a restart.`,
      note: ["Interview line", "P/D split fixes interference and lets each pool be tuned; the price is moving the KV cache between pools on every request."],
    },
    {
      name: "KV transfer", tag: "Data path",
      title: "The prefill pool ships the prompt's KV cache to a decode GPU",
      copy: (c) => { const m = dsModel(c); return `The decode GPU cannot start until it holds the KV cache that prefill just computed. For a model with 64 layers, 8 KV heads and head_dim 128 in FP8, that is 2 × 64 × 8 × 128 × 1 B = 128 KiB per token, so a ${int(m.t.context)}-token ${m.t.lower} context is ${gib(m.kvFull)}: about ${msText(m.reloadMs)} on a 50 GB/s link. ${m.st.xfer} Mooncake's Transfer Engine (RDMA, NVLink, NVMe-oF, CXL) is the other common choice and is built into vLLM, SGLang, TensorRT-LLM, LMDeploy and Dynamo.`; },
      note: ["Illustrative + vendor-reported", "The 50 GB/s link and the 64-layer model are illustrative. vLLM reports that pushing KV with NIXL in one scatter-gather region lifted a GB300 8P1D setup from 141K to 440K tokens/s per GPU (vendor-reported): the hand-off is worth engineering."],
    },
    {
      name: "KV router", tag: "Technique",
      title: "A KV-aware router sends each request to the worker that already holds its prefix",
      copy: (c) => { const m = dsModel(c); return `With ${REPLICAS} replicas, a random or least-loaded choice finds the cached prefix only by luck. ${m.st.routerNote}. SGLang's own sgl-router (Rust) does the same for SGLang fleets. ${c.traffic === "agent" ? `For an agent the session's ${int(m.t.shared)}-token history lives on one replica, so the hit rate jumps from about ${pct(m.hitRandom)} to ${pct(m.hitAware)}, and only the ${int(m.t.fresh)} new tokens (${gib(m.kvFresh)}) need prefill and transfer.` : `For chat the shared part is the system prompt, which every replica already caches, so routing barely changes the ${pct(m.hitAware)} hit rate: KV-aware routing pays off for agents and long sessions.`}`; },
      note: ["Illustrative", "8 replicas, 2,000 new tokens per turn and the hit rates are teaching numbers computed from those token counts."],
    },
    {
      name: "Wide EP", tag: "Technique",
      title: "Wide expert parallelism spreads a MoE model's experts across a 72-GPU rack",
      copy: (c) => `A mixture-of-experts model sends each token to only a few of its experts. Wide EP gives each GPU just a handful: DeepSeek-V4.1-Flash has 384 routed experts and picks 6 per token, so decoding across 32 GPUs of a GB300 NVL72 rack (DEP32) leaves 12 experts per GPU and room for very large batches. Tokens hop to their experts and back over NVLink through all-to-all kernels such as DeepEP, and EPLB moves busy experts so no GPU becomes the straggler. ${STACKS[c.stack].ep}`,
      note: ["Vendor-reported", "vLLM: on one GB300 NVL72 rack with P/D and Wide-EP, DeepSeek-V4.1-Flash on AgentX reached 954K tokens/s per GPU at a P90 of 196 tokens/s per user; AgentX counts cached input, uncached input and output tokens, so do not compare it with chat benchmarks. EPLB raised expert balance from 0.35 to 0.94. SGLang reports matching or beating DeepSeek's own engine on its benchmark."],
    },
    {
      name: "KV tiers", tag: "Memory",
      title: "Idle KV moves down the tiers, G1 HBM → G2 DRAM → G3 SSD → G3.5 → G4",
      copy: (c) => { const m = dsModel(c); return `HBM (G1) holds the KV in use. When a session goes quiet${c.traffic === "agent" ? ", as an agent does while a tool runs," : ""} its blocks drop to CPU DRAM (G2), then local SSD (G3), rack-level flash on Ethernet (G3.5, NVIDIA's announced CMX on BlueField-4) and shared file or object storage (G4). Bringing ${gib(m.kvFull)} back at 50 GB/s takes about ${msText(m.reloadMs)}; recomputing ${int(m.t.context)} tokens at 20,000 tokens/s takes about ${msText(m.recomputeMs)}. ${m.st.tiers}`; },
      note: ["Rule", "Recomputing costs GPU compute; reloading costs bandwidth. Keep the KV whenever reloading is faster than recomputing. Link speed and prefill rate here are illustrative; G3.5 is announced, shipping not confirmed by the note."],
    },
    {
      name: "Elastic EP", tag: "Resilience",
      title: "Elastic EP adds or removes GPUs without stopping the service",
      copy: () => "A wide-EP decode group is one big machine: if a GPU fails or traffic grows, the old fix was to restart with a new GPU count. vLLM's Elastic EP prepares joining GPUs in the background (start workers, copy weights over NVLink or RDMA, capture CUDA graphs), then pauses the schedulers for a short commit. NIXL EP adds or removes ranks in place, so existing GPUs keep their CUDA graphs, and EPLB then spreads experts onto the newcomers.",
      note: ["Vendor-reported", "vLLM on DeepSeek V4 Pro, GB200: a restart from 16 to 20 GPUs stopped serving for 197 s; the first Elastic EP paused 100 s; the new design pauses 0.82 s scaling up and 1.96 s scaling back to 16."],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => `${STACKS[c.stack].short}, ${TRAFFIC[c.traffic].lower}: split the jobs, route by cache, spread the experts, tier the KV`,
      copy: (c) => { const m = dsModel(c); return `Prefill and decode get their own pools; KV crosses between them over NIXL or Mooncake (${gib(m.moved)} per ${m.t.lower} request here); a KV-aware router keeps sessions on the worker that holds their prefix (${pct(m.hitAware)} hit); wide EP spreads 384 experts over 32 GPUs; idle KV slides down G1 → G4 instead of being thrown away; Elastic EP resizes the group in about a second. Click any object to revisit its step.`; },
      note: ["Reading benchmarks", "Workloads (chat, agent, long context) are not comparable; read throughput together with per-user speed; ask for a reproducible setup for every vendor-reported number."],
    },
  ];

  function dsDraw(p, c) {
    const m = dsModel(c), G = dsGeo(p), s = c.step, st = m.st, t = m.t;
    const nar = p.narrow, view = dsView(s), recap = s === 7;
    const sig = (k) => [k, s, c.stack, c.traffic].join("|");
    const link = (n) => (recap ? n : undefined);

    if (view === "cluster") {
      const split = s >= 1;
      const routerOn = s >= 3 || recap;
      const pools = split ? [G.pre, G.dec] : [G.mixed];
      const front = routerOn ? topOf(G.router, 4) : topOf(G.user, -24);
      quiet(p.wire({ key: "w-user", path: [topOf(G.user, -24), topOf(G.router, 4)], state: routerOn ? "flow" : "idle", sig: "wu" + routerOn }));
      if (split) {
        quiet(p.wire({ key: "w-in", path: [front, topOf(G.pre, -40)], state: "flow", sig: "wi" + routerOn }));
        quiet(p.wire({ key: "w-pd", path: [topOf(G.pre, -20), topOf(G.dec, -20)], state: s === 2 || recap ? "kv" : "idle", width: "wide", sig: "wpd" + (s === 2 || recap) }));
        quiet(p.wire({ key: "w-out", path: [topOf(G.dec, -60), front], state: "soft", sig: "wo" + routerOn }));
      } else quiet(p.wire({ key: "w-in", path: [front, topOf(G.mixed, -40)], state: "flow", sig: "wi0" }));
      if (recap) quiet(p.wire({ key: "w-tier", path: [topOf(G.dec, -100), topOf(G.store, -20)], state: "kv", sig: "wt" }));
      const items = [{ ...G.user, draw: () => p.sprite({ key: "user", kind: "person", ...G.user, tone: s === 0 ? "kv" : "base", label: "User", fs: 13, sig: sig("user") }) }];
      items.push({ ...G.router, draw: () => p.sprite({ key: "router", kind: "router", ...G.router, tone: s === 3 ? "work" : recap ? "pass" : "base", dim: !routerOn, label: routerOn ? "Router" : "Gateway", fs: 13, link: link(4), sig: sig("router") }) });
      if (split) {
        items.push({ ...G.pre, draw: () => p.sprite({ key: "pre", kind: "rack", ...G.pre, tone: s === 1 ? "active" : recap ? "pass" : "base", state: "busy", label: "Prefill pool", fs: 13, link: link(2), sig: sig("pre") }) });
        items.push({ ...G.dec, draw: () => p.sprite({ key: "dec", kind: "rack", ...G.dec, tone: s === 1 || s === 2 ? "kv" : recap ? "pass" : "base", state: "busy", label: "Decode pool", fs: 13, link: recap ? 5 : undefined, sig: sig("dec") }) });
      } else items.push({ ...G.mixed, draw: () => p.sprite({ key: "mixed", kind: "rack", ...G.mixed, tone: "stop", state: "hot", label: "Mixed pool", fs: 13, sig: sig("mixed") }) });
      if (recap) items.push({ ...G.store, draw: () => p.sprite({ key: "store", kind: "storage", ...G.store, tone: "kv", label: "KV tiers", fs: 13, link: 6, sig: sig("store") }) });
      for (const it of byDepth(items)) it.draw();

      // Traffic.
      const inPath = [topOf(G.user, -24), ...(routerOn ? [topOf(G.router, 4)] : []), topOf(pools[0], -40)];
      p.flow({ path: inPath, tone: "active", count: 3, period: 2200 });
      if (split) {
        p.flow({ path: [topOf(G.pre, -20), topOf(G.dec, -20)], tone: "kv", count: s === 2 ? 4 : 2, period: 1600 });
        p.flow({ path: [topOf(G.dec, -60), front, ...(routerOn ? [topOf(G.user, -24)] : [])], tone: "pass", count: 3, period: 2400 });
      } else {
        p.flow({ path: [topOf(G.mixed, -60), topOf(G.user, -24)], tone: "pass", count: 2, period: 3200 });
      }
      if (s === 3) p.gauge({ key: "g-hit", at: topOf(G.router, 4), dx: nar ? 0 : 160, dy: nar ? 90 : 190, label: "Prefix hit", value: Math.round(m.hitAware * 100), text: pct(m.hitAware), tone: "pass", sig: sig("ghit") });
      const pdMid = [(G.pre.x + G.dec.x) / 2 + 40, (G.pre.y + G.dec.y) / 2 + 40, 120];
      const pill = {
        0: [topOf(G.mixed, -60), [-190, -40], ["Long prompt arrives:", "every stream pauses"], "stop"],
        1: [topOf(G.pre, -60), [-190, -20], ["Compute-bound,", "sized for math"], "active"],
        2: [pdMid, [-30, 170], [gib(m.kvFull) + " of KV", "per " + t.lower + " request"], "kv"],
        3: [topOf(G.router, 4), [-40, -140], [c.traffic === "agent" ? "Session → its warm worker" : "System prompt warm everywhere", st.router], "work"],
        7: [topOf(G.user, 0), [80, -130], ["Split · route · spread · tier"], "pass"],
      }[s];
      if (pill) p.pill({ key: "p-step", at: pill[0], dx: nar ? 0 : pill[1][0], dy: nar ? (s === 2 || s === 7 ? 90 : -90) : pill[1][1], text: pill[2], tone: pill[3], fs: 13, sig: sig("pill") });
    }

    if (view === "rack") {
      const elastic = s === 6;
      const chips = G.chips.slice(0, elastic ? 5 : 4);
      const names = elastic ? ["GPU 1", "GPU 2", "GPU 3", "GPU 16", "+4 GPUs"] : ["GPU 1", "GPU 2", "GPU 3", "GPU 32"];
      const swTop = topOf(G.sw, 2);
      quiet(p.wire({ key: "w-zoom", path: [topOf(G.pool, -80), swTop], state: "soft", sig: "wz" }));
      chips.forEach((ch, i) => quiet(p.wire({ key: "w-c" + i, path: [topOf(ch, 4), swTop], state: elastic && i === 4 ? "soft" : "flow", sig: "wc" + i + elastic })));
      const items = [
        { ...G.pool, draw: () => p.sprite({ key: "pool", kind: "rack", ...G.pool, tone: "kv", state: "busy", label: "Decode NVL72", fs: 13, sig: sig("pool") }) },
        { ...G.sw, draw: () => p.sprite({ key: "sw", kind: "switch", ...G.sw, tone: "work", label: "Fabric", fs: 13, sig: sig("sw") }) },
      ];
      chips.forEach((ch, i) => items.push({ ...ch, draw: () => {
        const joining = elastic && i === 4;
        p.sprite({ key: "chip" + i, kind: "chip", ...ch, tone: joining ? "pass" : "base", state: joining ? "idle" : "busy", label: names[i], fs: 13, sig: sig("chip" + i) });
        // Experts on each GPU: 12 per GPU at DEP32; three cubes stand for them (schematic).
        const tones = joining ? ["ghost", "ghost", "ghost"] : [["kv", "pass", "work"], ["pass", "work", "kv"], ["work", "kv", "pass"], ["kv", "work", "pass"]][i % 4];
        tones.forEach((tn, j) => quiet(p.block({ key: "ex" + i + j, x: ch.x + 8 + j * 22, y: ch.y + 26, z: ch.h, w: 18, d: 28, h: tn === "ghost" ? 4 : 16, tone: tn, sig: ["ex", i, j, tn].join("|") })));
      } }));
      for (const it of byDepth(items)) it.draw();
      chips.forEach((ch, i) => { if (!(elastic && i === 4)) p.flow({ path: [topOf(ch, 20), swTop, topOf(chips[(i + 2) % chips.length], 20)], tone: i % 2 ? "kv" : "active", count: 2, period: 1600 + i * 200 }); });
      if (elastic) p.flow({ path: [topOf(chips[0], 20), swTop, topOf(chips[4], 20)], tone: "pass", count: 3, period: 1500 });
      p.gauge({ key: "g-ep", at: swTop, dx: nar ? 0 : -60, dy: nar ? -70 : -70, anchor: nar ? "middle" : "end", label: elastic ? "Downtime" : "Expert balance", value: elastic ? 4 : 94, text: elastic ? "0.82 s" : "0.94", tone: "pass", sig: sig("gep") });
      p.pill({ key: "p-step", at: topOf(chips[chips.length - 1], 20), dx: nar ? 0 : -60, dy: nar ? 90 : 220, text: elastic ? ["16 → 20 GPUs", "service keeps running"] : ["12 experts per GPU", "tokens hop all-to-all"], tone: elastic ? "pass" : "kv", fs: 13, sig: sig("pill") });
    }

    if (view === "tiers") {
      const T = G.tiers;
      const meta = [["hbm", "G1 · HBM"], ["dimm", "G2 · DRAM"], ["nvme", "G3 · SSD"], ["storage", "G3.5 · flash"], ["cloud", "G4 · shared"]];
      const pts = T.map((o) => topOf(o, 2));
      quiet(p.wire({ key: "w-tiers", path: pts, state: "kv", width: "wide", sig: "wt" + c.traffic }));
      const deepest = c.traffic === "agent" ? 4 : 1;
      byDepth(T.map((o, i) => ({ ...o, i }))).forEach((o) => {
        const i = o.i;
        p.sprite({ key: "tier" + i, kind: meta[i][0], ...T[i], tone: i === 0 ? "active" : i <= deepest ? "kv" : "base", dim: i > deepest, label: meta[i][1], fs: 13, sig: sig("tier" + i) });
      });
      p.flow({ path: pts.slice(0, deepest + 1), tone: "kv", count: 3, period: 2400 });
      p.flow({ path: pts.slice(0, deepest + 1).reverse(), tone: "pass", count: 2, period: 2400 });
      p.pill({ key: "p-step", at: pts[deepest], dx: nar ? 0 : 0, dy: nar ? 90 : -110, text: c.traffic === "agent" ? ["Idle agent session", "parked, not deleted"] : ["Quiet chat", "drops to DRAM"], tone: "kv", fs: 13, sig: sig("pill") });
      p.gauge({ key: "g-tier", at: pts[0], dx: nar ? 0 : 40, dy: nar ? -70 : -100, label: "Reload", value: Math.min(100, m.reloadMs / m.recomputeMs * 100), text: msText(m.reloadMs) + " vs " + msText(m.recomputeMs), tone: "pass", sig: sig("gt") });
    }

    const [title, rows] = dsSheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", sig: sig("sheet") });
  }

  L["disaggregated-serving"] = {
    id: "disaggregated-serving",
    title: "Serving at rack scale: P/D split, wide EP and KV tiers",
    goal: "See how prefill and decode pools, a KV-aware router, expert parallelism and a tiered KV cache serve one model across a 72-GPU rack.",
    viewBox: "-540 -290 1080 600",
    compactViewBox: "-300 -460 600 900",
    legend: [["Prompt / prefill", "#a84028"], ["Router", "#a87a25"], ["KV cache moving", "#356283"], ["Tokens back / reused", "#2e7556"]],
    toggles: [
      { id: "stack", label: "Stack", options: [["dynamo", "NVIDIA Dynamo"], ["llmd", "llm-d"]] },
      { id: "traffic", label: "Traffic", options: [["chat", "Chat"], ["agent", "Agent sessions"]] },
    ],
    steps: dsSteps,
    status: (c) => `${STACKS[c.stack].name} · ${TRAFFIC[c.traffic].name} · ${DS_STEPS[c.step]}`,
    draw: dsDraw,
    readouts(c) {
      const m = dsModel(c), s = c.step;
      const pools = ["1 mixed pool", "prefill + decode", "prefill + decode", "prefill + decode", "decode: 32 GPUs, wide EP", "prefill + decode", "16 → 20 GPUs, live", "P/D + wide EP"][s];
      const moved = s <= 1 ? (s === 0 ? "none (same GPUs)" : "needs a hand-off") : s === 2 ? gib(m.kvFull) + " / request" : gib(m.moved) + " / request";
      const hit = s < 3 ? "—" : s === 3 ? (c.traffic === "agent" ? pct(m.hitRandom) + " → " + pct(m.hitAware) : pct(m.hitAware)) : pct(m.hitAware);
      return [
        ["Pools", pools, s === 0 ? "stop" : "pass"],
        ["KV moved", moved],
        ["Prefix hit", hit, s >= 3 ? "pass" : null],
        ["Router", s >= 3 ? m.st.router : "gateway, no cache view"],
        ["Idle KV", s >= 5 ? (c.traffic === "agent" ? "parked in G2–G4" : "drops to G2 DRAM") : "evicted from HBM"],
        ["Stack · traffic", `${m.st.name} · ${m.t.name}, ${int(m.t.context)}-token context (illustrative)`, "log"],
      ];
    },
    quiz: [
      {
        q: "What does splitting prefill and decode onto separate GPU pools add that a single pool did not need?",
        options: ["Moving each request's KV cache from the prefill GPU to the decode GPU", "A second copy of the tokenizer", "Training a draft model"],
        answer: 0,
        why: "The decode GPU needs the KV cache prefill just computed, so every request ships it over NVLink or RDMA (NIXL, Mooncake). In return, prefill no longer interrupts decode and each pool scales on its own.",
      },
      {
        q: "An idle agent session holds 12.2 GiB of KV. Reloading it from DRAM takes about 0.26 s; recomputing it takes about 5 s. What should the engine do while the agent waits on a tool?",
        options: ["Delete the KV and recompute it later", "Move it down to G2 DRAM (or lower) and reload it on the next turn", "Keep it in HBM no matter what"],
        answer: 1,
        why: "Reloading is cheaper than recomputing, so parking the KV in a lower tier frees HBM for active users and still saves the prefill. Keeping it in HBM wastes the scarcest memory.",
      },
    ],
    sources: [SRC.note, SRC.distserve, SRC.splitwise, SRC.dynamo, SRC.nixl, SRC.llmd, SRC.gie, SRC.mooncake, SRC.mooncakePaper, SRC.lmcache, SRC.vTiered, SRC.cmx, SRC.vWideEp, SRC.sglDeep, SRC.deepep, SRC.nvl72, SRC.vElastic, SRC.agentx],
  };

  /* ================================================================== 3 · Speculative decoding */
  const K = 4; // draft tokens per round (illustrative)
  const ALPHA = { low: 0.5, mid: 0.7, high: 0.9 }; // per-token acceptance (illustrative)
  const ROUND = { low: 1, mid: 2, high: 3 }; // drafts accepted in the example round, near the expected value
  const CONTEXT = ["The", "cat", "sat"];
  const DRAFT = ["on", "the", "mat", "today"];
  const FIX = { low: "a", mid: "sofa", high: "." }; // the target's own token where the draft is rejected
  const DRAFTERS = {
    eagle3: {
      name: "EAGLE-3", kind: "chip", label: "EAGLE-3",
      how: "EAGLE-3 is a small draft head trained on features from several layers of the target model, so it guesses what the big model is about to say.",
      cost: "a tiny draft head",
      trace: "speculative_config = {'method': 'eagle3', 'model': draft_head, 'num_speculative_tokens': 4}",
    },
    mtp: {
      name: "MTP", kind: "chip", label: "MTP heads",
      how: "MTP uses the model's own multi-token prediction heads (DeepSeek-V3 onward) as the drafter: nothing extra to train or download.",
      cost: "built-in heads",
      trace: "speculative_config = {'method': 'mtp', 'num_speculative_tokens': 4}",
    },
    suffix: {
      name: "n-gram / suffix", kind: "database", label: "Suffix tree",
      how: "n-gram and suffix decoding use no model at all: they look up spans that already appeared in the prompt or the output and propose what followed them, which works very well for code edits and agents that repeat text. vLLM 0.34 moved suffix decoding onto the GPU, 1.05–1.33× faster than its old implementation (vendor-reported).",
      cost: "a lookup, no model",
      trace: "speculative_config = {'method': 'suffix', 'num_speculative_tokens': 4}",
    },
    dflash: {
      name: "DFlash / DSpark", kind: "chip", label: "DFlash/DSpark",
      how: "DFlash drafts a whole block at once with block diffusion; DSpark drafts semi-autoregressively and schedules verification by confidence. Both arrived in 2026 and vLLM, SGLang and TensorRT-LLM all support them; vLLM's DeepSeek-V4.1-Flash run verifies one token plus five DSpark draft tokens per step.",
      cost: "one block pass",
      trace: "speculative_config = {'method': 'dflash', 'num_speculative_tokens': 4}",
    },
  };
  const SD_STEPS = ["One at a time", "Guess", "Verify", "Accept", "Drafters", "Trade-off", "In 2026", "Recap"];
  const B_STAR = 312; // the note's illustrative critical batch (5 PFLOP/s, 8 TB/s, FP8 weights)

  function sdModel(c) {
    const a = ALPHA[c.accept], d = DRAFTERS[c.drafter];
    const perPass = (1 - a ** (K + 1)) / (1 - a); // expected tokens per target pass
    const n = ROUND[c.accept];
    return { a, d, perPass, n, fix: FIX[c.accept], tpot: 20 / perPass };
  }
  const x1 = (v) => v.toFixed(1);

  function sdGeo(p) {
    return p.narrow ? {
      drafter: put("chip", -110, -300, { w: 120, d: 80, h: 24 }), target: put("gpu-board", 60, -110), hbm: put("hbm", -170, -90, { w: 80, d: 80, h: 56 }),
      strip: put("tray", -20, 110, { w: 320, d: 40, h: 16 }), user: put("person", 80, 290), ghost: put("chip", 120, -300, { w: 120, d: 80, h: 24 }),
    } : {
      drafter: put("chip", -370, 20, { w: 120, d: 80, h: 24 }), target: put("gpu-board", -20, -80), hbm: put("hbm", -290, -170, { w: 80, d: 80, h: 56 }),
      strip: put("tray", -20, 150, { w: 320, d: 40, h: 16 }), user: put("person", 380, 80), ghost: put("chip", -380, 170, { w: 120, d: 80, h: 24 }),
    };
  }

  // Token slots on the strip: 3 context tokens, 4 draft tokens, 1 slot for the target's own token.
  function slotState(c, m, i) {
    const s = c.step;
    if (i < 3) return { tone: "ink", h: 12, word: CONTEXT[i] };
    const j = i - 3;
    if (s === 0) return j === 0 ? { tone: "active", h: 14, word: "on" } : { tone: "ghost", h: 3 };
    if (i === 7) return s >= 3 ? { tone: "work", h: 14, word: m.fix } : { tone: "ghost", h: 3 };
    if (s === 1 || s === 2) return { tone: s === 2 ? "active" : "kv", h: 14, word: DRAFT[j] };
    if (j < m.n) return { tone: "pass", h: 14, word: DRAFT[j] };
    if (j === m.n) return { tone: "stop", h: 14, word: DRAFT[j] };
    return { tone: "ghost", h: 3, word: DRAFT[j] };
  }

  function sdSheet(c, m) {
    const k = K;
    switch (c.step) {
      case 0: return ["Plain decode", [["Per step", "read all weights"], ["Tokens per read", "1", "stop"], ["Example TPOT", "≈ 20 ms"], ["Limit", "memory bandwidth"]]];
      case 1: return ["Draft", [["Drafter", m.d.name], ["Guesses", k + " tokens"], ["Cost", m.d.cost], ["Target reads", "0 so far", "pass"]]];
      case 2: return ["Verify in one pass", [["Positions checked", (k + 1) + " at once"], ["Weights read", "once", "pass"], ["Like a tiny prefill", "parallel"], ["Extra math", "≈ " + (k + 1) + "× per user", "work"]]];
      case 3: return ["This round", [["Drafted", String(k)], ["Accepted", String(m.n), "pass"], ["Rejected at", "#" + (m.n + 1), "stop"], ["+ target's own token", "1"], ["Tokens this pass", String(m.n + 1), "pass"]]];
      case 4: return ["Expected per pass", [["α (acceptance)", pct(m.a)], ["(1 − α^" + (k + 1) + ") ÷ (1 − α)", "= " + x1(m.perPass), "pass"], ["Drafter", m.d.name], ["Drafter cost", m.d.cost]]];
      case 5: return ["When it pays", [["Batch 8 × " + (k + 1), "= 40 tok/pass", "pass"], ["Batch 256 × " + (k + 1), "= 1,280 tok/pass", "stop"], ["Critical batch B*", "≈ " + B_STAR], ["Above B*", "compute-bound"]]];
      case 6: return ["Status in 2026", [["Medusa", "removed", "stop"], ["MLP speculator", "removed", "stop"], ["DFlash / DSpark", "all 3 engines", "pass"], ["MLPerf R1 interactive", "allowed", "pass"]]];
      default: return ["Speculation · " + m.d.name, [["α", pct(m.a)], ["Tokens per pass", x1(m.perPass), "pass"], ["TPOT 20 ms →", "≈ " + x1(m.tpot) + " ms", "pass"], ["Output", "same as without", "kv"]]];
    }
  }

  const sdSteps = [
    {
      name: "One at a time", tag: "Problem",
      title: "Plain decode reads every weight just to write one token",
      copy: () => "Think of a senior editor who must walk to the archive and reread the whole style guide before approving each single word. That is decode: for every new token the GPU streams all the model's weights from HBM, does a little math, and writes one token. The math units mostly wait on memory, so tokens per second is capped by bandwidth, not compute.",
      note: ["Illustrative", "20 ms per token is a teaching number. The note's formula: tokens/s ceiling ≈ memory bandwidth ÷ bytes read per token."],
    },
    {
      name: "Guess", tag: "Drafter",
      title: "A cheap drafter guesses the next few tokens",
      copy: (c) => { const m = sdModel(c); return `Now a junior writer drafts the next ${K} words in seconds: “on the mat today”. The drafter is far cheaper than the big model. ${m.d.how}`; },
      note: ["Choice", "Use the Drafter toggle to swap EAGLE-3, MTP, n-gram/suffix and DFlash/DSpark. The guess length of 4 is illustrative; engines expose it as num_speculative_tokens."],
    },
    {
      name: "Verify", tag: "Target",
      title: "The big model checks all the guesses in one forward pass",
      copy: () => `The target model runs once over the context plus all ${K} draft tokens, the way prefill handles a prompt: it computes its own prediction at each of the ${K + 1} positions in parallel. Because decode was waiting on memory, reading the weights once and doing ${K + 1}× the math costs about the same time as one ordinary step.`,
      note: ["Why it is nearly free", "At small batch the GPU has spare compute while it waits for weights; verification spends that spare compute instead of extra weight reads."],
    },
    {
      name: "Accept", tag: "Verify",
      title: "Keep the guesses the model agrees with, fix the first one it does not",
      copy: (c) => { const m = sdModel(c); return `Going left to right, each draft token is kept while it matches what the target model would have produced (with sampling, a probability test does this so the output distribution stays exactly the same). Here ${m.n} of ${K} are accepted, “${DRAFT[m.n]}” is rejected and replaced by the target's own token “${m.fix}”, and everything after it is thrown away. One pass produced ${m.n + 1} tokens instead of 1, and a pass never produces fewer than 1.`; },
      note: ["Lossless", "Standard speculative decoding is lossless: the text has the same distribution as without speculation, unless you pick a lossy variant."],
    },
    {
      name: "Drafters", tag: "Technique",
      title: (c) => `${DRAFTERS[c.drafter].name}: at ${pct(ALPHA[c.accept])} acceptance, about ${x1(sdModel(c).perPass)} tokens per pass`,
      copy: (c) => { const m = sdModel(c); return `If each guess is accepted with probability α, a round of ${K} drafts yields on average (1 − α^${K + 1}) ÷ (1 − α) tokens: ${x1(m.perPass)} at α = ${m.a}. Acceptance depends on how well the drafter predicts this model on this traffic: repetitive code and agent loops are easy, creative text is hard. ${m.d.how}`; },
      note: ["Teaching formula", "Assumes every guess is accepted independently with the same probability α; acceptance rates on the toggle are illustrative, not measured for any drafter."],
    },
    {
      name: "Trade-off", tag: "Trade-off",
      title: "Speculation shines at small batches and fades as the GPU turns compute-bound",
      copy: () => `Verification multiplies the math per user by about ${K + 1}. With a few users that math was free. With a large batch, the GPU is already near its compute limit: the note's example card (about 5 PFLOP/s, 8 TB/s, FP8 weights) turns compute-bound above a batch of about ${B_STAR}, so 256 users × ${K + 1} positions = 1,280 tokens per pass is well past it, and rejected guesses become wasted work. Interactive, latency-sensitive serving gains most.`,
      note: ["Formula (illustrative)", "Critical batch B* ≈ (peak FLOP/s ÷ bandwidth) × bytes per parameter ÷ 2 ≈ 625 × 1 ÷ 2 ≈ 312 for the note's example card. KV reads raise the real crossover."],
    },
    {
      name: "In 2026", tag: "Ecosystem",
      title: "Speculation is standard: new drafters arrived, Medusa left, MLPerf allows it",
      copy: () => "Medusa was removed in vLLM 0.33 and TensorRT-LLM 1.3, and vLLM's MLP speculator is gone too. DFlash and DSpark are supported in vLLM, SGLang and TensorRT-LLM. MLPerf Inference, from v6.0, officially allows speculative decoding in the DeepSeek-R1 interactive scenario, whose limits are 1.5 s to first token and 15 ms per output token.",
      note: ["Source", "Releases of vLLM and TensorRT-LLM, and MLCommons' inference rules, as summarised in the course note (checked 2026-12-07)."],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => { const m = sdModel(c); return `${m.d.name} at ${pct(m.a)}: about ${x1(m.perPass)} tokens per weight read, TPOT 20 → ${x1(m.tpot)} ms`; },
      copy: (c) => { const m = sdModel(c); return `A cheap drafter guesses ${K} tokens; the target model verifies them in one pass; matching guesses are kept, the first miss is replaced by the target's own token, and the output is unchanged. With α = ${m.a} that is about ${x1(m.perPass)} tokens per weight read, so time per token drops from 20 ms to about ${x1(m.tpot)} ms (illustrative, ignoring drafter cost). It pays most at small batches. Click any object to revisit its step.`; },
      note: ["Interview line", "Speculative decoding trades spare compute for fewer weight reads; its payoff is acceptance rate × how memory-bound you are."],
    },
  ];

  function sdDraw(p, c) {
    const m = sdModel(c), G = sdGeo(p), s = c.step, nar = p.narrow, recap = s === 7;
    const sig = (k) => [k, s, c.drafter, c.accept].join("|");
    const link = (n) => (recap ? n : undefined);
    const draftOn = s >= 1;
    const tgtTop = topOf(G.target, 4), hbmTop = topOf(G.hbm, 2), stripTop = topOf(G.strip, 8), drTop = topOf(G.drafter, 4);

    quiet(p.wire({ key: "w-w", path: [hbmTop, tgtTop], state: "flow", width: "wide", sig: "ww" }));
    quiet(p.wire({ key: "w-s", path: [tgtTop, stripTop], state: s === 2 || s === 3 ? "flow" : "idle", sig: "ws" + (s === 2 || s === 3) }));
    if (draftOn) quiet(p.wire({ key: "w-d", path: [drTop, stripTop], state: s === 1 ? "flow" : "idle", sig: "wd" + (s === 1) }));
    if (draftOn && (c.drafter === "eagle3" || c.drafter === "mtp")) quiet(p.wire({ key: "w-f", path: [tgtTop, drTop], state: "soft", sig: "wf" + c.drafter }));
    if (s >= 3) quiet(p.wire({ key: "w-u", path: [stripTop, topOf(G.user, -24)], state: "flow", sig: "wu" }));

    const items = [
      { ...G.target, draw: () => p.sprite({ key: "target", kind: "gpu-board", ...G.target, tone: s === 0 || s === 2 ? "active" : recap ? "pass" : "base", state: "busy", label: "Target model", fs: 13, link: link(3), sig: sig("target") }) },
      { ...G.hbm, draw: () => p.sprite({ key: "hbm", kind: "hbm", ...G.hbm, tone: s === 0 ? "work" : "base", label: "HBM weights", fs: 13, link: link(1), sig: sig("hbm") }) },
      { ...G.strip, draw: () => drawStrip(p, G.strip, c, m) },
    ];
    if (draftOn) items.push({ ...G.drafter, draw: () => p.sprite({ key: "drafter", kind: m.d.kind, ...G.drafter, ...(m.d.kind === "database" ? { h: 50 } : {}), tone: s === 1 || s === 4 ? "kv" : recap ? "pass" : "base", label: m.d.label, fs: 13, link: link(5), sig: sig("drafter") }) });
    if (s >= 3) items.push({ ...G.user, draw: () => p.sprite({ key: "user", kind: "person", ...G.user, tone: s === 3 ? "pass" : "base", label: "You", fs: 13, sig: sig("user") }) });
    if (s === 6) items.push({ ...G.ghost, draw: () => p.sprite({ key: "medusa", kind: "chip", ...G.ghost, tone: "stop", dim: true, state: "off", label: "Medusa", fs: 13, sig: sig("medusa") }) });
    for (const it of byDepth(items)) it.draw();

    // Motion: weights stream in every step; drafts flow to the strip; verified tokens stream to the user.
    p.flow({ path: [hbmTop, tgtTop], tone: "work", count: 3, period: 1400 });
    if (s === 1 || s === 4) p.flow({ path: [drTop, stripTop], tone: "kv", count: K, period: 1600 });
    if (s === 2) p.flow({ path: [tgtTop, stripTop], tone: "active", count: K + 1, period: 1400 });
    if (s >= 3) p.flow({ path: [stripTop, topOf(G.user, -24)], tone: "pass", count: 3, period: 1800 });
    if (s === 0) p.flow({ path: [tgtTop, stripTop], tone: "active", count: 1, period: 1800 });

    p.gauge({ key: "g-tpp", at: tgtTop, dx: nar ? 0 : 170, dy: nar ? -80 : 30, anchor: nar ? "middle" : "start", label: "Tokens per pass", value: s < 3 ? (s === 0 ? 1 : 0) : s === 3 ? m.n + 1 : m.perPass, max: K + 1, text: s === 0 ? "1" : s < 3 ? "—" : s === 3 ? String(m.n + 1) : x1(m.perPass), tone: s === 0 ? "stop" : "pass", sig: sig("gtpp") });

    const words = (from, to) => DRAFT.slice(from, to).join(" ");
    const pill = {
      0: ["1 token: “on”", "stop"],
      1: ["Draft: “" + words(0, K) + "”", "kv"],
      2: [(K + 1) + " positions, 1 weight read", "active"],
      3: ["Kept “" + words(0, m.n) + "” + “" + m.fix + "”", "pass"],
      4: [m.d.name + " · α " + pct(m.a), "kv"],
      5: ["Big batch: extra math", "work"],
      6: ["MLPerf: allowed for R1", "pass"],
      7: ["≈ " + x1(m.perPass) + " tokens per read", "pass"],
    }[s];
    // The callout points at the strip's far end, so its leader stays clear of the "Tokens" label.
    const stripEnd = [G.strip.x + G.strip.w - 24, G.strip.y + G.strip.d / 2, G.strip.h + 8];
    p.pill({ key: "p-step", at: nar ? stripTop : stripEnd, dx: nar ? 0 : 20, dy: nar ? 80 : 100, text: pill[0], tone: pill[1], fs: 13, sig: sig("pill") });

    const [title, rows] = sdSheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", sig: sig("sheet") });
  }

  function drawStrip(p, t, c, m) {
    p.block({ key: "strip", ...t, tone: "base", label: "Tokens", fs: 12, link: c.step === 7 ? 4 : undefined, sig: "strip" });
    for (let i = 0; i < 8; i += 1) {
      const st = slotState(c, m, i);
      quiet(p.block({ key: "tk" + i, x: t.x + 6 + i * 39, y: t.y + 6, z: t.h, w: 32, d: 28, h: st.h, tone: st.tone, sig: ["tk", i, st.tone, st.h, st.word].join("|") }));
    }
  }

  L["speculative-decoding"] = {
    id: "speculative-decoding",
    title: "Speculative decoding: guess cheaply, verify in one pass",
    goal: "Learn how a cheap drafter (EAGLE-3, MTP, suffix decoding, DFlash/DSpark) and one verification pass let a single weight read produce several tokens without changing the output.",
    viewBox: "-520 -280 1040 580",
    compactViewBox: "-300 -440 600 860",
    legend: [["Target pass", "#a84028"], ["Draft tokens", "#356283"], ["Accepted / streamed", "#2e7556"], ["Weights read / target's token", "#a87a25"]],
    toggles: [
      { id: "drafter", label: "Drafter", options: [["eagle3", "EAGLE-3"], ["mtp", "MTP"], ["suffix", "n-gram / suffix"], ["dflash", "DFlash / DSpark"]] },
      { id: "accept", label: "Acceptance (illustrative)", options: [["mid", "70 %"], ["low", "50 %"], ["high", "90 %"]] },
    ],
    steps: sdSteps,
    status: (c) => `${DRAFTERS[c.drafter].name} · α ${pct(ALPHA[c.accept])} · ${SD_STEPS[c.step]}`,
    draw: sdDraw,
    readouts(c) {
      const m = sdModel(c), s = c.step;
      const tpp = s === 0 ? "1" : s < 3 ? "—" : s === 3 ? String(m.n + 1) + " this round" : "≈ " + x1(m.perPass) + " expected";
      return [
        ["Tokens per pass", tpp, s >= 3 ? "pass" : s === 0 ? "stop" : null],
        ["Accepted", s < 3 ? (s === 0 ? "— (no drafts)" : "— (not checked yet)") : s === 3 ? m.n + " of " + K + " drafts" : pct(m.a) + " per guess"],
        ["Drafter", s === 0 ? "none" : m.d.name],
        ["Time per token", s < 3 ? "≈ 20 ms" : "≈ " + x1(s === 3 ? 20 / (m.n + 1) : m.tpot) + " ms"],
        ["Output quality", s >= 3 ? "unchanged (lossless)" : "—"],
        ["Assumptions", `${K} drafts per round, α = ${m.a}, 20 ms base TPOT (illustrative)`, "log"],
      ];
    },
    quiz: [
      {
        q: "A drafter proposes 4 tokens and each is accepted with probability 0.7. About how many tokens does one target pass produce on average?",
        options: ["About 1.4", "About 2.8", "Exactly 5"],
        answer: 1,
        why: "(1 − 0.7^5) ÷ (1 − 0.7) ≈ 2.77: the accepted drafts plus the target's own token. 5 needs every guess accepted; a pass never yields fewer than 1.",
      },
      {
        q: "Which drafter needs no extra neural network at all?",
        options: ["EAGLE-3", "n-gram / suffix decoding", "MTP"],
        answer: 1,
        why: "n-gram and suffix decoding look up spans that already appeared in the prompt or output. EAGLE-3 is a trained draft head; MTP uses prediction heads built into the model.",
      },
    ],
    sources: [SRC.note, SRC.eagle3, SRC.dsv3, SRC.vSuffix, SRC.dflash, SRC.dspark, SRC.vWideEp, SRC.vRel, SRC.trt, SRC.mlperf60, SRC.mlRules],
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
    "disaggregated-serving": {
      minutes: 14, level: "Advanced",
      metrics: ["Pools", "KV moved", "Prefix hit"],
      learn: [
        ["Why prefill and decode get separate GPU pools", 1],
        ["How big the KV hand-off is and what moves it (NIXL, Mooncake)", 2],
        ["What a KV-aware router (Dynamo, llm-d, sgl-router) buys for agents", 3],
        ["How wide EP spreads a MoE model over an NVL72 rack", 4],
        ["How KV tiers G1 to G4 and Elastic EP keep the service warm and running", 6],
      ],
      ideas: [
        "Prefill is compute-heavy and decode is bandwidth-heavy; sharing GPUs makes long prompts stall every stream.",
        "Separate prefill and decode pools remove the interference and scale on their own; the price is moving KV.",
        "KV hand-off = tokens × 2 × layers × KV heads × head_dim × bytes, shipped over NVLink or RDMA by NIXL or Mooncake.",
        "A KV-aware router sends a request to the worker that already caches its prefix; agents gain the most.",
        "Wide EP gives each GPU a few experts (384 ÷ 32 = 12 for DeepSeek-V4.1-Flash) and EPLB keeps them balanced.",
        "Idle KV slides down G1 HBM → G2 DRAM → G3 SSD → G3.5 → G4 whenever reloading beats recomputing.",
        "Elastic EP prepares new GPUs in the background and commits in about a second (vendor-reported).",
        "Split the jobs, route by cache, spread the experts, tier the KV, and resize without restarting.",
      ],
    },
    "speculative-decoding": {
      minutes: 12, level: "Intermediate",
      metrics: ["Tokens per pass", "Accepted", "Drafter"],
      learn: [
        ["Why plain decode is limited by weight reads", 0],
        ["How one target pass verifies several guessed tokens", 2],
        ["Why accepted and rejected tokens leave the output unchanged", 3],
        ["How EAGLE-3, MTP, suffix decoding and DFlash/DSpark differ", 4],
        ["When speculation pays off, and what changed in 2026", 6],
      ],
      ideas: [
        "Decode rereads every weight to write one token, so it waits on memory bandwidth.",
        "A cheap drafter guesses the next few tokens far faster than the big model could.",
        "The target model checks all guesses in one pass, so the weights are read once for several tokens.",
        "Guesses are kept up to the first miss, which the target replaces with its own token: never fewer than 1 token, output unchanged.",
        "Expected tokens per pass = (1 − α^(k+1)) ÷ (1 − α); the drafter decides α on your traffic.",
        "Verification multiplies the math per user, so speculation fades once a big batch makes the GPU compute-bound.",
        "Medusa was removed; DFlash and DSpark arrived in all three engines; MLPerf allows speculation for DeepSeek-R1 interactive.",
        "Speculation trades spare compute for fewer weight reads: payoff = acceptance × how memory-bound you are.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "serving-engines": [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (c) => ENGINES[c.engine].trace[i]).concat([
      (c) => `ttft = route + tokenize + wait + uncached_tokens / prefill_rate  # ${WORK[c.workload].lower}`,
    ]),
    "disaggregated-serving": [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (c) => STACKS[c.stack].trace[i]),
    "speculative-decoding": [
      "for step in range(n): token = model(context)  # reads all weights each time",
      (c) => DRAFTERS[c.drafter].trace,
      "logits = target(context + drafts)  # one pass, k + 1 positions",
      (c) => `n_accepted = ${ROUND[c.accept]}; context += drafts[:n_accepted] + [target_token]`,
      (c) => `expected = (1 - ${ALPHA[c.accept]}**5) / (1 - ${ALPHA[c.accept]})  # ≈ ${x1((1 - ALPHA[c.accept] ** 5) / (1 - ALPHA[c.accept]))}`,
      "speculate = batch_size * (k + 1) < critical_batch",
      "# vLLM 0.33 / TRT-LLM 1.3: method='medusa' removed",
      (c) => `tokens_per_read ≈ ${x1((1 - ALPHA[c.accept] ** 5) / (1 - ALPHA[c.accept]))}  # output distribution unchanged`,
    ],
  });
})();
