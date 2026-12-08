/* LLM inference engineering: KV cache engineering, memory per token.
   One GPU serving Llama 3.1 8B (config from Meta's llama-models and the Llama 3 paper). HBM sizes
   come from the NVIDIA H100 and AMD MI300X product pages. Every concurrency figure is computed in
   this file from those numbers; workload token counts are illustrative and labelled as such. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    paged: ["Kwon et al. · PagedAttention / vLLM (arXiv 2309.06180)", "https://arxiv.org/abs/2309.06180"],
    vPaged: ["vLLM · Paged attention design", "https://docs.vllm.ai/en/latest/design/paged_attention.html"],
    vApc: ["vLLM · Automatic prefix caching", "https://docs.vllm.ai/en/latest/features/automatic_prefix_caching.html"],
    vApcDesign: ["vLLM · Prefix caching design (hashing, LRU eviction)", "https://docs.vllm.ai/en/latest/design/prefix_caching.html"],
    vFp8: ["vLLM · Quantized KV cache (FP8)", "https://docs.vllm.ai/en/latest/features/quantization/quantized_kvcache.html"],
    vOpt: ["vLLM · Optimization and tuning (preemption)", "https://docs.vllm.ai/en/latest/configuration/optimization.html"],
    vRocm: ["vLLM · GPU installation (AMD ROCm, MI300)", "https://docs.vllm.ai/en/latest/getting_started/installation/gpu.html"],
    sglang: ["Zheng et al. · SGLang and RadixAttention (arXiv 2312.07104)", "https://arxiv.org/abs/2312.07104"],
    sglDocs: ["SGLang · Hierarchical KV caching (HiCache)", "https://docs.sglang.io/advanced_features/hicache.html"],
    gqa: ["Ainslie et al. · GQA (arXiv 2305.13245)", "https://arxiv.org/abs/2305.13245"],
    mqa: ["Shazeer · Multi-query attention (arXiv 1911.02150)", "https://arxiv.org/abs/1911.02150"],
    dsv2: ["DeepSeek-AI · DeepSeek-V2 and MLA (arXiv 2405.04434)", "https://arxiv.org/abs/2405.04434"],
    llama3: ["Llama Team · The Llama 3 Herd of Models (Table 3)", "https://arxiv.org/abs/2407.21783"],
    llamaCfg: ["Meta · llama-models sku_list.py (Llama 3.1 8B arch_args)", "https://github.com/meta-llama/llama-models/blob/main/models/sku_list.py"],
    trtKv: ["TensorRT-LLM · KV cache system (reuse, offload, memory fraction)", "https://nvidia.github.io/TensorRT-LLM/features/kvcache.html"],
    trtReuse: ["TensorRT-LLM · KV cache reuse", "https://nvidia.github.io/TensorRT-LLM/advanced/kv-cache-reuse.html"],
    trtQuant: ["TensorRT-LLM · Quantization (FP8 KV cache)", "https://nvidia.github.io/TensorRT-LLM/features/quantization.html"],
    dynBlog: ["NVIDIA · Introducing Dynamo (KV cache manager, NIXL)", "https://developer.nvidia.com/blog/introducing-nvidia-dynamo-a-low-latency-distributed-inference-framework-for-scaling-reasoning-ai-models/"],
    kvbm: ["NVIDIA Dynamo · KV Block Manager (KVBM)", "https://docs.nvidia.com/dynamo/v1.0.0/components/kvbm"],
    dynDisagg: ["NVIDIA Dynamo · Disaggregated serving", "https://docs.nvidia.com/dynamo/latest/cli/disaggregated-serving/overview"],
    nixl: ["NIXL · NVIDIA Inference Xfer Library (GitHub)", "https://github.com/ai-dynamo/nixl"],
    lmcache: ["LMCache (GitHub)", "https://github.com/LMCache/LMCache"],
    amdOpt: ["AMD ROCm · vLLM V1 performance optimization (FP8 KV, memory utilization)", "https://rocm.docs.amd.com/en/latest/how-to/rocm-for-ai/inference-optimization/vllm-optimization.html"],
    amdDisagg: ["AMD ROCm Blogs · Disaggregating prefill and decode with SGLang on MI300X", "https://rocm.blogs.amd.com/software-tools-optimization/disaggregation/README.html"],
    amdMooncake: ["AMD ROCm · SGLang distributed inference with Mooncake", "https://rocm.docs.amd.com/en/docs-7.0.2/how-to/rocm-for-ai/inference/benchmark-docker/sglang-distributed.html"],
    h100: ["NVIDIA · H100 (80 GB, 3.35 TB/s, NVLink 900 GB/s, PCIe Gen5 128 GB/s)", "https://www.nvidia.com/en-us/data-center/h100/"],
    mi300x: ["AMD · Instinct MI300X (192 GB, 5.3 TB/s, 128 GB/s Infinity Fabric link)", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
  };

  /* ------------------------------------------------------------------ numbers */
  // Llama 3.1 8B: 32 layers, 32 query heads, 8 KV heads, model dim 4096, so head_dim = 4096 / 32 = 128.
  const LAYERS = 32, KV_HEADS = 8, Q_HEADS = 32, HEAD_DIM = 128;
  const TOK_BF16 = 2 * LAYERS * KV_HEADS * HEAD_DIM * 2; // 131,072 bytes per token
  const WEIGHTS = 16; // GB: about 8 billion parameters × 2 bytes (BF16), rounded
  const UTIL = 0.9; // 90 % of HBM for the engine, as vLLM's --gpu-memory-utilization default (AMD ROCm docs)
  const RESERVE_TOKENS = 32768; // a contiguous allocator reserving max_model_len per request (illustrative setting)
  const PCIE = 64; // GB/s each way: PCIe Gen5 x16, 128 GB/s both directions on the H100 page
  const NIC = 50; // GB/s: a 400 Gb/s RDMA NIC ÷ 8 bits
  const V = {
    nvidia: {
      gpu: "H100", hbm: 80, bw: 3.35, cores: "SMs", stack: "TRT-LLM + Dynamo", short: "NVIDIA H100",
      link: "NVLink", linkBw: 450, linkTotal: 900, xfer: "NIXL", reuse: "KV cache reuse", offload: "Dynamo KVBM",
    },
    amd: {
      gpu: "MI300X", hbm: 192, bw: 5.3, cores: "CUs", stack: "vLLM / SGLang on ROCm", short: "AMD MI300X",
      link: "Infinity Fabric link", linkBw: 64, linkTotal: 128, xfer: "Mooncake (RDMA)", reuse: "APC / RadixAttention", offload: "LMCache",
    },
  };
  // Illustrative token counts per request: total context, shared prefix, prompt (what prefill computes).
  const W = {
    chat: { name: "Chat", lower: "chat", tokens: 1000, shared: 200, prompt: 500, who: "short chat turns", sharedWhat: "system prompt" },
    rag: { name: "RAG", lower: "RAG", tokens: 8000, shared: 6000, prompt: 7500, who: "RAG with a long shared prefix", sharedWhat: "instructions + common documents" },
    agent: { name: "Agent", lower: "agent", tokens: 32000, shared: 2000, prompt: 31500, who: "agent sessions with long histories", sharedWhat: "system prompt + tool schemas" },
  };
  const GB = (tokens, perTok) => tokens * perTok / 1e9;
  const fmtGB = (g) => (g >= 99.5 ? Math.round(g) + " GB" : g >= 9.95 ? g.toFixed(1).replace(/\.0$/, "") + " GB" : g >= 1 ? g.toFixed(2) + " GB" : Math.round(g * 1000) + " MB");
  const int = (n) => Math.floor(n).toLocaleString("en-US");
  const ms = (x) => (x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(2)) + " ms";

  function model(c) {
    const v = V[c.vendor], w = W[c.workload];
    const budget = UTIL * v.hbm - WEIGHTS;
    const perReq = GB(w.tokens, TOK_BF16);
    const fit = (shared, unique) => Math.max(0, Math.floor((budget - shared) / unique));
    const base = fit(0, perReq);
    const mha = fit(0, perReq * Q_HEADS / KV_HEADS);
    const contig = fit(0, GB(Math.max(RESERVE_TOKENS, w.tokens), TOK_BF16));
    const sharedGB = GB(w.shared, TOK_BF16), uniqueGB = GB(w.tokens - w.shared, TOK_BF16);
    const shared = fit(sharedGB, uniqueGB);
    const fp8 = fit(sharedGB / 2, uniqueGB / 2);
    const s = c.step;
    // What sits in HBM at this step.
    const fp8On = s >= 6;
    const n = s === 0 ? 1 : s <= 4 ? base : s === 5 ? shared : fp8;
    const used = s === 0 ? perReq : s <= 4 ? base * perReq : s === 5 ? sharedGB + shared * uniqueGB : (sharedGB + fp8 * uniqueGB) / 2;
    const reqKV = s === 0 || s <= 4 ? perReq : s === 5 ? uniqueGB : uniqueGB / 2;
    const left = v.hbm - WEIGHTS - used;
    return { v, w, budget, perReq, base, mha, contig, sharedGB, uniqueGB, shared, fp8, n, used, reqKV, left, fp8On };
  }

  /* ------------------------------------------------------------------ layout */
  // Ground stations sit on the 40-unit floor grid; tiles, cores and slabs are stacked on the board.
  const TILE_COLS = 8, TILE_ROWS = 5, TILES = TILE_COLS * TILE_ROWS;
  function geo(p) {
    const n = p.narrow;
    return {
      board: { x: 0, y: 0, w: 440, d: 240, h: 24 },
      cores: { x: 344, y: 40, w: 80, d: 160, h: 34 },
      sched: n ? { x: -200, y: -120, w: 120, d: 120 } : { x: -80, y: 280, w: 120, d: 120 },
      // Each person is a 40 × 40 sprite on a floor tile (corner coordinates).
      people: n ? [[-280, -200], [-320, -160], [-320, -240], [-360, -200], [-360, -280]] : [[120, 440], [80, 480], [160, 400], [160, 520], [120, 560]],
      dram: n ? { x: 320, y: 400, w: 120, d: 120 } : { x: 560, y: -40, w: 120, d: 120 },
      ssd: n ? { x: 520, y: 400, w: 120, d: 120 } : { x: 480, y: -200, w: 120, d: 120 },
      dec: n ? { x: 360, y: 360, w: 160, d: 160 } : { x: 480, y: -160, w: 160, d: 160 },
      tower: n ? { x: 400, y: 400 } : { x: 560, y: -40 },
      // Screen-space origin for bar charts (steps 4 and 5).
      bars: n ? [-250, 430] : [405, 110],
      barW: n ? 500 : 300,
    };
  }
  const top = (b, dz = 0) => [b.x + b.w / 2, b.y + b.d / 2, (b.h ?? 30) + dz];

  // Tone for each HBM tile: weights, KV, shared prefix, offloaded, free, runtime headroom.
  function tileTones(c, m) {
    const tile = m.v.hbm / TILES;
    const wT = Math.ceil(WEIGHTS / tile), rT = Math.round(TILES * (1 - UTIL));
    const k = TILES - wT - rT;
    const out = [];
    for (let i = 0; i < wT; i += 1) out.push("ink");
    let kv = [];
    const fullTiles = Math.max(1, Math.min(k, Math.round(m.used / m.budget * k)));
    if (c.step === 0) kv = Array.from({ length: k }, (_, i) => (i < Math.max(1, Math.ceil(m.perReq / tile)) ? "kv" : "ghost"));
    else if (c.step === 1) kv = Array.from({ length: k }, (_, i) => (i < Math.max(1, Math.ceil(m.perReq / tile)) ? "active" : i < fullTiles ? "kv" : "ghost"));
    else {
      const sh = c.step >= 5 ? Math.max(1, Math.ceil((m.fp8On ? m.sharedGB / 2 : m.sharedGB) / tile)) : 0;
      kv = Array.from({ length: k }, (_, i) => (i < sh ? "pass" : i < fullTiles ? "kv" : "ghost"));
      if (c.step === 7) for (let i = k - 3; i < k; i += 1) kv[i] = "glass";
    }
    out.push(...kv);
    for (let i = 0; i < rT; i += 1) out.push("work");
    return { tones: out, tile, wT, rT, k };
  }

  /* ------------------------------------------------------------------ copy */
  const STEP_NAMES = ["Notes", "Sizing", "Decode reads", "Fewer heads", "Paging", "Prefix share", "FP8 KV", "Offload", "Split P/D", "Admit", "Recap"];
  const steps = [
    {
      name: "Notes", tag: "Problem",
      title: "The GPU runs out of memory long before it runs out of compute",
      copy: (c) => { const w = W[c.workload]; return `Serving teams see it first as a symptom: the server refuses new users or slows down while the matrix cores sit half idle. The culprit is the KV cache, the notes a model keeps so it never rereads the whole book. To write the next token, attention compares it with the keys of every earlier token and mixes their values. The model computes those keys and values once, at the token's position, and keeps them in GPU memory: the KV cache. Without it, every new token would recompute all ${int(w.tokens)} earlier positions; with it, each step adds one position and reads the rest. The price is memory that grows with every token of every live request.`; },
      note: ["Builds on", "The prefill and decode lesson showed one request filling the cache. Here we size it, shrink it and schedule it for a whole server."],
    },
    {
      name: "Sizing", tag: "Diagnosis",
      title: "Bytes = 2 × layers × KV heads × head dim × bytes × tokens × requests",
      copy: (c) => { const m = model(c); return `Each token stores a key and a value (the 2) in every layer, for every KV head, each head_dim numbers long. Llama 3.1 8B has 32 layers, 8 KV heads and head_dim 128, so in BF16 one token costs 2 × 32 × 8 × 128 × 2 B = 131,072 B. ${m.w.name} requests of ${int(m.w.tokens)} tokens need ${fmtGB(m.perReq)} each, and ${m.v.gpu}'s ${fmtGB(m.budget)} KV budget fits ${int(m.base)} of them. That count, not FLOPs, usually caps how many users one GPU serves.`; },
      note: ["Worksheet assumptions", "Weights ≈ 16 GB (8B × 2 B). KV budget = 90 % of HBM − weights (0.9 is the --gpu-memory-utilization default in AMD's ROCm vLLM guide; TensorRT-LLM gives KV 90 % of free memory by default). Activations are ignored, so the count is an upper bound. Token counts per workload are illustrative."],
    },
    {
      name: "Decode reads", tag: "Problem",
      title: "Every decode step reads all the weights plus every live request's KV cache",
      copy: (c) => { const m = model(c); const bytes = WEIGHTS + m.used; return `A decode step makes one token per request, but it must stream the weights once and each request's whole KV cache from HBM. With ${int(m.n)} ${m.w.lower} requests that is ${fmtGB(bytes)} per step, so the step cannot finish faster than ${fmtGB(bytes)} ÷ ${m.v.bw} TB/s ≈ ${ms(bytes / m.v.bw)}. Long contexts make KV, not weights, the bulk of the bytes, which is why shrinking the cache speeds up tokens as well as saving memory.`; },
      note: ["Formula (ideal)", "Step time ≥ (weights + KV read) ÷ HBM bandwidth; tokens/s ≤ batch ÷ step time. Real kernels reach less than peak bandwidth, and very large batches can turn compute-bound."],
    },
    {
      name: "Fewer heads", tag: "Technique · model",
      title: "MQA, GQA and MLA shrink the cache by storing fewer keys and values",
      copy: (c) => { const m = model(c); return `Multi-head attention (MHA) keeps one K and V per query head. Multi-query attention (MQA) shares a single K,V head across all of them; grouped-query attention (GQA) sits in between, and Llama 3.1 8B uses 8 KV heads for 32 query heads, 4× less cache than MHA: ${int(m.mha)} versus ${int(m.base)} ${m.w.lower} requests on ${m.v.gpu}. DeepSeek-V2's multi-head latent attention (MLA) instead compresses K and V into one small latent vector per token. These are architecture choices: you pick them when you choose the model, not at serving time.`; },
      note: ["Papers", "MQA (arXiv 1911.02150), GQA (arXiv 2305.13245): “quality close to multi-head attention with comparable speed to MQA”. DeepSeek-V2 (arXiv 2405.04434): MLA “reduces the KV cache by 93.3%” versus DeepSeek 67B."],
    },
    {
      name: "Paging", tag: "Technique",
      title: "Paged blocks replace contiguous reservations, so almost nothing is wasted",
      copy: (c) => { const m = model(c); const waste = Math.max(0, 1 - m.w.tokens / RESERVE_TOKENS); return `A naive server reserves one contiguous slab per request, sized for the longest output it might produce, because it cannot know the final length. For ${int(m.w.tokens)}-token ${m.w.lower} requests under a ${int(RESERVE_TOKENS)}-token reservation, ${Math.round(waste * 100)} % of each slab sits empty and only ${int(m.contig)} requests fit. PagedAttention (vLLM) stores the cache in fixed-size blocks, such as 16 tokens, mapped through a block table like virtual memory, so the waste is under one block per request${m.contig < m.base ? ` and ${int(m.base)} fit` : `. Here a session nearly fills its slab, so paging gains little (${int(m.base)} fit); it pays off most for short and unpredictable requests`}.`; },
      note: ["Paper", "PagedAttention (arXiv 2309.06180): vLLM achieves “near-zero waste in KV cache memory” and “flexible sharing of KV cache within and across requests”. The 32,768-token reservation is an illustrative setting."],
    },
    {
      name: "Prefix share", tag: "Technique",
      title: "Requests that start with the same tokens share one copy of their KV blocks",
      copy: (c) => { const m = model(c); return `Blocks are addressed by the tokens they hold and every token before them, so a second request with the same ${m.w.sharedWhat} finds those blocks already computed. It skips that part of prefill (lower time to first token) and stores only its own tokens: ${int(m.w.shared)} shared tokens are kept once, and ${int(m.w.tokens - m.w.shared)} are unique per request, which lifts ${m.v.gpu} from ${int(m.base)} to ${int(m.shared)} concurrent requests. ${c.vendor === "amd" ? "vLLM calls this automatic prefix caching; SGLang keeps prefixes in a radix tree (RadixAttention)." : "TensorRT-LLM stores filled blocks in a radix search tree and reuses matches by default (KV cache reuse)."} RAG system prompts and agent histories, which resend the same long prefix every turn, gain the most.`; },
      note: ["Quote", "vLLM: a new query “can directly reuse the KV cache if it shares the same prefix … allowing the new query to skip the computation of the shared part.” A single changed token early in the prompt breaks the match from that block on."],
    },
    {
      name: "FP8 KV", tag: "Trade-off",
      title: "Storing the cache in FP8 halves bytes per token and doubles what fits",
      copy: (c) => { const m = model(c); return `KV values can be stored in 8-bit floating point instead of 16-bit, with a scale so that they keep their range. Per-token cost drops from 128 KiB to 64 KiB, so ${m.v.gpu} goes from ${int(m.shared)} to ${int(m.fp8)} ${m.w.lower} requests, and each decode step reads half as many KV bytes. ${c.vendor === "amd" ? "On ROCm, vLLM enables it with --kv-cache-dtype fp8 on MI300 series GPUs." : "TensorRT-LLM lets you enable FP8 KV even for checkpoints that do not have it enabled by default."} Accuracy usually holds, but measure it on your own evals, especially long-context retrieval; the next lesson covers quantization in depth.`; },
      note: ["Sources", "AMD ROCm docs: FP8 KV “reduces memory footprint by approximately 50%”; calibrated scales give best accuracy. vLLM recommends calibrating scales with a dataset (llm-compressor) for the highest quality."],
    },
    {
      name: "Offload", tag: "Technique",
      title: "Idle KV moves down to CPU memory and storage instead of being thrown away",
      copy: (c) => { const m = model(c); const sess = GB(m.w.tokens, TOK_BF16 / 2); return `HBM is the fastest and smallest tier; host DRAM is larger and slower, and SSD or remote storage larger still. When an agent waits on a tool or a chat user goes quiet, the engine can copy their blocks down a tier and bring them back on the next turn: ${fmtGB(sess)} of FP8 KV over PCIe Gen5 x16 takes about ${ms(sess / PCIE * 1000)}, instead of recomputing ${int(m.w.tokens)} tokens of prefill. ${c.vendor === "amd" ? "LMCache does this for vLLM (CPU memory, local storage, remote backends); SGLang's HiCache does it for SGLang." : "Dynamo's KV Block Manager (KVBM) spans GPU, pinned host memory, SSDs and remote storage; TensorRT-LLM can also offload blocks to host memory before evicting them."}`; },
      note: ["Formula (ideal)", "Reload time = KV bytes ÷ link bandwidth. PCIe Gen5 x16 = 128 GB/s both directions on NVIDIA's H100 page, so about 64 GB/s each way. Worth it when the KV would be reused and recompute costs more than the copy."],
    },
    {
      name: "Split P/D", tag: "Technique",
      title: "Disaggregated serving computes KV on a prefill GPU and ships it to a decode GPU",
      copy: (c) => { const m = model(c); const kv = GB(m.w.prompt, TOK_BF16 / 2); return `Prefill is compute-heavy and decode is bandwidth-heavy, so large deployments run them on separate workers. The prefill GPU builds the prompt's KV cache (${fmtGB(kv)} for a ${int(m.w.prompt)}-token ${m.w.lower} prompt in FP8) and the decode GPU receives it before generating. Over ${m.v.link} at about ${m.v.linkBw} GB/s each way (${m.v.linkTotal} GB/s counting both directions) that copy takes about ${ms(kv / m.v.linkBw * 1000)}; across nodes on a 400 Gb/s RDMA NIC, about ${ms(kv / NIC * 1000)}. ${c.vendor === "amd" ? "AMD's MI300X guides run SGLang with Mooncake over RDMA; Dynamo's NIXL is hardware-agnostic too." : "NVIDIA Dynamo moves the blocks with NIXL, its transfer library over NVLink, RDMA and storage."}`; },
      note: ["Ideal transfer", "Time = KV bytes ÷ link bandwidth, ignoring latency and overlap. Engines stream KV layer by layer so most of it hides behind prefill. The NIC choice is illustrative."],
    },
    {
      name: "Admit", tag: "Trade-off",
      title: "Free KV blocks decide how many requests the scheduler admits",
      copy: (c) => { const m = model(c); return `The scheduler admits a new request only if enough free blocks remain for its prompt and some growth; otherwise it waits in the queue. With every lever so far, ${m.v.gpu} holds ${int(m.fp8)} ${m.w.lower} requests, and request ${int(m.fp8 + 1)} waits. If running requests outgrow the cache mid-decode, the engine preempts some, frees their blocks and later recomputes them, which shows up as latency spikes. Concurrency, and therefore throughput and cost per token, is set by this KV arithmetic.`; },
      note: ["Quote", "vLLM: when “KV cache space is insufficient to handle all batched requests … vLLM can preempt requests … Preempted requests are recomputed when sufficient KV cache space becomes available again.”"],
    },
    {
      name: "Recap", tag: "Recap",
      title: (c) => `${V[c.vendor].gpu}, ${W[c.workload].lower}: from ${int(model(c).contig)} to ${int(model(c).fp8)} requests on one GPU`,
      copy: (c) => { const m = model(c); return `Size first: bytes per token × tokens × requests against the HBM left after weights. GQA (or MLA) is chosen with the model; paging removes allocation waste (${int(m.contig)} → ${int(m.base)}); prefix sharing stores common prompts once (→ ${int(m.shared)}); FP8 halves every token (→ ${int(m.fp8)}). Offload and disaggregation move KV between tiers and GPUs instead of recomputing it, and admission control turns the remaining blocks into the concurrency you can sell. Click any part of the drawing to revisit its step.`; },
      note: ["Rule of thumb", "Concurrency ≈ (HBM × 0.9 − weights − shared prefix) ÷ unique KV per request. Every lever in this lesson changes one term of that formula."],
    },
  ];

  /* ------------------------------------------------------------------ worksheet */
  function sheet(c, m) {
    const v = m.v, w = m.w;
    switch (c.step) {
      case 0: return ["One " + w.lower + " request", [["Tokens in context", int(w.tokens)], ["New token reads", "K,V of all " + int(w.tokens)], ["Without a cache", "recompute all"], ["KV kept (BF16)", fmtGB(m.perReq), "kv"]]];
      case 1: return ["KV bytes · Llama 3.1 8B", [["K and V × layers", "2 × 32"], ["KV heads × head dim", "8 × 128"], ["× 2 B (BF16)", "= 131,072 B/token"], ["× " + int(w.tokens) + " tokens", "= " + fmtGB(m.perReq)], [fmtGB(m.budget) + " ÷ " + fmtGB(m.perReq), "= " + int(m.base) + " requests", "kv"]]];
      case 2: { const bytes = WEIGHTS + m.used, t = bytes / v.bw; return ["Bytes per decode step", [["Weights (BF16)", "16 GB"], ["KV of " + int(m.n) + " requests", fmtGB(m.used)], ["÷ " + v.bw + " TB/s HBM", "≥ " + ms(t)], ["Tokens per step", int(m.n)], ["Ceiling", "≈ " + int(m.n / t * 1000) + " tok/s", "kv"]]]; }
      case 3: return ["KV per token, 32 query heads", [["MHA · 32 KV heads", "512 KiB"], ["GQA · 8 (Llama 3.1)", "128 KiB", "kv"], ["MQA · 1 KV head", "16 KiB"], ["Requests MHA → GQA", int(m.mha) + " → " + int(m.base), "kv"]]];
      case 4: { const waste = Math.max(0, 1 - w.tokens / RESERVE_TOKENS); return ["Contiguous vs paged", [["Reserved per request", int(RESERVE_TOKENS) + " tok"], ["Actually used", int(w.tokens) + " tok"], ["Empty (contiguous)", Math.round(waste * 100) + " %", "stop"], ["Paged waste", "< 1 block (16 tok)"], ["Requests", int(m.contig) + " → " + int(m.base), "kv"]]]; }
      case 5: return ["Prefix stored once", [["Shared, kept once", fmtGB(m.sharedGB)], ["Unique per request", fmtGB(m.uniqueGB)], ["Requests", int(m.base) + " → " + int(m.shared), "pass"], ["Prefill skipped", int(w.shared) + " tok"]]];
      case 6: return ["FP8 KV cache", [["Per token", "128 → 64 KiB"], ["Unique per request", fmtGB(m.uniqueGB / 2)], ["Requests", int(m.shared) + " → " + int(m.fp8), "kv"], ["Before shipping", "rerun your evals", "work"]]];
      case 7: { const sess = GB(w.tokens, TOK_BF16 / 2); return ["Park an idle session", [["Session KV (FP8)", fmtGB(sess)], ["PCIe Gen5 x16", "≈ 64 GB/s each way"], ["Reload", "≈ " + ms(sess / PCIE * 1000), "kv"], ["Or recompute", int(w.tokens) + " tokens of prefill", "stop"]]]; }
      case 8: { const kv = GB(w.prompt, TOK_BF16 / 2); return ["KV hand-off per request", [["Prompt KV (FP8)", fmtGB(kv)], [v.link + " ≈ " + v.linkBw + " GB/s each way", "≈ " + ms(kv / v.linkBw * 1000), "kv"], ["400 Gb/s RDMA NIC", "≈ " + ms(kv / NIC * 1000)], ["Transport", v.xfer]]]; }
      case 9: return ["Admission control", [["KV budget", fmtGB(m.budget)], ["Shared prefix (FP8)", fmtGB(m.sharedGB / 2)], ["Per request (FP8)", fmtGB(m.uniqueGB / 2)], ["Max concurrent", int(m.fp8), "kv"], ["Request " + int(m.fp8 + 1), "waits", "stop"]]];
      default: return ["Levers · " + v.gpu + " · " + w.name, [["Contiguous, BF16", int(m.contig), "stop"], ["Paged (GQA, BF16)", int(m.base)], ["+ prefix sharing", int(m.shared)], ["+ FP8 KV", int(m.fp8), "kv"], ["Same model with MHA", int(m.mha), "stop"]]];
    }
  }

  /* ------------------------------------------------------------------ draw */
  function draw(p, c) {
    const m = model(c), v = m.v, w = m.w, s = c.step;
    const G = geo(p);
    const recap = s === 10;
    const b = G.board;
    const sig = (k) => [k, s, c.vendor, c.workload].join("|");
    // Wires are decoration: clicks pass through them to the linked objects underneath.
    const quiet = (node) => { node.style.pointerEvents = "none"; return node; };

    // Users on the request path (one at first, a crowd from step 3); the scheduler joins at admission.
    const schedOn = s >= 9;
    const schedTone = s === 9 ? "active" : "pass";
    const entry = p.narrow ? [60, 20, 24] : [40, 220, 24];
    const nPeople = s <= 1 ? 1 : s === 9 ? 5 : 3;
    const front = schedOn ? top({ ...G.sched, h: 34 }) : [G.people[0][0] + 20, G.people[0][1] + 20, 20];
    quiet(p.wire({ key: "w-in", path: [front, entry], state: "flow", sig: "win" + schedOn }));
    G.people.slice(0, nPeople).forEach(([x, y], i) => {
      const waiting = s === 9 && i >= 3;
      p.sprite({ key: "u" + i, kind: "person", x, y, tone: waiting ? "work" : i === 0 ? "active" : "kv", sig: "u" + i + waiting });
    });
    if (schedOn) p.sprite({ key: "sched", kind: "server", ...G.sched, h: 34, tone: schedTone, top: "Scheduler", fs: 12, link: s === 9 ? undefined : 10, sig: "sched" + schedTone });

    // The GPU board, its cores and the HBM tiles.
    const role = s === 8 ? "Prefill " + v.gpu : v.gpu + " · " + v.hbm + " GB HBM";
    p.block({ key: "gpu", ...b, tone: s === 8 ? "active" : "base", label: [role], fs: 13, link: s === 1 ? undefined : 2, sig: "gpu" + c.vendor + (s === 8) });
    const coreTone = s === 2 || s === 8 ? "active" : "ink";
    p.sprite({ key: "cores", kind: "chip", ...G.cores, z: b.h, tone: coreTone, state: coreTone === "active" ? "busy" : undefined, top: v.cores, fs: 12, link: s === 2 ? undefined : 3, sig: "cores" + coreTone + c.vendor });
    const T = tileTones(c, m);
    const tileAt = (i) => ({ x: 16 + (i % TILE_COLS) * 40, y: 16 + Math.floor(i / TILE_COLS) * 40 });
    T.tones.forEach((tone, i) => {
      const { x, y } = tileAt(i);
      const h = tone === "ghost" ? 3 : tone === "work" ? 6 : tone === "glass" ? 10 : 14;
      const split = m.fp8On && (tone === "kv" || tone === "pass");
      // Tiles let clicks through to the GPU board underneath (it links to the sizing step).
      const pass = (g) => { g.style.pointerEvents = "none"; };
      if (split) {
        // FP8: two half-height slabs in the space of one tile, twice the tokens per byte.
        pass(p.block({ key: "t" + i, x, y, z: b.h, w: 32, d: 32, h: 6, tone, sig: "t" + tone + "s" }));
        pass(p.block({ key: "t" + i + "b", x, y, z: b.h + 8, w: 32, d: 32, h: 6, tone, sig: "tb" + tone }));
      } else pass(p.block({ key: "t" + i, x, y, z: b.h, w: 32, d: 32, h, tone, sig: "t" + tone + h }));
    });
    const kvFirst = T.wT, kvMid = T.wT + Math.floor(T.k / 2);
    const tileTop = (i, dz = 14) => { const { x, y } = tileAt(i); return [x + 16, y + 16, b.h + dz]; };
    // Callouts above the tiles sit at one screen column (u ≈ 20) so they never reach the worksheet.
    const padX = (i) => { const [x, y] = tileTop(i); return p.narrow ? 0 : 20 - (x - y) * 0.866; };
    const coreTop = top({ ...G.cores, h: b.h + G.cores.h });
    // Always moving: prompts flow in to the cores, generated tokens flow back to the users.
    p.flow({ path: [front, entry, coreTop], tone: "active", count: 2, period: 2600 });
    p.flow({ path: [coreTop, entry, front], tone: "pass", count: 2, period: 2600 });

    // Gauges: KV in use and HBM left (both computed from the worksheet numbers).
    const leftTone = m.left / v.hbm < 0.15 ? "work" : "pass";
    p.gauge({ key: "g-kv", at: [b.x, b.y + 120, b.h], dx: p.narrow ? 0 : -40, dy: p.narrow ? -60 : -90, anchor: p.narrow ? "middle" : "end", label: "KV in use", value: m.used, max: m.budget, text: fmtGB(m.used), tone: "kv", sig: sig("gkv") + m.used.toFixed(2) });
    p.gauge({ key: "g-left", at: [b.x + b.w, b.y + b.d, b.h], dx: p.narrow ? 0 : -20, dy: 70, anchor: p.narrow ? "middle" : "end", label: "HBM left", value: m.left, max: v.hbm, text: fmtGB(m.left), tone: leftTone, sig: sig("gleft") + m.left.toFixed(2) });

    // Step-specific pieces.
    if (s === 0) {
      p.flow({ path: [tileTop(kvFirst), coreTop], tone: "kv", count: 3, period: 1500 });
      p.pill({ key: "p-note", at: tileTop(kvFirst), dx: padX(kvFirst), dy: -110, text: ["New token reads K,V", "of every earlier token"], tone: "kv", fs: 13, sig: sig("pnote") });
    }
    if (s === 1) {
      // One token's KV: a K column and a V column, 32 layers tall.
      const t = G.tower;
      p.block({ key: "tw-k", x: t.x, y: t.y, w: 40, d: 80, h: 110, tone: "kv", top: "K", fs: 13, sig: "twk" });
      p.block({ key: "tw-v", x: t.x + 40, y: t.y, w: 40, d: 80, h: 110, tone: "pass", top: "V", fs: 13, sig: "twv" });
      p.caption({ key: "c-tok", at: p.narrow ? [70, 560] : [500, 360], text: "one token's K,V", tone: "kv", fs: 13, sig: "ctok" });
      p.pill({ key: "p-req", at: tileTop(kvFirst), dx: padX(kvFirst), dy: -110, text: ["1 request = " + fmtGB(m.perReq)], tone: "active", fs: 13, sig: sig("preq") });
    }
    if (s === 2) {
      [kvFirst, T.wT + T.k - 1, 0].forEach((i, j) => p.flow({ path: [tileTop(i), coreTop], tone: i < T.wT ? "ink" : "kv", count: 2, period: 1100 + j * 150 }));
      p.pill({ key: "p-read", at: coreTop, dx: p.narrow ? 0 : 250, dy: p.narrow ? -110 : -10, text: ["Every step rereads", "weights + all KV"], tone: "kv", fs: 13, sig: sig("pread") });
    }
    if (s === 3) {
      const [bx, by] = G.bars, full = G.barW - 20;
      const rows = [["MHA · 32 KV heads", 32, "active"], ["GQA · 8 KV heads", 8, "kv"], ["MQA · 1 KV head", 1, "ink"]];
      rows.forEach(([name, heads, tone], i) => {
        const y = by + i * 62;
        p.caption({ key: "bar-l" + i, at: [bx, y - 8], text: name + " · " + fmtGB(m.perReq * heads / KV_HEADS), fs: 13, anchor: "start", sig: sig("bl" + i) });
        p.rect({ key: "bar" + i, x: bx, y, w: Math.max(6, full * heads / 32), h: 18, tone, sig: "bar" + heads });
      });
      p.caption({ key: "bar-mla", at: [bx, by + 3 * 62 - 4], text: "MLA: −93.3 % vs DeepSeek 67B", tone: "pass", fs: 13, anchor: "start", sig: "mla" });
    }
    if (s === 4) {
      const [bx, by] = G.bars, full = G.barW - 20;
      const used = Math.min(1, w.tokens / RESERVE_TOKENS);
      p.caption({ key: "pg-l0", at: [bx, by - 8], text: "Contiguous: reserve " + int(RESERVE_TOKENS), fs: 13, anchor: "start", sig: "pgl0" });
      p.rect({ key: "pg-used0", x: bx, y: by, w: Math.max(6, full * used), h: 18, tone: "kv", sig: sig("pgu0") });
      if (used < 1) p.rect({ key: "pg-waste", x: bx + Math.max(6, full * used), y: by, w: full - Math.max(6, full * used), h: 18, tone: "active", sig: sig("pgw") });
      p.caption({ key: "pg-l1", at: [bx, by + 62 - 8], text: "Paged: 16-token blocks", fs: 13, anchor: "start", sig: "pgl1" });
      const blocks = Math.min(14, Math.max(2, Math.round(14 * used)));
      for (let i = 0; i < blocks; i += 1) p.rect({ key: "pg-b" + i, x: bx + i * (full / 14), y: by + 62, w: full / 14 - 4, h: 18, tone: "kv", sig: "pgb" });
      p.caption({ key: "pg-l2", at: [bx, by + 124 - 4], text: "Requests: " + int(m.contig) + " → " + int(m.base), tone: "kv", fs: 13, anchor: "start", sig: sig("pgl2") });
    }
    if (s === 5) {
      const sh = tileTop(kvFirst);
      [kvMid, T.wT + T.k - 2].forEach((i, j) => p.flow({ path: [sh, tileTop(i), coreTop], tone: "pass", count: 2, period: 1700 + j * 300 }));
      p.pill({ key: "p-share", at: sh, dx: padX(kvFirst), dy: -110, text: ["Shared prefix: 1 copy,", int(m.shared) + " requests read it"], tone: "pass", fs: 13, sig: sig("pshare") });
    }
    if (s === 3 || s === 6 || s === 9 || recap) p.flow({ path: [tileTop(kvMid), coreTop], tone: "kv", count: 3, period: 1400 });
    if (s === 6) {
      p.pill({ key: "p-fp8", at: tileTop(kvMid, 20), dx: padX(kvMid), dy: -150, text: ["FP8: two tokens' KV", "in one BF16 slot"], tone: "kv", fs: 13, sig: sig("pfp8") });
    }
    if (s === 7 || recap) {
      const d = G.dram, sd = G.ssd;
      quiet(p.wire({ key: "w-dram", path: [tileTop(T.wT + T.k - 1, 10), top({ ...d, h: 40 })], state: recap ? "idle" : "kv", sig: "wd" + recap }));
      quiet(p.wire({ key: "w-ssd", path: [top({ ...d, h: 40 }), top({ ...sd, h: 30 })], state: recap ? "idle" : "soft", sig: "ws" + recap }));
      p.sprite({ key: "dram", kind: "dimm", ...d, h: 40, tone: recap ? "base" : "kv", top: "CPU DRAM", fs: 12, link: s === 7 ? undefined : 8, sig: "dram" + recap });
      p.sprite({ key: "ssd", kind: "storage", ...sd, h: 30, tone: "base", top: "SSD / remote", fs: 12, link: s === 7 ? undefined : 8, sig: "ssd" + recap });
      if (!recap) {
        p.flow({ path: [tileTop(T.wT + T.k - 1, 10), top({ ...d, h: 40 }), top({ ...sd, h: 30 })], tone: "kv", count: 3, period: 2200 });
        p.pill({ key: "p-off", at: top({ ...d, h: 40 }), dx: p.narrow ? 0 : 60, dy: p.narrow ? 80 : 140, anchor: "middle", text: [v.offload, "idle KV down a tier"], tone: "kv", fs: 13, sig: sig("poff") });
      }
    }
    if (s === 8) {
      const d = G.dec;
      quiet(p.wire({ key: "w-pd", path: [coreTop, top({ ...d, h: 24 }, 12)], state: "kv", width: "wide", sig: "wpd" }));
      p.block({ key: "dec", ...d, h: 24, tone: "kv", label: ["Decode " + v.gpu], fs: 12, sig: "dec" + c.vendor });
      for (let i = 0; i < 9; i += 1) p.block({ key: "dt" + i, x: d.x + 16 + (i % 3) * 48, y: d.y + 16 + Math.floor(i / 3) * 48, z: 24, w: 36, d: 36, h: 12, tone: i === 0 ? "pass" : "kv", sig: "dt" + i });
      p.flow({ path: [coreTop, top({ ...d, h: 24 }, 12)], tone: "kv", count: 3, period: 1500 });
      p.pill({ key: "p-xfer", at: top({ ...d, h: 24 }, 12), dx: p.narrow ? 0 : 60, dy: p.narrow ? 110 : -120, anchor: p.narrow ? "middle" : "start", text: [v.xfer, "ships the prompt's KV"], tone: "kv", fs: 13, sig: sig("pxfer") });
    }
    if (s === 9) {
      p.flow({ path: [[G.people[4][0] + 20, G.people[4][1] + 20, 20], front], tone: "stop", count: 2, period: 2000 });
      p.pill({ key: "p-wait", at: top({ ...G.sched, h: 34 }), dx: p.narrow ? 120 : -40, dy: p.narrow ? -10 : -110, text: ["KV full: request " + int(m.fp8 + 1), "waits in the queue"], tone: "stop", fs: 13, sig: sig("pwait") });
    }
    if (recap) {
      p.pill({ key: "p-recap", at: tileTop(kvMid), dx: padX(kvMid), dy: -150, text: ["Requests: " + int(m.contig) + " → " + int(m.fp8), "same GPU, same model"], tone: "pass", fs: 13, sig: sig("precap") });
    }

    const [title, rows] = sheet(c, m);
    p.card({ key: "sheet", title, rows, corner: "tr", at: p.compact ? (p.narrow ? [-280, -120] : [-420, -150]) : undefined, sig: "sheet" + s + c.vendor + c.workload });
  }

  /* ------------------------------------------------------------------ lesson */
  L["kv-cache"] = {
    id: "kv-cache",
    title: "KV cache engineering: memory per token",
    goal: "Size the KV cache from a real model config, then page, share, compress, offload and schedule it, and watch how many requests one GPU can hold.",
    viewBox: "-470 -160 1200 600",
    compactViewBox: (c) => ([1, 3, 4, 7, 8, 10].includes(c.step) ? "-320 -300 640 920" : "-320 -300 640 740"),
    legend: [["Weights", "#3a3439"], ["KV cache", "#356283"], ["Shared prefix", "#2e7556"], ["Wasted (contiguous)", "#a84028"], ["Runtime headroom", "#a87a25"]],
    toggles: [
      { id: "vendor", label: "Platform", options: [["nvidia", "NVIDIA H100 · TRT-LLM / Dynamo"], ["amd", "AMD MI300X · vLLM / SGLang"]] },
      { id: "workload", label: "Workload", options: [["chat", "Chat"], ["rag", "RAG, shared prefix"], ["agent", "Agent, long history"]] },
    ],
    steps,
    status: (c) => { const m = model(c); return `${m.v.short} · ${m.w.name} · ${STEP_NAMES[c.step]} · ${int(m.n)} request${m.n === 1 ? "" : "s"} in HBM`; },
    draw,
    readouts(c) {
      const m = model(c), s = c.step;
      const conc = s === 0 ? "—"
        : s === 3 ? int(m.mha) + " MHA → " + int(m.base) + " GQA"
        : s === 4 ? int(m.contig) + " contiguous → " + int(m.base)
        : s === 5 ? int(m.base) + " → " + int(m.shared) + " shared"
        : s === 6 ? int(m.shared) + " → " + int(m.fp8) + " with FP8"
        : s === 10 ? int(m.contig) + " → " + int(m.fp8)
        : int(m.n);
      return [
        ["KV in use", fmtGB(m.used) + " of " + fmtGB(m.budget)],
        ["Max concurrent", conc, s >= 5 ? "pass" : null],
        ["HBM left", fmtGB(m.left) + " of " + m.v.hbm + " GB"],
        ["KV per request", fmtGB(m.reqKV) + (m.fp8On ? " (FP8)" : " (BF16)") + (s >= 5 ? " + shared prefix once" : "")],
        ["Workload (illustrative)", `${m.w.name} · ${int(m.w.tokens)} tokens, ${int(m.w.shared)} shared`],
        ["Platform", `${m.v.short} · ${m.v.stack}`, "log"],
      ];
    },
    quiz: [
      {
        q: "Llama 3.1 8B has 32 layers, 8 KV heads and head_dim 128. How many bytes of BF16 KV cache does one token take?",
        options: ["8,192 bytes", "131,072 bytes", "524,288 bytes"],
        answer: 1,
        why: "2 (K and V) × 32 layers × 8 KV heads × 128 × 2 bytes = 131,072 bytes. 524,288 would be the same model with 32 KV heads (MHA); GQA's 8 KV heads make it 4× smaller.",
      },
      {
        q: "A RAG service sends the same 6,000-token instruction prefix with every request and runs out of KV memory. Which change raises concurrency most on the same GPU?",
        options: ["Enable prefix caching (vLLM APC, SGLang RadixAttention, TensorRT-LLM KV cache reuse)", "Raise max_model_len so each request has more room", "Add CPU cores to the server"],
        answer: 0,
        why: "Prefix caching stores the shared blocks once and skips their prefill, so each request only adds its unique tokens. A larger max_model_len does not shrink the cache, and CPU cores do not add HBM.",
      },
    ],
    sources: [SRC.llama3, SRC.llamaCfg, SRC.h100, SRC.mi300x, SRC.mqa, SRC.gqa, SRC.dsv2, SRC.paged, SRC.vPaged, SRC.vApc, SRC.vApcDesign, SRC.sglang, SRC.sglDocs, SRC.trtKv, SRC.trtReuse, SRC.vFp8, SRC.trtQuant, SRC.amdOpt, SRC.vRocm, SRC.lmcache, SRC.kvbm, SRC.dynBlog, SRC.dynDisagg, SRC.nixl, SRC.amdDisagg, SRC.amdMooncake, SRC.vOpt],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "kv-cache": {
      minutes: 15, level: "Advanced",
      metrics: ["KV in use", "Max concurrent", "HBM left"],
      learn: [
        ["How to size the KV cache per token and per request", 1],
        ["Why decode rereads the whole KV cache every step", 2],
        ["How GQA, MQA and MLA shrink the cache", 3],
        ["How paging and prefix sharing remove waste", 5],
        ["How FP8, offload, disaggregation and admission set concurrency", 9],
      ],
      ideas: [
        "The KV cache keeps every earlier token's keys and values so each new token adds one position instead of recomputing all of them.",
        "KV bytes = 2 × layers × KV heads × head dim × bytes per value × tokens × requests; divide the HBM left after weights by it to get concurrency.",
        "Each decode step streams the weights plus every live KV cache, so long contexts make decode slower as well as hungrier.",
        "Fewer KV heads (GQA, MQA) or a compressed latent (MLA) shrink the cache, but they are chosen with the model.",
        "Paged blocks with a block table end contiguous over-reservation: waste drops below one block per request.",
        "Prefix caching keeps one copy of shared prompt blocks and skips their prefill, which pays off most for RAG and agents.",
        "FP8 KV halves bytes per token and doubles what fits; check accuracy on your own evals before shipping.",
        "Offloading idle KV to CPU memory or storage is cheaper than recomputing it when the session comes back.",
        "Disaggregated serving computes KV on prefill GPUs and ships it to decode GPUs over NVLink, Infinity Fabric or RDMA.",
        "The scheduler admits requests only while free KV blocks remain; running out mid-decode forces preemption and recompute.",
        "Concurrency ≈ (HBM × 0.9 − weights − shared prefix) ÷ unique KV per request; every lever changes one term.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "kv-cache": [
      "out = attn(q_new, K_cache[:t], V_cache[:t])  # reuse, append one position",
      (c) => `kv_bytes = 2*32*8*128*2 * ${W[c.workload].tokens}  # Llama 3.1 8B, BF16`,
      "step_bytes = weights + sum(kv_bytes[r] for r in batch)",
      "n_kv_heads = 8  # GQA: 4 query heads share one K,V head",
      "block_table[req].append(free_blocks.pop())  # 16-token pages",
      (c) => c.vendor === "amd" ? "vllm serve ... --enable-prefix-caching  # SGLang: radix tree" : "kv_cache_config.enable_block_reuse = True",
      (c) => c.vendor === "amd" ? "vllm serve ... --kv-cache-dtype fp8" : "kv_cache_config.dtype = 'fp8'",
      (c) => c.vendor === "amd" ? "lmcache.store(kv_blocks, tier='cpu')  # reload on next turn" : "kvbm.offload(kv_blocks, tier='host')  # Dynamo KVBM",
      (c) => c.vendor === "amd" ? "mooncake.transfer(kv, prefill_gpu, decode_gpu)  # RDMA" : "nixl.transfer(kv_blocks, prefill_gpu, decode_gpu)",
      "admit(req) if free_blocks >= blocks_needed(req) else queue.append(req)",
      "max_req = (budget - shared_kv) // unique_kv_per_request",
    ],
  });
})();
