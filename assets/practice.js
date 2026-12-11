/* Practice: short exercises built on the lessons. #/practice shows the catalog, #/practice/<id> one item.
   Every number below is quoted or computed from the lesson file named in the item's comment; numbers
   the lesson calls illustrative are labelled "(illustrative)" here too. Quick checks are read live from
   each lesson's own "Check yourself" questions (window.SystemsAnatomyScenes.lessons[id].quiz), so they
   stay in sync with the lesson. Progress: localStorage "hpc.practice" (a JSON list of solved ids). */
(() => {
  "use strict";
  const STORE = "hpc.practice";
  const TYPES = [
    ["fix", "Fix the bottleneck"],
    ["spot", "Spot the weak point"],
    ["math", "Do the math"],
    ["check", "Quick check"],
  ];
  const TYPE_NAME = Object.fromEntries(TYPES);

  /* ------------------------------------------------------------ A · Fix the bottleneck */
  const FIX = [
    // lessons-serving.js: Q_STATIC 400 / Q_CONT 20 / ROUTE 1 / TOKENIZE 2 ms (71, illustrative), chat prompt 1,500 and shared 500 tokens (102),
    // TTFT formulas (113-118), GPU busy 40 % -> 85 % (147, 179), 40 % -> 90 % and TTFT 478 -> 76 ms (152, 207).
    {
      id: "first-token", lesson: "serving-engines", step: 4, level: "Intermediate", minutes: 3, illus: true,
      title: "The first word takes half a second",
      prompt: "A chat server gets a 1,500-token prompt. Its first token takes about 478 ms: the request waits about 400 ms for the current static batch to finish, while the GPU is only 40 % busy. Which fix cuts the wait the most?",
      options: [
        ["Continuous batching: refill a free slot at every step", true],
        ["A GPU with more FLOPS, same scheduler", "The request is waiting for a slot, not for math; faster cores leave the 400 ms queue in place."],
        ["Tokenize the prompt faster", "Tokenizing costs about 2 ms of the 478 ms here."],
        ["Make the static batch bigger", "A static batch still ends with its slowest answer, so new requests still wait for it."],
      ],
      why: "A finished request's slot is refilled on the very next step, so the wait drops from about 400 ms to under one step.",
      after: [["Wait for a GPU slot", "400 ms → 20 ms"], ["GPU busy", "40 % → 85 %"], ["TTFT, with prefix caching too", "478 ms → 76 ms"]],
    },
    // lessons-kvcache.js: 131,072 B per token (42-43), weights 16 GB (44), UTIL 0.9 (45), H100 80 GB (51), chat 1,000 tokens / 200 shared (61),
    // fit() model (72-80) -> 427 / 533 / 1,067 chats; 128 KiB -> 64 KiB (176, 215); max_model_len and "CPU cores do not add HBM" (quiz, 399-401).
    {
      id: "kv-room", lesson: "kv-cache", step: 7, level: "Advanced", minutes: 4, illus: true,
      title: "Out of room at 427 chats",
      prompt: "One H100 serves Llama 3.1 8B in BF16. Its KV budget is 0.9 × 80 GB − 16 GB = 56 GB, and at 131,072 B per token it is full at 427 chats of 1,000 tokens. Which change lets the same GPU hold more chats?",
      options: [
        ["Share the system-prompt prefix and store the KV cache in FP8", true],
        ["A GPU with more FLOPS and the same 80 GB", "Concurrency is capped by KV bytes, not FLOPs."],
        ["Add CPU cores to the server", "CPU cores do not add HBM."],
        ["Raise max_model_len", "A larger max_model_len does not shrink the cache."],
      ],
      why: "Shared prefix blocks are stored once, and FP8 halves the bytes of every token, so more requests fit in the same 56 GB.",
      after: [["KV per token", "128 KiB → 64 KiB"], ["Chats on one H100", "427 → 533 (prefix) → 1,067 (FP8)"]],
    },
    // lessons-pipeline.js: PP = 4 (27), one batch busy 3 of 12 slots, idle 9 = 75 % (314, 353), bubble (p−1) × 3 = 9 slots (315),
    // GPipe idle (p−1)/(m+p−1) with m = 4 or 8 (315, 345) -> 3/7 ≈ 43 %, 3/11 ≈ 27 % (437, 448); "Illustrative units" (354).
    {
      id: "pipeline-idle", lesson: "pipeline-bubbles", step: 2, level: "Advanced", minutes: 3, illus: true,
      title: "Four GPUs, mostly idle",
      prompt: "A model is split over 4 GPUs as 4 pipeline stages. One whole batch goes forward through stages 0 to 3 and back, so each GPU is busy 3 of 12 slots and idle 9: 75 % idle. Which change cuts the idle share most directly?",
      options: [
        ["Split the batch into micro-batches and stream them (GPipe)", true],
        ["Add a fifth GPU as one more stage", "More stages make the ramps longer: the bubble is (p − 1) × 3 slots."],
        ["Buy faster links between the GPUs", "The GPUs wait because the batch is on another stage, not because the link is slow."],
        ["Send a larger batch, still in one piece", "One piece still sits on one stage at a time, so three of four GPUs wait."],
      ],
      why: "While stage 1 works on micro-batch 1, stage 0 already starts micro-batch 2, so the same 9-slot bubble is shared by m micro-batches of work.",
      after: [["Idle per GPU", "75 % → 43 % (m = 4) → 27 % (m = 8)"], ["Bubble", "(p − 1) × 3 = 9 slots, now shared"]],
    },
    // lessons-local-ai.js: SPARK.bw 273 (73), 70B FP4 reads 35 GB, GPT-OSS-120B reads 2.7 GB, measured 55.4 tok/s (78-79, 84),
    // ceiling 273 ÷ 35 ≈ 7.8 (372) and ≈ 101 tok/s (137-139, 182), 4 TB SSD (105), 1 PFLOP FP4 with sparsity (112), linking units adds memory, not decode speed (159).
    {
      id: "desk-decode", lesson: "dgx-spark", step: 5, level: "Intermediate", minutes: 3, illus: true,
      title: "The desk box that crawls",
      prompt: "A 70B dense model in FP4 (35 GB) runs on one DGX Spark at batch 1. Every token reads all 35 GB over 273 GB/s, so decode tops out near 7.8 tok/s. Which change speeds up decode the most?",
      options: [
        ["Run a mixture-of-experts model such as GPT-OSS-120B", true],
        ["Link a second unit over 200 GbE", "At batch 1, linking units adds memory, not decode speed."],
        ["Lean on the 1 PFLOP of FP4 Tensor Core math", "The Tensor Cores are not the limit; the memory bus is."],
        ["Pick the 4 TB SSD", "Decode reads the weights from the 128 GB memory, not from the SSD."],
      ],
      why: "A mixture of experts reads only its active experts per token, about 2.7 GB, so the same 273 GB/s yields many more tokens.",
      after: [["Bytes read per token", "35 GB → 2.7 GB"], ["Decode ceiling", "≈ 7.8 → ≈ 101 tok/s"], ["NVIDIA measured, GPT-OSS-120B", "55.4 tok/s (vendor-reported)"]],
    },
    // lessons-diagnose.js: CPU card "Kernel (illus.) 5 µs, Launch gap (illus.) 10 µs, GPU busy 5 ÷ 15 ≈ 33%" (549, 590, 756),
    // optimization-playbook "Idle / host" step: CUDA and HIP graphs record kernels once and replay with one launch (927-929, 783).
    {
      id: "kernel-gaps", lesson: "optimization-playbook", step: 2, level: "Intermediate", minutes: 3, illus: true,
      title: "GPU idle between kernels",
      prompt: "A decode timeline shows short kernels with gaps between them: each kernel runs about 5 µs, then the GPU waits about 10 µs for the CPU to launch the next one, so it is busy about 33 % of the time. Which fix fits?",
      options: [
        ["Record the kernel sequence in a CUDA or HIP graph and replay it", true],
        ["Fuse attention with FlashAttention", "That cuts HBM traffic for memory-bound kernels; here the GPU is waiting on the host."],
        ["Switch the matrix math to FP8", "Cheaper math helps compute-bound kernels; these kernels are waiting to be launched."],
        ["Shard the weights with FSDP", "Sharding fixes out-of-memory, not gaps between launches."],
      ],
      why: "A graph is recorded once and replayed with one launch, which removes most of the CPU overhead between short kernels.",
      after: [["Launches", "one per kernel → one per graph"], ["Gaps between kernels", "mostly gone"], ["Price", "static shapes and control flow"]],
    },
    // lessons-cluster.js: Affinity step, unbound rank crosses sockets / --cpu-bind=map_ldom (425-430), data path
    // "CPU1 → socket link → GPU0 → NIC1 (slow)" vs "CPU0 → GPU0 → NIC0 (local)" (516), tool line (517).
    {
      id: "two-nodes", lesson: "cluster-optimization", step: 1, level: "Advanced", minutes: 3,
      title: "Scales badly to 2 nodes",
      prompt: "A two-node training job is slower than it should be. A trace shows the rank for GPU 0 running on socket 1's cores and sending through socket 1's NIC. What do you fix first?",
      options: [
        ["Bind each rank to cores on its GPU's NUMA node", true],
        ["Increase the learning rate", "The learning rate changes the model, not the data path."],
        ["Disable checkpoints", "Checkpoints are not why every transfer crosses between sockets."],
        ["Spread tensor parallelism across both nodes", "Tensor parallelism talks every layer, so it belongs inside one NVLink or Infinity Fabric domain."],
      ],
      why: "Bound to its GPU's NUMA node, the rank uses the NIC under the same PCIe switch, so data stays local instead of crossing the socket link.",
      after: [["Before", "CPU1 → socket link → GPU0 → NIC1 (slow)"], ["After", "CPU0 → GPU0 → NIC0 (local)"], ["Tool", "srun --cpu-bind=map_ldom"]],
    },
  ];

  /* ------------------------------------------------------------ B · Spot the weak point */
  // Diagram parts sit on a small grid [col, row]; on phones the grid is transposed so it stacks.
  const SPOT = [
    // lessons-diagnose.js: hbm card "70B weights, BF16 140 GB · MI300X 5.3 TB/s · 5300 ÷ 140 ≈ 38" (551), ridge ≈ 245 FLOP/B and
    // decode ≈ 1 FLOP/B (552), HIGH.decode = "HBM, CPU host" (557), "HBM bandwidth bites hardest" for decode (634).
    {
      id: "decode-wait", lesson: "bottlenecks", step: 4, level: "Intermediate", minutes: 2,
      title: "Where does decode wait?",
      prompt: "Batch-1 decode of a 70B BF16 model on an MI300X: every token rereads all 140 GB of weights. Click the part of the data path that limits tokens per second the most.",
      parts: [
        ["storage", "Storage", "loads weights", [0, 0], "Storage matters at start-up and checkpoints, not for every token."],
        ["cpu", "CPU host", "launches kernels", [1, 0], "Launch gaps do show up in decode, but they are not the biggest limit here."],
        ["pcie", "PCIe", "host ↔ GPU", [2, 0], "The weights already live on the GPU; they do not cross PCIe per token."],
        ["hbm", "HBM", "5.3 TB/s", [3, 0], true],
        ["power", "Power", "clock limits", [2, 1], "Memory-bound decode draws less power; it rarely hits the cap."],
        ["compute", "Compute", "matrix cores", [3, 1], "At about 1 FLOP per byte, batch-1 decode never reaches the ridge near 245 FLOP/byte."],
        ["scaleup", "Scale-up link", "GPU ↔ GPU", [4, 1], "One GPU holds this model; no per-token traffic goes to a peer."],
        ["nic", "NIC", "node ↔ node", [3, 2], "Nothing leaves the node per token in this setup."],
      ],
      links: [["storage", "cpu"], ["cpu", "pcie"], ["pcie", "hbm"], ["hbm", "compute"], ["power", "compute"], ["compute", "scaleup"], ["compute", "nic"]],
      why: "Time per token ≈ bytes read ÷ HBM bandwidth: 5,300 GB/s ÷ 140 GB ≈ 38 tokens/s at best.",
    },
    // lessons-machine.js: RTX 5090 Laptop 24 GB GDDR7 896 GB/s (36-37), 16 cores, 2 DDR5 channels (18, 34), 8B / 16 GB (41),
    // PCIe 64 GB/s, ratio 896 ÷ 64 = 14, 16 ÷ 64 = 0.25 s, 16 ÷ 896 ≈ 18 ms (71-74, 322, 351), Bottleneck step (430-435).
    {
      id: "narrow-pipe", lesson: "machine", step: 8, level: "Beginner", minutes: 2,
      title: "The narrow pipe",
      prompt: "A laptop runs an 8B model: 16 GB of weights in RAM, an RTX 5090 Laptop GPU with 24 GB of GDDR7. If the weights had to reach the GPU's cores again for every token, which pipe would set the speed? Click it.",
      parts: [
        ["ram", "RAM", "DDR5 · 2 channels", [0, 0], "RAM holds the weights; the pipe they squeeze through to reach the GPU comes next."],
        ["cpu", "CPU", "16 cores", [1, 0], "The CPU hands the copy to PCIe; it is not the pipe the bytes squeeze through."],
        ["pcie", "PCIe 5.0 x16", "64 GB/s each way (x16 assumed)", [2, 0], true],
        ["gddr", "GDDR7", "896 GB/s", [3, 0], "GDDR7 is about 14× wider than PCIe; that is why the weights stay there."],
        ["cores", "GPU cores", "do the math", [4, 0], "The cores wait for bytes; they are not the pipe."],
      ],
      links: [["ram", "cpu"], ["cpu", "pcie"], ["pcie", "gddr"], ["gddr", "cores"]],
      why: "PCIe is about 14× narrower than GDDR7: 16 GB takes ≈ 18 ms from GDDR7 but ≈ 0.25 s over PCIe, so cross it once and keep the weights on the GPU.",
    },
    // lessons-datacenter.js: GB200 NVL72, B200, ConnectX-7 (84), Scale-out step: one 400 Gb/s NIC per GPU, rail by rail to leaf then spine
    // switches; 400 Gb/s = 50 GB/s per direction vs 900 GB/s NVLink, an 18× gap (561).
    {
      id: "leave-rack", lesson: "datacenter", step: 6, level: "Intermediate", minutes: 2,
      title: "Which hop leaves the rack?",
      prompt: "In a GB200 NVL72 rack, GPU 0 sends data to a GPU in another rack. Click the hop where the traffic leaves the rack's NVLink domain.",
      parts: [
        ["gpu", "GPU 0", "B200", [0, 0], "GPU 0 is where the data starts."],
        ["nvs", "NVLink switch", "inside the rack", [1, 0], "NVLink switches only join the 72 GPUs inside this rack."],
        ["peer", "GPU 1", "same rack", [2, 0], "This GPU is still inside the NVLink domain."],
        ["nic", "ConnectX-7", "NIC · 400 Gb/s", [0, 1], true],
        ["leaf", "Leaf switch", "rail k", [1, 1], "By the leaf switch the traffic has already left through the NIC."],
        ["spine", "Spine switch", "between rails", [2, 1], "The spine is further out; the exit was earlier."],
        ["far", "GPU", "other rack", [3, 1], "That is the destination, not the hop."],
      ],
      links: [["gpu", "nvs"], ["nvs", "peer"], ["gpu", "nic"], ["nic", "leaf"], ["leaf", "spine"], ["spine", "far"]],
      why: "Leaving the rack means taking a NIC: 400 Gb/s is 50 GB/s per direction against 900 GB/s on NVLink, an 18× gap.",
    },
    // lessons-gpu-basics.js: H100 132 SMs (31), 8 GPCs, 128 lanes, 50 MB L2 (103, 105), kernel<<<8, 256>>> (121),
    // busy = round(8 ÷ 132 × 100) = 6 % and "launch far more blocks than SMs" (123-125), warp 32 threads (229).
    {
      id: "idle-sms", lesson: "gpu-cores", step: 3, level: "Beginner", minutes: 2,
      title: "Most of the GPU is idle",
      prompt: "A kernel launched as kernel<<<8, 256>>> on an H100 keeps most of the chip idle. Click the thing to change.",
      parts: [
        ["grid", "Grid", "8 blocks × 256", [0, 0], true],
        ["sms", "132 SMs", "in 8 GPCs", [1, 0], "The SMs are there; only 8 of them get a block."],
        ["lanes", "128 lanes", "per SM", [2, 0], "Lanes inside an SM are not the problem; most SMs have no block at all."],
        ["warp", "Warp", "32 threads", [2, 1], "Warp size is fixed by the hardware."],
        ["l2", "L2 cache", "50 MB, shared", [1, 1], "The cache is not what keeps SMs empty."],
      ],
      links: [["grid", "sms"], ["sms", "lanes"], ["lanes", "warp"], ["sms", "l2"]],
      why: "Each block runs on one SM, so 8 blocks keep 8 ÷ 132 ≈ 6 % of the SMs busy. Launch far more blocks than SMs.",
    },
    // lessons-local-ai.js: Python per-chore ms 1.0 / 1.5 / 0.6 / 1.2 / 1.0 (700-704, illustrative 743), heavy 1,000 req/s (706, 920),
    // CORES = 8 illustrative (707), idle = 1 − 1 ÷ 5.3 ≈ 81 % (721-727, 752), GIL copy: 1000 ÷ 5.3 ≈ 189 req/s per core (748-750).
    {
      id: "gil", lesson: "rust-serving", step: 3, level: "Intermediate", minutes: 2, illus: true,
      title: "Who holds the GIL?",
      prompt: "A pure-Python server spends about 5.3 ms of CPU per request on HTTP, tokenizing, routing, grammar and streaming. At 1,000 requests/s the GPU waits about 81 % of the time, though the box has 8 cores. Click what caps it.",
      parts: [
        ["load", "Requests", "1,000 per second", [0, 0], "The load is given; the question is what caps how much of it gets served."],
        ["gil", "Python thread", "holds the GIL", [1, 0], true],
        ["gpu", "GPU", "kernels", [2, 0], "The GPU is the part that waits."],
        ["cores", "8 CPU cores", "mostly idle", [1, 1], "The cores are there, but the GIL lets only one thread run Python at a time."],
      ],
      links: [["load", "gil"], ["gil", "gpu"], ["cores", "gil"]],
      why: "Only one thread runs Python bytecode at a time, so 5.3 ms per request caps one interpreter near 189 requests/s.",
    },
  ];

  /* ------------------------------------------------------------ C · Do the math (accepted within a factor of 2) */
  const MATH = [
    // lessons-kvcache.js: LAYERS 32, KV_HEADS 8, HEAD_DIM 128 (42), TOK_BF16 = 2 × 32 × 8 × 128 × 2 = 131,072 (43).
    {
      id: "kv-bytes", lesson: "kv-cache", step: 2, level: "Intermediate", minutes: 4,
      title: "KV bytes per token",
      prompt: "Llama 3.1 8B has 32 layers, 8 KV heads and head_dim 128, and stores its KV cache in BF16 (2 bytes). Each token keeps a key and a value per layer and head. How many bytes does one token take?",
      answer: 131072, unit: "bytes",
      formula: "2 (K and V) × 32 layers × 8 KV heads × 128 × 2 B = 131,072 B (128 KiB) per token.",
    },
    // lessons-gpu.js: TRANSFER = 4 GB (129), "Fixed example ... teaching numbers" (173),
    // "Moving 4 GB at 100 GB/s takes at least 40 ms. At 200 GB/s it takes 20 ms." (175).
    {
      id: "copy-time", lesson: "memory-precision", step: 2, level: "Beginner", minutes: 3, illus: true,
      title: "Copy time",
      prompt: "A job moves 4 GB over a 100 GB/s memory path. Ignoring overheads, what is the shortest possible transfer time, in milliseconds?",
      answer: 40, unit: "ms",
      formula: "time = size ÷ bandwidth = 4 GB ÷ 100 GB/s = 0.04 s = 40 ms. At 200 GB/s it would be 20 ms.",
    },
    // lessons-local-ai.js: SPARK.bw 273 (73), 8B dense FP4 reads 4 GB, measured 38.7 tok/s (77, 85), ceiling 273 ÷ read (139), 7.8 / 68 options (370).
    {
      id: "decode-ceiling", lesson: "dgx-spark", step: 5, level: "Intermediate", minutes: 4, illus: true,
      title: "Decode ceiling",
      prompt: "An 8B dense model in FP4 reads about 4 GB of weights per generated token. DGX Spark's memory moves 273 GB/s. At batch 1, what is the decode ceiling in tokens per second?",
      answer: 273 / 4, unit: "tok/s",
      formula: "ceiling = 273 GB/s ÷ 4 GB per token ≈ 68 tok/s. NVIDIA measured 38.7 tok/s for Llama 3.1 8B NVFP4 (vendor-reported).",
    },
    // lessons-quant.js: PARAMS 70 (39), B200 180 GB (43), INT4 4 + 16 ÷ 128 = 4.125 bits (50), weights = 70 × bits ÷ 8, room = cap − weights (58-59, 457).
    {
      id: "fit-70b", lesson: "quantization", step: 1, level: "Beginner", minutes: 3,
      title: "Will 70B fit?",
      prompt: "Llama 3.1 70B in INT4 weight-only format stores 4 bits per weight plus one 16-bit scale per 128 weights: 4.125 bits each. How many GB do the weights take?",
      answer: 70 * 4.125 / 8, unit: "GB",
      formula: "70B × 4.125 bits ÷ 8 ≈ 36.1 GB, which leaves 143.9 GB of a B200's 180 GB. In FP16 the same model is 140 GB.",
    },
    // lessons-pipeline.js: p = 4 (27), m toggle 4 / 8 (345), (p−1)/(m+p−1) (315), "3/11, about 27%" (448, 450), v = 2: 9 → 4.5 slots (318, 382).
    {
      id: "bubble-share", lesson: "pipeline-bubbles", step: 2, level: "Advanced", minutes: 3,
      title: "Bubble fraction",
      prompt: "GPipe runs p = 4 pipeline stages with m = 8 micro-batches. Each GPU's idle share is (p − 1) ÷ (m + p − 1). What percentage of the time is each GPU idle?",
      answer: 300 / 11, unit: "%",
      formula: "(4 − 1) ÷ (8 + 4 − 1) = 3/11 ≈ 27 %. Interleaving with v = 2 shrinks the 9-slot bubble to 4.5 slots.",
    },
    // lessons-serving.js: K = 4 (641, illustrative), α 0.7 (642, illustrative), perPass = (1 − α^(K+1)) ÷ (1 − α) and TPOT 20 ÷ perPass (678-680),
    // shown with one decimal (681, 717): 2.8 tokens, 20 → 7.2 ms; quiz "About 2.8" (859-862).
    {
      id: "spec-tokens", lesson: "speculative-decoding", step: 5, level: "Intermediate", minutes: 3, illus: true,
      title: "Tokens per pass",
      prompt: "A drafter guesses 4 tokens per round and each guess is accepted with probability α = 0.7. On average a round yields (1 − α^5) ÷ (1 − α) tokens. How many tokens per target pass is that?",
      answer: (1 - 0.7 ** 5) / 0.3, unit: "tokens",
      formula: "(1 − 0.7^5) ÷ (1 − 0.7) = 0.832 ÷ 0.3 ≈ 2.8 tokens per pass, so time per token drops from 20 ms to about 7.2 ms.",
    },
  ];

  /* ------------------------------------------------------------ D · Quick check: one per chapter, from the lesson's quiz */
  // [lesson id, quiz index, card title]. Picks skip questions that repeat an item above.
  const CHECKS = [
    ["machine", 1, "Why run from RAM, not the SSD?"],
    ["gpu-cores", 0, "A branch inside one warp"],
    ["stack", 0, "torch.matmul returned. Now what?"],
    ["memory-precision", 0, "More bandwidth, same 8 GB"],
    ["ai-software-stack", 1, "Why fused operator engines?"],
    ["os-basics", 0, "The SSD is busy. What does the CPU do?"],
    ["serving-engines", 0, "How many tokens can be reused?"],
    ["bottlenecks", 1, "All-reduce grows with nodes"],
    ["datacenter", 0, "Memory in one NVLink domain"],
    ["vendor-map", 0, "What is true about DGX servers?"],
    ["dgx-spark", 1, "Split a model over 200 GbE"],
  ];

  const S = () => window.SystemsAnatomyScenes;
  const lessonDef = (id) => S()?.lessons?.[id];
  const meta = (id) => window.SystemsAnatomyMeta?.[id] ?? {};

  let items;
  function catalog() {
    if (items) return items;
    items = [
      ...FIX.map((x) => ({ ...x, type: "fix" })),
      ...SPOT.map((x) => ({ ...x, type: "spot" })),
      ...MATH.map((x) => ({ ...x, type: "math" })),
    ];
    for (const [lesson, index, title] of CHECKS) {
      const quiz = lessonDef(lesson)?.quiz?.[index];
      if (!quiz) continue;
      const steps = lessonDef(lesson).steps?.length ?? 1;
      items.push({
        id: "check-" + lesson, type: "check", lesson, step: steps, level: meta(lesson).level ?? "Beginner", minutes: 1,
        title, prompt: quiz.q,
        options: quiz.options.map((text, i) => [text, i === quiz.answer || ""]), why: quiz.why,
      });
    }
    return items;
  }

  /* ------------------------------------------------------------ progress */
  function solvedSet() {
    try {
      const list = JSON.parse(localStorage.getItem(STORE));
      return new Set(Array.isArray(list) ? list : []);
    } catch { return new Set(); }
  }
  function markSolved(id) {
    const set = solvedSet();
    if (set.has(id)) return;
    set.add(id);
    try { localStorage.setItem(STORE, JSON.stringify([...set])); } catch {}
  }
  const counterText = () => {
    const all = catalog(), done = solvedSet();
    return all.filter((x) => done.has(x.id)).length + " of " + all.length + " done";
  };

  /* ------------------------------------------------------------ DOM helpers */
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs = {}, parent) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.append(node);
    return node;
  };
  const lessonHref = (item) => "#/" + item.lesson + "/" + item.step;
  const lessonTitle = (item) => lessonDef(item.lesson)?.title ?? item.lesson;
  // A fixed per-item order, so the right answer is not always first (same idea as the lesson quizzes).
  function shuffled(item) {
    const list = item.options.map((option, index) => [option, index]);
    const shift = [...item.id].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7) % list.length;
    list.push(...list.splice(0, shift));
    return list;
  }

  let section;
  let filter = "all";
  function root() {
    if (section) return section;
    // index.html ships an empty <section id="practice"> so the lesson loops can find it; reuse it.
    section = document.getElementById("practice");
    if (section) { section.classList.add("practice"); section.hidden = true; return section; }
    section = el("section", "practice");
    section.id = "practice";
    section.hidden = true;
    const main = document.getElementById("main");
    main.insertBefore(section, document.getElementById("lesson-navigation"));
    return section;
  }

  /* ------------------------------------------------------------ catalog page */
  function renderCatalog() {
    const host = root();
    const all = catalog(), done = solvedSet();
    const head = el("div", "pr-head");
    const titleRow = el("div", "pr-title-row");
    titleRow.append(el("h1", null, "Practice"), el("p", "pr-counter", counterText()));
    head.append(titleRow, el("p", "pr-lede", "Short exercises on the lessons: fix a bottleneck, spot the weak part, do the math, or check a fact. Each one links back to the step that teaches it."));

    const chips = el("div", "pr-chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Filter by type");
    for (const [key, label] of [["all", "All"], ...TYPES]) {
      const count = key === "all" ? all.length : all.filter((x) => x.type === key).length;
      const chip = el("button", "pr-chip");
      chip.type = "button";
      chip.dataset.type = key;
      chip.setAttribute("aria-pressed", String(filter === key));
      chip.append(label + " ", el("small", null, String(count)));
      chip.addEventListener("click", () => { filter = key; renderCatalog(); host.querySelector(`.pr-chip[data-type="${key}"]`)?.focus(); });
      chips.append(chip);
    }

    const grid = el("ul", "pr-grid");
    for (const item of all.filter((x) => filter === "all" || x.type === filter)) {
      const li = el("li", "pr-card");
      li.dataset.type = item.type;
      li.dataset.id = item.id;
      if (done.has(item.id)) li.dataset.solved = "true";
      const top = el("div", "pr-card-top");
      top.append(el("span", "pr-type", TYPE_NAME[item.type]));
      if (done.has(item.id)) top.append(el("span", "pr-solved", "Solved ✓"));
      const link = el("a", "pr-card-link", item.title);
      link.href = "#/practice/" + item.id;
      const title = el("h3");
      title.append(link);
      const lesson = el("a", "pr-card-lesson", lessonTitle(item));
      lesson.href = lessonHref(item);
      const facts = el("p", "pr-facts", item.level + " · " + item.minutes + " min");
      li.append(top, title, lesson, facts);
      grid.append(li);
    }
    host.replaceChildren(head, chips, grid);
    document.title = "Practice | High Performance Computing";
  }

  /* ------------------------------------------------------------ item page */
  function renderItem(item) {
    const host = root();
    const all = catalog();
    const done = solvedSet();
    const crumb = el("div", "pr-crumb");
    const back = el("a", null, "← All practice");
    back.href = "#/practice";
    crumb.append(back, el("span", "pr-counter", counterText()));

    const head = el("div", "pr-item-head");
    const eyebrow = el("p", "pr-type", TYPE_NAME[item.type]);
    const h1 = el("h1", null, item.title);
    const facts = el("p", "pr-facts");
    const lessonLink = el("a", null, lessonTitle(item));
    lessonLink.href = lessonHref(item);
    facts.append(lessonLink, " · " + item.level + " · " + item.minutes + " min");
    if (done.has(item.id)) facts.append(" ", el("span", "pr-solved", "Solved ✓"));
    head.append(eyebrow, h1, facts);

    const prompt = el("p", "pr-prompt", item.prompt);
    if (item.illus) prompt.append(" ", el("span", "pr-illus", "(illustrative)"));

    const feedback = el("div", "pr-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.dataset.empty = ""; // stays in the page (empty) so screen readers hear the first result

    const work = el("div", "pr-work");
    const solved = () => {
      markSolved(item.id);
      host.querySelector(".pr-crumb .pr-counter").textContent = counterText();
      if (!facts.querySelector(".pr-solved")) facts.append(" ", el("span", "pr-solved", "Solved ✓"));
    };
    const show = (right, lines) => {
      delete feedback.dataset.empty;
      feedback.dataset.result = right;
      feedback.replaceChildren(...lines);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) feedback.animate?.([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "ease-out" });
    };

    if (item.type === "fix" || item.type === "check") renderChoices(item, work, show, solved);
    if (item.type === "spot") renderSpot(item, work, show, solved);
    if (item.type === "math") renderMath(item, work, show, solved);

    const actions = el("div", "pr-actions");
    const review = el("a", "pr-review", "Review the lesson");
    review.href = lessonHref(item);
    const next = el("a", "pr-next", "Next item →");
    const following = all[(all.indexOf(item) + 1) % all.length];
    next.href = "#/practice/" + following.id;
    next.setAttribute("aria-label", "Next item: " + following.title);
    actions.append(review, next);

    h1.tabIndex = -1;
    host.replaceChildren(crumb, head, prompt, work, feedback, actions);
    document.title = item.title + " · Practice | High Performance Computing";
  }

  function verdict(text) { return el("strong", "pr-verdict", text); }

  function renderChoices(item, work, show, solved) {
    const list = el("div", "pr-options");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "Answers");
    for (const [[text, right]] of shuffled(item)) {
      const button = el("button", "pr-option", text);
      button.type = "button";
      button.addEventListener("click", () => {
        list.querySelectorAll(".pr-option").forEach((b) => b.removeAttribute("data-result"));
        button.dataset.result = right === true ? "right" : "wrong";
        if (right === true) {
          const lines = [verdict("Correct."), el("p", "pr-why", item.why)];
          if (item.after) {
            const table = el("dl", "pr-after");
            for (const [label, value] of item.after) {
              const row = el("div");
              row.append(el("dt", null, label), el("dd", null, value));
              table.append(row);
            }
            lines.push(el("p", "pr-after-title", "Before → after" + (item.illus ? " (illustrative)" : "")), table);
          }
          show("right", lines);
          solved();
        } else {
          show("wrong", [verdict("Not quite."), el("p", "pr-why", (typeof right === "string" && right) || item.why)]);
        }
      });
      list.append(button);
    }
    work.append(list);
  }

  function renderSpot(item, work, show, solved) {
    const figure = el("figure", "pr-diagram");
    const draw = () => {
      const phone = window.innerWidth <= 640;
      const BW = phone ? 128 : 150, BH = phone ? 54 : 56, GX = phone ? 10 : 40, GY = phone ? 22 : 30;
      const cols = Math.max(...item.parts.map((p) => p[3][0])) + 1, rows = Math.max(...item.parts.map((p) => p[3][1])) + 1;
      const C = phone ? rows : cols, R = phone ? cols : rows;
      const W = C * BW + (C - 1) * GX, H = R * BH + (R - 1) * GY;
      const svg = svgEl("svg", { viewBox: `-6 -6 ${W + 12} ${H + 14}`, class: "pr-svg", role: "group", "aria-label": "Diagram: click a part" });
      svg.style.maxWidth = (W + 12) * 1.05 + "px";
      const pos = {};
      for (const [id, , , [c, r]] of item.parts) {
        const [x, y] = phone ? [r, c] : [c, r];
        pos[id] = { x: x * (BW + GX), y: y * (BH + GY) };
      }
      for (const [a, b] of item.links) {
        svgEl("line", { x1: pos[a].x + BW / 2, y1: pos[a].y + BH / 2, x2: pos[b].x + BW / 2, y2: pos[b].y + BH / 2, class: "pr-wire" }, svg);
      }
      for (const [id, label, sub, , answer] of item.parts) {
        const g = svgEl("g", { class: "pr-part", tabindex: "0", role: "button", "aria-label": label + ", " + sub, "data-part": id }, svg);
        svgEl("rect", { x: pos[id].x, y: pos[id].y + 3, width: BW, height: BH, rx: 9, class: "pr-part-shadow" }, g);
        svgEl("rect", { x: pos[id].x, y: pos[id].y, width: BW, height: BH, rx: 9, class: "pr-part-box" }, g);
        const t1 = svgEl("text", { x: pos[id].x + BW / 2, y: pos[id].y + BH / 2 - 4, class: "pr-part-label" }, g);
        t1.textContent = label;
        const t2 = svgEl("text", { x: pos[id].x + BW / 2, y: pos[id].y + BH / 2 + 14, class: "pr-part-sub" }, g);
        t2.textContent = sub;
        const pick = () => {
          svg.querySelectorAll(".pr-part").forEach((n) => n.removeAttribute("data-result"));
          g.setAttribute("data-result", answer === true ? "right" : "wrong");
          figure.dataset.picked = id;
          if (answer === true) { show("right", [verdict("Correct: " + label + "."), el("p", "pr-why", item.why)]); solved(); }
          else show("wrong", [verdict("Not " + label + "."), el("p", "pr-why", answer)]);
        };
        g.addEventListener("click", pick);
        g.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); } });
      }
      const picked = figure.dataset.picked;
      if (picked) {
        const ok = item.parts.find((p) => p[0] === picked)?.[4] === true;
        svg.querySelector(`[data-part="${picked}"]`)?.setAttribute("data-result", ok ? "right" : "wrong");
      }
      figure.replaceChildren(svg);
    };
    draw();
    // Redraw when crossing the phone breakpoint, so the diagram stacks on narrow screens.
    const query = matchMedia("(max-width: 640px)");
    const redraw = () => { if (figure.isConnected) draw(); else query.removeEventListener("change", redraw); };
    query.addEventListener("change", redraw);
    work.append(figure);
  }

  function renderMath(item, work, show, solved) {
    const form = el("form", "pr-math");
    const label = el("label", null, "Your answer");
    const id = "pr-input-" + item.id;
    label.htmlFor = id;
    const row = el("div", "pr-math-row");
    const input = el("input");
    input.id = id;
    input.type = "text";
    input.inputMode = "decimal";
    input.autocomplete = "off";
    input.placeholder = "number";
    const unit = el("span", "pr-unit", item.unit);
    const submit = el("button", "pr-check", "Check");
    submit.type = "submit";
    row.append(input, unit, submit);
    form.append(label, row, el("p", "pr-tolerance", "Within 15% counts; rounding is fine."));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const cleaned = input.value.replace(/[,\s%]/g, "");
      const value = Number(cleaned);
      if (!cleaned || !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(cleaned) || !Number.isFinite(value) || value <= 0) {
        show("wrong", [verdict("Enter a number."), el("p", "pr-why", "Type a plain number above 0 in " + item.unit + ", for example 12.5.")]);
        return;
      }
      const ratio = value / item.answer;
      const ok = ratio >= 0.85 && ratio <= 1.15;
      const near = ratio >= 0.5 && ratio <= 2;
      if (ok) {
        show("right", [verdict("Correct."), el("p", "pr-formula", item.formula)]);
        solved();
      } else if (near) {
        // Close but not right: a common slip (one factor missing) lands here, so give a hint, not the formula.
        show("wrong", [verdict(ratio > 1 ? "Close, but too high." : "Close, but too low."), el("p", "pr-why", "Check each factor once more, then try again.")]);
      } else {
        show("wrong", [verdict(ratio > 1 ? "Too high, by more than 2×." : "Too low, by more than 2×."), el("p", "pr-formula", item.formula)]);
      }
    });
    work.append(form);
  }

  /* ------------------------------------------------------------ public API (used by the route hook in index.html) */
  window.HPCPractice = {
    show(sub) {
      const host = root();
      const item = sub ? catalog().find((x) => x.id === sub) : null;
      if (sub && !item) history.replaceState(null, "", "#/practice");
      if (item) renderItem(item);
      else renderCatalog();
      host.hidden = false;
      document.documentElement.classList.add("is-practice");
      // Move focus to the new page title so keyboard and screen-reader users start at the top.
      const title = host.querySelector("h1");
      if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    },
    hide() {
      if (section) section.hidden = true;
      document.documentElement.classList.remove("is-practice");
    },
    items: () => catalog().map(({ id, type, title, lesson, step }) => ({ id, type, title, lesson, step })),
  };
})();
