/* GPU basics: what is inside a GPU (SMs / CUs, lanes, warps, matrix units, occupancy) and how its
   memory ladder hides the long trip to HBM. Chip, SM and memory drawings are self-drawn schematics
   (not to scale); spec numbers come from the linked NVIDIA and AMD pages. Timelines, utilization
   percentages and transaction counts are teaching illustrations and are labelled as such. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    hopper: ["NVIDIA · Hopper architecture in depth (H100 SXM5: GPCs, SMs, cores, Tensor Cores)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    tuning: ["NVIDIA · Hopper tuning guide (warps per SM, registers, L1 / shared memory, L2)", "https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html"],
    best: ["NVIDIA · CUDA C++ Best Practices Guide (memory latency, coalescing, shared memory, local memory)", "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html"],
    model: ["NVIDIA · CUDA programming model (thread blocks, warps, SIMT)", "https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html"],
    advanced: ["NVIDIA · CUDA advanced kernel programming (divergence, warp switching, latency hiding)", "https://docs.nvidia.com/cuda/cuda-programming-guide/03-advanced/advanced-kernel-programming.html"],
    h100: ["NVIDIA · H100 Tensor Core GPU (80 GB, 3.35 TB/s)", "https://www.nvidia.com/en-us/data-center/h100/"],
    mi300: ["AMD · ROCm MI300 microarchitecture (XCDs, CUs, L2)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi300.html"],
    specs: ["AMD · ROCm GPU hardware specifications (wavefront, LDS, L2, VGPR file)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html"],
    hipHw: ["AMD · HIP hardware implementation (CU, SIMDs, MFMA, LDS, latency hiding)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html"],
    hipModel: ["AMD · HIP programming model (SIMT, divergence)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html"],
    cdna3: ["AMD · CDNA 3 architecture white paper (CUs, Matrix Cores, LDS, Infinity Cache)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf"],
    sheet: ["AMD · Instinct MI300X data sheet", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf"],
    mi300x: ["AMD · Instinct MI300X (192 GB, 5.3 TB/s, FP8 vs FP16 peak)", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
  };

  const vendorToggle = { id: "vendor", label: "GPU", options: [["nvidia", "NVIDIA H100"], ["amd", "AMD MI300X"]] };

  /* ================================================= 03 · Inside a GPU: lanes */
  const CORE = {
    nvidia: {
      gpu: "H100 SXM", unit: "SM", units: "SMs", nUnits: 132, unitLong: "streaming multiprocessor (SM)",
      lanes: "16,896", lanesTotal: 16896, laneName: "FP32 CUDA cores", lanesPer: 128,
      warp: "warp", warps: "warps", ws: 32,
      mx: "Tensor Core", mxs: "Tensor Cores", mxTotal: "528", mxTop: "Tensor",
      smemTop: "Shared mem", regBytes: 256 * 1024, kb: "KB", maxWarps: 64,
    },
    amd: {
      gpu: "MI300X", unit: "CU", units: "CUs", nUnits: 304, unitLong: "compute unit (CU)",
      lanes: "19,456", lanesTotal: 19456, laneName: "stream processors", lanesPer: 64,
      warp: "wavefront", warps: "wavefronts", ws: 64,
      mx: "Matrix Core", mxs: "Matrix Cores", mxTotal: "1,216", mxTop: "Matrix",
      smemTop: "LDS", regBytes: 512 * 1024, kb: "KiB", maxWarps: null,
    },
  };
  // Register-file arithmetic for the occupancy step (simplified: no allocation granularity).
  const occ = (c) => {
    const v = CORE[c.vendor];
    const r = Number(c.regs || 64);
    const per = v.ws * r * 4;
    const n = Math.floor(v.regBytes / per);
    return { r, per: per / 1024, n, pct: v.maxWarps ? Math.round(Math.min(n, v.maxWarps) / v.maxWarps * 100) : null };
  };

  // Chip map: 8 groups (GPCs or XCDs) of schematic SM / CU tiles.
  const groupXY = (gi) => [gi < 4 ? 16 : 224, 16 + (gi % 4) * 96];
  const tileXY = (gi, t, amd) => {
    const [gx, gy] = groupXY(gi);
    const cols = amd ? 3 : 4;
    return [gx + 8 + (t % cols) * 38, gy + 8 + Math.floor(t / cols) * 36];
  };
  const TARGETS = [[0, 0], [1, 1], [2, 3], [3, 2], [4, 2], [5, 0], [6, 4], [7, 1]]; // where blocks B0-B7 land
  const QUEUE = [-280, -40];

  function drawCpuGpu(p, c) {
    const v = CORE[c.vendor];
    p.block({ key: "cpu-die", x: 0, y: 0, z: 0, w: 200, d: 200, h: 14, tone: "base", sig: "cpu-die" });
    [[12, 12], [104, 12], [12, 76], [104, 76]].forEach(([x, y], i) => p.block({ key: "cpu-core" + i, x, y, z: 14, w: 84, d: 56, h: 36, tone: "ink", top: "Core", fs: 12, icon: "chip" }));
    p.block({ key: "cpu-cache", x: 12, y: 140, z: 14, w: 176, d: 48, h: 12, tone: "kv", top: "Large cache", fs: 12 });
    const [gx, gy] = p.narrow ? [280, 280] : [240, -240];
    p.block({ key: "gpu-die", x: gx, y: gy, z: 0, w: 200, d: 200, h: 14, tone: "base", sig: "gpu-die", link: 2 });
    for (let r = 0; r < 8; r += 1) for (let k = 0; k < 8; k += 1) {
      p.block({ key: `gl${r}-${k}`, x: gx + 10 + k * 23, y: gy + 10 + r * 23, z: 14, w: 19, d: 19, h: 10, tone: "active" });
    }
    // The CPU hands work to the GPU: a steady stream of launches (click the GPU to zoom in).
    const launchPath = [[100, 100, 40], [gx + 100, gy + 100, 30]];
    p.wire({ key: "cpu-gpu", path: launchPath, state: "flow", sig: "cg" + p.narrow });
    p.flow({ path: launchPath, tone: "active", count: 3, period: 2000 });
    const rounds = Math.ceil(1e6 / v.lanesTotal);
    p.card({ key: "cg-card", corner: "tr", title: "1,000,000 multiply-adds", rows: [["One CPU thread", "1,000,000 in a row"], [v.gpu + " lanes", v.lanes], ["Rounds per lane", "1,000,000 ÷ " + v.lanes + " ≈ " + rounds, true]], sig: "cg" + c.vendor });
    p.pill({ key: "cpu-p", at: [200, 200, 0], dx: p.narrow ? -60 : -30, dy: 56, text: ["CPU: a few big cores", "fast for one thread"], tone: "dark", fs: 13 });
    p.pill({ key: "gpu-p", at: [gx + 200, gy + 200, 0], dx: p.narrow ? 60 : 20, dy: 56, text: ["GPU: many small lanes", v.gpu + ": " + v.lanes + " lanes"], tone: "active", fs: 13, sig: "gpu-p" + c.vendor });
  }

  function drawChip(p, c, launch) {
    const v = CORE[c.vendor], amd = c.vendor === "amd";
    p.block({ key: "die", x: 0, y: 0, z: 0, w: 400, d: 400, h: 14, tone: "base", sig: "die" + c.vendor });
    p.block({ key: "mid", x: 184, y: 16, z: 14, w: 32, d: 368, h: 8, tone: amd ? "base" : "kv", sig: "mid" + c.vendor });
    const hot = new Set(launch ? TARGETS.map(([g, t]) => g + "-" + t) : ["0-0"]);
    for (let gi = 0; gi < 8; gi += 1) {
      const [gx, gy] = groupXY(gi);
      p.block({ key: "grp" + gi, x: gx, y: gy, z: 14, w: 160, d: 80, h: 8, tone: "ink", sig: "grp" + c.vendor });
      for (let t = 0; t < (amd ? 6 : 8); t += 1) {
        const [tx, ty] = tileXY(gi, t, amd);
        const on = hot.has(gi + "-" + t);
        p.block({ key: `sm${gi}-${t}`, x: tx, y: ty, z: 22, w: 32, d: 30, h: on ? 16 : 10, tone: on ? "active" : "work", sig: "t" + on + launch + c.vendor, link: on && !launch ? 4 : undefined });
      }
      if (amd) p.block({ key: "l2-" + gi, x: gx + 124, y: gy + 8, z: 22, w: 28, d: 64, h: 10, tone: "kv" });
    }
    if (!launch) {
      p.pill({ key: "chip-zoom", at: [40, 39, 38], dx: 70, dy: -90, anchor: "start", text: amd ? ["1 CU = 64 lanes", "+ 4 Matrix Cores"] : ["1 SM = 128 FP32 lanes", "+ 4 Tensor Cores"], tone: "active", fs: 13, sig: "zoom" + c.vendor });
      p.card({ key: "chip-card", corner: "tl", title: v.gpu + " by the numbers", rows: amd
        ? [["XCDs × CUs", "8 × 38 = 304"], ["Lanes per CU", "4 SIMD × 16 = 64"], ["Lanes", "304 × 64 = 19,456", true], ["Matrix Cores", "304 × 4 = 1,216"], ["L2", "8 × 4 MB"]]
        : [["GPCs", "8"], ["SMs", "132"], ["Lanes", "132 × 128 = 16,896", true], ["Tensor Cores", "132 × 4 = 528"], ["L2", "50 MB, shared"]], sig: "chip" + c.vendor });
      if (amd) p.pill({ key: "chip-l2", at: [154, 344, 32], dx: -90, dy: 60, anchor: "end", text: ["L2 · 4 MB", "per XCD"], tone: "kv", fs: 13, sig: "l2amd" });
      else p.pill({ key: "chip-l2", at: [200, 384, 22], dx: -90, dy: 60, anchor: "end", text: ["L2 · 50 MB", "shared by all SMs"], tone: "kv", fs: 13, sig: "l2nv" });
      return;
    }
    // Launch: a grid of 8 thread blocks is dealt out to 8 SMs / CUs; every other SM / CU stays idle.
    const [qx, qy] = QUEUE;
    p.block({ key: "queue", x: qx, y: qy, z: 0, w: 160, d: 160, h: 6, tone: "ghost", sig: "queue" });
    for (let k = 0; k < 8; k += 1) {
      const bx = qx + 8 + (k % 3) * 52, by = qy + 8 + Math.floor(k / 3) * 52;
      const sent = true;
      p.block({ key: "tb" + k, x: bx, y: by, z: 6, w: 40, d: 40, h: sent ? 4 : 22, tone: sent ? "ghost" : "weights", top: sent ? null : "B" + k, fs: 11, sig: "tb" + sent });
      if (sent) {
        const [g, t] = TARGETS[k];
        const [tx, ty] = tileXY(g, t, amd);
        p.travel({ path: [[bx + 20, by + 20, 30], [(bx + tx) / 2 + 20, (by + ty) / 2 + 20, 150], [tx + 16, ty + 15, 40]], tone: "active", label: "B" + k, delay: k * 240, duration: 1100, keep: false, r: 12 });
      }
    }
    p.pill({ key: "launch-q", at: [qx + 4, qy + 4, 6], dx: -30, dy: -40, anchor: "end", text: ["kernel<<<8, 256>>>", "8 blocks × 256 threads"], tone: "dark", fs: 13 });
    p.pill({ key: "launch-sm", at: [324, 39, 38], dx: 60, dy: -50, anchor: "start", text: ["1 block → 1 " + v.unit, "stays until it ends"], tone: "active", fs: 13, sig: "launch" + c.vendor });
    const busy = Math.round(8 / v.nUnits * 100);
    p.gauge({ key: "launch-g", at: [200, 384, 14], dx: -40, dy: 60, anchor: "end", value: 8, max: v.nUnits, text: "8/" + v.nUnits, label: v.units + " busy", tone: "stop", sig: "lg" + c.vendor });
    p.card({ key: "launch-card", corner: "tr", title: "Is the GPU full?", rows: [["Blocks in the grid", "8"], [v.units + " on the chip", String(v.nUnits)], [v.units + " busy", "8 ÷ " + v.nUnits + " ≈ " + busy + "%", "stop"], ["Fix", "launch far more blocks than " + v.units, true]], sig: "lc" + c.vendor });
  }

  // One SM / CU, schematic: 4 lane groups (NVIDIA 4 × 32 lanes, AMD 4 SIMDs × 16 lanes), each with a
  // scheduler on the back edge and a matrix unit in front, then the register file and shared memory / LDS.
  const COLX = (i) => 12 + i * 86;
  function drawSM(p, c, mode) {
    const v = CORE[c.vendor], amd = c.vendor === "amd";
    const lanesOn = mode === "warp" || mode === "div" || mode === "recap";
    const mxOn = mode === "mx" || mode === "recap";
    const memOn = mode === "occ" || mode === "recap";
    const div = mode === "div" && c.branch === "div";
    p.block({ key: "sm", x: 0, y: 0, z: 0, w: 360, d: 280, h: 14, tone: "base", sig: "sm" + c.vendor });
    const rows = amd ? 4 : 8, pitch = amd ? 33 : 16.5, depth = amd ? 28 : 13;
    for (let i = 0; i < 4; i += 1) {
      const x = COLX(i);
      p.block({ key: "col" + i, x, y: 12, z: 14, w: 78, d: 162, h: 4, tone: "base", sig: "col" + c.vendor });
      p.block({ key: "sched" + i, x, y: 16, z: 18, w: 78, d: 18, h: 8, tone: "work", dim: !lanesOn && mode !== "recap", sig: "sch" + lanesOn, link: mode === "recap" ? 4 : undefined });
      for (let r = 0; r < rows; r += 1) for (let k = 0; k < 4; k += 1) {
        let tone = "base", dim = true;
        if (mode === "recap") { tone = "active"; dim = false; }
        else if (lanesOn && i === 0) { dim = false; tone = div ? (k % 2 ? "active" : "ghost") : "active"; }
        p.block({ key: `ln${i}-${r}-${k}`, x: x + 2 + k * 19, y: 40 + r * pitch, z: 18, w: 16, d: depth, h: 8, tone, dim });
      }
      p.block({ key: "mx" + i, x, y: 182, z: 14, w: 78, d: 34, h: mxOn ? 20 : 12, tone: "pass", top: v.mxTop, fs: 11, dim: !mxOn, icon: "matrix", link: mode === "recap" ? 6 : undefined });
    }
    p.block({ key: "regs", x: 12, y: 226, z: 14, w: 164, d: 44, h: memOn ? 18 : 10, tone: "kv", top: "Registers", fs: 12, dim: !memOn, icon: "memory", link: mode === "recap" ? 7 : undefined });
    p.block({ key: "smem", x: 184, y: 226, z: 14, w: 164, d: 44, h: memOn ? 18 : 10, tone: "kv", top: v.smemTop, fs: 12, dim: !memOn, icon: "memory", link: mode === "recap" ? 7 : undefined });
  }

  // A row of lanes drawn as small bars (screen space). AMD's 64 threads wrap onto two rows of 32.
  function laneStrip(p, key, x0, y, n, toneOf, label) {
    p.caption({ key: key + "-cap", at: [x0, y - 8], text: label, fs: 12, anchor: "start" });
    for (let i = 0; i < n; i += 1) p.rect({ key: key + i, x: x0 + (i % 32) * 9, y: y + Math.floor(i / 32) * 14, w: 7, h: 12, tone: toneOf(i) });
    return y + Math.ceil(n / 32) * 14;
  }

  function drawCoreStep(p, c) {
    const v = CORE[c.vendor], amd = c.vendor === "amd";
    const x0 = -280;
    if (c.step === 3) {
      drawSM(p, c, "warp");
      laneStrip(p, "ws", x0, -160, v.ws, () => "active", "fma · " + v.ws + " threads");
      const issue = [[51, 26, 30], [51, 168, 28]];
      p.wire({ key: "issue", path: issue, state: "flow", sig: "issue" + c.vendor });
      p.flow({ path: issue, tone: "active", count: 3, period: 1500 });
      p.gauge({ key: "warp-g", at: [12, 16, 26], dx: -60, dy: -40, anchor: "end", value: v.ws, max: v.ws, text: v.ws + "/" + v.ws, label: "threads on", tone: "pass", sig: "wg" + c.vendor });
      p.card({ key: "warp-card", corner: "tr", title: "Block → " + v.warps, rows: [["Threads per block", "256"], [v.warp[0].toUpperCase() + v.warp.slice(1) + " size", String(v.ws)], [v.warps[0].toUpperCase() + v.warps.slice(1) + " per block", "256 ÷ " + v.ws + " = " + 256 / v.ws, true]], sig: "wc" + c.vendor });
      p.pill({ key: "sm-p", at: [51, 25, 26], dx: 170, dy: -40, anchor: "start", text: ["1 instruction →", amd ? "all 64 threads" : "all 32 lanes"], tone: "active", fs: 13, sig: "warp" + c.vendor });
    }
    if (c.step === 4) {
      drawSM(p, c, "div");
      const div = c.branch === "div";
      if (div) {
        const y2 = laneStrip(p, "d1", x0, -170, v.ws, (i) => (i % 2 ? "active" : "track"), "pass 1 · a()");
        laneStrip(p, "d2", x0, y2 + 26, v.ws, (i) => (i % 2 ? "track" : "kv"), "pass 2 · b()");
      } else {
        laneStrip(p, "d1", x0, -150, v.ws, () => "active", "1 pass · a()");
      }
      const half = v.ws / 2;
      p.gauge({ key: "div-g", at: [12, 16, 26], dx: -60, dy: -30, anchor: "end", value: div ? 50 : 100, label: "lane use", tone: div ? "stop" : "pass", sig: "dg" + div });
      p.card({ key: "div-card", corner: "tr", title: "Cost of the branch", rows: div
        ? [["Pass 1 · a()", half + " of " + v.ws + " lanes"], ["Pass 2 · b()", half + " of " + v.ws + " lanes"], ["Lane use", v.ws + " ÷ " + 2 * v.ws + " = 50%", "stop"]]
        : [["Passes", "1"], ["Active lanes", v.ws + " of " + v.ws], ["Lane use", "100%", true]], sig: "dc" + div + c.vendor });
      p.pill({ key: "sm-p", at: [51, 25, 26], dx: 170, dy: -40, anchor: "start", text: div ? ["odd lanes: a()", "even lanes masked"] : ["all lanes agree", "every lane busy"], tone: div ? "stop" : "pass", fs: 13, sig: "div" + div + c.vendor });
    }
    if (c.step === 5) {
      drawSM(p, c, "mx");
      const y = -170;
      [["A", 0, "kv"], ["B", 70, "kv"], ["C", 140, "ink"], ["D", 210, "active"]].forEach(([t, dx, tone]) => p.rect({ key: "mm-" + t, x: x0 + dx, y, w: 44, h: 44, tone, text: t, fs: 14 }));
      [["×", 57], ["+", 127], ["=", 197]].forEach(([t, dx], i) => p.caption({ key: "mm-op" + i, at: [x0 + dx, y + 29], text: t, fs: 18, tone: "strong" }));
      p.caption({ key: "mm-cap", at: [x0, y - 10], text: "one tile per instruction", fs: 12, anchor: "start" });
      const feed = [[150, 248, 30], [51, 199, 36]];
      p.wire({ key: "mx-feed", path: feed, state: "kv", sig: "feed" + c.vendor });
      p.flow({ path: feed, tone: "kv", count: 3, period: 1400 });
      p.travel({ path: [[51, 199, 34], [94, 248, 26]], tone: "active", label: "D", delay: 900, duration: 900, keep: false, r: 11 });
      p.card({ key: "mx-card", corner: "tr", title: amd ? "One MFMA instruction" : "Why FP8 feeds faster", rows: amd
        ? [["Tile", "16 × 16, inner 4"], ["Accumulate", "FP16 in, FP32 out", true], ["Plain lane", "1 per thread"], ["FP8 vs FP16 peak", "2.61 vs 1.3 PF"]]
        : [["BF16 value", "2 bytes"], ["FP8 value", "1 byte"], ["FP8 throughput", "2× FP16 / BF16", true], ["Tensor Cores", "132 × 4 = 528"]], sig: "mc" + c.vendor });
      p.pill({ key: "sm-p", at: [348, 212, 34], dx: 30, dy: 70, anchor: "start", text: amd ? ["4 Matrix Cores / CU", "1,216 per MI300X"] : ["4 Tensor Cores / SM", "528 per H100 SXM"], tone: "pass", fs: 13, sig: "mx" + c.vendor });
    }
    if (c.step === 6) {
      drawSM(p, c, "occ");
      const o = occ(c);
      const n = o.n, cw = 288 / n;
      p.caption({ key: "oc-cap1", at: [x0, -178], text: `${n} ${amd ? "waves" : "warps"} × ${o.per} ${v.kb}`, fs: 12, anchor: "start", sig: "oc1" + n + c.vendor });
      for (let i = 0; i < n; i += 1) p.rect({ key: "oc-r" + i, x: x0 + i * cw, y: -170, w: cw - 2, h: 16, tone: i % 2 ? "kv" : "ink" });
      if (!amd) {
        laneStrip(p, "oc-s", x0, -118, 64, (i) => (i < Math.min(n, 64) ? "active" : "track"), `warp slots ${Math.min(n, 64)}/64`);
      } else {
        p.caption({ key: "oc-s-cap", at: [x0, -126], text: "LDS: 2 × 32 KB", fs: 12, anchor: "start" });
        p.rect({ key: "oc-l0", x: x0, y: -118, w: 142, h: 20, tone: "kv", text: "32 KB", fs: 12 });
        p.rect({ key: "oc-l1", x: x0 + 146, y: -118, w: 142, h: 20, tone: "kv", text: "32 KB", fs: 12 });
      }
      if (!amd) p.gauge({ key: "occ-g", at: [16, 266, 32], dx: -20, dy: 120, anchor: "end", value: o.pct, label: "occupancy", tone: "kv", sig: "og" + o.r });
      p.card({ key: "occ-card", corner: "tr", title: "Register budget", rows: amd
        ? [["VGPR file per CU", "512 KiB"], ["Per wavefront", "64 × " + o.r + " × 4 B = " + o.per + " KiB"], ["Wavefronts that fit", "512 ÷ " + o.per + " = " + o.n, true], ["LDS per CU", "64 KB = 2 × 32 KB"]]
        : [["Register file per SM", "64K × 4 B = 256 KB"], ["Per warp", "32 × " + o.r + " × 4 B = " + o.per + " KB"], ["Warps that fit", "256 ÷ " + o.per + " = " + o.n, true], ["Occupancy", o.n + " ÷ 64 = " + o.pct + "%", o.pct < 50 ? "stop" : "work"]], sig: "oc" + o.r + c.vendor });
      p.pill({ key: "sm-p", at: [16, 266, 32], dx: -20, dy: 70, anchor: "end", text: [o.r + " regs / thread", "→ " + n + " " + (amd ? "waves" : "warps") + " fit"], tone: "kv", fs: 13, sig: "occ" + o.r + c.vendor });
    }
    if (c.step === 7) {
      drawSM(p, c, "recap");
      p.card({ key: "rc-card", corner: "tl", title: v.gpu + " at a glance", rows: amd
        ? [["CUs × lanes", "304 × 64 = 19,456"], ["Wavefront", "64 threads"], ["Matrix Cores", "1,216"], ["VGPRs per CU", "512 KiB"], ["LDS per CU", "64 KB"]]
        : [["SMs × lanes", "132 × 128 = 16,896"], ["Warp", "32 threads"], ["Tensor Cores", "528"], ["Registers per SM", "256 KB"], ["Max warps per SM", "64"]], sig: "rcc" + c.vendor });
      p.pill({ key: "sm-p", at: [51, 25, 26], dx: 170, dy: -40, anchor: "start", text: [amd ? "wave = 64 threads" : "warp = 32 threads", "one instruction"], tone: "active", fs: 13, sig: "rcw" + c.vendor });
      p.pill({ key: "rc-mx", at: [348, 212, 34], dx: 30, dy: 70, anchor: "start", text: [v.mxs, "carry the GEMMs"], tone: "pass", fs: 13, sig: "rcm" + c.vendor });
      p.pill({ key: "rc-mem", at: [16, 266, 32], dx: -20, dy: 70, anchor: "end", text: ["registers + " + (amd ? "LDS" : "shared"), "cap resident " + (amd ? "waves" : "warps")], tone: "kv", fs: 13, sig: "rcr" + c.vendor });
    }
  }

  L["gpu-cores"] = {
    id: "gpu-cores",
    title: "Inside a GPU: thousands of small lanes",
    goal: "Go from intuition to mechanism: why a GPU has thousands of simple lanes, how a kernel's blocks reach SMs (CUs), how warps run in lockstep, why branches and registers matter, and what Tensor / Matrix Cores add.",
    viewBox: (c) => (c.step === 0 ? "-260 -190 920 530" : c.step <= 2 ? "-480 -250 960 670" : c.step === 7 ? "-460 -230 900 590" : "-330 -230 840 590"),
    compactViewBox: (c) => (c.step === 0 ? "-240 -90 480 620" : c.step <= 2 ? "-380 -250 760 690" : "-290 -230 640 590"),
    legend: [["Lanes (busy)", "#a84028"], ["SM / CU · scheduler", "#a87a25"], ["Tensor / Matrix Cores", "#2e7556"], ["Registers · shared · cache", "#356283"]],
    toggles: [
      vendorToggle,
      { id: "branch", label: "Branch", steps: [4], options: [["uniform", "Uniform"], ["div", "Divergent"]] },
      { id: "regs", label: "Registers", steps: [6], options: [["64", "64 per thread"], ["128", "128 per thread"]] },
    ],
    steps: [
      {
        name: "CPU vs GPU",
        tag: "Intuition",
        title: "A CPU has a few big cores; a GPU has thousands of small lanes",
        copy: "Picture a kitchen: a CPU is a few expert chefs who can each cook any dish quickly on their own, while a GPU is a long canteen line of cooks who all make the same move at the same moment, each on their own plate. A CPU core spends its chip area on large caches and control logic so one thread finishes as soon as possible (low latency); a GPU spends it on many simple arithmetic lanes so a huge batch of similar work finishes fast overall (high throughput). AI math is exactly that kind of batch: the same multiply-add over millions of numbers.",
        note: (c) => ["Real counts", (c.vendor === "amd" ? "MI300X has 19,456 stream processors." : "H100 SXM has 16,896 FP32 CUDA cores.") + " The drawing is schematic (64 cubes stand for thousands of lanes), and the 1,000,000 multiply-adds in the card are an illustrative workload. Click the GPU to zoom in."],
      },
      {
        name: "Chip map",
        tag: "Hierarchy",
        title: (c) => (c.vendor === "amd" ? "MI300X: 8 XCDs → 304 CUs → 64 lanes each" : "H100: 8 GPCs → 132 SMs → 128 lanes each"),
        copy: (c) => (c.vendor === "amd"
          ? "MI300X is built from 8 accelerator complex dies (XCDs). Each XCD has 40 compute units (CUs), 38 of them enabled, and they share one 4 MB L2 cache: 8 × 38 = 304 CUs. A CU holds 64 stream processors (4 SIMD units × 16 lanes), 4 Matrix Cores, a register file and 64 KB of local data share (LDS); 304 × 64 = 19,456 lanes. The CU is the unit you reason about: work is scheduled onto CUs, and each has its own fast memory."
          : "H100 SXM groups 132 streaming multiprocessors (SMs) into 8 GPU processing clusters (GPCs), all sharing a 50 MB L2 cache. Each SM holds 128 FP32 CUDA cores, 4 Tensor Cores, a register file and shared memory; 132 × 128 = 16,896 lanes. The SM is the unit you reason about: work is scheduled onto SMs, and each SM has its own fast memory."),
        note: (c) => ["Schematic", c.vendor === "amd" ? "Six CU tiles are drawn per XCD; each real XCD has 38 active CUs (2 more are disabled for yield). Positions are not to scale." : "Eight SM tiles are drawn per GPC; the real chip has 132 SMs in total. Positions are not to scale."],
      },
      {
        name: "Launch",
        tag: "Kernel launch",
        title: (c) => `A kernel launch deals thread blocks out to ${CORE[c.vendor].units}; 8 blocks leave most of them idle`,
        copy: (c) => {
          const u = CORE[c.vendor].unit;
          const n = CORE[c.vendor].nUnits;
          return `A kernel is the function you run on the GPU; it is launched over a grid of thread blocks, here 8 blocks of 256 threads. The hardware hands each block to an ${u} with room for it, and all threads of that block run on that one ${u} until it finishes, which is why they can share its ${c.vendor === "amd" ? "LDS" : "shared memory"} and synchronize. The problem: 8 blocks keep only 8 of ${n} ${u}s busy. The fix is a grid of thousands of blocks; those that do not fit yet wait and start as earlier ones finish, so the same code fills a small GPU or a huge one.`;
        },
        note: (c) => ["Interview detail", c.vendor === "amd" ? "Order is not guaranteed: AMD notes the same kernel can be spread across CUs differently on each launch, so blocks must not depend on each other. 8 × 256 is an example size." : "Order is not guaranteed: “There is no guarantee of scheduling between thread blocks”, so blocks must not depend on each other. 8 × 256 is an example size."],
      },
      {
        name: "Warps",
        tag: "SIMT",
        title: (c) => (c.vendor === "amd" ? "64 threads form a wavefront; one instruction drives them all" : "32 threads form a warp; one instruction drives all 32 lanes"),
        copy: (c) => (c.vendor === "amd"
          ? "Inside the CU, a block's threads are grouped into wavefronts of 64 (AMD's HIP documents also call them warps). The wavefront is the real unit of execution: the scheduler issues one instruction and it is applied to all 64 threads, each on its own data. A 256-thread block is therefore 4 wavefronts. Think of the canteen line hearing one call, “chop”, and every cook chopping their own onion."
          : "Inside the SM, a block's threads are grouped into warps of 32 consecutive threads. The warp is the real unit of execution: a warp scheduler issues one instruction and all 32 lanes perform it at the same time, each on its own data (SIMT: single instruction, multiple threads). A 256-thread block is therefore 8 warps. Think of the canteen line hearing one call, “chop”, and every cook chopping their own onion."),
        note: (c) => (c.vendor === "amd"
          ? ["Wave size", "AMD documents warps of “32 (RDNA) or 64 (CDNA) threads”. MI300X is CDNA 3, so code ported from CUDA that assumes 32 must be checked."]
          : ["Official wording", "“A warp executes the kernel code in a Single-Instruction Multiple-Threads (SIMT) paradigm.” (CUDA programming guide)"]),
      },
      {
        name: "Divergence",
        tag: "Branches",
        title: (c) => (c.branch === "div" ? "Different paths: the warp runs both, half the lanes wait" : "Same path: every lane does useful work"),
        copy: (c) => {
          const v = CORE[c.vendor];
          return c.branch === "div"
            ? `Here odd lanes take a() and even lanes take b(). The ${v.warp} has only one instruction stream, so it runs a() with the even lanes switched off, then b() with the odd lanes switched off. Each pass uses half the lanes, so the branch costs the time of both paths at 50% lane utilization. Branching on data that differs between neighbouring threads is the classic way to waste a GPU.`
            : `If every thread in the ${v.warp} takes the same side of an if, it issues a single stream of instructions and all ${v.ws} threads stay busy. Branches are fine on a GPU as long as threads in the same ${v.warp} agree; different ${v.warps} may take different paths freely.`;
        },
        note: (c) => (c.vendor === "amd"
          ? ["Official wording", "“ALUs still process the full warp, but the result for divergent threads is masked out.” (HIP docs) The odd/even split (half the lanes per pass) is an illustrative example."]
          : ["Official wording", "“The warp executes each branch path taken, disabling threads that are not on that path.” (CUDA) The odd/even split (half the lanes per pass) is an illustrative example."]),
      },
      {
        name: "Matrix units",
        tag: "Tensor / Matrix Cores",
        title: (c) => `${CORE[c.vendor].mxs} do a small matrix multiply per instruction`,
        copy: (c) => (c.vendor === "amd"
          ? "A plain lane does one multiply-add per thread per instruction. A Matrix Core multiplies two small matrix tiles and adds an accumulator, D = A × B + C, in one MFMA instruction; for example v_mfma_f32_16x16x4f16 takes a 16 × 16 tile with inner dimension 4, FP16 inputs and FP32 accumulation. MI300X has 4 per CU, 1,216 in total. Neural networks are mostly large matrix multiplies (GEMMs in linear layers and attention), so libraries cut them into tiles for the Matrix Cores, and that is where most AI FLOPS come from."
          : "A plain lane does one multiply-add per thread per instruction. A Tensor Core multiplies two small matrix tiles and adds an accumulator, D = A × B + C, as one matrix multiply-accumulate (MMA) operation. H100 SXM has 4 per SM, 528 in total. Neural networks are mostly large matrix multiplies (GEMMs in linear layers and attention), so libraries cut them into tiles for the Tensor Cores, and that is where most AI FLOPS come from."),
        note: (c) => (c.vendor === "amd"
          ? ["Why lower precision", "MI300X peak: 2.61 PFLOPs FP8 vs 1.3 PFLOPs FP16 (AMD product page). Narrower numbers move fewer bytes and fit more values into each instruction."]
          : ["Why lower precision", "NVIDIA: FP8 “halves data storage requirements and doubles throughput compared to FP16 or BF16.” Narrower numbers move fewer bytes and fit more values into each instruction."]),
      },
      {
        name: "Occupancy",
        tag: "Resources",
        title: (c) => `Registers and ${c.vendor === "amd" ? "LDS" : "shared memory"} decide how many ${CORE[c.vendor].warps} can live on an ${CORE[c.vendor].unit}`,
        copy: (c) => {
          const o = occ(c);
          return c.vendor === "amd"
            ? `Every resident wavefront keeps its own registers in the CU's 512 KiB vector register (VGPR) file. At ${o.r} VGPRs per thread one wavefront needs 64 × ${o.r} × 4 B = ${o.per} KiB, so the register file holds at most ${o.n} wavefronts. LDS is shared per block: with 64 KB per CU, blocks that use 32 KB each leave room for only two. More resident wavefronts give the scheduler more choices while others wait on memory (see GPU memory: hiding the wait).`
            : `Every resident warp keeps its own registers in the SM's 256 KB register file (64K 32-bit registers). At ${o.r} registers per thread one warp needs 32 × ${o.r} × 4 B = ${o.per} KB, so at most ${o.n} warps fit: ${o.pct}% of the 64-warp maximum, the SM's occupancy. Shared memory (up to 228 KB per SM) limits blocks the same way. More resident warps give the scheduler more choices while others wait on memory (see GPU memory: hiding the wait).`;
        },
        note: (c) => (c.vendor === "amd"
          ? ["Simplified arithmetic", "Ignores allocation granularity and other limits. AMD's HIP documentation gives up to 10 wavefronts per pool (8 on CDNA 2), so in theory up to 40 per CU; no percentage is shown here. The 32 KB LDS blocks are an example."]
          : ["Simplified arithmetic", "Ignores allocation granularity and other limits. Higher is not always faster: NVIDIA notes lower occupancy leaves more registers per thread and less spilling."]),
      },
      {
        name: "Recap",
        tag: "Summary",
        title: "From chip to lane: the throughput machine",
        copy: (c) => {
          const v = CORE[c.vendor];
          return `A GPU is many ${v.units}, each with many simple lanes. A kernel's blocks are dealt out to ${v.units}, split into ${v.warps} of ${v.ws}, and each ${v.warp} runs one instruction across its lanes; divergent branches leave lanes idle. ${v.mxs} carry the GEMMs that dominate AI, and registers plus ${c.vendor === "amd" ? "LDS" : "shared memory"} decide how many ${v.warps} can be resident at once.`;
        },
        note: ["One-line pitch", "Keep thousands of threads in flight, keep each warp on one path, and feed the matrix units."],
      },
    ],
    status: (c) => {
      const v = CORE[c.vendor];
      return [
        "CPU: few big cores · GPU: many lanes",
        v.gpu + " · chip → " + v.units + " → lanes",
        "Grid of 8 blocks → " + v.units,
        "1 " + v.warp + " = " + v.ws + " threads, 1 instruction",
        c.branch === "div" ? "Divergent branch · 2 passes" : "Uniform branch · 1 pass",
        v.mxs + " · D = A × B + C",
        "Occupancy · " + occ(c).n + " " + v.warps + " fit",
        "Recap · " + v.gpu,
      ][c.step];
    },
    draw(p, c) {
      if (c.step === 0) return drawCpuGpu(p, c);
      if (c.step <= 2) return drawChip(p, c, c.step === 2);
      return drawCoreStep(p, c);
    },
    readouts(c) {
      const v = CORE[c.vendor], amd = c.vendor === "amd", o = occ(c), div = c.branch === "div";
      const now = [
        "Few big cores vs many lanes",
        amd ? "8 XCDs × 38 CUs" : "8 GPCs · 132 SMs",
        amd ? "8 of 304 CUs busy" : "8 of 132 SMs busy",
        "1 instruction · " + v.ws + " threads",
        div ? "Lane use 50% (illustrative)" : "Lane use 100%",
        v.mxTotal + " " + v.mxs,
        o.n + " " + (amd ? "waves fit (registers)" : `warps resident (${o.pct}%)`),
        "Lanes · warps · matrix units",
      ][c.step];
      const detail = [
        "CPU: latency · GPU: throughput",
        amd ? "304 CUs × 64 = 19,456 lanes" : "132 SMs × 128 = 16,896 lanes",
        "8 blocks → 8 of " + v.nUnits + " " + v.units + " busy (example)",
        amd ? "256-thread block = 4 wavefronts" : "256-thread block = 8 warps",
        div ? "2 passes: a() then b(), half the lanes masked" : "1 pass, all lanes active",
        amd ? "FP8 2.61 vs FP16 1.3 PFLOPs (peak)" : "FP8 doubles throughput vs FP16 / BF16",
        `${v.ws} × ${o.r} × 4 B = ${o.per} ${v.kb} per ${v.warp} → ${o.n}`,
        "Blocks → " + v.units + " → " + v.warps + " → lanes",
      ][c.step];
      return [
        ["Now", now, c.step === 4 && div ? "stop" : c.step === 4 ? "pass" : null],
        ["Compute units", amd ? "304 CUs · 8 XCDs × 38" : "132 SMs · 8 GPCs"],
        ["Lanes", amd ? "19,456 stream processors" : "16,896 FP32 CUDA cores"],
        ["Per SM / CU", amd ? "64 lanes · 4 Matrix Cores · 64 KB LDS" : "128 lanes · 4 Tensor Cores · 256 KB registers"],
        ["Thread group", amd ? "wavefront = 64 threads" : "warp = 32 threads · max 64 warps / SM"],
        ["This step", detail, "log"],
      ];
    },
    quiz: [
      {
        q: "A warp of 32 threads reaches if (lane % 2) a(); else b();. What does the hardware do?",
        options: ["Runs a() and then b(), masking half the lanes in each pass", "Splits the warp into two new warps that run at the same time on the same lanes", "Runs only a(), because the first branch wins"],
        answer: 0,
        why: "A warp has one instruction stream. Divergent paths run one after another with the inactive lanes masked, so both paths cost time at half the lane utilization.",
      },
      {
        q: "An H100 kernel uses 128 registers per thread. Ignoring other limits, how many warps fit in one SM's 256 KB register file?",
        options: ["16 warps (25% of the 64-warp maximum)", "64 warps", "128 warps"],
        answer: 0,
        why: "One warp needs 32 × 128 × 4 B = 16 KB; 256 KB ÷ 16 KB = 16 warps, a quarter of the 64 an SM can hold.",
      },
    ],
    sources: [SRC.hopper, SRC.tuning, SRC.model, SRC.advanced, SRC.best, SRC.mi300, SRC.specs, SRC.hipHw, SRC.hipModel, SRC.cdna3, SRC.mi300x],
  };

  /* ================================================= 04 · GPU memory: hiding the wait */
  const MEM = {
    nvidia: {
      gpu: "H100 SXM", unit: "SM", warp: "warp", warps: "warps", ws: 32, kb: "KB",
      regTop: "Registers", smemTop: "Shared + L1", smem: "shared memory",
      regs: "256 KB per SM", smemSize: "≤ 228 KB shared / SM", l2: "50 MB", hbm: "80 GB", bw: "3.35 TB/s", stacks: 5,
    },
    amd: {
      gpu: "MI300X", unit: "CU", warp: "wavefront", warps: "wavefronts", ws: 64, kb: "KiB",
      regTop: "VGPRs", smemTop: "LDS + L1", smem: "LDS",
      regs: "512 KiB per CU", smemSize: "64 KB LDS per CU", l2: "4 MB per XCD", hbm: "192 GB", bw: "5.3 TB/s", stacks: 8,
    },
  };
  const panelStep = (c) => c.step === 5 || c.step === 6;

  function memLayout(p, c) {
    const amd = c.vendor === "amd";
    let pos;
    if (panelStep(c)) pos = p.narrow ? { sm: [-90, 230], hbm: [110, 380] } : { sm: [-250, 140], hbm: [250, 140] };
    else if (!p.narrow) pos = amd ? { sm: [-320, -50], l2: [-90, 30], ic: [110, 100], hbm: [330, 180] } : { sm: [-250, -20], l2: [-10, 70], hbm: [250, 160] };
    else pos = amd ? { sm: [-80, -70], l2: [120, 60], ic: [-90, 180], hbm: [100, 310] } : { sm: [-80, -70], l2: [120, 70], hbm: [-30, 240] };
    const size = { sm: [160, 160, 20], l2: [120, 120, 30], ic: [120, 120, 40], hbm: [160, 160, 12] };
    const out = {};
    for (const k of Object.keys(pos)) {
      const [w, d, h] = size[k];
      out[k] = p.snapStation(S.place(pos[k][0], pos[k][1], w, d, h));
    }
    return out;
  }

  // Station anchors (ground points) for wires, packets and callouts.
  const anchor = {
    regs: (F) => [F.sm.x + 80, F.sm.y + 80, 36],
    smem: (F) => [F.sm.x + 80, F.sm.y + 128, 36],
    lane: (F, i) => [F.sm.x + 27 + i * 36, F.sm.y + 31, 38],
    l2: (F) => [F.l2.x + 60, F.l2.y + 60, 34],
    ic: (F) => [F.ic.x + 60, F.ic.y + 60, 44],
    hbm: (F) => [F.hbm.x + 80, F.hbm.y + 80, 40],
    // Callout anchors at the ends of blocks, so leader lines never cross a block's own label.
    regsEdge: (F) => [F.sm.x + 16, F.sm.y + 66, 32],
    smemEdge: (F) => [F.sm.x + 16, F.sm.y + 112, 32],
    smFront: (F) => [F.sm.x + 156, F.sm.y + 156, 8],
    l2Back: (F) => [F.l2.x + 10, F.l2.y + 10, 30],
    icBack: (F) => [F.ic.x + 10, F.ic.y + 10, 40],
  };
  const ladder = (F) => [anchor.smem(F), ...(F.l2 ? [anchor.l2(F)] : []), ...(F.ic ? [anchor.ic(F)] : []), anchor.hbm(F)];

  function drawStations(p, c, F, focus) {
    const v = MEM[c.vendor], amd = c.vendor === "amd";
    const dim = (k) => Boolean(focus) && !focus.includes(k);
    const s = F.sm;
    p.block({ key: "m-sm", x: s.x, y: s.y, z: 0, w: 160, d: 160, h: 20, tone: "base", label: ["One " + v.unit], fs: 11, sig: "m-sm" + c.vendor });
    for (let i = 0; i < 4; i += 1) p.block({ key: "m-lane" + i, x: s.x + 12 + i * 36, y: s.y + 12, z: 20, w: 30, d: 38, h: 14, tone: "active", dim: dim("lanes"), icon: "lane" });
    p.block({ key: "m-regs", x: s.x + 12, y: s.y + 62, z: 20, w: 136, d: 36, h: focus && focus.includes("regs") ? 20 : 12, tone: "work", top: v.regTop, fs: 12, dim: dim("regs"), link: c.step === 1 ? undefined : 2 });
    p.block({ key: "m-smem", x: s.x + 12, y: s.y + 108, z: 20, w: 136, d: 40, h: focus && focus.includes("smem") ? 20 : 12, tone: "pass", top: v.smemTop, fs: 12, dim: dim("smem"), link: c.step === 2 ? undefined : 3 });
    if (F.l2) {
      const b = F.l2;
      if (amd) {
        p.block({ key: "m-l2", x: b.x, y: b.y, z: 0, w: 120, d: 120, h: 16, tone: "base", label: ["L2 × 8"], fs: 11, dim: dim("l2"), sig: "m-l2a" + dim("l2"), link: c.step === 3 ? undefined : 4 });
        for (let i = 0; i < 8; i += 1) p.block({ key: "m-l2s" + i, x: b.x + 8 + (i % 2) * 54, y: b.y + 8 + Math.floor(i / 2) * 27, z: 16, w: 50, d: 23, h: 14, tone: "ink", dim: dim("l2") });
      } else {
        p.block({ key: "m-l2", x: b.x, y: b.y, z: 0, w: 120, d: 120, h: 30, tone: "ink", top: "L2", fs: 13, dim: dim("l2"), sig: "m-l2n" + dim("l2"), icon: "db", link: c.step === 3 ? undefined : 4 });
      }
    }
    if (F.ic) p.block({ key: "m-ic", x: F.ic.x, y: F.ic.y, z: 0, w: 120, d: 120, h: 40, tone: "ink", top: "Inf. Cache", fs: 11, dim: dim("ic"), icon: "db", link: c.step === 3 ? undefined : 4 });
    const h = F.hbm;
    p.block({ key: "m-hbm", x: h.x, y: h.y, z: 0, w: 160, d: 160, h: 12, tone: "base", label: ["HBM3"], fs: 11, dim: dim("hbm"), sig: "m-hbm" + c.vendor + dim("hbm"), link: c.step === 4 ? undefined : 5 });
    const cols = amd ? 4 : 3, sw = amd ? 30 : 40, sp = amd ? 36 : 48;
    for (let i = 0; i < v.stacks; i += 1) {
      // The stacks are real HBM packages, drawn as sprites on the HBM base (which stays a block for the floor checks).
      p.sprite({ key: "m-st" + i, kind: "hbm", x: h.x + 10 + (i % cols) * sp, y: h.y + 12 + Math.floor(i / cols) * 74, z: 12, w: sw, d: 60, h: 46, tone: "kv", dim: dim("hbm"), state: dim("hbm") ? "idle" : "busy" });
    }
  }

  function drawTimeline(p, c, x0, y0, W) {
    const v = MEM[c.vendor], many = c.warps === "8", n = many ? 8 : 1;
    const T = 480, k = W / T, rowH = 13, gap = 5;
    p.caption({ key: "tl-h", at: [x0, y0 - 12], text: many ? `8 ${v.warps} · time →` : `1 ${v.warp} · time →`, fs: 13, anchor: "start", tone: "strong", sig: "tlh" + n + c.vendor });
    for (let i = 0; i < n; i += 1) {
      const y = y0 + i * (rowH + gap);
      for (let j = 0; j < 2; j += 1) {
        const s = i * 40 + j * 320;
        if (s >= T) break;
        p.rect({ key: `tl-c${i}-${j}`, x: x0 + s * k, y, w: Math.min(40, T - s) * k - 1, h: rowH, tone: "active" });
        const ws = s + 40;
        if (ws < T) p.rect({ key: `tl-w${i}-${j}`, x: x0 + ws * k, y, w: (Math.min(ws + 280, T) - ws) * k - 1, h: rowH, tone: "track" });
      }
    }
    const yb = y0 + n * (rowH + gap) + 26;
    p.caption({ key: "tl-b", at: [x0, yb - 8], text: many ? "lanes busy · always" : "lanes busy · rarely", fs: 12, anchor: "start", tone: many ? "pass" : "stop", sig: "tlb" + n });
    p.rect({ key: "tl-idle", x: x0, y: yb, w: W, h: 14, tone: "track" });
    const busy = many ? [[0, T]] : [[0, 40], [320, 360]];
    busy.forEach(([a, b], i) => p.rect({ key: "tl-busy" + i, x: x0 + a * k, y: yb, w: (b - a) * k - 1, h: 14, tone: "ink", sig: "busy" + n + i }));
    p.caption({ key: "tl-key", at: [x0, yb + 36], text: "red: compute · dashed: waiting on memory", fs: 12, anchor: "start" });
  }

  function drawCoalesce(p, c, x0, y0, W) {
    const v = MEM[c.vendor], n = v.ws, strided = c.access === "strided";
    const cw = W / n;
    const seg = (i) => (strided ? i : Math.floor(i / 8));
    const touched = strided ? n : n / 8;
    p.caption({ key: "co-h", at: [x0, y0 - 12], text: `one ${v.warp} · ${n} lanes`, fs: 13, anchor: "start", tone: "strong", sig: "coh" + c.vendor });
    const y1 = y0 + 92;
    for (let i = 0; i < n; i += 1) {
      p.rect({ key: "co-l" + i, x: x0 + i * cw, y: y0, w: cw - 2, h: 12, tone: "active" });
      p.rect({ key: "co-m" + i, x: x0 + i * cw, y: y1, w: cw - 2, h: 14, tone: (strided || i < touched) ? "kv" : "track", sig: "m" + (strided || i < touched) });
      const ux = x0 + i * cw + cw / 2 - 1, mx = x0 + seg(i) * cw + cw / 2 - 1;
      p.wire({ key: "co-w" + i, path: [[...S.iso(ux, y0 + 13), 0], [...S.iso(mx, y1 - 1), 0]], state: "soft", sig: "w" + c.access });
    }
    p.caption({ key: "co-m-cap", at: [x0, y1 + 34], text: "memory segments", fs: 12, anchor: "start" });
    p.caption({ key: "co-n", at: [x0 + W, y1 + 34], text: touched + " transactions", fs: 13, anchor: "end", tone: strided ? "stop" : "pass", sig: "con" + touched });
  }

  function drawMemStep(p, c) {
    const v = MEM[c.vendor], amd = c.vendor === "amd";
    const F = memLayout(p, c);
    const focus = [["lanes", "regs", "smem", "l2", "ic", "hbm"], ["lanes", "regs"], ["lanes", "smem"], ["smem", "l2", "ic"], ["hbm"], ["lanes", "regs", "hbm"], ["lanes", "smem", "hbm"], null][c.step];
    // The path down the ladder (SM, L2, Infinity Cache, HBM) runs under the stations.
    const chain = ladder(F);
    const flowOn = [false, false, false, true, true, true, true, false][c.step];
    p.wire({ key: "m-path", path: chain, state: flowOn ? "kv" : "idle", width: "wide", sig: "path" + c.step + c.vendor });
    drawStations(p, c, F, focus);
    if (c.step === 0 || c.step === 4) p.flow({ path: chain.slice().reverse(), tone: "kv", count: 4, period: c.step === 4 ? 2600 : 2200 });
    const up = -110;
    if (c.step === 0) {
      p.card({ key: "m-card", corner: "tr", title: v.gpu + " memory ladder", rows: amd
        ? [["VGPRs (drawer)", "512 KiB / CU"], ["LDS (shelf)", "64 KB / CU"], ["L2 (store room)", "4 MB / XCD"], ["Infinity Cache", "256 MB"], ["HBM3 (warehouse)", "192 GB · 5.3 TB/s", "kv"]]
        : [["Registers (drawer)", "256 KB / SM"], ["L1 + shared (shelf)", "256 KB / SM"], ["L2 (store room)", "50 MB / chip"], ["HBM3 (warehouse)", "80 GB · 3.35 TB/s", "kv"]], sig: "mc0" + c.vendor });
      p.pill({ key: "m-p-sm", at: anchor.regsEdge(F), dx: -40, dy: up, anchor: "end", text: ["small · fast", "private"], tone: "dark", fs: 13, sig: "s0" });
      p.pill({ key: "m-p-hbm", at: [F.hbm.x + 160, F.hbm.y + 160, 12], dx: -20, dy: 70, anchor: "end", text: ["big · far", "shared by all"], tone: "kv", fs: 13, sig: "h0" });
    }
    if (c.step === 1) {
      p.pill({ key: "m-p-sm", at: anchor.regsEdge(F), dx: -40, dy: up, anchor: "end", text: ["private per thread", v.regs], tone: "dark", fs: 13, sig: "s1" + c.vendor });
      const from = [F.sm.x + 144, F.sm.y + 80, 40], to = anchor.hbm(F);
      const spill = [from, [from[0], from[1], 120], [to[0], to[1], 120], to];
      p.wire({ key: "m-spill", path: spill, state: "stop", sig: "spill" });
      p.travel({ path: spill, tone: "stop", label: "spill", duration: 1600, keep: false, r: 12 });
      p.pill({ key: "m-p-hbm", at: anchor.hbm(F), dx: 40, dy: up + 20, anchor: "start", text: amd ? ["spill → off-chip", "memory: slow"] : ["spill → local memory", "off-chip: slow"], tone: "stop", fs: 13, sig: "h1" + c.vendor });
      p.card({ key: "m-card", corner: "tr", title: "Registers per thread", rows: amd
        ? [["VGPR file per CU", "512 KiB"], ["32-bit slots", "131,072"], ["At 64 per thread", "2,048 threads", true], ["Need more?", "fewer waves, or spills", "stop"]]
        : [["Registers per SM", "64K × 32-bit"], ["Max threads per SM", "2,048"], ["Budget at full load", "64K ÷ 2,048 = 32", true], ["Need more?", "fewer warps, or spills", "stop"]], sig: "mc1" + c.vendor });
    }
    if (c.step === 2) {
      const [hx, hy] = anchor.hbm(F);
      p.travel({ path: chain.slice().reverse(), tone: "kv", label: "x", duration: 1200, keep: false, r: 11 });
      for (let i = 0; i < 4; i += 1) p.travel({ path: [anchor.smem(F), anchor.lane(F, i)], tone: "pass", delay: 1300 + i * 120, duration: 700, keep: false, r: 9 });
      p.pill({ key: "m-p-sm", at: anchor.smemEdge(F), dx: -40, dy: up - 20, anchor: "end", text: ["one load, many readers", v.smemSize], tone: "pass", fs: 13, sig: "s2" + c.vendor });
      p.pill({ key: "m-p-hbm", at: [hx, hy, 40], dx: 40, dy: up + 20, anchor: "start", text: ["loaded once", "from HBM"], tone: "kv", fs: 13 });
      p.card({ key: "m-card", corner: "tr", title: "Example: 32 × 32 tile", rows: [["Tile size", "1,024 × 4 B = 4 KB"], ["HBM reads per value", "1"], [(amd ? "LDS" : "Shared") + " reads per value", "32", true], ["HBM traffic", "÷ 32"]], sig: "mc2" + c.vendor });
    }
    if (c.step === 3) {
      p.travel({ path: [anchor.smem(F), anchor.l2(F)], tone: "kv", label: "hit", duration: 900, keep: false, r: 12 });
      p.travel({ path: [anchor.l2(F), anchor.smem(F)], tone: "pass", delay: 950, duration: 900, keep: false, r: 9 });
      p.pill({ key: "m-p-l2", at: anchor.l2Back(F), dx: 0, dy: up, text: amd ? ["L2 · 4 MB per XCD", "38 CUs share one"] : ["L2 · 50 MB", "shared by 132 SMs"], tone: "dark", fs: 13, sig: "l3" + c.vendor });
      if (amd) p.pill({ key: "m-p-ic", at: anchor.icBack(F), dx: 30, dy: up, anchor: "start", text: ["Infinity Cache 256 MB", "shared by all XCDs"], tone: "dark", fs: 13, sig: "ic3" });
      p.pill({ key: "m-p-sm", at: anchor.smemEdge(F), dx: -40, dy: up - 20, anchor: "end", text: ["L1 per " + v.unit, "hardware-managed"], tone: "pass", fs: 13, sig: "s3" + c.vendor });
      if (!amd) p.card({ key: "m-card", corner: "tr", title: "On-chip caches", rows: [["L1 + shared per SM", "256 KB"], ["L2 per chip", "50 MB", true], ["A100 L2, for scale", "40 MB"]], sig: "mc3n" });
      else p.card({ key: "m-card", corner: "bl", title: "On-chip caches", rows: [["L2 per XCD", "4 MB"], ["L2 in total", "8 × 4 MB = 32 MB"], ["Infinity Cache", "256 MB", true]], sig: "mc3a" });
    }
    if (c.step === 4) {
      p.travel({ path: chain.slice().reverse(), tone: "kv", label: "x", duration: 2600, keep: false, r: 11 });
      p.pill({ key: "m-p-hbm", at: anchor.hbm(F), dx: 40, dy: up + 20, anchor: "start", text: [v.hbm + " · " + v.bw, "hundreds of cycles away"], tone: "kv", fs: 13, sig: "h4" + c.vendor });
      p.pill({ key: "m-p-sm", at: anchor.regsEdge(F), dx: -40, dy: up, anchor: "end", text: ["lane waits", "for the data"], tone: "stop", fs: 13, sig: "s4" });
      p.card({ key: "m-card", corner: amd ? "bl" : "tr", title: "Read all of HBM once", rows: amd
        ? [["Capacity", "192 GB"], ["Bandwidth", "5.3 TB/s"], ["Time", "192 ÷ 5,300 GB/s ≈ 36 ms", true]]
        : [["Capacity", "80 GB"], ["Bandwidth", "3.35 TB/s"], ["Time", "80 ÷ 3,350 GB/s ≈ 24 ms", true]], sig: "mc4" + c.vendor });
    }
    if (c.step === 5) {
      const many = c.warps === "8";
      const x0 = p.narrow ? -220 : -430, W = p.narrow ? 440 : 470;
      drawTimeline(p, c, x0, -200, W);
      const n = many ? 8 : 1;
      p.flow({ path: [anchor.hbm(F), anchor.regs(F)], tone: "kv", count: many ? 8 : 1, period: 2400 });
      p.gauge({ key: "m-g", at: anchor.smFront(F), dx: 40, dy: 50, anchor: "start", value: many ? 100 : 12, label: "lanes busy", tone: many ? "pass" : "stop", sig: "g5" + n });
      p.card({ key: "m-card", corner: "tr", title: "How many " + v.warps + "?", rows: [["Compute burst", "40"], ["Memory wait", "280"], ["To cover the wait", "(40 + 280) ÷ 40 = 8", true], ["Resident now", String(n), many ? "pass" : "stop"]], sig: "mc5" + n + c.vendor });
    }
    if (c.step === 6) {
      const x0 = p.narrow ? -220 : -430, W = p.narrow ? 440 : 470;
      drawCoalesce(p, c, x0, -200, W);
      const strided = c.access === "strided";
      p.flow({ path: [anchor.hbm(F), anchor.smem(F)], tone: "kv", count: strided ? 6 : 2, period: 2000 });
      for (let i = 0; i < 4; i += 1) p.travel({ path: [anchor.smem(F), anchor.lane(F, i)], tone: "pass", delay: 600 + i * 120, duration: 700, keep: false, r: 9 });
      p.gauge({ key: "m-g", at: anchor.smFront(F), dx: 40, dy: 50, anchor: "start", value: strided ? 12.5 : 100, text: strided ? "1 in 8" : "100%", label: "bytes used", tone: strided ? "stop" : "pass", sig: "g6" + strided });
      const n = v.ws;
      p.card({ key: "m-card", corner: "tr", title: "Illustrative: 8 values / segment", rows: [["Lanes", String(n)], ["Transactions", strided ? String(n) : n + " ÷ 8 = " + n / 8, strided ? "stop" : "pass"], ["Tile reuse", "32× from " + (amd ? "LDS" : "shared")], ["HBM loads per FMA", "2 → 2 ÷ 32", true]], sig: "mc6" + strided + c.vendor });
    }
    if (c.step === 7) {
      p.pill({ key: "m-p-sm", at: anchor.regsEdge(F), dx: -40, dy: up, anchor: "end", text: ["registers + " + (amd ? "LDS" : "shared"), "tiny, fast, inside"], tone: "dark", fs: 13, sig: "s7" + c.vendor });
      p.pill({ key: "m-p-l2", at: anchor.l2Back(F), dx: 0, dy: up, text: ["caches catch reuse", "automatically"], tone: "dark", fs: 13 });
      p.pill({ key: "m-p-hbm", at: [F.hbm.x + 160, F.hbm.y + 160, 12], dx: -20, dy: 70, anchor: "end", text: ["huge, wide, far:", "hide it, reuse it"], tone: "kv", fs: 13 });
      p.card({ key: "m-card", corner: "tr", title: "Three tricks", rows: [["Many resident " + v.warps, "hide the wait"], ["Coalesced loads", "fewer transactions"], ["Tiles in " + v.smem, "reuse 32×", true]], sig: "mc7" + c.vendor });
    }
  }

  L["gpu-memory"] = {
    id: "gpu-memory",
    title: "GPU memory: hiding the wait",
    goal: "Climb the GPU memory ladder from registers to HBM on H100 and MI300X, then see the three tricks fast kernels use: many resident warps, coalesced loads and tiles reused from shared memory.",
    viewBox: (c) => (panelStep(c) ? "-450 -250 960 580" : c.vendor === "amd" ? "-500 -250 1000 600" : "-450 -230 900 560"),
    compactViewBox: (c) => (panelStep(c) ? "-250 -250 500 760" : c.vendor === "amd" ? "-250 -220 500 680" : "-250 -220 500 600"),
    legend: [["Lanes", "#a84028"], ["Registers", "#a87a25"], ["Shared / LDS · L1", "#2e7556"], ["L2 · Infinity Cache", "#3a3439"], ["HBM", "#356283"]],
    toggles: [
      vendorToggle,
      { id: "warps", label: "Resident warps", steps: [5], options: [["1", "1 warp"], ["8", "8 warps"]] },
      { id: "access", label: "Access pattern", steps: [6], options: [["contig", "Contiguous"], ["strided", "Strided"]] },
    ],
    steps: [
      {
        name: "Ladder",
        tag: "Hierarchy",
        title: "GPU memory is a ladder: small and fast near the lanes, big and slow far away",
        copy: "Picture an office: your desk drawer (registers) holds a few things you can grab instantly; the team shelf in your room (shared memory) holds more; the building's store room (L2 cache) more again; and the warehouse across town (HBM) holds everything, but every trip takes a while. Each step down the ladder is bigger and slower, and is shared by more workers. Fast GPU code keeps data as high on the ladder as possible and reuses it before going back down.",
        note: (c) => (c.vendor === "amd"
          ? ["MI300X sizes", "VGPR file 512 KiB per CU · LDS 64 KB per CU · L2 4 MB per XCD · Infinity Cache 256 MB · HBM3 192 GB at 5.3 TB/s."]
          : ["H100 SXM sizes", "Registers 256 KB per SM · L1 + shared memory 256 KB per SM · L2 50 MB · HBM3 80 GB at 3.35 TB/s."]),
      },
      {
        name: "Registers",
        tag: "Per thread",
        title: "Registers: each thread's private, fastest storage",
        copy: (c) => (c.vendor === "amd"
          ? "Registers hold the values a thread is working on right now: loop counters, a few inputs, partial sums. They are private to each thread, and the CU's 512 KiB vector register (VGPR) file is divided among all resident wavefronts. When a kernel needs more registers than it can get, the compiler spills values to off-chip memory, and every access to them becomes a slow memory trip."
          : "Registers hold the values a thread is working on right now: loop counters, a few inputs, partial sums. They are private to each thread, and the SM's 256 KB register file is divided among all resident warps. When a kernel needs more registers than it can get, the compiler spills values to “local memory”, which, despite its name, is off-chip and as slow as global memory."),
        note: (c) => (c.vendor === "amd"
          ? ["Interview detail", "Register pressure is a trade-off: more registers per thread means fewer resident wavefronts (see Inside a GPU, step 7), fewer means spills. Profilers show both."]
          : ["Official wording", "“Local memory is so named because its scope is local to the thread, not because of its physical location. In fact, local memory is off-chip.” (CUDA Best Practices Guide)"]),
      },
      {
        name: "Shared / LDS",
        tag: "Per block",
        title: (c) => (c.vendor === "amd" ? "LDS: a scratchpad every thread of the block can use" : "Shared memory: a scratchpad every thread of the block can use"),
        copy: (c) => (c.vendor === "amd"
          ? "AMD calls it the local data share (LDS): fast on-CU scratchpad memory for communication between the threads of a workgroup (block), 64 KB per CU on MI300X. The programmer manages it explicitly (__shared__ in HIP, as in CUDA): one thread loads a value from HBM once and the rest of the block reads it from the LDS. A barrier (__syncthreads()) makes sure nobody reads a value before it is written."
          : "Shared memory is on-chip memory inside each SM that the programmer manages explicitly (__shared__ in CUDA). All threads of one block can read and write it, so a value loaded from HBM once can be reused by the whole block. On H100 it shares a 256 KB pool per SM with the L1 cache, and up to 228 KB of it can be shared memory. A barrier (__syncthreads()) makes sure nobody reads a value before it is written."),
        note: ["Bank conflicts", "Shared memory / LDS is split into banks that serve accesses in parallel; when several lanes hit the same bank at once, those accesses are serialized. Padding arrays is the usual fix. The 32 × 32 tile in the card is an example."],
      },
      {
        name: "Caches",
        tag: "Hardware-managed",
        title: (c) => (c.vendor === "amd" ? "Caches: L1 per CU, L2 per XCD, a 256 MB Infinity Cache behind them" : "Caches: L1 per SM, a 50 MB L2 shared by all SMs"),
        copy: (c) => (c.vendor === "amd"
          ? "Caches are managed by hardware: you do not place data there, but repeated or nearby accesses hit them. Each CU has a vector L1 cache; the 38 CUs of one XCD share a 4 MB L2, so MI300X has eight separate L2s. Behind them, a 256 MB AMD Infinity Cache sits in front of HBM and is shared by all XCDs."
          : "Caches are managed by hardware: you do not place data there, but repeated or nearby accesses hit them. Each SM has its own L1, carved from the same 256 KB pool as shared memory, and all 132 SMs share a 50 MB L2 in front of HBM. A whole model does not fit in 50 MB, but data that many SMs read at about the same time often does."),
        note: (c) => (c.vendor === "amd"
          ? ["Interview detail", "CUs on different XCDs do not share an L2. Data they both use meets in the Infinity Cache or in HBM."]
          : ["Interview detail", "L2 grew from 40 MB on A100 to 50 MB on H100, so more of a working set can stay on chip between kernels."]),
      },
      {
        name: "HBM",
        tag: "Device memory",
        title: "HBM: enormous bandwidth, but each trip takes hundreds of cycles",
        copy: (c) => (c.vendor === "amd"
          ? "Eight HBM3 stacks beside the compute dies hold the model and its data: 192 GB on MI300X, delivered at 5.3 TB/s. That bandwidth is huge, but the latency of a single access is long. A lane that asks for a value from HBM cannot use it until the data arrives, hundreds of clock cycles later."
          : "Five HBM3 stacks beside the GPU die hold the model and its data: 80 GB on H100 SXM, delivered at 3.35 TB/s. That bandwidth is huge, but the latency of a single access is long. A lane that asks for a value from HBM cannot use it until the data arrives, hundreds of clock cycles later."),
        note: ["Official wording", "“When accessing uncached local or global memory, there are hundreds of clock cycles of memory latency.” (CUDA Best Practices Guide) Exact figures vary; this course uses only the official wording."],
      },
      {
        name: "Hide latency",
        tag: "Latency hiding",
        title: (c) => (c.warps === "8" ? `Eight ${MEM[c.vendor].warps}: while one waits, another computes` : `One ${MEM[c.vendor].warp}: the lanes sit idle while it waits`),
        copy: (c) => {
          const v = MEM[c.vendor];
          return c.warps === "8"
            ? `With eight resident ${v.warps}, whenever one stalls on memory the scheduler picks another that is ready. Every ${v.warp} keeps its registers on the ${v.unit} for its whole life, so, unlike a CPU context switch, nothing is saved or restored: the switch is free. The waits overlap, and the lanes stay busy.`
            : `With a single resident ${v.warp}, the ${v.unit} issues a few instructions, then the ${v.warp} waits hundreds of cycles for its HBM load. Nothing else is ready, so the lanes idle for most of the timeline. This is why a GPU wants many more threads in flight than it has lanes.`;
        },
        note: (c) => (c.vendor === "amd"
          ? ["Illustrative timing", "Times are illustrative units (40 compute, 280 waiting), not measurements. AMD: CUs “hide memory access latency by executing other warps while some wait for data.”"]
          : ["Illustrative timing", "Times are illustrative units (40 compute, 280 waiting), not measurements. NVIDIA: “switching between warps incurs no cost”, and “the SM switches to execute another warp while memory operations complete.”"]),
      },
      {
        name: "Coalesce & tile",
        tag: "Access patterns",
        title: (c) => (c.access === "strided" ? "Scattered addresses: one memory transaction per lane" : "Neighbouring lanes, neighbouring addresses: a few transactions"),
        copy: (c) => {
          const v = MEM[c.vendor];
          return c.access === "strided"
            ? `When lane i reads element 32 × i (say, walking down a column of a row-major matrix), every lane lands in a different memory segment, so one ${v.warp} load becomes ${v.ws} separate transactions and most fetched bytes are wasted. Fix the layout, or load a tile into ${v.smem} with coalesced reads and then read it in any order from there.`
            : `When lane i reads element i, the ${v.ws} addresses of a ${v.warp} sit side by side and the hardware combines them into a few wide transactions: coalescing. Then tile: the block loads a 32 × 32 tile into ${v.smem} once and every thread reuses it 32 times. More math per byte fetched from HBM (higher arithmetic intensity) moves a kernel from memory-bound toward compute-bound.`;
        },
        note: (c) => ["Illustrative counts", `${MEM[c.vendor].ws / 8} vs ${MEM[c.vendor].ws} transactions assume one segment holds 8 values; real counts depend on segment size and alignment. The 32 × 32 tile follows the tiled matrix multiply in NVIDIA's Best Practices Guide: each thread loads 2 values per tile step and does 32 multiply-adds.`],
      },
      {
        name: "Recap",
        tag: "Summary",
        title: "Keep data high on the ladder and many warps in flight",
        copy: (c) => {
          const v = MEM[c.vendor];
          return `Registers and ${v.smem} are tiny but fast and live inside each ${v.unit}; caches catch reuse automatically; HBM (${v.hbm}, ${v.bw}) is huge and wide but far away. A GPU hides that distance by switching between many resident ${v.warps} at no cost, and good kernels make every trip count with coalesced loads and tiles reused from ${v.smem}.`;
        },
        note: ["Interview check", "First ask whether a kernel is memory-bound or compute-bound. Then check occupancy, coalescing and data reuse before blaming the hardware."],
      },
    ],
    status: (c) => {
      const v = MEM[c.vendor];
      return [
        v.gpu + " · registers → HBM",
        "Registers · " + v.regs,
        (c.vendor === "amd" ? "LDS · " : "Shared memory · ") + v.smemSize,
        c.vendor === "amd" ? "L1 · L2 per XCD · Infinity Cache" : "L1 per SM · L2 50 MB",
        "HBM3 · " + v.hbm + " · " + v.bw,
        c.warps === "8" ? "8 resident " + v.warps + " · latency hidden" : "1 resident " + v.warp + " · lanes idle",
        c.access === "strided" ? "Strided · " + v.ws + " transactions" : "Coalesced · " + v.ws / 8 + " transactions + tile reuse",
        "Recap · " + v.gpu,
      ][c.step];
    },
    draw(p, c) { drawMemStep(p, c); },
    readouts(c) {
      const v = MEM[c.vendor], amd = c.vendor === "amd", many = c.warps === "8", strided = c.access === "strided";
      const focus = [
        "Registers → HBM",
        "Registers",
        amd ? "LDS" : "Shared memory",
        amd ? "L1 · L2 · Infinity Cache" : "L1 · L2",
        "HBM3",
        many ? "8 " + v.warps + " hide the wait" : "1 " + v.warp + " waits alone",
        strided ? "Strided access" : "Coalesced + tiled",
        "Ladder + 3 tricks",
      ][c.step];
      const cap = [
        amd ? "512 KiB / CU → 192 GB" : "256 KB / SM → 80 GB",
        v.regs,
        v.smemSize,
        amd ? "4 MB L2 × 8 · 256 MB IC" : "50 MB L2",
        v.hbm + " · " + v.bw,
        many ? "8 " + v.warps + "' registers on chip" : "1 " + v.warp + "'s registers on chip",
        "2 tiles × 32 × 32 × 4 B = 8 KB",
        amd ? "512 KiB / CU → 192 GB" : "256 KB / SM → 80 GB",
      ][c.step];
      const scope = [
        "thread → block → chip",
        "one thread (private)",
        amd ? "one block on one CU" : "one block on one SM",
        amd ? "L2: 38 CUs · IC: all XCDs" : "L1: one SM · L2: all SMs",
        "whole GPU",
        "one " + v.unit + "'s scheduler",
        "one " + v.warp + "'s load",
        "thread → block → chip",
      ][c.step];
      const detail = [
        "Each level down: bigger, slower, more shared",
        amd ? "Spill → off-chip memory" : "Spill → local memory (off-chip)",
        "Load once from HBM, reuse across the block",
        "Hardware-managed: no code changes",
        "Wide pipe, long trip",
        many ? "Lanes busy ≈ 100% (illustrative)" : "Lanes busy ≈ 12% (illustrative)",
        (strided ? v.ws : v.ws / 8) + " transactions per load (illustrative) · tile reuse 32×",
        "Hide latency · coalesce · reuse",
      ][c.step];
      const busyTone = c.step === 5 ? (many ? "pass" : "stop") : c.step === 6 ? (strided ? "stop" : "pass") : "log";
      return [
        ["Focus", focus],
        ["Capacity", cap],
        ["Scope", scope],
        ["HBM", v.hbm + " HBM3 · " + v.bw],
        ["HBM latency", "hundreds of clock cycles (CUDA guide)"],
        ["This step", detail, busyTone],
      ];
    },
    quiz: [
      {
        q: "Why does a GPU keep many warps resident on each SM instead of running one at a time?",
        options: ["So it can switch, at no cost, to a ready warp while others wait hundreds of cycles for memory", "Because each warp may only execute one instruction in its lifetime", "To increase the capacity of HBM"],
        answer: 0,
        why: "Each warp's registers stay on the SM, so switching is free; overlapping many warps' memory waits keeps the lanes busy.",
      },
      {
        q: "Lane i of a warp reads a[32 * i]. What is the most likely effect?",
        options: ["Many separate memory transactions instead of a few coalesced ones", "The load is automatically turned into a Tensor Core operation", "Nothing; access patterns do not matter on a GPU"],
        answer: 0,
        why: "Neighbouring lanes touch far-apart addresses, so the hardware cannot combine them; fix the layout or stage the data through shared memory.",
      },
    ],
    sources: [SRC.best, SRC.tuning, SRC.hopper, SRC.advanced, SRC.h100, SRC.specs, SRC.mi300, SRC.hipHw, SRC.cdna3, SRC.sheet, SRC.mi300x],
  };

  // Coach data and pseudocode traces (same shape as lesson-meta.js / lesson-traces.js).
  Object.assign(window.SystemsAnatomyMeta, {
    "gpu-cores": {
      minutes: 9, level: "Beginner",
      metrics: ["Now", "Compute units", "Lanes"],
      learn: [
        ["Why a GPU trades single-thread speed for throughput", 0],
        ["How the chip breaks down into SMs / CUs and lanes", 1],
        ["How warps (32) and wavefronts (64) run one instruction on many lanes", 3],
        ["Why divergent branches leave lanes idle", 4],
        ["What Tensor / Matrix Cores do and what limits occupancy", 6],
      ],
      ideas: [
        "A CPU optimizes one thread's latency; a GPU optimizes the throughput of thousands of similar threads.",
        "The SM (NVIDIA) or CU (AMD) is the repeated building block: lanes, matrix units, registers and shared memory together.",
        "Blocks are independent: each runs entirely on one SM / CU, in no guaranteed order.",
        "The warp (32) or wavefront (64) is the unit of execution: one instruction, many lanes.",
        "Threads of one warp that take different branches are run one path at a time, with the other lanes masked.",
        "Matrix units do a whole tile of multiply-accumulates per instruction; GEMMs and low precision keep them fed.",
        "Every resident warp holds its registers on the SM, so registers per thread cap how many warps fit.",
        "Blocks → SMs / CUs → warps → lanes, with matrix units for GEMMs and registers deciding occupancy.",
      ],
    },
    "gpu-memory": {
      minutes: 9, level: "Beginner",
      metrics: ["Focus", "Capacity", "Scope"],
      learn: [
        ["The GPU memory ladder from registers to HBM", 0],
        ["Registers, spilling and shared memory / LDS", 2],
        ["What L2 and AMD's Infinity Cache do", 3],
        ["How many resident warps hide HBM latency", 5],
        ["Why coalescing and tiling cut memory traffic", 6],
      ],
      ideas: [
        "Each level down the ladder is bigger, slower and shared by more threads.",
        "Registers are private and fastest; running out spills values to slow off-chip memory.",
        "Shared memory / LDS is a programmer-managed scratchpad: load once, let the whole block reuse it.",
        "Caches are automatic: they help when many threads touch the same or nearby data soon.",
        "HBM has huge bandwidth but each access takes hundreds of cycles.",
        "Many resident warps let the scheduler switch, at no cost, to one that is ready.",
        "Contiguous addresses per warp coalesce into few transactions; tiles in shared memory multiply reuse.",
        "Keep data high on the ladder, keep many warps in flight, make every HBM trip count.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "gpu-cores": [
      "cpu.run(one_thread)  vs  gpu.run(many_threads)",
      (c) => (c.vendor === "amd" ? "gpu = 8 XCD × 38 CU × 64 lanes   # 19,456" : "gpu = 8 GPC → 132 SM × 128 lanes   # 16,896"),
      "kernel<<<8, 256>>>(x)   # 8 blocks × 256 threads",
      (c) => (c.vendor === "amd" ? "y[i] = a * x[i] + y[i]   # 1 instruction, 64 threads" : "y[i] = a * x[i] + y[i]   # 1 instruction, 32 threads"),
      (c) => (c.branch === "div" ? "if (lane % 2) a(); else b();  # both paths run, half the lanes masked" : "if (x > 0) a(); else b();  # whole warp agrees: one path"),
      (c) => (c.vendor === "amd" ? "D = mfma_f32_16x16x4f16(A, B, C)   # Matrix Core tile" : "wmma::mma_sync(D, A, B, C)   # Tensor Core tile"),
      (c) => {
        const o = occ(c);
        return `regs_per_thread = ${o.r}   # → ${o.n} ${c.vendor === "amd" ? "wavefronts" : "warps"} resident`;
      },
      "keep warps full, on one path, feeding the matrix units",
    ],
    "gpu-memory": [
      "r = x;  s = smem[i];  g = global[i]   # fast → slow",
      "float acc = 0.0f;   // lives in a register",
      "__shared__ float tile[32][32];  __syncthreads();",
      (c) => (c.vendor === "amd" ? "v = a[i];   // may hit L1, L2 or Infinity Cache" : "v = a[i];   // may hit L1 or L2"),
      "v = a[i];   // miss → HBM: hundreds of cycles",
      (c) => (c.warps === "8" ? "while (warp.waiting) scheduler.pick(ready_warp)   # free switch" : "warp.wait(load)   # nothing else ready: lanes idle"),
      (c) => (c.access === "strided" ? "v = a[32 * lane];   # one transaction per lane" : "v = a[base + lane];   # coalesced, then tile reuse"),
      "load tile once → reuse from shared → keep warps in flight",
    ],
  });
})();
