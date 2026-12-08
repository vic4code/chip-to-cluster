/* Pipeline bubbles, from GPipe to DualPipe.
   A model split over 4 GPUs (pipeline stages): why GPUs sit idle, and how GPipe, 1F1B
   (PipeDream-Flush), interleaved 1F1B, Zero Bubble and DeepSeek-V3's DualPipe shrink or fill
   the bubble. Every timeline is computed in this file by a small dependency simulator from the
   per-GPU operation order of each schedule (DualPipe's order is transcribed from the reference
   dualpipe.py). Times use illustrative unit costs (F = B = W = 1 slot, as in the Zero Bubble
   paper's handcrafted analysis); formulas are quoted from the linked papers. The GPU and stage
   drawing is a self-drawn schematic. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    gpipe: ["Huang et al. · GPipe: Easy Scaling with Micro-Batch Pipeline Parallelism (arXiv 1811.06965)", "https://arxiv.org/abs/1811.06965"],
    pipedream: ["Harlap et al. · PipeDream: Fast and Efficient Pipeline Parallel DNN Training, 1F1B (arXiv 1806.03377)", "https://arxiv.org/abs/1806.03377"],
    flush: ["Narayanan et al. · Memory-Efficient Pipeline-Parallel DNN Training, PipeDream-Flush (arXiv 2006.09503)", "https://arxiv.org/abs/2006.09503"],
    megatron: ["Narayanan et al. 2021 · Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM, interleaved schedule (arXiv 2104.04473)", "https://arxiv.org/abs/2104.04473"],
    zb: ["Qi et al. · Zero Bubble Pipeline Parallelism (arXiv 2401.10241)", "https://arxiv.org/abs/2401.10241"],
    dsv3: ["DeepSeek-AI · DeepSeek-V3 Technical Report, section 3.2.1 DualPipe and Table 2 (arXiv 2412.19437)", "https://arxiv.org/abs/2412.19437"],
    dualpipe: ["DeepSeek-AI · DualPipe repository (README comparison table, reference schedule)", "https://github.com/deepseek-ai/DualPipe"],
  };

  /* ------------------------------------------------------------ schedule simulator */
  // Time is counted in ticks: 1 tick = half a slot. F = 1 slot, B (input gradient) = 1 slot,
  // W (weight gradient) = 1 slot, so a full backward (B + W) is 2 slots.
  const PP = 4;
  const T = { F: 2, B: 2, W: 2 };

  // Run per-GPU operation lists in order; each op starts when its GPU is free and its inputs exist.
  function run(lists) {
    const done = new Map(), pos = lists.map(() => 0), free = lists.map(() => 0), rows = lists.map(() => []);
    let left = lists.reduce((a, l) => a + l.length, 0);
    while (left) {
      let moved = false;
      lists.forEach((list, d) => {
        while (pos[d] < list.length) {
          const op = list[pos[d]];
          if (!op.deps.every((k) => done.has(k))) break;
          const start = Math.max(free[d], ...op.deps.map((k) => done.get(k)));
          const end = start + op.dur;
          op.out.forEach((k) => done.set(k, end));
          rows[d].push({ kind: op.kind, mb: op.mb, start, end });
          free[d] = end; pos[d] += 1; left -= 1; moved = true;
        }
      });
      if (!moved) throw new Error("pipeline schedule deadlock");
    }
    return rows;
  }
  const opF = (s, i) => ({ kind: "F", mb: i, dur: T.F, deps: s ? ["F" + (s - 1) + ":" + i] : [], out: ["F" + s + ":" + i] });
  const backDeps = (s, i, last) => [s === last ? "F" + s + ":" + i : "B" + (s + 1) + ":" + i];
  const opBW = (s, i) => ({ kind: "BW", mb: i, dur: T.B + T.W, deps: backDeps(s, i, PP - 1), out: ["B" + s + ":" + i] });
  const opB = (s, i) => ({ kind: "B", mb: i, dur: T.B, deps: backDeps(s, i, PP - 1), out: ["B" + s + ":" + i] });
  const opW = (s, i) => ({ kind: "W", mb: i, dur: T.W, deps: ["B" + s + ":" + i], out: [] });
  const each = (fn) => Array.from({ length: PP }, (_, s) => fn(s));
  const range = (n) => Array.from({ length: n }, (_, i) => i);

  // GPipe: all forwards, then all backwards.
  const gpipe = (m) => each((s) => [...range(m).map((i) => opF(s, i)), ...range(m).map((i) => opBW(s, i))]);
  // 1F1B / PipeDream-Flush: warm-up of p - s - 1 forwards, then one forward and one backward.
  const f1b1 = (m) => each((s) => {
    const warm = Math.min(PP - s - 1, m), out = [];
    let f = 0, b = 0;
    for (; f < warm; f += 1) out.push(opF(s, f));
    while (f < m) { out.push(opF(s, f)); f += 1; out.push(opBW(s, b)); b += 1; }
    while (b < m) { out.push(opBW(s, b)); b += 1; }
    return out;
  });
  // Zero Bubble ZB-H1: 1F1B order with backward split into B and W; stage s delays W by s micro-batches.
  const zbh1 = (m) => each((s) => {
    const warm = Math.min(PP - s - 1, m), out = [];
    let f = 0, b = 0, w = 0;
    const back = () => { out.push(opB(s, b)); b += 1; if (b - w > s) { out.push(opW(s, w)); w += 1; } };
    for (; f < warm; f += 1) out.push(opF(s, f));
    while (f < m) { out.push(opF(s, f)); f += 1; back(); }
    while (b < m) back();
    while (w < m) { out.push(opW(s, w)); w += 1; }
    return out;
  });
  // Interleaved 1F1B (Megatron-LM): v chunks per GPU, virtual stage = chunk * p + GPU.
  const interleaved = (m, v) => each((d) => {
    const V = PP * v, total = m * v, warm = Math.min((PP - d - 1) * 2 + (v - 1) * PP, total), out = [];
    const mbOf = (k) => Math.floor(k / V) * PP + (k % PP);
    const fwd = (k) => {
      const c = Math.floor((k % V) / PP), vs = c * PP + d, i = mbOf(k);
      return { kind: "F", chunk: c, mb: i, dur: T.F / v, deps: vs ? ["F" + (vs - 1) + ":" + i] : [], out: ["F" + vs + ":" + i] };
    };
    const bwd = (k) => {
      const c = v - 1 - Math.floor((k % V) / PP), vs = c * PP + d, i = mbOf(k);
      return { kind: "BW", chunk: c, mb: i, dur: (T.B + T.W) / v, deps: backDeps(vs, i, V - 1), out: ["B" + vs + ":" + i] };
    };
    let f = 0, b = 0;
    for (; f < warm; f += 1) out.push(fwd(f));
    while (f < total) { out.push(fwd(f)); f += 1; out.push(bwd(b)); b += 1; }
    while (b < total) { out.push(bwd(b)); b += 1; }
    return out;
  });
  // DualPipe: the eight phases of step() in deepseek-ai/DualPipe dualpipe.py, for PP ranks and m
  // micro-batches (m / 2 enter at GPU 0, m / 2 at the last GPU). "FB" is an overlapped forward and
  // backward pair; "BW" a full backward; "B" + later "W" the Zero Bubble split.
  const dualpipe = (m) => each((r) => {
    const H = PP / 2, half = m / 2, hr = Math.min(r, PP - 1 - r), second = r >= H, middle = r === H - 1 || r === H;
    const dirOf = (ph) => ((ph === 0) !== second ? "D" : "U");
    const stage = (dir) => (dir === "D" ? r : PP - 1 - r);
    const fi = [0, 0], bi = [0, 0], queue = [], out = [];
    const f = (ph) => {
      const dir = dirOf(ph), i = fi[ph]++, s = stage(dir);
      return { kind: "F", dir, mb: i, dur: T.F, deps: s ? ["F" + dir + (s - 1) + ":" + i] : [], out: ["F" + dir + s + ":" + i] };
    };
    const b = (ph, zb) => {
      const dir = dirOf(ph), i = bi[ph]++, s = stage(dir);
      const op = { kind: zb ? "B" : "BW", dir, mb: i, dur: zb ? T.B : T.B + T.W, deps: [s === PP - 1 ? "F" + dir + s + ":" + i : "B" + dir + (s + 1) + ":" + i], out: ["B" + dir + s + ":" + i] };
      if (zb) queue.push(op);
      return op;
    };
    const w = () => { const o = queue.shift(); return { kind: "W", dir: o.dir, mb: o.mb, dur: T.W, deps: [], out: [] }; };
    const fb = (p0, p1) => { const a = f(p0), c = b(p1, false); return { kind: "FB", mb: a.mb, dur: a.dur + c.dur, deps: [...a.deps, ...c.deps], out: [...a.out, ...c.out] }; };
    for (let i = 0; i < (H - hr - 1) * 2; i += 1) out.push(f(0));
    for (let i = 0; i < hr + 1; i += 1) { out.push(f(0)); out.push(f(1)); }
    for (let i = 0; i < H - hr - 1; i += 1) { out.push(b(1, true)); out.push(w()); out.push(f(1)); }
    for (let i = 0; i < half - PP + hr + 1; i += 1) {
      if (i === 0 && middle) { out.push(f(0)); out.push(b(1, false)); } else out.push(fb(0, 1));
      out.push(fb(1, 0));
    }
    for (let i = 0; i < H - hr - 1; i += 1) { out.push(b(1, false)); out.push(fb(1, 0)); }
    let zb = false;
    for (let i = 0; i < hr + 1; i += 1) {
      if (i === Math.floor((hr + 1) / 2) && hr % 2 === 1) zb = true;
      out.push(b(1, zb));
      if (i === Math.floor((hr + 1) / 2) && hr % 2 === 0) zb = true;
      out.push(b(0, zb));
    }
    for (let i = 0; i < H - hr - 1; i += 1) { out.push(w()); out.push(b(0, true)); }
    for (let i = 0; i < hr + 1; i += 1) out.push(w());
    return out;
  });

  // Peak number of micro-batches whose activations are held (forward done, input gradient not yet).
  function peaks(rows, v = 1) {
    return rows.map((row) => {
      let cur = 0, top = 0;
      for (const op of row) {
        if (op.kind === "F" || op.kind === "FB") cur += 1;
        top = Math.max(top, cur);
        if (op.kind === "B" || op.kind === "BW" || op.kind === "FB") cur -= 1;
      }
      return top / v;
    });
  }

  const BUILD = { naive: () => gpipe(1), gpipe, f1b1, inter: (m) => interleaved(m, 2), zb: zbh1, dual: dualpipe };
  const cache = new Map();
  function sim(kind, m) {
    const id = kind + m;
    if (!cache.has(id)) {
      const rows = run(BUILD[kind](m));
      const end = Math.max(...rows.map((r) => r[r.length - 1].end));
      const busy = rows.map((r) => r.reduce((a, op) => a + op.end - op.start, 0));
      cache.set(id, { rows, end, idle: busy.map((b) => end - b), busy, peak: peaks(rows, kind === "inter" ? 2 : 1) });
    }
    return cache.get(id);
  }

  const NAME = { naive: "Naive (one batch)", gpipe: "GPipe", f1b1: "1F1B (PipeDream-Flush)", inter: "Interleaved 1F1B, v = 2", zb: "Zero Bubble ZB-H1", dual: "DualPipe" };
  const SCHED_STEP = ["naive", "gpipe", "gpipe", "f1b1", "inter", "zb", "dual"];
  const M_STEPS = [1, 2, 3, 4, 5];
  const kindOf = (c) => (c.step === 7 ? c.sched : c.step === 8 ? "dual" : SCHED_STEP[c.step]);
  const mOf = (c) => (c.step === 0 ? 1 : M_STEPS.includes(c.step) ? Number(c.m || 4) : 8);
  const slots = (ticks) => String(ticks / 2);
  const pct = (a, b) => Math.round((a / b) * 100);
  // Every step after the first draws on the GPipe time scale for its m, so faster schedules end early.
  const frameOf = (c) => (c.step === 0 ? sim("naive", 1).end : sim("gpipe", mOf(c)).end);
  const state = (c) => sim(kindOf(c), mOf(c));
  const peakText = (k, s) => {
    if (k === "naive") return "the whole batch";
    const pk = s.peak;
    return pk.every((x) => x === pk[0]) ? pk[0] + " per GPU" : pk.join(" · ");
  };

  /* ------------------------------------------------------------ drawing */
  // GPU k sits on a diagonal row; each lane runs through the row's centre line.
  // (Shifted 80 units along x from the first version, which moves the row up and left on screen and
  // leaves room for the name pills above the timeline.)
  const GPU = (k) => ({ x: 120 * k - 40, y: -40, w: 80, d: 80 });
  const CX = (k) => 120 * k;
  const LEGEND = [["F forward", "#a84028"], ["B backward / input grad", "#356283"], ["W weight grad", "#302c30"], ["Idle = bubble", "#d9cbbb"], ["Stored activations", "#5d87aa"]];

  function gantt(p) {
    return p.narrow
      ? { lx: -130, gx: -44, gw: 560, y0: 296, rh: 44, gap: 16, gauge: 540 }
      : { lx: -390, gx: -318, gw: 752, y0: 292, rh: 30, gap: 7, gauge: 448 };
  }

  function drawTimeline(p, c) {
    const G = gantt(p), k = kindOf(c), s = state(c), frame = frameOf(c);
    const unit = G.gw / frame;
    s.rows.forEach((row, r) => {
      const y = G.y0 + r * (G.rh + G.gap);
      p.caption({ key: "row" + r, at: [G.lx, y + G.rh / 2 + 5], text: "GPU " + r, tone: "strong", fs: 13, anchor: "start" });
      p.rect({ key: "track" + r, x: G.gx, y, w: s.end * unit, h: G.rh, tone: "base", sig: "t" + s.end + "/" + frame });
      row.forEach((op, i) => {
        const x = G.gx + op.start * unit + 0.5, w = (op.end - op.start) * unit - 1;
        const sig = [k, op.kind, op.start, op.end, frame].join("|");
        if (op.kind === "FB") {
          // Overlapped forward + backward pair: forward on top, backward below.
          p.rect({ key: "c" + r + "-" + i, x, y, w, h: G.rh / 2, tone: "active", sig });
          p.rect({ key: "d" + r + "-" + i, x, y: y + G.rh / 2, w, h: G.rh / 2, tone: "kv", sig });
        } else p.rect({ key: "c" + r + "-" + i, x, y, w, h: G.rh, tone: op.kind === "F" ? "active" : op.kind === "W" ? "ink" : "kv", sig });
      });
      const idle = pct(s.idle[r], s.end);
      p.gauge({ key: "g" + r, at: [G.gauge, y + G.rh / 2], dx: 0, dy: 0, anchor: "start", value: idle, text: idle + "%", label: "idle", tone: idle >= 40 ? "stop" : idle >= 15 ? "work" : "pass" });
    });
    const bottom = G.y0 + PP * (G.rh + G.gap);
    const ex = G.gx + s.end * unit;
    p.rect({ key: "end", x: ex - 1, y: G.y0 - 6, w: 2.5, h: bottom - G.y0 + 4, tone: "ink", sig: "e" + s.end + "/" + frame });
    p.caption({ key: "axis", at: [G.gx, bottom + 20], text: "time →", tone: "muted", fs: 13, anchor: "start" });
    p.caption({ key: "done", at: [Math.max(ex, G.gx + 200), bottom + 20], text: "done at " + slots(s.end) + " slots", tone: "strong", fs: 13, anchor: "end", sig: "done" + s.end });
  }

  function drawRecapBars(p) {
    const G = gantt(p);
    const list = [["GPipe", "gpipe"], ["1F1B", "f1b1"], ["Interleaved", "inter"], ["Zero Bubble", "zb"], ["DualPipe", "dual"]];
    const rh = p.narrow ? 32 : 24, gap = p.narrow ? 6 : 5;
    const pad = p.narrow ? 116 : 56, gx = G.gx + pad, gw = G.gw - pad - 140;
    list.forEach(([label, k], i) => {
      const s = sim(k, 8), idle = pct(s.idle[0], s.end), y = G.y0 + i * (rh + gap);
      p.caption({ key: "row" + i, at: [G.lx, y + rh / 2 + 5], text: label, tone: "strong", fs: 13, anchor: "start" });
      p.rect({ key: "track" + i, x: gx, y, w: gw, h: rh, tone: "track", sig: "rt" });
      p.rect({ key: "c" + i + "-0", x: gx, y, w: Math.max(4, gw * idle / 30), h: rh, tone: "base", sig: "rb" + idle });
      p.caption({ key: "v" + i, at: [gx + gw + 12, y + rh / 2 + 5], text: idle + "% idle", tone: "strong", fs: 13, anchor: "start" });
    });
  }

  function lane(p, key, from, to, y, z, tone, count, period) {
    const path = [[from, y, z], [to, y, z]];
    p.wire({ key, path, state: tone === "kv" ? "kv" : "flow", sig: key + tone });
    p.flow({ path, tone, count, period });
  }

  function drawPipeline(p, c) {
    const k = kindOf(c), s = state(c), step = c.step;
    const recap = step === 8;
    const dual = k === "dual";
    const inter = k === "inter";
    // Lanes first, so the GPU blocks cover them and only the gaps show the wire.
    const many = Math.min(6, 2 + Math.round(mOf(c) / 2));
    const first = CX(0), last = CX(PP - 1);
    if (dual) {
      lane(p, "laneDf", first, last, -26, 22, "active", many, 2600);
      lane(p, "laneUf", last, first, -9, 22, "active", many, 2600);
      lane(p, "laneUb", first, last, 9, 22, "kv", many, 2900);
      lane(p, "laneDb", last, first, 26, 22, "kv", many, 2900);
    } else {
      lane(p, "laneDf", first, last, -18, 22, "active", step === 0 ? 1 : many, step === 0 ? 3400 : 2600);
      lane(p, "laneDb", last, first, 18, 22, "kv", step === 0 ? 1 : many, step === 0 ? 3800 : 2900);
    }
    if (inter) {
      // Virtual stage 3 (GPU 3) feeds virtual stage 4 (back on GPU 0): v times the messages.
      const wrap = [[last, 0, 22], [last, 60, 2], [first, 60, 2], [first, 0, 22]];
      p.wire({ key: "wrap", path: wrap, state: "flow", width: "wide", sig: "wrap" });
      p.flow({ path: wrap, tone: "active", count: 3, period: 2600 });
    }
    // Micro-batches enter at GPU 0 (and at GPU 3 for DualPipe).
    p.sprite({ key: "data0", kind: "database", x: -40, y: 80, z: 0, w: 80, d: 80, h: 28, tone: "work", label: "Batch", fs: 13, sig: "d0" + (dual ? "half" : "all"), link: step === 0 ? 2 : undefined });
    if (dual) p.sprite({ key: "data1", kind: "database", x: 320, y: -160, z: 0, w: 80, d: 80, h: 28, tone: "work", label: "Batch", fs: 13, sig: "d1" });
    for (let r = 0; r < PP; r += 1) {
      const stageName = dual ? "S" + r + " + S" + (PP - 1 - r) : inter ? "S" + r + " + S" + (r + PP) : "Stage " + r;
      // Each pipeline stage runs on one GPU: a single GPU package, named by an upright pill with
      // both the GPU number and its stage(s) (phones keep one line).
      p.sprite({ key: "gpu" + r, kind: "chip", ...GPU(r), z: 0, h: 44, tone: recap ? "pass" : "ink", state: "busy", label: p.compact ? (dual || inter ? stageName : "GPU " + r) : ["GPU " + r, stageName], fs: 13, sig: "g" + stageName + recap });
      // Stored activations pile up on the GPU (from step 3 on): one slab per micro-batch held.
      // Short stacks carry no count: the label would sit on the GPU's own face label.
      if (step >= 2) {
        const n = Math.ceil(s.peak[r]);
        for (let i = 0; i < 8; i += 1) {
          if (i < n) p.block({ key: "act" + r + "-" + i, x: GPU(r).x + 14, y: GPU(r).y + 14, z: 46 + i * 9, w: 52, d: 52, h: 6, tone: "kv", top: i === n - 1 && n >= 3 ? String(s.peak[r]) : undefined, fs: 11, sig: "a" + (i === n - 1 ? s.peak[r] : "") });
        }
      }
    }
    const feed = [[0, 120, 28], [0, 0, 44]];
    p.wire({ key: "feed0", path: feed, state: "flow", sig: "f0" });
    p.flow({ path: feed, tone: "work", count: 2, period: 1600 });
    if (dual) {
      const feed1 = [[360, -120, 28], [360, 0, 44]];
      p.wire({ key: "feed1", path: feed1, state: "flow", sig: "f1" });
      p.flow({ path: feed1, tone: "work", count: 2, period: 1600 });
    }
  }

  // One short callout per step, in the empty corner left of the GPU row.
  function callout(p, c) {
    const s = state(c), top = (r) => 44 + (c.step >= 2 ? Math.ceil(s.peak[r]) * 9 : 0);
    const at0 = [CX(0) - 26, 26, top(0)];
    const pills = {
      0: [at0, ["GPU 0 waits 9 of 12 slots", "for the batch to come back"], "stop"],
      1: [[0, 120, 28], ["batch → " + mOf(c) + " micro-batches", "stages overlap"], "dark"],
      2: [at0, [mOf(c) + " activations held", "until their backward"], "kv"],
      3: [at0, ["GPU 0 holds ≤ p = 4", "GPU 3 holds 1"], "kv"],
      4: [[CX(0), 60, 2], ["second lap around GPUs:", "v × the messages"], "active"],
      5: [at0, ["W waits for no one:", "it fills idle slots"], "dark"],
      6: [at0, ["two stages per GPU", "= 2× parameters"], "stop"],
      7: [at0, { gpipe: ["simplest; memory", "grows with m"], f1b1: ["default; ≤ p", "activations held"], zb: ["fills the bubble", "with W work"], dual: ["smallest bubble;", "2× parameters"] }[c.sched], "dark"],
    }[c.step];
    if (!pills) return;
    const [at, text, tone] = pills;
    p.pill({ key: "call", at, dx: c.step === 4 ? -150 : -90, dy: c.step === 1 ? -150 : c.step === 4 ? 170 : -50, anchor: "end", text, tone, fs: 12.5, sig: "call" + c.step + text.join("") });
  }

  /* ------------------------------------------------------------ worksheet cards */
  function card(c) {
    const k = kindOf(c), m = mOf(c), s = state(c), idle = pct(s.idle[0], s.end);
    switch (c.step) {
      case 0: return { title: "Why GPUs wait", rows: [["Stages p", "4"], ["Work per GPU", "F + B = 3 slots"], ["Batch time", "4 × 3 = 12 slots"], ["Idle per GPU", "12 − 3 = 9 slots"], ["Idle share", "9 / 12 = 75%", "stop"]] };
      case 1: return { title: "GPipe bubble", rows: [["p, m", "4, " + m], ["Busy m × 3", m * 3 + " slots"], ["Bubble (p−1) × 3", "9 slots"], ["(p−1)/(m+p−1)", "3/" + (m + 3) + " = " + idle + "%", "stop"], ["Megatron (p−1)/m", "3/" + m + " of ideal"]] };
      case 2: return { title: "Activations held", rows: [["GPipe, per GPU", m + " micro-batches", "kv"], ["m = 4 → m = 8", "4 → 8 held"], ["Bubble", idle + "% idle"], ["GPipe fix", "re-materialize"]] };
      case 3: return { title: "1F1B · same bubble", rows: [["Warm-up on GPU s", "p − s − 1 forwards"], ["Held: GPU 0 … 3", s.peak.join(" · "), "kv"], ["GPipe would hold", m + " each"], ["Bubble", "9 slots = " + idle + "%"]] };
      case 4: return { title: "Interleaved, v = 2", rows: [["Chunk time", "F/v and B/v"], ["Bubble 9 ÷ v", "4.5 slots"], ["(1/v)·(p−1)/m", "3/" + 2 * m + " of ideal"], ["Idle share", idle + "%", true], ["Messages", "× v = × 2", "stop"]] };
      case 5: return { title: "Zero Bubble · Table 2", rows: [["1F1B (p−1)(F+B+W)", "9 slots"], ["ZB-H1 (p−1)(F+B−W)", "3 slots", true], ["ZB-H2 (p−1)(F+B−2W)", "0 slots"], ["ZB-H2 activations", "(2p−1)·M_B", "kv"], ["ZB-H1 idle share", idle + "%"]] };
      case 6: return { title: "DeepSeek-V3 Table 2", rows: [["1F1B (PP−1)(F+B)", "9 slots"], ["ZB1P (PP−1)(F+B−2W)", "3 slots"], ["DualPipe", "(PP/2−1)(F&B+B−3W)"], ["  with unit times", "2 slots", true], ["Params · activations", "2× · PP+1", "stop"]] };
      case 7: {
        const row = (key, label) => { const t = sim(key, 8); return [label, pct(t.idle[0], t.end) + "% · " + Math.max(...t.peak) + " acts · " + (key === "dual" ? "2×" : "1×"), key === k ? true : undefined]; };
        return { title: "m = 8 · idle · acts · params", rows: [row("gpipe", "GPipe"), row("f1b1", "1F1B"), row("zb", "Zero Bubble"), row("dual", "DualPipe"), ["Complexity", { gpipe: "lowest", f1b1: "low", zb: "split B / W", dual: "highest" }[k], "work"]] };
      }
      default: return { title: "Takeaways", rows: [["Bubble", "p − 1 ramps"], ["GPipe", "÷ m, m acts"], ["1F1B", "≤ p acts"], ["Interleaved", "÷ v, × v msgs"], ["Zero Bubble", "W fills gaps"], ["DualPipe", "both ends, 2×"]] };
    }
  }

  /* ------------------------------------------------------------ lesson */
  const choose = {
    gpipe: "GPipe is the simplest schedule: all forwards, then all backwards. Its bubble only shrinks by raising m, and each extra micro-batch adds stored activations, so it fits small m or setups that recompute activations anyway.",
    f1b1: "1F1B (PipeDream-Flush) has GPipe's bubble but caps stored activations at p micro-batches per GPU, which makes it the usual default. Add interleaving (v chunks per GPU) when the network can absorb v times more pipeline messages.",
    zb: "Zero Bubble ZB-H1 keeps 1F1B's activation memory and fills most of the bubble with weight-gradient work. It needs the backward pass split into B and W, a change deep in the training code; its zero-bubble variants spend extra activation memory.",
    dual: "DualPipe has the smallest bubble here and hides communication under computation, which pays off when MoE all-to-all traffic is heavy. It keeps two copies of the parameters and PP + 1 activations per GPU, and needs a custom overlapped forward-backward for the model.",
  };

  L["pipeline-bubbles"] = {
    id: "pipeline-bubbles",
    title: "Pipeline bubbles, from GPipe to DualPipe",
    goal: "See why pipeline parallelism leaves GPUs idle, and how GPipe, 1F1B, interleaving, Zero Bubble and DeepSeek-V3's DualPipe shrink the bubble, and what each one costs.",
    viewBox: "-400 -150 1100 650",
    compactViewBox: "-140 -150 720 740",
    legend: LEGEND,
    toggles: [
      { id: "m", label: "Micro-batches", steps: M_STEPS, options: [["4", "m = 4"], ["8", "m = 8"]] },
      { id: "sched", label: "Schedule", steps: [7], options: [["gpipe", "GPipe"], ["f1b1", "1F1B"], ["zb", "Zero Bubble"], ["dual", "DualPipe"]] },
    ],
    steps: [
      {
        name: "One batch",
        tag: "Problem",
        title: "Split a model over 4 GPUs and each one waits most of the time",
        copy: "The model is too big for one GPU, so its layers are cut into 4 pipeline stages, one per GPU. The batch must pass forward through stage 0, 1, 2 and 3, then backward through 3, 2, 1 and 0, and a GPU only works while the batch is on it. Each GPU is busy 3 of 12 slots and idle the other 9: that idle time, the grey cells, is the pipeline bubble.",
        note: ["Illustrative units", "One slot = one forward pass on one stage; a backward pass takes 2 slots, as in the Megatron-LM paper's figures. Real times depend on the model; the idle share is what matters."],
      },
      {
        name: "Micro-batches",
        tag: "Technique",
        title: "GPipe: split the batch into m micro-batches and stream them",
        copy: (c) => `GPipe cuts the batch into m micro-batches: while stage 1 works on micro-batch 1, stage 0 already starts micro-batch 2. All forwards run first, then all backwards, and the weights update once at the end (a pipeline flush). The ramps at the start and end still leave p − 1 = 3 forwards and 3 backwards of idle time, but that bubble is now shared by ${mOf(c)} micro-batches of work, so each GPU is idle ${pct(state(c).idle[0], state(c).end)}% of the time instead of 75%.`,
        note: ["Formulas", "GPipe paper: bubble overhead O((K−1)/(M+K−1)) for K partitions and M micro-batches, negligible when M ≥ 4 × K. Megatron-LM: bubble time fraction = (p−1)/m, measured against the ideal (busy) time."],
      },
      {
        name: "Memory cost",
        tag: "Trade-off",
        title: "GPipe keeps the activations of every micro-batch",
        copy: (c) => `A backward pass needs the activations its forward pass produced. In GPipe every stage runs all m forwards before its first backward, so each GPU stores activations for all ${mOf(c)} micro-batches at once (the blue towers). Raising m to shrink the bubble raises peak activation memory in proportion; GPipe offsets this with re-materialization, keeping only stage-boundary activations and recomputing the rest during backward.`,
        note: ["Megatron-LM", "For large m the GPipe schedule \"requires stashed intermediate activations ... to be kept in memory for all m microbatches through the lifetime of a training iteration.\""],
      },
      {
        name: "1F1B",
        tag: "Technique",
        title: "1F1B: start backward early and hold at most p micro-batches",
        copy: "PipeDream introduced one-forward-one-backward (1F1B); its flushing variant, PipeDream-Flush, is the schedule Megatron-LM uses. After a warm-up of p − s − 1 forwards on GPU s, each GPU alternates one forward with one backward, so activations are freed soon after they are made. The bubble is exactly GPipe's, but GPU 0 now holds at most 4 micro-batches and GPU 3 only 1, however large m gets.",
        note: ["Megatron-LM", "\"The time spent in the bubble is the same for this new schedule\", but activations are stashed for p or fewer micro-batches instead of m."],
      },
      {
        name: "Interleave",
        tag: "Technique",
        title: "Interleaved 1F1B: every GPU runs v smaller stages",
        copy: "Megatron-LM gives each GPU v model chunks instead of one block of layers: with v = 2, GPU 0 holds stages 0 and 4 of 8, GPU 1 holds stages 1 and 5, and so on. Each chunk's forward and backward take 1/v of the time, so the warm-up and drain ramps, and the bubble with them, shrink by v. The price is a second lap around the GPUs (the loop wire): point-to-point communication grows by v, and m must be a multiple of p.",
        note: ["Formula", "Megatron-LM (Narayanan et al. 2021): bubble time fraction = (1/v) · (p−1)/m. With v = 2 the bubble here drops from 9 to 4.5 slots."],
      },
      {
        name: "Zero Bubble",
        tag: "Technique",
        title: "Zero Bubble: split backward into B and W, fill gaps with W",
        copy: "The backward pass does two jobs. B computes the gradient for the stage's input, which the previous GPU is waiting for; W computes the gradient for the stage's own weights, which nothing needs until the optimizer step. Zero Bubble sends B on at once and slots W (dark cells) into the idle time: its ZB-H1 schedule keeps 1F1B's memory and cuts the bubble to a third, ZB-H2 removes it with more activation memory, and the automatic ZB-2p schedule measured under 1% bubble rate in most of the paper's settings.",
        note: ["Zero Bubble, Table 2", "Bubble: 1F1B (p−1)(TF+TB+TW); ZB-H1 (p−1)(TF+TB−TW); ZB-H2 (p−1)(TF+TB−2TW) with (2p−1)MB peak activations. Here F = B = W = 1 slot (illustrative)."],
      },
      {
        name: "DualPipe",
        tag: "Technique",
        title: "DualPipe: feed micro-batches from both ends and overlap",
        copy: "DeepSeek-V3 trains with 16-way pipeline and 64-way expert parallelism, and the cross-node all-to-all made computation and communication roughly 1:1. DualPipe gives each GPU two stages, one per direction (GPU 0 holds stages 0 and 3), and feeds half the micro-batches from each end. In the middle it pairs a forward of one direction with a backward of the other (split cells), so one chunk's all-to-all and pipeline traffic hides under the other's computation, and like Zero Bubble it splits backward into input and weight parts so W can fill the remaining gaps. The cost is two copies of the parameters.",
        note: ["DeepSeek-V3, Table 2", "Bubble (PP/2−1)(F&B+B−3W), parameters 2×, activations PP+1. Timeline: the DualPipe reference schedule for 4 GPUs and m = 8 (it needs m ≥ 2 × PP), unit times."],
      },
      {
        name: "Choose",
        tag: "Trade-off",
        title: (c) => `${NAME[c.sched]} at m = 8: bubble vs activations vs parameters`,
        copy: (c) => choose[c.sched] + " Switch schedules to compare the same 4 GPUs and 8 micro-batches.",
        note: ["How to choose", "Short on memory → 1F1B; bubble-bound → interleaving or Zero Bubble; heavy MoE all-to-all and room for a second weight copy → DualPipe. DeepSeek notes 2× parameters costs little with a large expert-parallel size."],
      },
      {
        name: "Recap",
        tag: "Recap",
        title: "Recap: p − 1 ramps make the bubble; schedules shrink or fill it",
        copy: "A pipeline of p stages pays p − 1 steps to fill and p − 1 to drain. GPipe spreads that over m micro-batches but stores m activations; 1F1B keeps the bubble and caps memory at p; interleaving divides it by v for v times the messages; Zero Bubble fills it with weight-gradient work; DualPipe feeds both ends and hides communication at the cost of two parameter copies.",
        note: ["Illustrative numbers", "Idle shares are for 4 stages, m = 8 and unit times (F = B = W = 1 slot); real ratios depend on the model and the network."],
      },
    ],
    status: (c) => {
      const s = state(c);
      if (c.step === 8) return "Recap · idle share by schedule, m = 8";
      return `${NAME[kindOf(c)]} · m = ${mOf(c)} · ${pct(s.idle[0], s.end)}% idle`;
    },
    draw(p, c) {
      drawPipeline(p, c);
      callout(p, c);
      if (c.step === 8) drawRecapBars(p);
      else drawTimeline(p, c);
      const w = card(c);
      p.card({ key: "card", corner: "tr", title: w.title, rows: w.rows, sig: "card" + c.step + kindOf(c) + mOf(c) });
    },
    readouts(c) {
      const k = kindOf(c), s = state(c), idle = pct(s.idle[0], s.end);
      const formula = {
        naive: "1 batch: (p−1)/p idle",
        gpipe: "(p−1)/(m+p−1) of the timeline",
        f1b1: "same as GPipe",
        inter: "(1/v)·(p−1)/m of ideal time",
        zb: "(p−1)(F+B−W)",
        dual: "(PP/2−1)(F&B+B−3W)",
      }[k];
      return [
        ["Idle share", c.step === 8 ? "27% → 8% (m = 8)" : idle + "% per GPU", idle >= 40 ? "stop" : idle >= 15 ? undefined : "pass"],
        ["Idle slots / GPU", c.step === 8 ? "9 → 2 slots" : slots(s.idle[0]) + " of " + slots(s.end)],
        ["Peak activations", c.step === 8 ? "GPipe 8 · 1F1B ≤ 4 · DualPipe 5" : c.step < 2 ? (k === "naive" ? "the whole batch" : "—") : peakText(k, s), "log"],
        ["Schedule", c.step === 8 ? "GPipe → DualPipe" : NAME[k] + " · m = " + mOf(c)],
        ["Bubble formula", c.step === 8 ? "p − 1 ramps, shrunk or filled" : formula],
        ["Weights per GPU", c.step === 8 ? "1× → 2× (DualPipe)" : k === "dual" ? "2 stages: 2× parameters" : k === "inter" ? "2 half-size chunks: 1×" : "1 stage: 1×", k === "dual" ? "stop" : undefined],
      ];
    },
    quiz: [
      {
        q: "GPipe with 4 stages and 8 micro-batches: what share of each GPU's whole timeline is bubble?",
        options: ["3/11, about 27%", "3/8, about 38%", "1/4, exactly 25%"],
        answer: 0,
        why: "Each GPU idles for p − 1 of the m + p − 1 forward-plus-backward steps: 3/11. Megatron-LM's (p−1)/m = 3/8 compares the same bubble with the ideal busy time instead of the whole timeline.",
      },
      {
        q: "Compared with GPipe, what does 1F1B (PipeDream-Flush) improve?",
        options: ["Peak activation memory: at most p micro-batches in flight instead of m", "The bubble: it disappears", "Parameter memory: each GPU stores half the weights"],
        answer: 0,
        why: "1F1B starts backward passes early, so activations are freed sooner; the bubble stays the same size as GPipe's.",
      },
    ],
    sources: [SRC.gpipe, SRC.pipedream, SRC.flush, SRC.megatron, SRC.zb, SRC.dsv3, SRC.dualpipe],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "pipeline-bubbles": {
      minutes: 14, level: "Advanced",
      metrics: ["Idle share", "Idle slots / GPU", "Peak activations"],
      learn: [
        ["Why one batch leaves each GPU idle 75% of the time", 0],
        ["Compute the GPipe bubble with (p−1)/(m+p−1)", 1],
        ["Why 1F1B keeps the bubble but caps activation memory", 3],
        ["How interleaving and Zero Bubble shrink or fill the bubble", 5],
        ["What DualPipe trades for the smallest bubble", 6],
      ],
      ideas: [
        "A pipeline stage only works while a batch is on it, so with one batch each GPU idles (p−1)/p of the time.",
        "Micro-batches overlap the stages; the fixed p − 1 ramps are shared by m micro-batches, so the idle share falls.",
        "GPipe stores activations for all m micro-batches, so a smaller bubble costs more memory.",
        "1F1B alternates forward and backward after a short warm-up: same bubble, at most p micro-batches held.",
        "Interleaving gives each GPU v smaller chunks: the bubble shrinks by v, messages grow by v.",
        "Weight gradients (W) wait for no one, so Zero Bubble moves them into the idle slots.",
        "DualPipe feeds both ends and overlaps compute with communication, paying with two parameter copies.",
        "Pick by the scarce resource: activation memory, bubble time, parameter memory or engineering effort.",
        "The bubble is p − 1 ramps; each schedule shrinks it, fills it, or hides communication under it.",
      ],
    },
  });

  Object.assign(lessonTraces, {
    "pipeline-bubbles": [
      "for s in stages: x = stage[s].forward(x)   # one batch",
      (c) => `for mb in split(batch, m=${c.m || 4}): forward(mb)  # all F, then all B`,
      (c) => `stash[gpu].append(activations)  # ${c.m || 4} held per GPU`,
      "warmup(p - rank - 1); while mb: forward(); backward()",
      "gpu.chunks = [layers[rank], layers[rank + p]]  # v = 2",
      "backward_input(mb); defer(backward_weight, mb)",
      "overlapped_forward_backward(mb_down, mb_up)  # both ends",
      (c) => `schedule = "${c.sched}"  # bubble vs memory vs params`,
      "pick(schedule, by=[bubble, activations, params, effort])",
    ],
  });
})();
