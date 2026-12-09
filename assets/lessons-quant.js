/* LLM inference engineering: Quantization, fewer bits, same answers.
   How a real number becomes scale x small code, how finely scales are shared (per tensor, per
   channel, per block: OCP MX and NVFP4), what to quantize, why outliers break naive INT8 and how
   SmoothQuant, AWQ and GPTQ fix it, PTQ vs QAT, which GPUs run which format natively, and how to
   guard accuracy with evals. Drawings are self-drawn schematics (not to scale). Spec numbers come
   from the linked official pages; worksheet values are computed from the formats' own rules on a
   small illustrative block of weights; bar heights and ceilings are labelled illustrative. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    mx: ["OCP · Microscaling Formats (MX) v1.0 specification (PDF)", "https://www.opencompute.org/documents/ocp-microscaling-formats-mx-v1-0-spec-final-pdf"],
    nvfp4: ["NVIDIA · Introducing NVFP4 for efficient and accurate low-precision inference", "https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/"],
    te: ["NVIDIA · Transformer Engine: FP8 current scaling (E4M3 / E5M2)", "https://docs.nvidia.com/deeplearning/transformer-engine/features/low_precision_training/fp8_current_scaling/fp8_current_scaling.html"],
    trt: ["NVIDIA · TensorRT quantized types (INT8 formula, INT4 block sizes)", "https://docs.nvidia.com/deeplearning/tensorrt/latest/inference-library/quantized-types-schemes.html"],
    smooth: ["Xiao et al. · SmoothQuant (arXiv 2211.10438)", "https://arxiv.org/abs/2211.10438"],
    awq: ["Lin et al. · AWQ: Activation-aware Weight Quantization (arXiv 2306.00978)", "https://arxiv.org/abs/2306.00978"],
    gptq: ["Frantar et al. · GPTQ (arXiv 2210.17323)", "https://arxiv.org/abs/2210.17323"],
    moBasic: ["NVIDIA Model Optimizer · Quantization basic concepts", "https://nvidia.github.io/Model-Optimizer/guides/_basic_quantization.html"],
    moQat: ["NVIDIA Model Optimizer · Quantization-aware training and distillation", "https://nvidia.github.io/Model-Optimizer/guides/quantization_aware_training_and_distillation.html"],
    trtllmBlog: ["TensorRT-LLM · Quantization benchmarks and best practices (MMLU table)", "https://nvidia.github.io/TensorRT-LLM/blogs/quantization-in-TRT-LLM.html"],
    trtllm: ["TensorRT-LLM · Quantization feature guide", "https://nvidia.github.io/TensorRT-LLM/features/quantization.html"],
    quark: ["AMD Quark documentation", "https://quark.docs.amd.com/latest/"],
    vllm: ["vLLM · Quantization (supported formats and hardware)", "https://docs.vllm.ai/en/latest/features/quantization/index.html"],
    vllmKv: ["vLLM · Quantized KV cache (FP8)", "https://docs.vllm.ai/en/latest/features/quantization/quantized_kvcache.html"],
    llmc: ["vLLM · LLM Compressor documentation", "https://docs.vllm.ai/projects/llm-compressor/en/latest/"],
    lmeval: ["EleutherAI · lm-evaluation-harness", "https://github.com/EleutherAI/lm-evaluation-harness"],
    llama: ["Meta · Llama 3.1 model card (8B, 70B, 405B)", "https://github.com/meta-llama/llama-models/blob/main/models/llama3_1/MODEL_CARD.md"],
    h100: ["NVIDIA · H100 Tensor Core GPU (FP16 / FP8 Tensor Core peaks)", "https://www.nvidia.com/en-us/data-center/h100/"],
    dgxb200: ["NVIDIA · DGX B200 (1,440 GB, 64 TB/s, FP8 / FP4 Tensor Core)", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    blackwell: ["NVIDIA · Blackwell architecture (micro-tensor scaling, FP4)", "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/"],
    mi300x: ["AMD · Instinct MI300X (FP8 2.61 PFLOPs vs FP16 1.3 PFLOPs)", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
    mi355x: ["AMD · Instinct MI355X (MXFP4 / MXFP6 10.1 PFLOPs, 288 GB, 8 TB/s)", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
  };

  /* ------------------------------------------------------------ facts and arithmetic */
  const PARAMS = 70; // billions: Llama 3.1 70B ("8B, 70B and 405B sizes", Meta model card)
  // One GPU of each vendor's newest generation in this lesson. B200: DGX B200 lists 1,440 GB and
  // 64 TB/s for 8 GPUs, so 180 GB and 8 TB/s each. MI355X: 288 GB HBM3E and 8 TB/s (product page).
  const GPU = {
    nvidia: { name: "B200", cap: 180, bw: 8, core: "Tensor Cores", old: "H100", oldArch: "Hopper", arch: "Blackwell" },
    amd: { name: "MI355X", cap: 288, bw: 8, core: "Matrix Cores", old: "MI300X", oldArch: "CDNA 3", arch: "CDNA 4" },
  };
  const amdOf = (c) => c.vendor === "amd";
  const FMT = {
    fp16: () => ({ short: "FP16", name: "FP16 baseline", bits: 16, bitsText: "16", w: 16, a: 16, kv: 16, math: "FP16 math", risk: "None · the reference", riskTone: "pass", calib: "None needed", calibTone: "pass" }),
    fp8: () => ({ short: "FP8", name: "FP8 E4M3 · W8A8", bits: 8, bitsText: "8", w: 8, a: 8, kv: 16, math: "FP8 math", risk: "Very low (TRT-LLM table)", riskTone: "pass", calib: "Minutes", calibTone: "pass" }),
    int4: () => ({ short: "INT4", name: "INT4 weight-only · W4A16", bits: 4.125, bitsText: "4 + 16 ÷ 128 = 4.125", w: 4, a: 16, kv: 16, math: "FP16 math after dequant", risk: "Low (AWQ / GPTQ), high if plain", riskTone: "work", calib: "Tens of minutes", calibTone: "work" }),
    fp4: (c) => (amdOf(c)
      ? { short: "MXFP4", name: "MXFP4 · W4A4", bits: 4.25, bitsText: "4 + 8 ÷ 32 = 4.25", w: 4, a: 4, kv: 16, math: "MXFP4 math", risk: "Measure: no figure used", riskTone: "work", calib: "Measure", calibTone: "work" }
      : { short: "NVFP4", name: "NVFP4 · W4A4", bits: 4.5, bitsText: "4 + 8 ÷ 16 = 4.5", w: 4, a: 4, kv: 16, math: "NVFP4 math", risk: "≤ 1% vs FP8 on R1 (NVIDIA)", riskTone: "work", calib: "Measure", calibTone: "work" }),
  };
  const num = (n, d = 1) => (Number.isInteger(n) ? String(n) : n.toFixed(d));
  function info(c) {
    const f = FMT[c.fmt](c), g = GPU[c.vendor];
    const gb = PARAMS * f.bits / 8;
    return { ...f, g, gb, gbText: num(Math.round(gb * 10) / 10) + " GB", room: g.cap - gb, roomText: num(Math.round((g.cap - gb) * 10) / 10) + " GB", ceil: Math.round(g.bw * 1000 / gb) };
  }

  // Number formats, implemented from their definitions so the worksheet shows real arithmetic.
  const ties = (v) => { const r = Math.round(v); return Math.abs(v - Math.trunc(v)) === 0.5 && r % 2 ? r - 1 : r; };
  const half = (x) => { // IEEE binary16, round to nearest even
    const a = Math.abs(x); const e = Math.max(Math.floor(Math.log2(a)), -14); const ulp = 2 ** (e - 10);
    return Math.sign(x) * ties(a / ulp) * ulp;
  };
  const e4m3 = (x) => { // FP8 E4M3: 3 mantissa bits, min normal 2^-6, subnormal step 2^-9, max 448
    const a = Math.min(Math.abs(x), 448); if (!a) return 0;
    const e = Math.floor(Math.log2(a)); const ulp = e < -6 ? 2 ** -9 : 2 ** (e - 3);
    return Math.sign(x) * Math.min(448, ties(a / ulp) * ulp);
  };
  const E2M1 = [0, 0.5, 1, 1.5, 2, 3, 4, 6]; // FP4 E2M1 magnitudes (OCP MX spec 5.3.3)
  const e2m1 = (x) => { const a = Math.min(Math.abs(x), 6); let best = 0; for (const v of E2M1) if (Math.abs(v - a) < Math.abs(best - a)) best = v; return Math.sign(x) * best; };
  const E4M3_ALL = (() => { const out = new Set(); for (let e = -6; e <= 8; e += 1) for (let m = 0; m < 8; m += 1) { const v = (1 + m / 8) * 2 ** e; if (v <= 448) out.add(v); } for (let m = 1; m < 8; m += 1) out.add(m * 2 ** -9); return [...out]; })();

  const BLOCK = [0.12, -0.53, 0.31, 0.96, -0.08, 0.44, -0.27, 0.65]; // illustrative block of weights
  const X = 0.31, AMAX = 0.96;
  const f4 = (n) => n.toFixed(4), f5 = (n) => n.toFixed(5);
  const pct = (err) => (err / X * 100 < 0.1 ? (err / X * 100).toFixed(2) : (err / X * 100).toFixed(1)) + "%";
  function quant(c) {
    if (c.fmt === "fp16") {
      const d = half(X);
      return { deq: d, err: Math.abs(d - X), levels: null, rows: [["FP16 step near 0.31", "2⁻¹² ≈ 0.000244"], ["0.31 is stored as", d.toFixed(7)], ["Error", (Math.abs(d - X)).toFixed(7) + " (" + pct(Math.abs(d - X)) + ")", true]] };
    }
    if (c.fmt === "fp8") {
      const s = AMAX / 448, r = X / s, q = e4m3(r), d = q * s;
      return { deq: d, err: Math.abs(d - X), levels: E4M3_ALL.flatMap((v) => [v * s, -v * s]),
        rows: [["Scale s = 0.96 ÷ 448", s.toFixed(6)], ["x ÷ s = 0.31 ÷ s", r.toFixed(2)], ["Round to nearest E4M3", String(q)], ["Dequantize " + q + " × s", f5(d)], ["Error", f5(Math.abs(d - X)) + " (" + pct(Math.abs(d - X)) + ")", true]] };
    }
    if (c.fmt === "int4") {
      const s = AMAX / 7, r = X / s, q = Math.max(-8, Math.min(7, Math.round(r))), d = q * s;
      const lv = []; for (let k = -8; k <= 7; k += 1) lv.push(k * s);
      return { deq: d, err: Math.abs(d - X), levels: lv,
        rows: [["Scale s = 0.96 ÷ 7", f5(s)], ["x ÷ s = 0.31 ÷ s", r.toFixed(2)], ["Round, clip to −8 … 7", String(q)], ["Dequantize " + q + " × s", f5(d)], ["Error", f4(Math.abs(d - X)) + " (" + pct(Math.abs(d - X)) + ")", "stop"]] };
    }
    if (amdOf(c)) { // MXFP4: X = 2^floor(log2 amax) / 4 (largest power of two in E2M1 is 4), E8M0
      const s = 2 ** Math.floor(Math.log2(AMAX)) / 4, r = X / s, q = e2m1(r), d = q * s, top = e2m1(AMAX / s) * s;
      return { deq: d, err: Math.abs(d - X), levels: E2M1.flatMap((v) => [v * s, -v * s]), top,
        rows: [["Scale 2^⌊log₂ 0.96⌋ ÷ 4", String(s) + " (E8M0)"], ["0.31 ÷ " + s, r.toFixed(2)], ["Round to E2M1 grid", String(q)], ["Dequantize " + q + " × " + s, String(d)], ["Error", f4(Math.abs(d - X)) + " (" + pct(Math.abs(d - X)) + ")", "stop"], ["Max 0.96 ÷ " + s + " = " + (AMAX / s).toFixed(2), "6 → " + top, "stop"]] };
    }
    const raw = AMAX / 6, s = e4m3(raw), r = X / s, q = e2m1(r), d = q * s, top = e2m1(AMAX / s) * s; // NVFP4
    return { deq: d, err: Math.abs(d - X), levels: E2M1.flatMap((v) => [v * s, -v * s]), top,
      rows: [["s = 0.96 ÷ 6 → E4M3", String(s)], ["0.31 ÷ s", r.toFixed(2)], ["Round to E2M1 grid", String(q)], ["Dequantize " + q + " × s", String(d)], ["Error", f4(Math.abs(d - X)) + " (" + pct(Math.abs(d - X)) + ")", true], ["Max 0.96 ÷ s = " + (AMAX / s).toFixed(2), "6 → " + top]] };
  }

  /* --------------------------------------------------------------------- drawings */
  // 1 · Why: the model's weights fill HBM, and every decoded token streams them to the math units.
  function drawWhy(p, c) {
    const f = info(c), g = f.g, k = 0.7;
    const capH = g.cap * k, wH = f.gb * k;
    p.block({ key: "hbm-base", x: 0, y: 0, z: 0, w: 160, d: 160, h: 8, tone: "ink", icon: "memory", sig: "hb" });
    p.block({ key: "weights", x: 16, y: 16, z: 8, w: 128, d: 128, h: wH, tone: "weights", sig: "w" + c.fmt + c.vendor, link: 2 });
    p.block({ key: "kvroom", x: 16, y: 16, z: 8 + wH, w: 128, d: 128, h: capH - wH, tone: "kv", dim: true, sig: "kv" + c.fmt + c.vendor });
    p.block({ key: "hbm", x: 0, y: 0, z: 0, w: 160, d: 160, h: capH + 8, tone: "glass", sig: "cap" + c.vendor });
    p.pill({ key: "w-l", at: [16, 144, 8 + wH / 2], dx: -70, dy: 0, anchor: "end", text: ["Weights", f.gbText], tone: "active", fs: 13, sig: "wl" + f.gbText });
    p.pill({ key: "kv-l", at: [16, 144, 8 + wH + (capH - wH) / 2], dx: -70, dy: -10, anchor: "end", text: ["Room for KV + batch", f.roomText], tone: "kv", fs: 13, sig: "kl" + f.roomText });
    p.gauge({ key: "hbm-g", at: [80, 80, capH + 8], dx: 0, dy: -44, value: f.gb / g.cap * 100, label: g.name + " HBM", text: Math.round(f.gb / g.cap * 100) + "%" });
    const cx = p.narrow ? 240 : 280, cy = p.narrow ? 280 : 0;
    p.sprite({ key: "math", kind: "chip", x: cx, y: cy, z: 0, w: 120, d: 120, h: 40, tone: "active", state: "busy", top: g.core, fs: 12, sig: "m" + c.vendor });
    const path = [[160, 80, 40], [cx + 10, cy + 60, 30]];
    p.wire({ key: "read", path, state: "flow", width: "wide", sig: "r" + c.fmt });
    p.flow({ path, tone: "weights", count: 4, period: Math.round(500 + f.gb * 14) });
    const ux = p.narrow ? 440 : 520, uy = p.narrow ? 480 : 40;
    p.sprite({ key: "user", kind: "person", x: ux, y: uy, tone: "kv", sig: "user" });
    const out = [[cx + 110, cy + 70, 20], [ux + 10, uy + 20, 14]];
    p.wire({ key: "tokens", path: out, state: "kv" });
    p.flow({ path: out, tone: "kv", count: 2, period: Math.round(500 + f.gb * 14) });
    p.gauge({ key: "ceil-g", at: [cx + 60, cy + 60, 40], dx: p.narrow ? 120 : 170, dy: -110, value: f.ceil, max: 250, label: "decode ceiling", text: "≈ " + f.ceil + " tok/s", tone: "kv" });
    p.card({ key: "why-card", corner: "tr", title: "Llama 3.1 70B on one " + g.name, rows: [
      ["Parameters (model card)", "70B"],
      ["Bits per weight", f.bitsText],
      ["Weights = 70B × bits ÷ 8", f.gbText, true],
      ["Free of " + g.cap + " GB HBM", f.roomText, "kv"],
      ["Ceiling = 8 TB/s ÷ weights", "≈ " + f.ceil + " tok/s", "work"],
    ] });
  }

  // 2 · Mechanics: one block of weights, a number line of representable values, one value snapped.
  const LINE = 1.1; // the number line spans -1.1 .. +1.1
  const lx = (v) => 240 + v / LINE * 228;
  function drawScale(p, c) {
    const q = quant(c), f = info(c);
    p.block({ key: "blk-base", x: 0, y: -120, z: 0, w: 480, d: 40, h: 6, tone: "base", sig: "bb" });
    BLOCK.forEach((v, i) => {
      const max = Math.abs(v) === AMAX, pick = v === X;
      p.block({ key: "bw" + i, x: i * 60 + 4, y: -116, z: 6, w: 52, d: 32, h: 10, tone: pick ? "active" : max ? "work" : "weights", top: p.compact ? null : String(v).replace("-", "−"), fs: 11, sig: "bw" + i + (max || pick) });
    });
    p.pill({ key: "blk-l", at: [0, -100, 10], dx: -40, dy: -20, anchor: "end", text: ["One block of 8 weights", "max |x| = 0.96 sets the scale"], tone: "dark", fs: 12 });
    p.block({ key: "line", x: 0, y: 0, z: 0, w: 480, d: 40, h: 10, tone: c.fmt === "fp16" ? "weights" : "base", sig: "ln" + c.fmt });
    if (q.levels) {
      for (const v of q.levels) if (Math.abs(v) <= LINE) p.block({ x: lx(v) - 1, y: 4, z: 10, w: 2.4, d: 32, h: 8, tone: "ink" });
    }
    p.block({ key: "zero", x: lx(0) - 2, y: 0, z: 10, w: 4, d: 40, h: 3, tone: "ghost", sig: "z" });
    p.block({ key: "pin-x", x: lx(X) - 4, y: 12, z: 10, w: 8, d: 16, h: 46, tone: "active", sig: "px" });
    const same = Math.abs(q.deq - X) < 0.004;
    p.block({ key: "pin-q", x: lx(q.deq) - 4, y: 12, z: 10, w: 8, d: 16, h: same ? 46 : 30, tone: q.err / X > 0.05 ? "stop" : "pass", sig: "pq" + c.fmt + c.vendor });
    const drop = [[150, -100, 30], [lx(X), 20, 56], [lx(q.deq), 20, same ? 46 : 30]];
    p.wire({ key: "snap", path: drop, state: "flow", sig: "sn" + c.fmt + c.vendor });
    p.flow({ path: drop, tone: "active", count: 2, period: 1800 });
    p.pill({ key: "x-l", at: [lx(X), 20, 56], dx: p.narrow ? -70 : -170, dy: p.narrow ? 10 : 40, text: "x = 0.31", tone: "active", fs: 13 });
    if (!same) p.pill({ key: "q-l", at: [lx(q.deq), 20, 40], dx: 40, dy: 70, text: "→ " + String(Math.round(q.deq * 1e5) / 1e5), tone: q.err / X > 0.05 ? "stop" : "pass", fs: 13, sig: "ql" + q.deq });
    if (q.top !== undefined) p.pill({ key: "top-l", at: [lx(q.top), 20, 18], dx: 60, dy: 80, text: ["top level " + q.top, "0.96 is clamped here"], tone: q.top < 0.9 ? "stop" : "light", fs: 12, sig: "tl" + q.top });
    p.caption({ key: "line-cap", at: [S.P(0, 40, 0)[0] + 10, S.P(0, 40, 0)[1] + 84], anchor: "end", text: c.fmt === "fp16" ? "65,536 FP16 codes: looks continuous" : c.fmt === "fp8" ? "FP8 levels crowd near 0" : c.fmt === "int4" ? "16 evenly spaced INT4 levels" : "15 uneven E2M1 levels × scale", fs: 13, sig: "lc" + c.fmt });
    p.card({ key: "q-card", corner: "tr", title: "Quantize 0.31 · " + f.short, rows: q.rows });
    p.gauge({ key: "err-g", at: [lx(q.deq), 40, 10], dx: p.narrow ? -60 : -150, dy: 90, value: Math.min(100, q.err / X * 100 * 5), label: "error", text: pct(q.err) });
  }

  // 3 · Granularity: a weight matrix, 4 rows × 8 tiles, 1 tile = 16 weights; colour = shared scale.
  const GRAN = {
    fp16: { group: 0, label: "No scales: 16-bit values", per: "—", scales: 0 },
    fp8: { group: 32, label: "Per tensor: 1 scale", per: "1 per tensor", scales: 1 },
    int4: { group: 8, label: "Per group: 1 scale / 128", per: "1 per 128 weights", scales: 4 },
    nvfp4: { group: 1, label: "Per block: 1 scale / 16", per: "1 per 16 weights", scales: 32 },
    mxfp4: { group: 2, label: "Per block: 1 scale / 32", per: "1 per 32 weights", scales: 16 },
  };
  const granKey = (c) => (c.fmt === "fp4" ? (amdOf(c) ? "mxfp4" : "nvfp4") : c.fmt);
  function drawGran(p, c) {
    const gk = granKey(c), gr = GRAN[gk], f = info(c);
    p.block({ key: "mat", x: 0, y: 0, z: 0, w: 320, d: 160, h: 10, tone: "base", sig: "mat" });
    for (let r = 0; r < 4; r += 1) for (let t = 0; t < 8; t += 1) {
      const idx = r * 8 + t;
      const grp = gr.group ? Math.floor(idx / gr.group) : -1;
      const tone = !gr.group ? "base" : grp % 2 ? "work" : "weights";
      p.block({ key: `t${r}-${t}`, x: t * 40 + 4, y: r * 40 + 4, z: 10, w: 32, d: 32, h: 8, tone, sig: "t" + gk + grp });
      if (gr.group && idx % gr.group === 0) p.block({ key: `s${r}-${t}`, x: t * 40 + 13, y: r * 40 + 13, z: 18, w: 14, d: 14, h: 12, tone: "kv", sig: "s" + gk });
    }
    const row = [[-20, 176, 10], [340, 176, 10]];
    p.wire({ key: "dq", path: row, state: "kv", sig: "dq" + gk });
    p.flow({ path: row, tone: gk === "fp16" ? "weights" : "kv", count: 4, period: 900 + gr.scales * 40 });
    p.pill({ key: "tile-l", at: [4, 20, 18], dx: -60, dy: -40, anchor: "end", text: ["1 tile = 16 weights", "1 row = 128 weights"], tone: "dark", fs: 12 });
    p.pill({ key: "gran-l", at: [300, 150, 18], dx: 50, dy: 60, anchor: "start", text: [gr.label, gk === "fp16" ? "nothing to rescale" : "blue cube = 1 scale"], tone: gk === "fp16" ? "light" : "kv", fs: 12, sig: "gl" + gk });
    const rows = {
      fp16: [["Element", "FP16"], ["Scale", "none"], ["Bits per weight", "16", true]],
      fp8: [["Element", "FP8 E4M3 (max ±448)"], ["Scale", "1 FP32 per tensor"], ["Bits per weight", "≈ 8", true], ["Finer options", "per row, per block (TRT-LLM)"]],
      int4: [["Element", "INT4 (−8 … 7)"], ["Scale", "1 FP16 per 128 weights"], ["Bits per weight", "4 + 16 ÷ 128 = 4.125", true], ["TensorRT INT4 blocks", "64 or 128"]],
      nvfp4: [["Element", "FP4 E2M1 (±6)"], ["Scale", "E4M3 (8 bits) per 16"], ["Bits per weight", "4 + 8 ÷ 16 = 4.5", true], ["Plus", "1 FP32 scale per tensor"]],
      mxfp4: [["Element", "FP4 E2M1 (±6)"], ["Scale", "E8M0 (8 bits) per 32"], ["Bits per weight", "4 + 8 ÷ 32 = 4.25", true], ["Scale values", "powers of two only"]],
    }[gk];
    p.card({ key: "gran-card", corner: "tr", title: f.short + " · " + gr.per, rows: [...rows, ["70B model", f.gbText, "kv"]] });
    p.gauge({ key: "gran-g", at: [160, 160, 10], dx: -110, dy: 70, value: gr.scales, max: 32, label: "scales per 512 weights:", text: String(gr.scales), tone: "kv" });
  }

  // 4 · What to quantize: weights, activations and the KV cache each get their own width.
  function drawWhat(p, c) {
    const f = info(c), wTone = f.w < 16 ? "weights" : "ghost";
    const n = p.narrow;
    const W = { x: 0, y: 0 }, K = n ? { x: 0, y: 320 } : { x: 0, y: 200 }, G = n ? { x: 200, y: 160 } : { x: 280, y: 80 }, A = n ? { x: 240, y: -80 } : { x: 320, y: -120 };
    p.block({ key: "w-base", x: W.x, y: W.y, z: 0, w: 160, d: 120, h: 8, tone: "ink", icon: "memory", sig: "wb" });
    p.block({ key: "w-stack", x: W.x + 14, y: W.y + 14, z: 8, w: 132, d: 92, h: f.w * 3.4, tone: wTone, top: "W" + f.w + " · weights", fs: 12, sig: "ws" + f.w, link: 3 });
    p.block({ key: "k-base", x: K.x, y: K.y, z: 0, w: 160, d: 120, h: 8, tone: "ink", icon: "memory", sig: "kb" });
    p.block({ key: "k-stack", x: K.x + 14, y: K.y + 14, z: 8, w: 132, d: 92, h: f.kv * 3.4, tone: "kv", top: "KV" + f.kv + " · KV cache", fs: 12, sig: "ks" + f.kv });
    p.block({ key: "gemm", x: G.x, y: G.y, z: 0, w: 120, d: 120, h: 44, tone: "active", top: "GEMM", fs: 13, icon: "matrix", sig: "g" + c.fmt });
    p.block({ key: "act", x: A.x, y: A.y, z: 0, w: 80, d: 80, h: f.a * 1.6, tone: f.a < 16 ? "work" : "ghost", top: "A" + f.a, fs: 12, sig: "a" + f.a });
    const pw = [[W.x + 146, W.y + 60, 30], [G.x, G.y + 50, 30]];
    const pk = [[K.x + 146, K.y + 60, 30], [G.x + 50, G.y + 120, 30]];
    const pa = [[A.x + 40, A.y + 80, 14], [G.x + 70, G.y, 30]];
    p.wire({ key: "ww", path: pw, state: "flow", width: f.w < 16 ? null : "wide", sig: "ww" + f.w });
    p.wire({ key: "wk", path: pk, state: "kv", sig: "wk" });
    p.wire({ key: "wa", path: pa, state: "flow", width: f.a < 16 ? null : "wide", sig: "wa" + f.a });
    p.flow({ path: pw, tone: "weights", count: 3, period: 600 + f.w * 90 });
    p.flow({ path: pk, tone: "kv", count: 2, period: 2000 });
    p.flow({ path: pa, tone: "work", count: 2, period: 600 + f.a * 90 });
    p.pill({ key: "math-l", at: [G.x + 120, G.y + 60, 44], dx: 60, dy: -10, anchor: "start", text: [f.math, c.fmt === "int4" ? "weights widened first" : c.fmt === "fp16" ? "reference" : "both inputs low-bit"], tone: c.fmt === "fp16" ? "light" : "active", fs: 12, sig: "ml" + c.fmt + c.vendor });
    p.pill({ key: "kv-l", at: [K.x + 20, K.y + 120, 8], dx: n ? 0 : 150, dy: n ? 60 : 110, text: ["KV cache: its own choice", "FP8 KV halves it"], tone: "kv", fs: 12 });
    const best = c.fmt === "int4" ? ["Best at", "small batch (≤ 4): bandwidth", true] : c.fmt === "fp16" ? ["Best at", "reference quality", true] : ["Best at", "large batch (≥ 16): + compute", true];
    p.card({ key: "what-card", corner: "tr", title: "What is quantized · " + f.short, rows: [["Weights", f.w + "-bit"], ["Activations", f.a + "-bit"], ["KV cache", "16-bit unless set"], best] });
  }

  // 5 · Outliers: per-channel activation and weight magnitudes (illustrative heights, not to scale).
  const X0 = [22, 28, 150, 18, 26, 140, 24, 20];
  const W0 = [26, 22, 24, 30, 20, 28, 24, 22];
  const SAL = [2, 5];
  function bars(c) {
    if (c.fix === "smooth") { const m = X0.map((x, i) => Math.round(Math.sqrt(x * W0[i]))); return { x: m, w: m }; }
    if (c.fix === "awq") return { x: X0.map((x, i) => (SAL.includes(i) ? x / 2 : x)), w: W0.map((w, i) => (SAL.includes(i) ? w * 2 : w)) };
    if (c.fix === "gptq") return { x: X0, w: W0.map((w, i) => (i > 3 ? w + (i % 2 ? 3 : -3) : w)) };
    return { x: X0, w: W0 };
  }
  function drawOutliers(p, c) {
    const b = bars(c), fix = c.fix;
    p.block({ key: "x-base", x: 0, y: 0, z: 0, w: 320, d: 40, h: 6, tone: "base", sig: "xb" });
    p.block({ key: "w-base", x: 0, y: 120, z: 0, w: 320, d: 40, h: 6, tone: "base", sig: "wb" });
    const xmax = Math.max(...b.x);
    b.x.forEach((h, i) => {
      const out = h >= 100;
      p.block({ key: "x" + i, x: i * 40 + 6, y: 6, z: 6, w: 28, d: 28, h, tone: out ? "stop" : "work", sig: "x" + i + h });
    });
    b.w.forEach((h, i) => {
      const tone = fix === "gptq" ? (i < 3 ? "pass" : i === 3 ? "active" : "work") : fix === "awq" && SAL.includes(i) ? "pass" : fix === "smooth" && SAL.includes(i) ? "active" : "weights";
      p.block({ key: "w" + i, x: i * 40 + 6, y: 126, z: 6, w: 28, d: 28, h, tone, sig: "w" + i + h + tone });
    });
    // The per-tensor INT8 range of the activations: set by the largest channel.
    p.block({ key: "range", x: 0, y: 0, z: 6, w: 320, d: 40, h: xmax, tone: "glass", sig: "rg" + xmax });
    p.caption({ key: "x-cap", at: [S.P(0, 40, 0)[0] - 24, S.P(0, 40, 0)[1] + 4], text: "Activations X", anchor: "end", fs: 13 });
    p.caption({ key: "w-cap", at: [S.P(0, 160, 0)[0] - 24, S.P(0, 160, 0)[1] + 4], text: "Weights W", anchor: "end", fs: 13 });
    const msg = {
      none: ["Outlier channels set", "the INT8 range"],
      smooth: ["X ÷ s, W × s:", "both now easy to quantize"],
      awq: ["Salient channels scaled up", "before 4-bit rounding"],
      gptq: ["Round column by column,", "push error to the rest"],
    }[fix];
    p.pill({ key: "fix-l", at: fix === "gptq" || fix === "awq" ? [100, 140, 40] : [100, 20, xmax + 6], dx: -150, dy: fix === "gptq" || fix === "awq" ? -150 : -40, anchor: "end", text: msg, tone: fix === "none" ? "stop" : "pass", fs: 12, sig: "fx" + fix });
    const mul = [[330, 20, 20], [370, 20, 20], [370, 140, 20], [330, 140, 20]];
    p.wire({ key: "xw", path: mul, state: "flow", sig: "xw" });
    p.flow({ path: mul, tone: "work", count: 3, period: 1500 });
    if (fix === "gptq") { const path = [[20, 175, 6], [300, 175, 6]]; p.wire({ key: "sweep", path, state: "flow", sig: "sw" }); p.flow({ path, tone: "pass", count: 2, period: 1600 }); }
    const typical = 24;
    p.gauge({ key: "use-g", at: [160, 40, 6], dx: p.narrow ? -40 : -170, dy: 120, value: typical / xmax * 100, label: "range used by typical channel", text: Math.round(typical / xmax * 100) + "%", tone: typical / xmax < 0.3 ? "stop" : "pass" });
    const rows = {
      none: [["INT8 scale set by", "largest |x|"], ["Outliers vs typical", "~100×"], ["Outliers sit in", "fixed channels"], ["Typical channels", "few levels", "stop"]],
      smooth: [["s = max|X|^α ÷ max|W|^(1−α)", ""], ["α", "0.5"], ["(X ÷ s)(s · W)", "= X · W", true], ["Result", "INT8 W8A8"]],
      awq: [["Salient weights", "~1%"], ["Found by", "activation size"], ["Q(w · s) · (x ÷ s)", "≈ w · x", true], ["Target", "4-bit weights"]],
      gptq: [["Quantize", "1 column at a time"], ["Error goes to", "later columns", true], ["Guided by", "2nd-order info"], ["Paper", "175B, ~4 GPU h"]],
    }[fix];
    p.card({ key: "out-card", corner: "tr", title: { none: "Naive per-tensor INT8", smooth: "SmoothQuant (W8A8)", awq: "AWQ (W4A16)", gptq: "GPTQ (W3/W4)" }[fix], rows });
  }

  // 6 · PTQ vs QAT: checkpoint and calibration data in, quantized model through an eval gate.
  function drawCalib(p, c) {
    const f = info(c), none = c.fmt === "fp16", n = p.narrow;
    // Desktop: a left-to-right line placed in screen space, then snapped to the floor grid.
    const at = (u, v, w, d) => p.snapStation(S.place(u, v, w, d, 0));
    const ck = n ? { x: 0, y: 0, w: 120, d: 80 } : at(-250, -10, 120, 80);
    const cd = n ? { x: 0, y: 160, w: 120, d: 80 } : at(-250, 150, 120, 80);
    const pt = n ? { x: 200, y: 80, w: 120, d: 120 } : at(-30, 60, 120, 120);
    const qm = n ? { x: 160, y: 320, w: 120, d: 120 } : at(200, 60, 80, 80);
    const gt = n ? { x: 160, y: 480, w: 120, d: 80 } : at(410, 60, 80, 80);
    const qa = n ? { x: 360, y: 360, w: 120, d: 80 } : at(300, -110, 120, 80);
    const mid = (s, z) => [s.x + s.w / 2, s.y + s.d / 2, z];
    // PTQ runs on a GPU server and writes the quantized model (a database sprite). The checkpoint and
    // calibration set keep flat tiles: their long names need the whole front face.
    p.block({ key: "ckpt", ...ck, z: 0, h: 30, tone: "ink", icon: "db", label: ["FP16 checkpoint"], fs: 12, sig: "ck" });
    p.block({ key: "cdata", ...cd, z: 0, h: 24, tone: none ? "ghost" : "work", icon: "disk", label: ["Calibration set"], fs: 12, sig: "cd" + none });
    p.sprite({ key: "ptq", kind: "server", ...pt, z: 0, h: 40, tone: none ? "ghost" : "active", state: none ? "off" : "busy", top: "PTQ", fs: 13, sig: "pt" + c.fmt });
    p.sprite({ key: "qmodel", kind: "database", ...qm, z: 0, h: 34, tone: none ? "ghost" : "weights", state: none ? "off" : undefined, top: f.short, fs: 13, sig: "qm" + c.fmt + c.vendor });
    p.block({ key: "gate", ...gt, z: 0, h: 30, tone: "pass", icon: "gauge", label: ["Eval gate"], fs: 12, sig: "gt", link: 8 });
    p.block({ key: "qat", ...qa, z: 0, h: 26, tone: none ? "ghost" : "kv", label: ["QAT / QAD"], fs: 12, sig: "qa" + none });
    const main = [mid(ck, 15), mid(pt, 20), mid(qm, 17)];
    const cal = [mid(cd, 12), mid(pt, 20)];
    const toGate = [mid(qm, 17), mid(gt, 15)];
    p.wire({ key: "w-main", path: main, state: none ? "soft" : "flow", sig: "wm" + none });
    p.wire({ key: "w-cal", path: cal, state: none ? "soft" : "flow", sig: "wc" + none });
    p.wire({ key: "w-gate", path: toGate, state: "flow" });
    p.wire({ key: "w-qat", path: [mid(gt, 15), mid(qa, 13), mid(qm, 17)], state: "soft" });
    if (!none) { p.flow({ path: main, tone: "weights", count: 3, period: 2200 }); p.flow({ path: cal, tone: "work", count: 2, period: 1600 }); }
    p.flow({ path: toGate, tone: "pass", count: 2, period: 1400 });
    p.sprite({ key: "ds", kind: "person", x: gt.x + gt.w + 40, y: gt.y + gt.d, tone: "kv", sig: "ds" });
    p.pill({ key: "qat-l", at: mid(qa, 26), dx: n ? 20 : 30, dy: n ? 70 : -60, anchor: "start", text: ["If the gate fails:", "fine-tune with fake quant"], tone: "kv", fs: 12 });
    p.gauge({ key: "cal-g", at: mid(pt, 40), dx: n ? -80 : 0, dy: n ? -60 : 110, value: none ? 0 : c.fmt === "fp8" ? 25 : 60, label: "calibration", text: none ? "none" : c.fmt === "fp8" ? "minutes" : c.fmt === "int4" ? "tens of min" : "measure", tone: none ? "pass" : "work" });
    p.card({ key: "cal-card", corner: "tl", title: "PTQ first · " + f.short, rows: none
      ? [["Quantization", "none"], ["Role", "the gate's baseline", true]]
      : [["PTQ", "calibrate scales"], ["Time (TRT-LLM)", c.fmt === "fp8" ? "minutes" : c.fmt === "int4" ? "tens of minutes" : "measure"], ["Accuracy", f.risk, f.riskTone === "pass" ? true : "work"], ["Else", "QAT / QAD"]] });
  }

  // 7 · Hardware: two generations per vendor; matrix units light up when the format is native.
  const HW = {
    nvidia: [
      { key: "old", name: "H100 SXM", arch: "Hopper", fp16: "1,979 TFLOPS*", fp8: "3,958 TFLOPS*", fp4: null, rel: { fp16: "1× FP16", fp8: "2× FP16", fp4: "no FP4" } },
      { key: "new", name: "B200", arch: "Blackwell", fp16: null, fp8: "72 PFLOPS* / 8 GPUs", fp4: "144 PFLOPS* / 8 GPUs", rel: { fp16: "native", fp8: "native", fp4: "2× FP8" } },
    ],
    amd: [
      { key: "old", name: "MI300X", arch: "CDNA 3", fp16: "1.3 PFLOPs", fp8: "2.61 PFLOPs", fp4: null, rel: { fp16: "1× FP16", fp8: "2× FP16", fp4: "no FP4" } },
      { key: "new", name: "MI355X", arch: "CDNA 4", fp16: "2.5 PFLOPs", fp8: "5 PFLOPs", fp4: "10.1 PFLOPs (MXFP4)", rel: { fp16: "1× FP16", fp8: "2× FP16", fp4: "4× FP16" } },
    ],
  };
  const native = (chip, fmt) => (fmt === "fp4" ? Boolean(chip.fp4) : true);
  function drawHardware(p, c) {
    const chips = HW[c.vendor], f = info(c);
    chips.forEach((chip, i) => {
      const [x, y] = i === 0 ? [0, 0] : p.narrow ? [280, 280] : [320, 0];
      const ok = native(chip, c.fmt), w4 = c.fmt === "int4";
      p.sprite({ key: "chip-" + chip.key, kind: "chip", x, y, z: 0, w: 200, d: 200, h: 18, tone: "ink", label: [chip.name + " · " + chip.arch], labelAt: "face", fs: 12, sig: "c" + c.vendor + i });
      for (let k = 0; k < 4; k += 1) {
        const tx = x + 16 + (k % 2) * 88, ty = y + 16 + Math.floor(k / 2) * 88;
        p.block({ key: `mu${i}-${k}`, x: tx, y: ty, z: 18, w: 80, d: 80, h: ok && !w4 ? 26 : 10, tone: !ok ? "stop" : w4 ? "work" : c.fmt === "fp16" ? "base" : "pass", icon: "matrix", sig: "mu" + c.fmt + c.vendor + i + ok });
      }
      p.sprite({ key: "hbm" + i, kind: "hbm", x: x - 80, y: y + 60, z: 0, w: 40, d: 80, h: 30, tone: "kv", top: "HBM", fs: 11, sig: "hbm" });
      const feed = [[x - 40, y + 100, 24], [x + 100, y + 100, 46]];
      p.wire({ key: "feed" + i, path: feed, state: ok ? "flow" : "stop", sig: "fd" + ok });
      p.flow({ path: feed, tone: ok ? (w4 ? "work" : "pass") : "stop", count: 3, period: ok && !w4 && c.fmt !== "fp16" ? 900 : 1700 });
      const rel = w4 ? "1× · fewer bytes" : chip.rel[c.fmt];
      const val = !ok ? 8 : w4 ? 25 : /4×/.test(rel) ? 100 : /2×/.test(rel) ? 50 : 25;
      p.gauge({ key: "hw-g" + i, at: [x + 100, y + 100, 44], dx: i === 0 ? -60 : 60, dy: -110, value: val, label: chip.name.split(" ")[0], text: rel, tone: !ok ? "stop" : w4 ? "work" : "pass" });
    });
    const rows = c.vendor === "nvidia"
      ? { fp16: [["H100 SXM FP16", "1,979 TFLOPS*"], ["H100 SXM FP8", "3,958 TFLOPS*"], ["Rule", "low bits pay only if native", true]],
          fp8: [["H100 SXM FP16", "1,979 TFLOPS*"], ["H100 SXM FP8", "3,958 TFLOPS*", true], ["DGX B200 FP8", "72 PFLOPS* (8 GPUs)", true]],
          int4: [["W4A16 math runs in", "FP16 after dequant"], ["H100 SXM FP16", "1,979 TFLOPS*"], ["Gain", "fewer bytes, same math", "work"]],
          fp4: [["H100 SXM FP4", "not listed", "stop"], ["DGX B200 FP8", "72 PFLOPS*"], ["DGX B200 FP4", "144 PFLOPS*", true]] }[c.fmt]
      : { fp16: [["MI300X FP16", "1.3 PFLOPs"], ["MI300X FP8", "2.61 PFLOPs"], ["Rule", "low bits pay only if native", true]],
          fp8: [["MI300X FP16 → FP8", "1.3 → 2.61 PFLOPs", true], ["MI355X FP16 → FP8", "2.5 → 5 PFLOPs", true], ["FP8 encodings", "E4M3 and E5M2"]],
          int4: [["W4A16 math runs in", "FP16 after dequant"], ["MI300X FP16", "1.3 PFLOPs"], ["Gain", "fewer bytes, same math", "work"]],
          fp4: [["MI300X FP4", "not listed", "stop"], ["MI355X MXFP4", "10.1 PFLOPs", true], ["MI355X MXFP6", "10.1 PFLOPs"]] }[c.fmt];
    p.card({ key: "hw-card", corner: "tr", title: "Peak matrix math · " + f.short, rows: c.vendor === "nvidia" ? [...rows, ["* with sparsity", "dense is ½"]] : rows });
  }

  // 8 · Eval gate: baseline and candidate through the same harness, then a live A/B test.
  function drawEval(p, c) {
    const f = info(c), n = p.narrow;
    const base = { x: 0, y: 0 }, cand = { x: 0, y: 160 }, h = n ? { x: 200, y: 40 } : { x: 200, y: 40 }, ab = n ? { x: 160, y: 320 } : { x: 400, y: 80 };
    // The harness and the A/B endpoint run on servers; the two models keep flat tiles for their names.
    p.block({ key: "base-m", ...base, z: 0, w: 120, d: 80, h: 32, tone: "ink", icon: "chip", label: ["FP16 baseline"], fs: 12, sig: "bm" });
    p.block({ key: "cand-m", ...cand, z: 0, w: 120, d: 80, h: 32, tone: c.fmt === "fp16" ? "ghost" : "weights", icon: "chip", label: [f.short + " candidate"], fs: 12, sig: "cm" + c.fmt + c.vendor });
    p.sprite({ key: "harness", kind: "server", ...h, z: 0, w: 120, d: 160, h: 44, tone: "active", state: "busy", top: "Eval harness", fs: 12, sig: "h" });
    p.sprite({ key: "ab", kind: "server", ...ab, z: 0, w: 120, d: 120, h: 30, tone: "pass", top: "A/B test", fs: 12, sig: "ab" });
    const p1 = [[120, 40, 16], [h.x, h.y + 40, 22]], p2 = [[120, 200, 16], [h.x, h.y + 120, 22]], p3 = [[h.x + 120, h.y + 80, 22], [ab.x, ab.y + 60, 15]];
    p.wire({ key: "e1", path: p1, state: "flow" }); p.wire({ key: "e2", path: p2, state: "flow" }); p.wire({ key: "e3", path: p3, state: "kv" });
    p.flow({ path: p1, tone: "ink", count: 2, period: 1500 }); p.flow({ path: p2, tone: "weights", count: 2, period: 1500 }); p.flow({ path: p3, tone: "kv", count: 2, period: 1800 });
    p.sprite({ key: "u1", kind: "person", x: ab.x + 160, y: ab.y, tone: "kv", sig: "u1" });
    p.sprite({ key: "u2", kind: "person", x: ab.x + 160, y: ab.y + 80, tone: "pass", sig: "u2" });
    const tab = { fp16: ["FP16", "69.1"], fp8: ["FP8", "68.5 (−0.87%)"], int4: ["INT4 AWQ", "68.4 (−1.01%)"] };
    const kept = { fp16: 100, fp8: 99.1, int4: 99 }[c.fmt];
    const rows = c.fmt === "fp4"
      ? (amdOf(c) ? [["MXFP4 vs FP16", "no published figure used", "stop"], ["Do", "run your own suite", true], ["Then", "A/B on live traffic"]]
        : [["NVFP4 vs FP8, DeepSeek-R1-0528", "≤ 1% lower (NVIDIA)", true], ["Llama 70B NVFP4", "not in this table: measure", "work"], ["Then", "A/B on live traffic"]])
      : [["FP16 baseline", "69.1", c.fmt === "fp16"], ["FP8", "68.5 (−0.87%)", c.fmt === "fp8"], ["INT8 SmoothQuant", "67.2 (−2.75%)"], ["INT4 AWQ", "68.4 (−1.01%)", c.fmt === "int4"]];
    p.card({ key: "eval-card", corner: "tr", title: c.fmt === "fp4" ? "Published FP4 accuracy" : "MMLU · LLaMA-v2-70B (TRT-LLM)", rows });
    p.gauge({ key: "kept-g", at: [0, 0, 32], dx: n ? -20 : -40, dy: -50, anchor: "end", value: kept ?? 50, label: "MMLU kept", text: kept ? kept + "%" : "not published", tone: kept ? "pass" : "work" });
    p.pill({ key: "own-l", at: [ab.x, ab.y + 100, 15], dx: n ? -60 : -120, dy: 60, anchor: "end", text: ["Your tasks decide:", "RAG answers, long context"], tone: "dark", fs: 12, sig: "own" + (tab[c.fmt] ? 1 : 0) });
  }

  // 9 · Tooling: vendor quantizer → serving engine, and LLM Compressor → vLLM on both vendors.
  function drawTools(p, c) {
    const amd = amdOf(c), f = info(c), n = p.narrow;
    const ck = { x: 0, y: 80 }, tl = n ? { x: 160, y: 0 } : { x: 200, y: 0 }, en = n ? { x: 320, y: 0 } : { x: 400, y: 0 }, lc = n ? { x: 160, y: 200 } : { x: 200, y: 200 }, vl = n ? { x: 320, y: 200 } : { x: 400, y: 200 };
    p.block({ key: "hf", ...ck, z: 0, w: 120, d: 80, h: 30, tone: "ink", icon: "db", label: ["Checkpoint"], fs: 12, sig: "hf" });
    p.block({ key: "tool", ...tl, z: 0, w: 120, d: 120, h: 40, tone: "active", icon: "gear", label: [amd ? "AMD Quark" : "Model Optimizer"], fs: 12, sig: "tl" + c.vendor });
    p.sprite({ key: "engine", kind: "server", ...en, z: 0, w: 120, d: 120, h: 40, tone: "pass", label: [amd ? "vLLM / SGLang" : "TensorRT-LLM"], labelAt: "face", fs: 12, sig: "en" + c.vendor });
    p.block({ key: "llmc", ...lc, z: 0, w: 120, d: 120, h: 34, tone: "work", icon: "gear", label: ["LLM Compressor"], fs: 12, sig: "lc" });
    p.sprite({ key: "vllm", kind: "server", ...vl, z: 0, w: 120, d: 120, h: 34, tone: "pass", label: ["vLLM"], labelAt: "face", fs: 12, sig: "vl" });
    const a = [[ck.x + 120, ck.y + 30, 15], [tl.x, tl.y + 60, 20]], b = [[tl.x + 120, tl.y + 60, 20], [en.x, en.y + 60, 20]];
    const d = [[ck.x + 120, ck.y + 50, 15], [lc.x, lc.y + 60, 17]], e = [[lc.x + 120, lc.y + 60, 17], [vl.x, vl.y + 60, 17]];
    [["ta", a], ["tb", b], ["td", d], ["te", e]].forEach(([key, path]) => { p.wire({ key, path, state: "flow" }); p.flow({ path, tone: key === "td" || key === "te" ? "work" : "weights", count: 2, period: 1600 }); });
    p.pill({ key: "fmt-l", at: [tl.x + 60, tl.y + 60, 40], dx: 0, dy: -80, text: [f.short === "FP16" ? "No quantization" : "Export " + f.short, "+ calibrate"], tone: c.fmt === "fp16" ? "light" : "active", fs: 12, sig: "fl" + f.short });
    const rows = amd
      ? [["Quark data types", "int4/uint4, int8, fp8, MX (fp4, fp6)"], ["Algorithms", "SmoothQuant, AWQ, GPTQ"], ["Also", "KV-cache quantization, QAT"], ["Serve", "vLLM loads Quark checkpoints", true]]
      : [["ModelOpt formats", "NVFP4, FP8, INT8, INT4"], ["Algorithms", "SmoothQuant, AWQ, …"], ["Modes", "PTQ and QAT"], ["Serve", "TensorRT-LLM or vLLM", true]];
    p.card({ key: "tool-card", corner: "tr", title: (amd ? "AMD Quark" : "NVIDIA Model Optimizer") + " · " + f.short, rows: [...rows, ["LLM Compressor", "FP8, INT8, INT4 → vLLM"]] });
  }

  // 10 · Recap: one tile per decision; click a tile to revisit its step.
  const PARTS = [["Bytes", "weights", 1], ["Scale", "active", 2], ["Blocks", "kv", 3], ["W·A·KV", "work", 4], ["Outliers", "stop", 5], ["PTQ/QAT", "active", 6], ["Hardware", "pass", 7], ["Eval", "pass", 8], ["Tools", "ink", 9]];
  function drawRecap(p, c) {
    const f = info(c);
    p.block({ key: "rc-base", x: 0, y: 0, z: 0, w: 480, d: 360, h: 10, tone: "base", sig: "rb" });
    PARTS.forEach(([name, tone, step], i) => {
      const x = 16 + (i % 3) * 156, y = 16 + Math.floor(i / 3) * 112;
      p.block({ key: "rc" + i, x, y, z: 10, w: 136, d: 92, h: 18 + (i % 3) * 6, tone, top: name, fs: 13, sig: "rc" + i + c.fmt, link: step });
    });
    const tour = [[84, 62, 34], [396, 62, 34], [396, 174, 34], [84, 174, 34], [84, 286, 34], [396, 286, 34]];
    p.wire({ key: "tour", path: tour, state: "soft", sig: "tour" });
    p.flow({ path: tour, tone: "pass", count: 3, period: 4200 });
    p.card({ key: "rc-card", corner: "tr", title: "Your pick · " + f.short + " on " + f.g.name, rows: [
      ["Weights (70B)", f.gbText], ["Left for KV + batch", f.roomText, "kv"], ["Ceiling (illustrative)", "≈ " + f.ceil + " tok/s"], ["Accuracy risk", f.risk, f.riskTone === "pass" ? true : "work"], ["Ship only after", "your eval + A/B"],
    ] });
    p.pill({ key: "rc-l", at: [240, 360, 10], dx: 0, dy: 60, text: "Click a tile to revisit that step", tone: "dark", fs: 12 });
  }

  /* ------------------------------------------------------------------------ lesson */
  const STEP_CHECK = (c) => {
    const f = info(c);
    return [
      "Ceiling ≈ " + f.ceil + " tok/s",
      "0.31 → " + String(Math.round(quant(c).deq * 1e5) / 1e5),
      String(f.bits) + " bits per weight",
      "W" + f.w + " · A" + f.a + " · KV" + f.kv,
      { none: "Outliers set the scale", smooth: "Difficulty moved to W", awq: "Salient W protected", gptq: "Error compensated" }[c.fix],
      "Calibrate: " + f.calib,
      f.g.name + (c.fmt === "fp4" ? ": " + f.short + " native" : c.fmt === "int4" ? ": FP16 math" : ": " + f.short + " native"),
      c.fmt === "fp8" ? "MMLU −0.87% (70B)" : c.fmt === "int4" ? "MMLU −1.01% (70B AWQ)" : c.fmt === "fp16" ? "Baseline 69.1 MMLU" : amdOf(c) ? "Measure on your tasks" : "≤ 1% vs FP8 (R1)",
      amdOf(c) ? "Quark → vLLM" : "ModelOpt → TRT-LLM",
      f.short + " · " + f.gbText,
    ][c.step];
  };

  L["quantization"] = {
    id: "quantization",
    title: "Quantization: fewer bits, same answers",
    goal: "Learn how quantization maps numbers to fewer bits, how finely to share scales, what to quantize, which GPUs run each format natively, and how to prove accuracy before shipping.",
    viewBox: (c) => [
      "-460 -300 1100 600", "-330 -250 900 560", "-330 -200 860 520", "-280 -220 980 540", "-330 -260 860 560",
      "-340 -280 980 540", "-300 -270 900 620", "-300 -170 900 560", "-300 -230 860 640", "-300 -230 860 640",
    ][c.step],
    compactViewBox: (c) => [
      "-260 -280 600 820", "-80 -150 620 420", "-260 -180 560 520", "-400 -120 800 460", "-260 -230 560 560",
      "-330 -200 620 800", "-260 -240 560 760", "-280 -150 560 640", "-260 -180 620 640", "-330 -200 720 640",
    ][c.step],
    legend: [["Weights", "#a84028"], ["KV cache / scales", "#356283"], ["Native / safe", "#2e7556"], ["Activations", "#a87a25"]],
    toggles: [
      { id: "fmt", label: "Format", options: [["fp8", "FP8"], ["fp16", "FP16 baseline"], ["int4", "INT4 weight-only"], ["fp4", "FP4"]] },
      { id: "vendor", label: "GPU vendor", options: [["nvidia", "NVIDIA"], ["amd", "AMD"]] },
      { id: "fix", label: "Outlier fix", steps: [4], options: [["none", "None"], ["smooth", "SmoothQuant"], ["awq", "AWQ"], ["gptq", "GPTQ"]] },
    ],
    steps: [
      { name: "Why", tag: "Problem", title: "Symptom: the weights fill HBM and cap decode speed",
        copy: (c) => { const f = info(c); return `Think of rounding prices to the nearest 10 cents: the receipt gets shorter and the total barely moves. Llama 3.1 70B in ${f.short} takes 70B × ${String(f.bits)} bits ÷ 8 = ${f.gbText}, which leaves ${f.roomText} of a ${f.g.name}'s ${f.g.cap} GB for the KV cache and a bigger batch. At small batch, every decoded token streams all the weights from HBM, so fewer bytes also raise the decode ceiling (${f.g.bw} TB/s ÷ ${f.gbText} ≈ ${f.ceil} tok/s): that is the serving-cost lever, and the accuracy you give up is what your evals must catch.`; },
        note: ["Illustrative ceiling", "Bandwidth ÷ weight bytes is an upper bound for one sequence at batch 1: it ignores KV reads, kernel efficiency and multi-GPU splits. The simple count also quantizes every parameter; real checkpoints may keep some layers in 16-bit. B200: DGX B200 lists 1,440 GB and 64 TB/s for 8 GPUs (180 GB, 8 TB/s each)."] },
      { name: "Rounding", tag: "Technique", title: "real ≈ scale × code: divide, round, multiply back",
        copy: (c) => c.fmt === "fp16"
          ? "Quantization stores each value as a small code plus a shared scale: x_q = round(x ÷ s), and x ≈ x_q × s. FP16 is the reference: it already rounds, but its steps near 0.31 are about 0.000244 wide, so the error is tiny. Switch the format to watch the same weight snap to a much coarser grid."
          : c.fmt === "int4"
            ? "Quantization stores each value as a small code plus a shared scale: x_q = round(clip(x ÷ s)), and x ≈ x_q × s. With symmetric INT4 the block's largest magnitude maps to 7, so s = 0.96 ÷ 7 and 0.31 lands on code 2. Asymmetric schemes add a zero point, x ≈ s × (x_q − z), to use the codes better on skewed ranges. INT4 levels are evenly spaced, so small weights lose the most."
            : c.fmt === "fp8"
              ? "Quantization stores each value as a small code plus a shared scale: x_q = round(x ÷ s), and x ≈ x_q × s. For FP8 E4M3 the block's largest magnitude maps to 448, the largest E4M3 value, so 0.31 becomes code 144. Float codes are spaced by powers of two, so levels crowd near zero and small values keep their relative precision."
              : amdOf(c)
                ? "MXFP4 follows the OCP MX rule: the shared scale is the largest power of two not above the block maximum, divided by 4 (the largest power of two in FP4 E2M1). Here that scale is 0.125, so 0.31 rounds to code 2 (0.25), and the block maximum 0.96 overshoots 6 and is clamped to 0.75. The power-of-two scale is cheap in hardware but can waste range, which is why the spec allows other conversion algorithms."
                : "NVFP4 picks the scale so the block maximum maps to 6, the largest FP4 E2M1 value, then stores that scale in FP8 E4M3: 0.16 becomes 0.15625. 0.31 ÷ 0.15625 ≈ 1.98 rounds to code 2, so x ≈ 0.3125. Because E4M3 scales are fractional, not powers of two, the block maximum also lands close to its true value.",
        note: ["Worksheet", "The 8 weights are an illustrative block; every number in the card is computed from the format's own rules (TensorRT INT8 formula, OCP MX conversion, NVFP4 blog). The real per-tensor FP8 scale would come from the whole tensor, not 8 values."] },
      { name: "Scales", tag: "Trade-off", title: "How many weights share one scale?",
        copy: (c) => { const gk = granKey(c); return {
          fp16: "A scale can be shared per tensor, per channel (row) or per block of a few dozen weights. Finer sharing tracks local ranges better but stores more scales. FP16 needs no scale at all; pick a format to see the trade-off.",
          fp8: "FP8 often uses one FP32 scale for the whole tensor: almost no overhead, and the wide E4M3 range copes with most weights. TensorRT-LLM also offers FP8 per-row and block scaling when one scale is too coarse. Coarser sharing is cheaper, but one large value can stretch the grid for everyone.",
          int4: "INT4 has only 16 levels, so one scale per tensor is far too coarse; weight-only INT4 shares one FP16 scale per group, typically 64 or 128 weights (TensorRT's supported block sizes). The scales add 16 ÷ 128 = 0.125 bits per weight, so 70B becomes about 36 GB instead of exactly 35. Group size is a knob: smaller groups mean better accuracy and more overhead.",
          nvfp4: "NVFP4 shares one FP8 E4M3 scale per block of 16 values, plus one FP32 scale per tensor: 4.5 bits per value in NVIDIA's own accounting. Halving the block from MXFP4's 32 to 16 means an outlier only stretches the grid for 15 neighbours. That finer fit is why NVIDIA reports FP4 accuracy close to FP8.",
          mxfp4: "OCP Microscaling (MX) formats share one 8-bit E8M0 scale across a block of 32 elements, for MXFP8, MXFP6, MXFP4 and MXINT8 alike. For MXFP4 that is 4 + 8 ÷ 32 = 4.25 bits per value. E8M0 can only express powers of two, so the scale may sit up to 2× away from the ideal one.",
        }[gk]; },
        note: (c) => (granKey(c) === "fp16" ? ["Why it matters", "Granularity is set by the format and tool, and it changes both model size and accuracy: report it with any benchmark number."] : ["Sources", "MX: OCP MX v1.0 Table 1 (block size 32, E8M0). NVFP4: NVIDIA blog (16 values, E4M3 + FP32). INT4: TensorRT block sizes {64, 128}. FP8: Transformer Engine (one FP32 scale per tensor)."]) },
      { name: "Targets", tag: "Trade-off", title: "Weights, activations and the KV cache are separate choices",
        copy: (c) => ({
          fp16: "A transformer stores three things in low precision only if you ask: weights, activations (the inputs to each matrix multiply) and the KV cache. Weight-only schemes such as W4A16 shrink the bytes read per token; W8A8 also halves the matrix-multiply inputs so faster low-precision math can run. The KV cache grows with context and batch, so it has its own setting.",
          fp8: "FP8 W8A8 quantizes weights and activations, so the matrix multiply itself runs on FP8 units at higher peak throughput. TensorRT-LLM recommends trying FP8 first for large batches (16 or more), where both bandwidth and compute matter. The KV cache stays 16-bit unless you also set FP8 KV, which the KV cache lesson covers.",
          int4: "INT4 W4A16 is weight-only: weights are stored in 4 bits and widened to FP16 inside the kernel, while activations stay 16-bit. It cuts bytes per token by about 4×, which is what limits small-batch decode, but the math does not get faster. TensorRT-LLM's guide prefers weight-only methods at batch size 4 or less.",
          fp4: `${amdOf(c) ? "MXFP4" : "NVFP4"} can quantize both weights and activations, so the matrix multiply runs on the GPU's FP4 units: about 3.5–3.8× fewer weight bytes than FP16 (scales included) and the highest peak math. Activations are quantized on the fly, block by block, so activation outliers matter more than in weight-only schemes. The KV cache is still a separate choice.`,
        })[c.fmt],
        note: ["Rule of thumb (TensorRT-LLM)", "Batch ≤ 4: memory bandwidth dominates, prefer weight-only. Batch ≥ 16: bandwidth and compute both matter, prefer weights + activations, FP8 first."] },
      { name: "Outliers", tag: "Problem → fix", title: "A few huge activation channels wreck a shared scale",
        copy: (c) => ({
          none: "LLM activations have outliers about 100× larger than typical values, and they stay in the same few channels (SmoothQuant). With one INT8 scale per tensor the outliers set the range, so typical channels are squeezed into a handful of levels and accuracy drops. Weights, by contrast, are smooth and easy to quantize. Pick a fix to see how each method responds.",
          smooth: "SmoothQuant divides each activation channel by a factor s and multiplies the matching weight row by s, so the product X·W is mathematically unchanged. With α = 0.5, s = √(max|X| ÷ max|W|) splits the difficulty evenly and both sides become easy to quantize. It enables W8A8 INT8 for all matrix multiplies with negligible accuracy loss, and the scaling is folded in offline.",
          awq: "AWQ observes that protecting about 1% of salient weights greatly reduces error, and finds them by activation size, not weight size. It scales those weight channels up before 4-bit rounding and scales the inputs down by the same factor, so they keep more precision without mixed formats. It needs only activation statistics from calibration data, no backpropagation, so it generalizes beyond the calibration set.",
          gptq: "GPTQ quantizes weights one column at a time and immediately adjusts the not-yet-quantized columns to cancel the error just made, using approximate second-order information from calibration data. The paper quantized 175B-parameter models to 3 or 4 bits in about four GPU hours with negligible accuracy loss. It is a one-shot weight-only method, so it pairs with W4A16 serving.",
        })[c.fix],
        note: ["Illustrative bars", "Bar heights are not to scale (real outliers are about 100× typical values). The range gauge is computed from these bars only. Sources: SmoothQuant, AWQ and GPTQ abstracts and SmoothQuant section 3."] },
      { name: "PTQ / QAT", tag: "Technique", title: "Calibrate after training first; retrain only if the gate fails",
        copy: (c) => c.fmt === "fp16"
          ? "Post-training quantization (PTQ) runs a small calibration set through the model to measure ranges and set scales, then exports the quantized checkpoint. Quantization-aware training (QAT) or distillation (QAD) fine-tunes with simulated quantization so the weights learn to absorb the error. With FP16 there is nothing to calibrate: this is the baseline the gate compares against."
          : `Post-training quantization (PTQ) runs a small calibration set through the model to set scales (and, for AWQ or GPTQ, adjust weights); TensorRT-LLM lists ${c.fmt === "fp8" ? "minutes" : c.fmt === "int4" ? "tens of minutes" : "times for FP8 and INT4 but not FP4, so measure it"} for this step. Use calibration text that looks like your traffic: a RAG model should see retrieved passages, not just web prose. If the eval gate fails, QAT or QAD fine-tunes from the PTQ checkpoint with simulated quantization, at the cost of a training run.`,
        note: ["Model Optimizer", "QAT inserts simulated quantization and fine-tunes so weights compensate for quantization error; QAD uses the original model as a teacher. Both start from a PTQ checkpoint."] },
      { name: "Hardware", tag: "Trade-off", title: "Lower bits are faster only where the matrix units support them",
        copy: (c) => {
          const nv = c.vendor === "nvidia";
          if (c.fmt === "fp4") return nv ? "H100 (Hopper) has FP8 Tensor Cores but no FP4 figure on its spec page, so FP4 checkpoints need Blackwell. DGX B200 lists 144 PFLOPS FP4 against 72 PFLOPS FP8 (both sparse): FP4 doubles peak math again. Blackwell's second-generation Transformer Engine uses micro-tensor scaling to make FP4 accurate." : "MI300X lists FP8 and INT8 but no FP4, so FP4 checkpoints need MI355X. MI355X lists 10.1 PFLOPs for both MXFP4 and MXFP6 against 2.5 PFLOPs FP16: four times the peak math. Those FP4 units run the OCP MX formats, so MXFP4 is the FP4 format to target on MI355X.";
          if (c.fmt === "int4") return "Weight-only INT4 needs no INT4 math units: kernels widen the weights to FP16 before the multiply, so it runs on every generation shown. The gain is bytes, not FLOPs, which helps bandwidth-bound decode and does little for compute-bound prefill or big batches. Check that your serving engine has a kernel for your GPU (see vLLM's hardware table).";
          if (c.fmt === "fp8") return nv ? "Hopper introduced FP8 Tensor Cores: H100 SXM lists 3,958 TFLOPS FP8 against 1,979 TFLOPS FP16 (both sparse), twice the peak. Blackwell keeps FP8 and adds FP4. Both E4M3 and E5M2 run natively; Transformer Engine stores forward-pass weights and activations, which is all of inference, in E4M3 for its extra precision." : "MI300X lists 2.61 PFLOPs FP8 against 1.3 PFLOPs FP16, and MI355X 5 against 2.5: FP8 doubles peak math on both. Both support the E4M3 and E5M2 encodings. FP8 is the safe low-precision default on every generation shown.";
          return nv ? "A format only speeds up math if the Tensor Cores execute it; otherwise kernels widen it back and you only save memory. H100 SXM lists 1,979 TFLOPS FP16 and 3,958 TFLOPS FP8 (sparse). Pick a format to see which generation runs it natively." : "A format only speeds up math if the Matrix Cores execute it; otherwise kernels widen it back and you only save memory. MI300X lists 1.3 PFLOPs FP16 and 2.61 PFLOPs FP8. Pick a format to see which generation runs it natively.";
        },
        note: ["Peak, not delivered", "Figures are vendor peak numbers from the linked product pages (NVIDIA values marked * are with sparsity). Delivered throughput depends on kernels, batch size and memory traffic."] },
      { name: "Eval gate", tag: "Guard", title: "Prove the answers did not change: benchmark, task metrics, then A/B",
        copy: (c) => {
          const lead = "Run the baseline and the quantized model through the same harness (for example lm-evaluation-harness, which can drive a vLLM backend): perplexity on held-out text, standard benchmarks, and above all your own task metrics.";
          const mid = c.fmt === "fp8" ? "TensorRT-LLM reports LLaMA-v2-70B MMLU 69.1 → 68.5 with FP8 (−0.87%)." : c.fmt === "int4" ? "TensorRT-LLM reports LLaMA-v2-70B MMLU 69.1 → 68.4 with INT4 AWQ (−1.01%)." : c.fmt === "fp16" ? "The FP16 run is the reference every candidate must match within your tolerance." : amdOf(c) ? "No published MXFP4 figure is used here, so your own suite is the only evidence." : "NVIDIA reports 1% or less degradation from FP8 to NVFP4 on DeepSeek-R1-0528 benchmarks.";
          return lead + " " + mid + " Averages hide regressions, so slice by task, length and language, compare per-example outputs, then confirm with an A/B test on live traffic before switching.";
        },
        note: ["For your eval work", "Set the tolerance before you look at results, keep decoding settings identical, and include long-context and retrieval-heavy prompts, which short academic benchmarks under-sample."] },
      { name: "Tooling", tag: "Technique", title: "Quantize with the vendor toolkit, serve with an engine that has the kernels",
        copy: (c) => amdOf(c)
          ? "AMD Quark quantizes PyTorch and ONNX models to int4/uint4, int8, FP8 (E4M3, E5M2) and MX formats, with SmoothQuant, AWQ and GPTQ, KV-cache quantization, PTQ and QAT. vLLM loads Quark checkpoints on Instinct GPUs. LLM Compressor, from the vLLM project, is a vendor-neutral path for FP8, INT8 and INT4 checkpoints."
          : "NVIDIA Model Optimizer quantizes to NVFP4, FP8, INT8 and INT4 with algorithms such as SmoothQuant and AWQ, in PTQ or QAT, and exports checkpoints for TensorRT-LLM or vLLM. TensorRT-LLM ships FP4, FP8, W4A16 AWQ / GPTQ and FP8 / NVFP4 KV-cache recipes. LLM Compressor, from the vLLM project, is a vendor-neutral path for FP8, INT8 and INT4 checkpoints.",
        note: ["Keep it reproducible", "Record the tool version, format, granularity, calibration set and eval results with each checkpoint, so an accuracy change can be traced."] },
      { name: "Recap", tag: "Recap", title: "Pick bytes, scale and format for your hardware, then prove accuracy",
        copy: (c) => { const f = info(c); return `Quantization trades bits for memory and bandwidth: ${f.short} puts Llama 3.1 70B at ${f.gbText} and leaves ${f.roomText} on a ${f.g.name}. The scale and its granularity decide the rounding error; outlier methods (SmoothQuant, AWQ, GPTQ) and calibration keep it small; native matrix units decide whether math gets faster; and your eval gate decides whether it ships. Click any tile to revisit that part.`; },
        note: ["One line each", "Bytes: params × bits ÷ 8. Scale: x ≈ s × code. Blocks: finer scales, better fit. W·A·KV: separate choices. Outliers: smooth, protect, compensate. PTQ first. Native units only. Eval, then A/B. Tools: ModelOpt, Quark, LLM Compressor."] },
    ],
    status: (c) => { const f = info(c); return f.short + " · " + f.gbText + " · " + ["why", "scale & round", "granularity", "what to quantize", "outliers", "PTQ vs QAT", "hardware", "eval gate", "tooling", "recap"][c.step]; },
    draw(p, c) {
      [drawWhy, drawScale, drawGran, drawWhat, drawOutliers, drawCalib, drawHardware, drawEval, drawTools, drawRecap][c.step](p, c);
    },
    readouts(c) {
      const f = info(c);
      return [
        ["Format", f.name],
        ["Weights · 70B", f.gbText + " (" + String(f.bits) + " bits)"],
        ["This step", STEP_CHECK(c), c.step === 4 && c.fix === "none" ? "stop" : "log"],
        ["Left on one " + f.g.name, f.roomText + " of " + f.g.cap + " GB for KV + batch"],
        ["Decode ceiling (illustrative)", f.g.bw + " TB/s ÷ " + f.gbText + " ≈ " + f.ceil + " tok/s"],
        ["Accuracy risk", f.risk, f.riskTone],
      ];
    },
    quiz: [
      { q: "Your RAG service decodes at batch size 2 on one GPU and is limited by memory bandwidth. Which first step matches TensorRT-LLM's guidance?",
        options: ["Weight-only INT4 with AWQ or GPTQ, then check accuracy on your tasks.", "Naive per-tensor INT8 activations, because the math gets faster.", "Stay in FP16: quantization never helps at small batch."],
        answer: 0, why: "At batch ≤ 4 bandwidth dominates, so shrinking weight bytes helps most; AWQ and GPTQ keep the accuracy impact low, and your own eval still decides." },
      { q: "Why does naive per-tensor INT8 activation quantization fail on many LLMs, and what does SmoothQuant do?",
        options: ["Activations have a few outlier channels about 100× larger that set the scale; SmoothQuant moves that difficulty into the weights with an equivalent per-channel scaling.", "Weights are too large for INT8; SmoothQuant removes the largest weights.", "INT8 cannot represent negative numbers; SmoothQuant adds a sign bit."],
        answer: 0, why: "Outliers in fixed channels dominate the per-tensor range. Dividing activations and multiplying weights by the same per-channel factor keeps X·W unchanged and makes both easy to quantize." },
    ],
    sources: [SRC.mx, SRC.nvfp4, SRC.te, SRC.trt, SRC.smooth, SRC.awq, SRC.gptq, SRC.moBasic, SRC.moQat, SRC.trtllmBlog, SRC.trtllm, SRC.quark, SRC.vllm, SRC.vllmKv, SRC.llmc, SRC.lmeval, SRC.llama, SRC.h100, SRC.dgxb200, SRC.blackwell, SRC.mi300x, SRC.mi355x],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    quantization: {
      minutes: 15, level: "Advanced",
      metrics: ["Format", "Weights · 70B", "This step"],
      learn: [
        ["Why fewer bytes per weight cut HBM, traffic per token and cost", 0],
        ["How scale × code rounding works, and what error it leaves", 1],
        ["How per-tensor, per-group and block scales (MX, NVFP4) differ", 2],
        ["How SmoothQuant, AWQ and GPTQ tame outliers", 4],
        ["How to match a format to the GPU and prove accuracy with evals", 7],
      ],
      ideas: [
        "Bytes = parameters × bits ÷ 8: halving the bits halves the weights in HBM and the bytes read per decoded token.",
        "Every quantized value is a small code times a shared scale; the gap between grid points is the rounding error.",
        "Finer scale sharing (per block of 16 or 32) fits local ranges better at the cost of a few extra bits per value.",
        "Weight-only quantization saves bandwidth; quantizing activations too unlocks faster low-precision math.",
        "Outliers in a few activation channels stretch a shared scale; smoothing, protecting or compensating keeps error small.",
        "Start with post-training quantization on representative data; fine-tune with QAT only if the eval gate fails.",
        "A format speeds up math only on GPUs whose matrix units run it natively; otherwise it only saves memory.",
        "Compare baseline and quantized models on the same harness and your own task slices, then A/B on live traffic.",
        "Use the vendor quantizer that matches your serving engine, and record format, calibration set and eval results.",
        "Choose the format by hardware and batch size, then let your evaluation decide whether it ships.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    quantization: [
      (c) => `weights_gb = 70e9 * ${String(info(c).bits)} / 8 / 1e9   # ${info(c).gbText}`,
      (c) => (c.fmt === "fp16" ? "x16 = fp16(0.31)" : c.fmt === "fp8" ? "s = amax / 448; q = e4m3(x / s); x_hat = q * s" : c.fmt === "int4" ? "s = amax / 7; q = clip(round(x / s), -8, 7); x_hat = q * s" : amdOf(c) ? "X = 2**floor(log2(amax)) / 4; q = e2m1(x / X)" : "s = e4m3(amax / 6); q = e2m1(x / s); x_hat = q * s"),
      (c) => `scales = split(W, block=${{ fp16: "none", fp8: "tensor", int4: "128", nvfp4: "16", mxfp4: "32" }[granKey(c)]}).amax() / qmax`,
      (c) => `y = gemm(quant_a${info(c).a}(x), quant_w${info(c).w}(W))   # kv stays ${info(c).kv}-bit`,
      (c) => ({ none: "s = amax(X)  # one INT8 scale per tensor", smooth: "s = X.amax(0)**0.5 / W.amax(1)**0.5; X /= s; W *= s", awq: "s = search_scale(act_stats); W_q = quant(W * s); x /= s", gptq: "for col in W.T: q = quant(col); W[:, next:] -= err @ H_inv" })[c.fix],
      (c) => (c.fmt === "fp16" ? "baseline = load('fp16')" : "model_q = ptq(model, calib_data); if not gate(model_q): qat(model_q)"),
      (c) => `native = ${JSON.stringify(c.fmt)} in matrix_formats(${JSON.stringify(c.vendor === "amd" ? "MI355X" : "B200")})`,
      () => "lm_eval --model vllm --tasks <your_suite>; ab_test(baseline, candidate)",
      (c) => (amdOf(c) ? "quark.quantize(model, cfg, calib) -> vllm.serve(ckpt)" : "mtq.quantize(model, cfg, forward_loop) -> trtllm.serve(ckpt)"),
      (c) => `ship(${JSON.stringify(info(c).short)}) if eval_gate and ab_test else keep("FP16")`,
    ],
  });
})();
