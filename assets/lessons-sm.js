/* Lesson 05 · Inside one SM (AMD: one CU): how warps get issued, cycle by cycle.
   The SM / CU drawing is a self-drawn schematic (not to scale). Unit lists come from NVIDIA's Nsight
   Compute profiling guide and AMD's HIP hardware page; per-partition counts are per-SM totals divided
   by four and are labelled as derived. Cycle counts, warp-state mixes and latencies are teaching
   illustrations and are labelled as such in the step notes. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    ncu: ["NVIDIA · Nsight Compute profiling guide (four SM sub-partitions, warp states, issue slots)", "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html"],
    cuda: ["NVIDIA · CUDA programming guide, PDF (warp switching at no cost, warp matrix functions, 16x16x16)", "https://docs.nvidia.com/cuda/cuda-programming-guide/pdf/cuda-programming-guide.pdf"],
    hopper: ["NVIDIA · Hopper architecture in depth (H100 SXM5: 132 SMs, 128 FP32 cores and 4 Tensor Cores per SM)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    tuning: ["NVIDIA · Hopper tuning guide (64 warps per SM, 64K registers, 228 KB shared memory)", "https://docs.nvidia.com/cuda/hopper-tuning-guide/index.html"],
    h100: ["NVIDIA · H100 Tensor Core GPU", "https://www.nvidia.com/en-us/data-center/h100/"],
    volta: ["NVIDIA · Volta architecture white paper (the four-block SM, per-partition L0 instruction cache)", "https://images.nvidia.com/content/volta-architecture/pdf/volta-architecture-whitepaper.pdf"],
    hipHw: ["AMD · HIP hardware implementation (four SIMDs, wave pools, issue arbiter, SALU, LDS, MFMA)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html"],
    hipModel: ["AMD · HIP programming model (64-thread warps on CDNA)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html"],
    specs: ["AMD · ROCm GPU hardware specifications (VGPR file and LDS per CU)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html"],
    cdna3: ["AMD · CDNA 3 architecture white paper (304 CUs, 1,216 Matrix Cores, 64 KB LDS)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf"],
    isa: ["AMD · MI300 (CDNA 3) instruction set architecture (V_MFMA_F32_16X16X4_F32)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/instruction-set-architectures/amd-instinct-mi300-cdna3-instruction-set-architecture.pdf"],
  };

  const V = {
    nvidia: {
      gpu: "H100 SXM", unit: "SM", units: "SMs", part: "partition", parts: "partitions", Part: "Partition",
      warp: "warp", warps: "warps", Warp: "Warp", ws: 32, lanes: 32, lanesAll: 128, kb: "KB",
      mx: "Tensor Core", mxs: "Tensor Cores", mxTop: "Tensor", regTop: "Regs", regs: "registers",
      slice: 64, file: 256, perWarp: 8, smem: "shared memory", maxWarps: 64, slots: 16,
    },
    amd: {
      gpu: "MI300X", unit: "CU", units: "CUs", part: "SIMD", parts: "SIMDs", Part: "SIMD",
      warp: "wavefront", warps: "wavefronts", Warp: "Wave", ws: 64, lanes: 16, lanesAll: 64, kb: "KiB",
      mx: "Matrix Core", mxs: "Matrix Cores", mxTop: "Matrix", regTop: "VGPRs", regs: "VGPRs",
      slice: 128, file: 512, perWarp: 16, smem: "LDS", maxWarps: 40, slots: 10,
    },
  };

  const vendorToggle = { id: "vendor", label: "GPU", options: [["nvidia", "NVIDIA H100"], ["amd", "AMD MI300X"]] };
  const POOL_STEPS = [2, 3, 4, 5];
  const poolToggle = { id: "pool", label: "Resident warps", steps: POOL_STEPS, options: [["8", "8 per pool"], ["2", "2 per pool"]] };
  // Resident warps per pool in this step (the toggle only applies to its own steps).
  const nOf = (c) => (POOL_STEPS.includes(c.step) ? Number(c.pool || 8) : 8);

  // Illustrative warp-state snapshot per pool: e eligible, m waiting on memory, b at a barrier.
  const STATES = {
    8: ["emmebmem", "memmebmm", "embmmemm", "mmembmem"],
    2: ["em", "mm", "eb", "me"],
  };
  const statesOf = (c) => STATES[nOf(c)].map((row) => row.split(""));
  const firstEligible = (row) => row.indexOf("e");
  const counts = (c) => {
    const all = statesOf(c).flat();
    return { e: all.filter((s) => s === "e").length, m: all.filter((s) => s === "m").length, b: all.filter((s) => s === "b").length, n: all.length };
  };
  const issuing = (c) => statesOf(c).filter((row) => firstEligible(row) >= 0).length; // pools with a ready warp

  // Latency-hiding worksheet (illustrative values, shared with the GPU memory lesson).
  const BURST = 40, WAIT = 280;
  const needWarps = (BURST + WAIT) / BURST;
  const busyPct = (n) => Math.min(100, Math.round(n * BURST / (BURST + WAIT) * 100));

  /* ------------------------------------------------------------ geometry */
  // One SM / CU on the floor: 480 × 360, four partition rows (NVIDIA) or SIMD rows (AMD), then a
  // shared row in front (L1 + shared memory, or scalar unit + LDS + vector L1).
  const SM_W = 480, SM_D = 360, BASE_H = 14, Z = 18;
  const rowY = (i) => 12 + i * 72;
  const A = {
    pool: (i) => [54, rowY(i) + 30, Z + 10],
    sched: (i, amd) => (amd ? [447, rowY(i) + 30, Z + 14] : [138, rowY(i) + 30, Z + 10]),
    regs: (i, amd) => (amd ? [173, rowY(i) + 30, Z + 10] : [212, rowY(i) + 30, Z + 10]),
    lanes: (i) => [302, rowY(i) + 30, Z + 10],
    tensor: (i) => [390, rowY(i) + 30, Z + 14],
    ldst: (i) => [447, rowY(i) + 14, Z + 10],
    shared: () => [240, 324, BASE_H + 10],
  };
  const LINKS = { parts: 2, states: 3, cycle: 4, regs: 6, tensor: 7 };
  // Free spots around the SM drawing (screen units of the desktop view box) for callouts and meters.
  const SLOT = { TL1: [-250, -95], TM: [70, -95], BL1: [-240, 330], BL2: [-240, 395], R1: [530, 110], R2: [530, 175], R3: [530, 300], BR: [360, 440] };
  const put = (at, slot) => {
    const [ax, ay] = S.P(...at);
    const [tx, ty] = SLOT[slot];
    return { at, dx: tx - ax, dy: ty - ay, anchor: "middle" };
  };
  // A meter about the whole SM / CU sits in its slot without a leader on wider screens (a leader
  // from a back row would cross the shared-memory or arbiter label); phones keep the anchor.
  const whole = (p, at, slot) => (p.narrow ? put(at, slot) : { at: SLOT[slot], dx: 0, dy: 0, anchor: "middle" });

  function drawSM(p, c, o = {}) {
    const v = V[c.vendor], amd = c.vendor === "amd";
    const step = c.step;
    const focusRow = o.focusRow ?? null; // dim the other rows
    const st = statesOf(c);
    const kitchen = step === 0;
    const link = (target) => (kitchen ? LINKS.parts : target);
    p.block({ key: "sm", x: 0, y: 0, z: 0, w: SM_W, d: SM_D, h: BASE_H, tone: "base", sig: "sm" + c.vendor });
    for (let i = 0; i < 4; i += 1) {
      const y = rowY(i);
      const dim = focusRow !== null && focusRow !== i;
      // Unit names on the first row; phones show them only in step 2 (the legend covers the colours).
      const first = i === 0 && (!p.narrow || step === 1);
      p.block({ key: "slab" + i, x: 6, y: y - 4, w: 468, d: 68, h: 4, tone: o.slabTone?.(i) ?? "base", dim, sig: ["slab", c.vendor, dim, o.slabTone?.(i)].join("|"), link: LINKS.parts });
      // Pool of resident warps: 8 slots drawn (a partition can hold up to 16, a CDNA pool up to 10).
      p.block({ key: "pool" + i, x: 12, y, z: Z, w: 84, d: 60, h: 4, tone: "base", dim, sig: "pool" + c.vendor + dim, link: link(LINKS.states) });
      const n = o.tokens ?? nOf(c);
      for (let k = 0; k < 8; k += 1) {
        const s = k < n ? (st[i][k] ?? "e") : "-";
        const picked = o.picked?.(i) === k;
        const tone = o.tokenTone ? o.tokenTone(i, k, s) : picked ? "active" : { e: "pass", m: "kv", b: "work", "-": "ghost" }[s];
        p.block({ key: `tk${i}-${k}`, x: 16 + (k % 4) * 20, y: y + 4 + Math.floor(k / 4) * 28, z: Z + 4, w: 16, d: 24, h: picked ? 14 : k < n ? (o.tall ? 13 : 8) : 2, tone, dim });
      }
      if (!amd) {
        p.block({ key: "sched" + i, x: 102, y, z: Z, w: 72, d: 60, h: 10, tone: "work", dim: dim || o.dimSched, top: first ? "Sched" : null, fs: 13, icon: "gear", link: link(LINKS.cycle) });
        if (!o.minimal) p.block({ key: "regs" + i, x: 180, y, z: Z, w: 64, d: 60, h: o.regsUp ? 20 : 10, tone: "kv", dim: dim || o.dimRegs, top: first ? v.regTop : null, fs: 13, icon: "memory", link: link(LINKS.regs) });
      } else if (!o.minimal) {
        p.block({ key: "regs" + i, x: 102, y, z: Z, w: 142, d: 60, h: o.regsUp ? 20 : 10, tone: "kv", dim: dim || o.dimRegs, top: first ? v.regTop : null, fs: 13, icon: "memory", link: link(LINKS.regs) });
      }
      if (o.regSlices) {
        // Register slices: one per warp's worth of registers (8 KB NVIDIA, 16 KiB AMD at 64 per thread).
        const used = o.regSlices(i);
        const x0 = amd ? 106 : 184, sw = amd ? 16 : 6.5, pitch = amd ? 17 : 7.2;
        for (let k = 0; k < 8; k += 1) p.block({ key: `rs${i}-${k}`, x: x0 + k * pitch, y: y + 30, z: Z + 20, w: sw, d: 26, h: k < used ? 6 : 1, tone: k < used ? "kv" : "ghost", dim });
      }
      // Lanes: NVIDIA 32 FP32 lanes per partition, AMD 16 lanes per SIMD.
      const laneOn = o.lanesOn ? o.lanesOn(i) : false;
      const rows = amd ? 2 : 4, pitchY = amd ? 30 : 15, depth = amd ? 26 : 12;
      for (let r = 0; r < rows; r += 1) for (let k = 0; k < 8; k += 1) {
        p.block({ key: `ln${i}-${r}-${k}`, x: 252 + k * 13, y: y + 2 + r * pitchY, z: Z, w: 11, d: depth, h: laneOn ? 10 : 6, tone: laneOn ? "active" : "base", dim: dim || !laneOn });
      }
      if (o.minimal) continue; // step 1: stations only; the units appear in step 2
      const mxOn = o.mxOn ? o.mxOn(i) : false;
      p.block({ key: "mx" + i, x: 360, y, z: Z, w: 60, d: 60, h: mxOn ? 22 : 12, tone: "pass", dim: dim || (o.dimMx && !mxOn), top: first ? v.mxTop : null, fs: 12, icon: "matrix", link: link(LINKS.tensor) });
      if (!amd) {
        p.block({ key: "ldst" + i, x: 426, y, z: Z, w: 42, d: 28, h: o.ldstOn?.(i) ? 16 : 8, tone: "ink", dim: dim || o.dimLdst, top: first ? "LD/ST" : null, fs: 11 });
        p.block({ key: "sfu" + i, x: 426, y: y + 32, z: Z, w: 42, d: 28, h: 8, tone: "ink", dim: dim || o.dimLdst, top: first ? "SFU" : null, fs: 11 });
      }
    }
    // Row names along the back-left edge (phones: the copy names the rows instead).
    for (let i = 0; i < 4 && !p.narrow; i += 1) {
      const [sx, sy] = S.P(kitchen ? -70 : -12, rowY(i) + 30, BASE_H);
      const name = kitchen ? "Station " + (i + 1) : amd ? "SIMD " + i : v.Part + " " + (i + 1);
      p.caption({ key: "rowcap" + i, at: [sx - 6, sy + 5], text: name, fs: 13, anchor: "end", tone: focusRow === i ? "strong" : null, sig: "rc" + name + (focusRow === i) });
    }
    if (amd) {
      // One issue arbiter for the whole CU: it visits one wave pool per cycle, round robin.
      p.block({ key: "arb", x: 426, y: 12, z: Z, w: 42, d: 276, h: 14, tone: "work", dim: o.dimSched, top: "Issue", fs: 11, icon: "gear", link: link(LINKS.cycle) });
      if (o.minimal) return;
      p.block({ key: "salu", x: 12, y: 300, z: BASE_H, w: 148, d: 48, h: o.sharedOn ? 16 : 10, tone: "ink", dim: o.dimShared, top: "Scalar unit", fs: 12 });
      p.block({ key: "lds", x: 166, y: 300, z: BASE_H, w: 148, d: 48, h: o.sharedOn ? 16 : 10, tone: "kv", dim: o.dimShared, top: "LDS 64 KB", fs: 12 });
      p.block({ key: "vl1", x: 320, y: 300, z: BASE_H, w: 148, d: 48, h: o.sharedOn ? 16 : 10, tone: "kv", dim: o.dimShared, top: "Vector L1", fs: 12 });
    } else if (!o.minimal) {
      p.block({ key: "l1", x: 12, y: 300, z: BASE_H, w: 456, d: 48, h: o.sharedOn ? 16 : 10, tone: "kv", dim: o.dimShared, top: "L1 + shared memory · 256 KB", fs: 12 });
    }
  }

  // Issue paths: scheduler (AMD: arbiter) → lanes of one row.
  const issuePath = (i, amd) => [A.sched(i, amd), A.lanes(i)];

  /* ------------------------------------------------------------ step drawings */
  function stepKitchen(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd";
    drawSM(p, c, { minimal: true, tokens: 8, tokenTone: () => "weights", lanesOn: () => true });
    for (let i = 0; i < 4 && !p.narrow; i += 1) p.person({ key: "chef" + i, x: -34, y: rowY(i) + 34, tone: amd ? "kv" : "work", sig: "chef" + c.vendor });
    // Orders arrive at every station; each head chef calls one ticket at a time.
    for (let i = 0; i < 4; i += 1) {
      const path = issuePath(i, amd);
      p.wire({ key: "iss" + i, path, state: "flow", sig: "k-iss" + c.vendor });
      p.flow({ path, tone: "active", count: 2, period: 1600 + i * 120 });
    }
    p.gauge({ key: "g1", ...put(A.pool(0), "TL1"), value: 4, max: 4, text: "4/4", label: "stations open", tone: "pass", sig: "g1k" + c.vendor });
    p.gauge({ key: "g2", ...whole(p, A.lanes(3), "R3"), value: 1, max: 1, text: String(v.lanesAll), label: "cooks (lanes)", tone: "pass", sig: "g2k" + c.vendor });
    p.card({ key: "card", corner: "tr", title: amd ? "Kitchen ↔ CU" : "Kitchen ↔ SM", rows: amd
      ? [["Station", "SIMD (16 lanes)"], ["Order ticket", "wavefront (64 threads)"], ["Caller", "issue arbiter, 1 per CU", true], ["Drawer", "VGPRs, 512 KiB / CU"], ["Pantry", "LDS, 64 KB / CU"]]
      : [["Station", "partition (32 lanes)"], ["Order ticket", "warp (32 threads)"], ["Head chef", "warp scheduler, 1 each", true], ["Drawer", "registers, 256 KB / SM"], ["Pantry", "L1 + shared, 256 KB"]], sig: "ck" + c.vendor });
  }

  function stepParts(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd";
    drawSM(p, c, { focusRow: 0, tokens: 8, tokenTone: () => "weights", lanesOn: (i) => i === 0, sharedOn: true, slabTone: (i) => (i === 0 ? "work" : "base") });
    const path0 = issuePath(0, amd);
    p.wire({ key: "iss0", path: path0, state: "flow", sig: "p-iss" + c.vendor });
    p.flow({ path: path0, tone: "active", count: 3, period: 1400 });
    p.pill({ key: "p-lanes", ...put(A.lanes(0), "R1"), text: amd ? ["16 lanes per SIMD", "64 ÷ 4"] : ["32 FP32 lanes", "128 ÷ 4 per partition"], tone: "active", fs: 13, sig: "pl" + c.vendor });
    p.pill({ key: "p-regs", ...put(A.regs(0, amd), "TM"), text: amd ? ["VGPRs 128 KiB", "512 KiB ÷ 4"] : ["registers 64 KB", "256 KB ÷ 4"], tone: "kv", fs: 13, sig: "pr" + c.vendor });
    p.pill({ key: "p-shared", ...put(A.shared(), "BL1"), text: amd ? ["scalar unit + LDS", "shared by 4 SIMDs"] : ["L1 + shared memory", "shared by all 4"], tone: "dark", fs: 13, sig: "ps" + c.vendor });
    p.gauge({ key: "g1", ...whole(p, A.pool(3), "BL2"), value: v.lanes, max: v.lanesAll, text: v.lanes + "/" + v.lanesAll, label: "lanes in this " + v.part, tone: "work", sig: "g1p" + c.vendor });
    p.card({ key: "card", corner: "tr", title: amd ? "Per SIMD (CU total ÷ 4)" : "Per partition (SM ÷ 4)", rows: amd
      ? [["Lanes", "64 ÷ 4 = 16"], ["VGPRs", "512 KiB ÷ 4 = 128 KiB", true], ["Wave pool", "up to 10 waves"], ["Shared by all 4", "SALU · 64 KB LDS"], ["Matrix Cores", "4 per CU"]]
      : [["FP32 lanes", "128 ÷ 4 = 32"], ["Tensor Cores", "4 ÷ 4 = 1"], ["Registers", "256 KB ÷ 4 = 64 KB", true], ["Warp slots", "64 ÷ 4 = 16"], ["Shared by all 4", "L1 + shared 256 KB"]], sig: "cp" + c.vendor });
  }

  function stepStates(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd", n = nOf(c), k = counts(c);
    drawSM(p, c, { dimMx: true, dimLdst: true, dimShared: true, tall: true, lanesOn: (i) => firstEligible(statesOf(c)[i]) >= 0 });
    // Loads return from L1 / LDS to the waiting warps (blue); ready warps issue to their lanes (red).
    const back = [[54, 318, BASE_H + 12], [54, rowY(0) + 30, Z + 10]];
    p.wire({ key: "ret", path: back, state: "kv", sig: "ret" + c.vendor });
    p.flow({ path: back, tone: "kv", count: 4, period: 2400 });
    for (let i = 0; i < 4; i += 1) if (firstEligible(statesOf(c)[i]) >= 0) {
      p.wire({ key: "iss" + i, path: issuePath(i, amd), state: "flow", sig: "st-iss" + c.vendor });
      if (!amd || i === 0) p.flow({ path: issuePath(i, amd), tone: "active", count: 2, period: 1500 });
    }
    p.pill({ key: "p-e", ...put(A.pool(0), "TL1"), text: ["green: eligible", "blue: waits on memory"], tone: "dark", fs: 13, sig: "pe" });
    p.pill({ key: "p-b", ...whole(p, A.pool(3), "BL1"), text: ["amber: at a barrier", "dashed: empty slot"], tone: "dark", fs: 13, sig: "pb" + n });
    p.gauge({ key: "g1", ...whole(p, A.lanes(3), "R2"), value: k.e, max: k.n, text: k.e + "/" + k.n, label: "eligible", tone: k.e / k.n < 0.3 ? "stop" : "work", sig: "g1s" + n });
    p.gauge({ key: "g2", ...put(A.ldst(1), "R3"), value: k.m, max: k.n, text: k.m + "/" + k.n, label: "on memory", tone: "kv", sig: "g2s" + n });
    p.card({ key: "card", corner: "tr", title: "Snapshot · " + n + " per pool", rows: [["Resident " + v.warps, "4 × " + n + " = " + k.n], ["Eligible", String(k.e), "pass"], ["Waiting on memory", String(k.m), "kv"], ["At a barrier", String(k.b), "work"], ["Pools with none ready", String(4 - issuing(c)), 4 - issuing(c) ? "stop" : undefined]], sig: "cs" + n + c.vendor });
  }

  function stepCycle(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd", n = nOf(c), st = statesOf(c);
    const ready = (i) => firstEligible(st[i]) >= 0;
    const used = issuing(c);
    if (!amd) {
      drawSM(p, c, { picked: (i) => firstEligible(st[i]), lanesOn: ready, dimMx: true, dimLdst: true, dimShared: true, dimRegs: true });
      for (let i = 0; i < 4; i += 1) {
        const path = issuePath(i, amd);
        p.wire({ key: "iss" + i, path, state: ready(i) ? "flow" : "idle", sig: "c-iss" + ready(i) });
        if (ready(i)) p.flow({ path, tone: "active", count: 2, period: 1200 });
      }
      if (!ready(1)) p.pill({ key: "p-skip", ...put(A.lanes(1), "R1"), text: ["partition 2: nothing", "ready, slot skipped"], tone: "stop", fs: 13, sig: "skip" });
      p.gauge({ key: "g1", ...put(A.sched(0, amd), "TL1"), value: used, max: 4, text: used + "/4", label: "issue slots", tone: used === 4 ? "pass" : "stop", sig: "g1c" + used });
      p.gauge({ key: "g2", ...whole(p, A.lanes(3), "R3"), value: used * 32, max: 128, text: used * 32 + "/128", label: "lanes busy", tone: used === 4 ? "pass" : "stop", sig: "g2c" + used });
      p.card({ key: "card", corner: "tr", title: "One cycle on one SM", rows: [["Schedulers", "4"], ["Issue per scheduler", "1 warp-instruction"], ["Slots used", used + " of 4", used === 4 ? true : "stop"], ["Thread-ops started", used + " × 32 = " + used * 32], ["Peak", "4 × 32 = 128 lanes"]], sig: "cc" + used });
    } else {
      // Cycle t: the arbiter serves SIMD 0; SIMDs 1-3 are still working through earlier wave64 instructions.
      const busy = (i) => ready(i);
      drawSM(p, c, { picked: (i) => firstEligible(st[i]), lanesOn: busy, dimMx: true, dimShared: true, dimRegs: true, slabTone: (i) => (i === 0 ? "work" : "base") });
      const path = issuePath(0, amd);
      p.wire({ key: "iss0", path, state: "flow", sig: "a-iss" });
      p.flow({ path, tone: "active", count: 2, period: 1200 });
      for (let i = 1; i < 4; i += 1) p.wire({ key: "iss" + i, path: issuePath(i, amd), state: "idle", sig: "a-idle" + i });
      p.pill({ key: "p-phase", ...put(A.lanes(0), "R1"), text: ["SIMD 0: new issue", "SIMDs 1-3: passes 2-4"], tone: "active", fs: 13, sig: "ph" });
      if (!busy(1)) p.pill({ key: "p-skip", ...put(A.lanes(1), "R2"), text: ["SIMD 1: nothing", "ready, idles 4 cycles"], tone: "stop", fs: 13, sig: "skipA" });
      p.gauge({ key: "g1", ...put(A.pool(0), "TL1"), value: used, max: 4, text: used + "/4", label: "SIMDs busy", tone: used === 4 ? "pass" : "stop", sig: "g1a" + used });
      p.gauge({ key: "g2", ...whole(p, A.lanes(3), "R3"), value: used * 16, max: 64, text: used * 16 + "/64", label: "lanes busy", tone: used === 4 ? "pass" : "stop", sig: "g2a" + used });
      p.card({ key: "card", corner: "tr", title: "Four cycles on one CU", rows: [["VALU issues per cycle", "1, round robin"], ["Threads per wave", "64"], ["Cycles per instruction", "64 ÷ 16 = 4"], ["SIMDs kept busy", used + " of 4", used === 4 ? true : "stop"], ["Lanes per cycle", used + " × 16 = " + used * 16]], sig: "ca" + used });
    }
  }

  function stepStall(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd", n = nOf(c), st = statesOf(c);
    // Row 0: warp 0 (first eligible) just issued a load and is now waiting; the next eligible warp issues.
    const next = st[0].indexOf("e", 1);
    const ok = next >= 0;
    drawSM(p, c, {
      focusRow: 0,
      tokenTone: (i, k, s) => (i === 0 && k === 0 ? "kv" : i === 0 && k === next ? "active" : { e: "pass", m: "kv", b: "work", "-": "ghost" }[s]),
      picked: (i) => (i === 0 && ok ? next : -1),
      lanesOn: (i) => i === 0 && ok,
      ldstOn: (i) => i === 0,
      dimMx: true, dimShared: !amd,
    });
    // The load leaves the SM for memory off the SM: an HBM stack beside it (L2 sits on the way).
    const mem = amd ? { x: 560, y: 280 } : { x: 560, y: 0 };
    p.sprite({ key: "hbm", kind: "hbm", ...mem, z: 0, w: 80, d: 80, h: 64, tone: "kv", state: "busy", sig: "hbm" + c.vendor });
    const load = amd ? [[394, 324, 26], [540, 324, 26], [mem.x + 4, mem.y + 44, 34]] : [A.ldst(0), [520, 26, 30], [mem.x + 4, mem.y + 30, 34]];
    p.wire({ key: "load", path: load, state: "kv", sig: "load" + c.vendor });
    p.flow({ path: load, tone: "kv", count: 3, period: 2600 });
    p.pill({ key: "p-hbm", ...put([mem.x + 40, mem.y + 40, 64], amd ? "R3" : "R1"), text: ["load → L2 / HBM", "hundreds of cycles"], tone: "kv", fs: 13, sig: "hbm" });
    if (ok) {
      const path = issuePath(0, amd);
      p.wire({ key: "iss0", path, state: "flow", sig: "s-iss" });
      p.flow({ path, tone: "active", count: 2, period: 1200 });
    } else p.wire({ key: "iss0", path: issuePath(0, amd), state: "idle", sig: "s-idle" });
    p.pill({ key: "p-regs", ...put(A.regs(0, amd), "TM"), text: [v.Warp + " 0's registers", "stay put: 0-cycle switch"], tone: "kv", fs: 13, sig: "sr" + c.vendor });
    const pct = busyPct(n);
    p.gauge({ key: "g1", ...whole(p, A.pool(3), "BL1"), value: pct, label: "issue slots", tone: pct === 100 ? "pass" : "stop", sig: "g1st" + n });
    p.gauge({ key: "g2", ...whole(p, A.lanes(3), "BL2"), value: ok ? 1 : 0, max: 1, text: ok ? "yes" : "no", label: "ready warp now?", tone: ok ? "pass" : "stop", sig: "g2st" + ok });
    p.card({ key: "card", corner: "tr", title: "Illustrative: hide the wait", rows: [["Work per warp", BURST + " cycles"], ["Then waits", WAIT + " cycles"], ["Needed per pool", "(" + BURST + " + " + WAIT + ") ÷ " + BURST + " = " + needWarps, true], ["Resident", n + " per pool", n >= needWarps ? "pass" : "stop"], ["Issue slots busy", n + " × " + BURST + " ÷ " + (BURST + WAIT) + " = " + pct + "%"]], sig: "cst" + n + c.vendor });
  }

  function stepBudget(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd", n = nOf(c);
    const usedPct = Math.round(n * v.perWarp / v.slice * 100);
    drawSM(p, c, { lanesOn: () => true, regsUp: true, regSlices: () => n, sharedOn: true, dimMx: true, dimLdst: true, dimSched: true, tokenTone: (i, k, s) => (s === "-" ? "ghost" : "kv") });
    // Operands stream from each register slice to its lanes.
    for (let i = 0; i < 4; i += 1) {
      const path = [A.regs(i, amd), A.lanes(i)];
      p.wire({ key: "op" + i, path, state: "kv", sig: "op" + c.vendor });
      p.flow({ path, tone: "kv", count: 2, period: 1500 + i * 100 });
    }
    p.pill({ key: "p-regs", ...put(A.regs(0, amd), "TM"), text: [n + " × " + v.perWarp + " " + v.kb + " = " + n * v.perWarp + " " + v.kb, "of " + v.slice + " " + v.kb + " per " + v.part], tone: "kv", fs: 13, sig: "br" + n + c.vendor });
    p.pill({ key: "p-shared", ...put(A.shared(), "BL2"), text: amd ? ["LDS 64 KB per CU", "split by workgroup"] : ["shared ≤ 228 KB / SM", "split by thread block"], tone: "dark", fs: 13, sig: "bs" + c.vendor });
    p.gauge({ key: "g1", ...put(A.pool(0), "TL1"), value: usedPct, label: "register file", tone: usedPct >= 100 ? "stop" : "pass", sig: "g1b" + n + c.vendor });
    if (!amd) p.gauge({ key: "g2", ...whole(p, A.pool(3), "BL1"), value: 4 * n, max: 64, text: 4 * n + "/64", label: "occupancy", tone: "kv", sig: "g2b" + n });
    else p.gauge({ key: "g2", ...whole(p, A.pool(3), "BL1"), value: 4 * n, max: 40, text: 4 * n + " / ≤40", label: "waves", tone: "kv", sig: "g2ba" + n });
    p.card({ key: "card", corner: "tr", title: "Register budget · 64 per thread", rows: amd
      ? [["Per wave", "64 × 64 × 4 B = 16 KiB"], ["Per SIMD", "512 ÷ 4 = 128 KiB"], ["Waves that fit", "128 ÷ 16 = 8", true], ["Resident now", n + " / SIMD · " + 4 * n + " / CU", n < 8 ? "work" : "kv"]]
      : [["Per warp", "32 × 64 × 4 B = 8 KB"], ["Per partition", "256 ÷ 4 = 64 KB"], ["Warps that fit", "64 ÷ 8 = 8", true], ["Resident now", n + " / pool · " + 4 * n + " of 64", n < 8 ? "work" : "kv"]], sig: "cb" + n + c.vendor });
  }

  function stepTensor(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd";
    drawSM(p, c, { focusRow: 0, picked: (i) => (i === 0 ? 0 : -1), mxOn: (i) => i === 0, regsUp: true, dimLdst: true, dimShared: true, tokenTone: (i, k, s) => (i === 0 && k === 0 ? "active" : { e: "pass", m: "kv", b: "work", "-": "ghost" }[s]) });
    const r = A.regs(0, amd), t = A.tensor(0);
    const feed = [[r[0], r[1] - 12, r[2] + 10], [r[0], r[1] - 12, 70], [t[0], t[1] - 12, 70], [t[0], t[1] - 12, t[2] + 8]];
    const back = [[t[0], t[1] + 12, t[2] + 8], [t[0], t[1] + 12, 56], [r[0], r[1] + 12, 56], [r[0], r[1] + 12, r[2] + 10]];
    p.wire({ key: "feed", path: feed, state: "kv", sig: "feed" + c.vendor });
    p.flow({ path: feed, tone: "kv", count: 3, period: 1500 });
    p.wire({ key: "back", path: back, state: "flow", sig: "back" + c.vendor });
    p.flow({ path: back, tone: "pass", count: 2, period: 1500 });
    p.pill({ key: "p-mx", ...put([t[0], t[1], 40], "R1"), text: amd ? ["1 MFMA: 16×4 · 4×16", "+ 16×16 → D"] : ["1 mma_sync: whole warp", "D = A × B + C"], tone: "pass", fs: 13, sig: "pmx" + c.vendor });
    p.pill({ key: "p-regs", ...put(A.regs(0, amd), "TM"), text: amd ? ["A, B, C, D live in", "the wave's VGPRs"] : ["A, B, C fragments", "live in registers"], tone: "kv", fs: 13, sig: "tr" + c.vendor });
    const macs = amd ? 1024 : 4096, plain = amd ? 64 : 32;
    p.gauge({ key: "g1", ...whole(p, A.pool(3), "BL1"), value: plain, max: macs, text: plain + " vs " + macs.toLocaleString("en-US"), label: "FMAs / issue", tone: "pass", sig: "g1t" + c.vendor });
    p.card({ key: "card", corner: "tr", title: amd ? "One V_MFMA_F32_16X16X4_F32" : "One FP16 16×16×16 mma", rows: amd
      ? [["Shape", "16 × 16 × 4"], ["Multiply-adds", "16 × 16 × 4 = 1,024", true], ["Plain FMA, 1 wave", "64"], ["Ratio", "1,024 ÷ 64 = 16×"], ["Matrix Cores", "4 per CU · 1,216"]]
      : [["Shape", "16 × 16 × 16"], ["Multiply-adds", "16 × 16 × 16 = 4,096", true], ["Plain FMA, 1 warp", "32"], ["Ratio", "4,096 ÷ 32 = 128×"], ["Tensor Cores", "1 / partition · 528"]], sig: "ct" + c.vendor });
  }

  // Step 8: a small SM and a small CU side by side. Click either one to open it in step 2.
  function miniUnit(p, c, vendor, x, y) {
    const amd = vendor === "amd", on = c.vendor === vendor;
    const k = "u" + vendor;
    p.block({ key: k, x, y, z: 0, w: 200, d: 200, h: 14, tone: on ? "base" : "ghost", label: amd ? "MI300X CU" : "H100 SM", fs: 12, sig: k + on, link: { step: 2, set: { vendor } } });
    for (let i = 0; i < 4; i += 1) {
      const ry = y + 10 + i * 36;
      if (!amd) p.block({ key: k + "s" + i, x: x + 10, y: ry, z: 14, w: 34, d: 30, h: 8, tone: "work", dim: !on });
      else p.block({ key: k + "p" + i, x: x + 10, y: ry, z: 14, w: 34, d: 30, h: 4, tone: "base", dim: !on });
      p.block({ key: k + "l" + i, x: x + 50, y: ry, z: 14, w: amd ? 70 : 104, d: 30, h: 8, tone: "active", dim: !on, link: { step: 2, set: { vendor } } });
      p.block({ key: k + "m" + i, x: x + (amd ? 126 : 160), y: ry, z: 14, w: amd ? 30 : 30, d: 30, h: 10, tone: "pass", dim: !on });
    }
    if (amd) {
      p.block({ key: k + "arb", x: x + 162, y: y + 10, z: 14, w: 28, d: 138, h: 12, tone: "work", dim: !on });
      p.block({ key: k + "sc", x: x + 10, y: y + 156, z: 14, w: 180, d: 34, h: 8, tone: "ink", dim: !on });
    } else {
      p.block({ key: k + "sh", x: x + 10, y: y + 156, z: 14, w: 180, d: 34, h: 8, tone: "kv", dim: !on });
    }
    if (on) {
      for (let i = 0; i < (amd ? 1 : 4); i += 1) {
        const ry = y + 25 + i * 36;
        const path = amd ? [[x + 176, ry, 26], [x + 85, ry, 22]] : [[x + 27, ry, 22], [x + 102, ry, 22]];
        p.flow({ path, tone: "active", count: 2, period: 1100 });
      }
    }
  }

  function stepCompare(p, c) {
    const amd = c.vendor === "amd";
    const cu = p.narrow ? [280, 280] : [320, -160];
    const near = (at, tx, ty) => { const [ax, ay] = S.P(...at); return { at, dx: tx - ax, dy: ty - ay, anchor: "middle" }; };
    miniUnit(p, c, "nvidia", 0, 0);
    miniUnit(p, c, "amd", cu[0], cu[1]);
    p.pill({ key: "p-nv", ...near([100, 0, 14], p.narrow ? -150 : -130, -90), text: ["4 schedulers", "4 issues / cycle · 32 lanes"], tone: amd ? "dark" : "active", fs: 13, sig: "pnv" + amd });
    p.pill({ key: "p-amd", ...near([cu[0] + 200, cu[1] + 100, 14], p.narrow ? 160 : 560, p.narrow ? 470 : 312), text: ["1 arbiter, round robin", "wave64 = 4 × 16 lanes"], tone: amd ? "active" : "dark", fs: 13, sig: "pamd" + amd });
    const gAt = amd ? [cu[0] + 200, cu[1] + 200, 0] : [200, 200, 0];
    p.gauge({ key: "g1", ...near(gAt, p.narrow ? 150 : amd ? 170 : -120, p.narrow ? (amd ? 500 : 220) : amd ? 322 : 290), value: amd ? 64 : 128, max: 128, text: amd ? "64 / cycle" : "128 / cycle", label: amd ? "CU lanes" : "SM lanes", tone: "pass", sig: "g1x" + amd });
    p.card({ key: "card", corner: "tr", title: "SM vs CU", rows: [["Warp size", "32 vs 64"], ["Issue", "4 schedulers vs 1 arbiter"], ["Lanes per group", "32 vs 16"], ["Passes per instr.", "1 vs 4 (wave64)", true], ["Uniform work", "uniform path vs SALU"]], sig: "cx" + c.vendor });
  }

  function stepRecap(p, c) {
    const v = V[c.vendor], amd = c.vendor === "amd", st = statesOf(c);
    drawSM(p, c, { picked: (i) => firstEligible(st[i]), lanesOn: () => true, mxOn: () => true, sharedOn: true, slabTone: () => "work" });
    for (let i = 0; i < (amd ? 1 : 4); i += 1) {
      const path = issuePath(i, amd);
      p.wire({ key: "iss" + i, path, state: "flow", sig: "r-iss" + c.vendor });
      p.flow({ path, tone: "active", count: 2, period: 1300 });
    }
    p.pill({ key: "p-sched", ...put(A.sched(0, amd), amd ? "R1" : "TL1"), text: amd ? ["1 issue / cycle,", "4 cycles per wave64"] : ["1 ready warp per", "scheduler per cycle"], tone: "work", fs: 13, sig: "rs" + c.vendor });
    p.pill({ key: "p-regs", ...put(A.regs(0, amd), "TM"), text: ["registers stay put:", "free switch, capped pool"], tone: "kv", fs: 13, sig: "rr" + c.vendor });
    p.pill({ key: "p-mx", ...put(A.tensor(3), "R3"), text: [amd ? "1 MFMA → Matrix Core" : "1 mma → Tensor Core", "a whole tile"], tone: "pass", fs: 13, sig: "rm" + c.vendor });
    p.card({ key: "card", corner: "tr", title: v.gpu + " " + v.unit + " in one card", rows: amd
      ? [["SIMDs × lanes", "4 × 16 = 64"], ["Issue", "1 VALU / cycle, 4 cycles"], ["Wave pools", "4 × up to 10"], ["VGPRs · LDS", "512 KiB · 64 KB"], ["Matrix Cores", "4 per CU", true]]
      : [["Partitions × lanes", "4 × 32 = 128"], ["Issue", "4 warp-instr. / cycle"], ["Warp slots", "64 per SM"], ["Registers · shared", "256 KB · ≤ 228 KB"], ["Tensor Cores", "1 per partition", true]], sig: "cr" + c.vendor });
  }

  const DRAW = [stepKitchen, stepParts, stepStates, stepCycle, stepStall, stepBudget, stepTensor, stepCompare, stepRecap];

  /* ------------------------------------------------------------ lesson */
  const isAmd = (c) => c.vendor === "amd";
  const mainBox = "-400 -140 1060 610";
  const mainCompact = "-330 -50 760 490";

  L["gpu-sm"] = {
    id: "gpu-sm",
    title: "Inside one SM: how warps get issued",
    goal: "Open one streaming multiprocessor (AMD: compute unit) and watch it work cycle by cycle: four partitions, pools of resident warps, schedulers that issue from whichever warp is ready, free switching on a stall, the register budget, and one warp-wide instruction feeding a Tensor / Matrix Core.",
    viewBox: (c) => (c.step === 7 ? "-300 -170 1020 520" : mainBox),
    compactViewBox: (c) => (c.step === 7 ? "-230 -60 470 640" : mainCompact),
    legend: [["Lanes (busy)", "#a84028"], ["Scheduler · issue", "#a87a25"], ["Tensor / Matrix Cores", "#2e7556"], ["Registers · shared · memory wait", "#356283"]],
    toggles: [vendorToggle, poolToggle],
    steps: [
      {
        name: "Kitchen",
        tag: "Problem",
        title: (c) => (isAmd(c) ? "Open one CU: a kitchen with four stations and one caller. Why would its lanes ever idle?" : "Open one SM: a kitchen with four stations. Why would its lanes ever idle?"),
        copy: (c) => (isAmd(c)
          ? "Symptom: a decode kernel keeps the GPU busy for the whole run, yet the profiler shows most issue slots (chances to start work) empty. The drawing shows the healthy case first, every station cooking, so later steps can show what breaks it. Zoom into one compute unit (CU) and picture a kitchen with four stations (SIMD units), each with a rack of order tickets (wavefronts), a drawer of ingredients (its share of the vector registers) and 16 cooks (lanes); one caller (the issue arbiter) serves one station per cycle in turn, and a pantry (LDS) and a prep cook for shared jobs (the scalar unit) serve all four. Throughput comes from always having a ticket ready when a station is called, not from cooking any one order faster. Step 5 explains the symptom; steps 2 to 4 build the pieces."
          : "Symptom: a decode kernel keeps the GPU busy for the whole run, yet the profiler shows most issue slots (chances to start work) empty. The drawing shows the healthy case first, every station cooking, so later steps can show what breaks it. Zoom into one streaming multiprocessor (SM) and picture a kitchen with four stations, each with a head chef (a warp scheduler) holding a rack of order tickets (resident warps), a drawer of ingredients (its slice of the register file) and 32 cooks (FP32 lanes); the pantry in front (L1 + shared memory) is shared by all four. Every cycle each chef calls one ready ticket, so throughput comes from always having a ticket ready, not from cooking any one order faster. Step 5 explains the symptom; steps 2 to 4 build the pieces."),
        note: ["Schematic", "The symptom is an illustrative case. Positions and sizes are not to scale; 8 ticket slots are drawn per station. Click a station to open it."],
      },
      {
        name: "Partitions",
        tag: "Anatomy",
        title: (c) => (isAmd(c) ? "A CDNA CU is four 16-lane SIMDs fed by one sequencer, plus a scalar unit and LDS" : "An SM is four sub-partitions, each with its own scheduler, registers and units"),
        copy: (c) => (isAmd(c)
          ? "AMD's HIP hardware page describes a CDNA CU as four SIMD processors of 16 lanes each (64 per CU), with the vector registers (VGPRs) split across the four SIMDs. The sequencer keeps resident wavefronts in four pools, up to 10 each on CDNA 3, and one issue arbiter picks from one pool per cycle. A scalar unit (SALU, with 12.5 KiB of scalar registers per CU) runs the work that is the same for all 64 threads, such as loop counters and addresses, and the 64 KB LDS is shared; MI300X's 512 KiB of VGPRs per CU gives each SIMD 128 KiB."
          : "NVIDIA's Nsight Compute guide states it directly: each SM is partitioned into four processing blocks (sub-partitions), each with a warp scheduler, a register file, integer and floating-point units, load/store units, a special function unit (SFU) and Tensor Cores; the L1 data cache / shared memory is shared by all four. Dividing H100's per-SM totals by four gives 32 FP32 lanes, 1 Tensor Core and 64 KB of registers per partition. A warp stays on one partition from launch to completion, so an SM is really four small machines that share a pantry, and a kernel needs at least 4 warps per SM just to give every scheduler something."),
        note: (c) => (isAmd(c)
          ? ["Derived / schematic", "128 KiB per SIMD is 512 KiB ÷ 4. MI300X has 4 Matrix Cores per CU; drawing one per SIMD row, and the arbiter's place, are schematic."]
          : ["Derived counts", "NVIDIA lists the units per sub-partition, not the split: per-partition numbers are H100's per-SM totals ÷ 4. LD/ST and SFU are drawn without counts, and the per-partition L0 instruction cache (Volta white paper) is not drawn."]),
      },
      {
        name: "Warp states",
        tag: "Scheduling",
        title: (c) => `Resident ${V[c.vendor].warps} are eligible, waiting on memory, or waiting at a barrier`,
        copy: (c) => {
          const v = V[c.vendor], k = counts(c), n = nOf(c);
          return `A ${v.part} does not hold one ${v.warp} but a pool of them, each with its registers already loaded. Every cycle the scheduler checks its pool: a ${v.warp} is eligible only if its next instruction is decoded, its inputs are ready and the unit it needs is free; otherwise it is stalled, most often waiting for a load from memory or for sibling ${v.warps} at a barrier (__syncthreads()). In this snapshot, with ${n} per pool, ${k.e} of ${k.n} are eligible${4 - issuing(c) ? ` and one pool has none at all` : ""}. In memory-bound LLM decoding most ${v.warps} sit in the blue state, so the size of the pool decides whether anything is ready.`;
        },
        note: (c) => (isAmd(c)
          ? ["Official wording", "AMD: “The sequencer maintains warp state and coordinates instruction execution across different functional units.” (HIP docs) The state mix drawn is illustrative."]
          : ["Official wording", "“Active warps that are not stalled (Eligible Warps) are ready to issue their next instruction.” (Nsight Compute guide) The state mix drawn is illustrative."]),
      },
      {
        name: "One cycle",
        tag: "Mechanism",
        title: (c) => {
          const used = issuing(c);
          if (isAmd(c)) return used === 4 ? "One issue per cycle, four cycles per wave64 instruction: all four SIMDs stay busy" : "SIMD 1's pool has nothing ready when its turn comes, so it idles for 4 cycles";
          return used === 4 ? "Each cycle, each of the 4 schedulers issues one instruction from one eligible warp" : "Partition 2 has no eligible warp, so its issue slot is wasted this cycle";
        },
        copy: (c) => {
          const used = issuing(c);
          if (isAmd(c)) {
            return "The CDNA issue arbiter visits one pool per cycle, round robin, and can send one vector (VALU) instruction to that pool's SIMD. A wavefront has 64 threads but a SIMD has 16 lanes, so the instruction takes 4 cycles; by the time the arbiter comes back, that SIMD is free again, so one issue per cycle keeps 4 × 16 = 64 lanes busy. "
              + (used === 4 ? "Here every pool has a ready wavefront, so all 4 SIMDs stay busy. " : "Here SIMD 1's two wavefronts are both stalled, so it sits out its turn: 3 of 4 SIMDs busy, 48 of 64 lanes. ")
              + "In the same cycle the arbiter may also issue a scalar, memory, LDS and branch instruction, up to five in total.";
          }
          return "In one cycle every scheduler picks one eligible warp from its own pool and issues that warp's next instruction to its 32 lanes, so the SM starts up to 4 warp-instructions, 4 × 32 = 128 thread-operations, matching its 128 FP32 lanes. The four schedulers work independently, and a warp never moves to another partition. "
            + (used === 4 ? "Here all four pools have an eligible warp, so all 4 issue slots are used. " : "Here partition 2's two warps are both stalled, so its slot is skipped: 3 of 4 issue slots are used and 32 lanes idle. ")
            + "Nsight Compute's issue-slot and “no eligible” counters measure exactly this.";
        },
        note: (c) => (isAmd(c)
          ? ["Official wording", "“executing one instruction takes four cycles (one cycle per 16 threads)” (HIP docs). AMD also notes CDNA 3 SIMDs can execute 256 operations per cycle per CU; the 16-lane model is the documented baseline."]
          : ["Official wording", "“At each instruction issue cycle, a warp scheduler selects a warp with threads ready to execute its next instruction … and issues the instruction to those threads.” (CUDA guide) One instruction per scheduler per cycle is the simplified model."]),
      },
      {
        name: "Stall",
        tag: "Technique",
        title: (c) => {
          const v = V[c.vendor];
          return nOf(c) >= needWarps ? `${v.Warp} 0 waits for memory; next cycle the scheduler issues from another ${v.warp}, at no cost` : `${v.Warp} 0 waits for memory and no other ${v.warp} is ready: the lanes go idle`;
        },
        copy: (c) => {
          const v = V[c.vendor], n = nOf(c);
          return `${v.Warp} 0 has just issued a load from HBM. The data will take hundreds of cycles, so the ${v.warp} is marked stalled and, on the very next cycle, the scheduler simply picks another eligible ${v.warp}. Nothing is saved or restored: every resident ${v.warp}'s registers and program counter already live on chip, so the switch costs zero cycles, unlike a CPU context switch. `
            + (n >= needWarps
              ? `With ${n} per pool, each covering ${BURST} cycles of work while the others wait ${WAIT}, there is always someone to issue from: the fix for the symptom in step 1.`
              : `With only ${n}, the second soon stalls as well and the slot stays empty 75% of the time. That is the symptom from step 1: an under-occupied decode kernel, busy on paper, idle in the issue slots.`);
        },
        note: (c) => ["Illustrative numbers", `The ${BURST}-cycle burst and ${WAIT}-cycle wait are teaching values, also used in the GPU memory lesson. ` + (isAmd(c) ? "AMD: “single-cycle context switching between warps with zero overhead, as all warp contexts remain resident on the CU.”" : "NVIDIA: “switching between warps incurs no cost.”")],
      },
      {
        name: "Budget",
        tag: "Trade-off",
        title: (c) => (isAmd(c) ? "Registers cap the pool: 16 KiB per wavefront at 64 VGPRs, 8 per SIMD" : "Registers cap the pool: 8 KB per warp at 64 registers, 8 per partition"),
        copy: (c) => {
          const n = nOf(c);
          if (isAmd(c)) {
            return "Zero-cost switching has a price: every resident wavefront keeps all its vector registers on its SIMD. At 64 VGPRs per thread one wavefront needs 64 × 64 × 4 B = 16 KiB, so a SIMD's 128 KiB holds 8 wavefronts, 32 per CU. "
              + (n >= 8 ? "This pool of 8 fills the SIMD's registers; a ninth wavefront would need fewer registers per thread. " : "This pool of 2 uses only 32 KiB of 128 KiB: the limit here is how many wavefronts the launch provides, not the registers. ")
              + "The 64 KB LDS is the other budget: it is assigned per workgroup, so kernels that stage big tiles in LDS, as attention and GEMM kernels do, fit fewer workgroups per CU.";
          }
          return "Zero-cost switching has a price: every resident warp keeps all its registers in its partition's 64 KB slice. At 64 registers per thread one warp needs 32 × 64 × 4 B = 8 KB, so a slice holds 8 warps and the SM 32 of its 64 (50% occupancy, as in Inside a GPU, step 7). "
            + (n >= 8 ? "This pool of 8 fills the slice; a ninth warp would need fewer registers per thread. " : "This pool of 2 uses only 16 KB of 64 KB: the limit here is how many warps the launch provides, not the registers. ")
            + "Shared memory (up to 228 KB per SM) is the other budget: it is assigned per thread block, so kernels that stage big tiles, as attention and GEMM kernels do, fit fewer blocks per SM.";
        },
        note: ["Simplified arithmetic", "Ignores allocation granularity and other limits; 64 registers per thread is an example. Per-partition slices are per-SM totals ÷ 4."],
      },
      {
        name: "Tensor Core",
        tag: "Technique",
        title: (c) => (isAmd(c) ? "One wavefront-wide MFMA instruction hands a whole tile to a Matrix Core" : "One warp-wide mma instruction hands a whole 16×16×16 tile to the Tensor Core"),
        copy: (c) => (isAmd(c)
          ? "A Matrix Core is driven by one wavefront-wide MFMA instruction. For V_MFMA_F32_16X16X4_F32 the 64 threads hold pieces of a 16×4 A, a 4×16 B and a 16×16 C in their vector registers, and D goes back to vector registers: 16 × 16 × 4 = 1,024 multiply-adds from one instruction, against 64 for a plain FMA. MI300X has 4 Matrix Cores per CU (1,216 in total) and they run independently of the vector ALU, so other wavefronts can do address math and loads meanwhile; that overlap is what keeps prefill and training GEMMs near peak."
          : "For matrix math the warp stops thinking in lanes. All 32 threads cooperate in one warp-level instruction (wmma::mma_sync in CUDA C++): each thread holds pieces of the A, B and C tiles in its registers, and the partition's Tensor Core computes D = A × B + C. For an FP16 16×16×16 shape that is 4,096 multiply-adds from one issue slot, against 32 for a plain FP32 FMA instruction. GEMM-heavy prefill and training reach high FLOPS only when Tensor Core instructions issue back to back while other warps load the next tiles."),
        note: (c) => (isAmd(c)
          ? ["Official wording", "MI300 ISA: “Multiply the 16x4 matrix in the first input by the 4x16 matrix in the second input and add the 16x16 matrix in the third input.” Tile timing is not shown."]
          : ["Official wording", "“C++ warp matrix operations leverage Tensor Cores … This requires co-operation from all threads in a warp.” 16x16x16 is a listed FP16 shape (CUDA guide). Tile timing is not shown."]),
      },
      {
        name: "SM vs CU",
        tag: "NVIDIA vs AMD",
        title: (c) => (isAmd(c) ? "MI300X CU: one rotating arbiter and 64-thread wavefronts on 16-lane SIMDs" : "H100 SM: four independent schedulers, each driving 32 lanes"),
        copy: (c) => (isAmd(c)
          ? "The MI300X CU splits into four 16-lane SIMDs fed by one arbiter that rotates between their pools; a 64-thread wavefront takes 4 cycles per vector instruction, so one issue per cycle still keeps all four busy, and a scalar unit takes the work shared by the whole wavefront. The H100 SM instead has four schedulers, each issuing to its own 32 lanes every cycle. Both hide memory latency the same way, with many resident warps whose registers stay put. For LLM kernels the visible difference is the width: reductions and warp shuffles in softmax or layer norm written for 32 threads must be checked on 64-wide wavefronts."
          : "The H100 SM splits into four partitions, each with its own scheduler issuing to 32 lanes every cycle, so a 32-thread warp maps onto one lane group. The MI300X CU has four 16-lane SIMDs fed by one arbiter that rotates between their pools; a 64-thread wavefront takes 4 cycles per instruction, so one issue per cycle still keeps all four busy. Both hide memory latency the same way, with many resident warps whose registers stay put. For LLM kernels the visible difference is the width: reductions and warp shuffles in softmax or layer norm written for 32 threads must be checked on 64-wide wavefronts."),
        note: ["Click to compare", "Click either unit to open its partitions in step 2 for that vendor. NVIDIA has a scalar path too: Nsight Compute lists a “Uniform Data Path” for instructions where all threads use the same input."],
      },
      {
        name: "Recap",
        tag: "Summary",
        title: (c) => (isAmd(c) ? "One CU, cycle by cycle: never let a wave pool run dry" : "One SM, cycle by cycle: keep a ready warp in every pool"),
        copy: (c) => (isAmd(c)
          ? "A CDNA CU is four 16-lane SIMDs. The arbiter issues one vector instruction per cycle, round robin, and each wave64 instruction runs 4 cycles; wavefronts that wait on memory or barriers are skipped at zero cost because their registers stay resident; VGPRs and LDS cap how many can be resident; and one MFMA hands a whole tile to a Matrix Core. For a fast LLM kernel: enough resident wavefronts to hide memory waits, modest VGPRs per thread so they fit, and MFMAs issued back to back."
          : "An H100 SM is four partitions. Each scheduler issues one instruction per cycle from an eligible warp; warps that wait on memory or barriers are skipped at zero cost because their registers stay resident; registers and shared memory cap how many warps can be resident; and one warp-wide mma hands a whole tile to the partition's Tensor Core. For a fast LLM kernel: enough resident warps to hide memory waits, modest registers per thread so they fit, and Tensor Core instructions issued back to back."),
        note: ["One-line pitch", "Four pools, one issue each per cycle (AMD: one per cycle, four cycles each). Click any part to revisit its step."],
      },
    ],
    status: (c) => {
      const v = V[c.vendor], n = nOf(c);
      return [
        v.gpu + " · one " + v.unit + " as a kitchen",
        "4 " + v.parts + " per " + v.unit,
        "Warp states · " + n + " per pool",
        "One cycle · " + issuing(c) + "/4 " + (isAmd(c) ? "SIMDs busy" : "slots used"),
        "Stall · issue slots " + busyPct(n) + "% (illustrative)",
        "Register budget · " + n + " per pool",
        v.mxs + " · one instruction, one tile",
        "SM vs CU · " + v.gpu + " in focus",
        "Recap · " + v.gpu,
      ][c.step];
    },
    draw(p, c) {
      DRAW[c.step](p, c);
    },
    readouts(c) {
      const v = V[c.vendor], amd = isAmd(c), n = nOf(c), k = counts(c), used = issuing(c);
      const pool = POOL_STEPS.includes(c.step);
      const focus = ["Symptom: idle lanes", amd ? "4 SIMDs per CU" : "4 partitions per SM", "Warp states", amd ? "One cycle · round robin" : "One issue cycle", "Stall → switch", "Register budget", amd ? "Matrix Core issue" : "Tensor Core issue", "SM vs CU", "Recap"][c.step];
      const key = [
        "—",
        amd ? "16 lanes per SIMD" : "32 lanes per partition",
        `${k.e} of ${k.n} eligible`,
        amd ? used + " of 4 SIMDs busy" : used + " of 4 issue slots",
        busyPct(n) + "% slots busy (illustr.)",
        `regs ${n * v.perWarp} of ${v.slice} ${v.kb}`,
        amd ? "1,024 FMAs per issue" : "4,096 FMAs per issue",
        "warp 32 vs wavefront 64",
        amd ? "1 issue × 4 cycles" : "4 issues per cycle",
      ][c.step];
      const resident = c.step === 0 ? "—" : pool ? `${n} per pool · ${4 * n} per ${v.unit}` : amd ? "≤ 10 per pool · 40 / CU" : "≤ 16 per pool · 64 / SM";
      const detail = [
        amd ? "station = SIMD, caller = arbiter" : "station = partition, chef = scheduler",
        amd ? "64 lanes ÷ 4 = 16 per SIMD" : "128 lanes ÷ 4 = 32 per partition",
        `${k.e} eligible · ${k.m} on memory · ${k.b} at barrier`,
        amd ? "64 threads ÷ 16 lanes = 4 cycles" : used + " × 32 = " + used * 32 + " thread-ops this cycle",
        `(${BURST} + ${WAIT}) ÷ ${BURST} = ${needWarps} needed, ${n} resident`,
        `${n} × ${v.perWarp} ${v.kb} = ${n * v.perWarp} of ${v.slice} ${v.kb}`,
        amd ? "16 × 16 × 4 vs 64 per FMA" : "16 × 16 × 16 vs 32 per FMA",
        "32 vs 64 threads · 4 vs 1 issuers",
        "pools → issue → lanes / matrix",
      ][c.step];
      const tone = c.step === 3 ? (used === 4 ? "pass" : "stop") : c.step === 4 ? (n >= needWarps ? "pass" : "stop") : null;
      return [
        ["Focus", focus],
        ["Key number", key, tone],
        ["Resident", resident],
        ["Lanes", amd ? "16 per SIMD · 64 per CU" : "32 per partition · 128 per SM"],
        ["Registers", amd ? "128 KiB per SIMD (512 ÷ 4)" : "64 KB per partition (256 ÷ 4)"],
        ["This step", detail, "log"],
      ];
    },
    quiz: [
      {
        q: "On an H100 SM, a warp in partition 1 stalls on a global-memory load. What happens on the next cycle?",
        options: ["Partition 1's scheduler issues from another eligible warp in its own pool, at no switching cost", "The warp's registers are copied out to memory so another warp can use the register file", "The stalled warp moves to partition 2, which has a free scheduler"],
        answer: 0,
        why: "Every resident warp keeps its registers and program counter on chip and stays on its sub-partition from launch to completion, so the scheduler simply picks another eligible warp; nothing is saved or moved.",
      },
      {
        q: "An MI300X CU's arbiter issues only one vector instruction per cycle. Why can all four SIMDs still stay busy?",
        options: ["Each wave64 instruction occupies a 16-lane SIMD for 4 cycles, so the arbiter is back before that SIMD is free", "Each SIMD secretly has its own scheduler that issues every cycle", "The scalar unit executes the other three SIMDs' vector instructions"],
        answer: 0,
        why: "64 threads ÷ 16 lanes = 4 cycles per instruction. Visiting the four pools round robin, one per cycle, refills each SIMD exactly when it finishes, as long as its pool has a ready wavefront.",
      },
    ],
    sources: [SRC.ncu, SRC.cuda, SRC.hopper, SRC.tuning, SRC.h100, SRC.volta, SRC.hipHw, SRC.hipModel, SRC.specs, SRC.cdna3, SRC.isa],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "gpu-sm": {
      minutes: 12, level: "Intermediate",
      metrics: ["Focus", "Key number", "Resident"],
      learn: [
        ["How an SM splits into four partitions (AMD: four SIMDs)", 1],
        ["What makes a warp eligible, stalled or stuck at a barrier", 2],
        ["How schedulers fill issue slots every cycle", 3],
        ["Why a stall costs nothing to switch, and how registers cap the pool", 5],
        ["How one warp-wide instruction drives a Tensor / Matrix Core", 6],
      ],
      ideas: [
        "An SM (CU) is a kitchen of four stations; throughput comes from always having a ready ticket.",
        "Each partition has its own scheduler, register slice and lanes; L1 / shared memory is shared by all four.",
        "A warp is eligible only when its next instruction, its inputs and its unit are all ready.",
        "Each scheduler issues from one eligible warp per cycle; an empty pool wastes the slot.",
        "On a stall the scheduler switches to another resident warp at zero cost, because registers stay on chip.",
        "Registers per thread and shared memory decide how many warps a pool can hold.",
        "One warp-wide mma / MFMA hands a whole tile to the matrix unit: far more work per issue slot.",
        "NVIDIA: 4 schedulers × 32 lanes. AMD: 1 rotating arbiter, wave64 over 4 cycles on 16 lanes.",
        "Keep every pool stocked with ready warps, keep registers modest, keep the matrix units fed.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "gpu-sm": [
      (c) => (c.vendor === "amd" ? "cu = 4 × SIMD16 + scalar + LDS   # one caller" : "sm = 4 × partition   # four head chefs"),
      (c) => (c.vendor === "amd" ? "simd = { wave_pool[10], vgpr[128 KiB], lanes[16], mfma }" : "partition = { scheduler, regs[64 KB], fp32[32], tensor_core }"),
      "state(w) = eligible if decoded && inputs_ready && unit_free",
      (c) => (c.vendor === "amd" ? "each cycle: simd = pools[t % 4]; issue(simd.ready())   # 4 cycles each" : "each cycle: for s in schedulers: s.issue(s.pool.pick_eligible())"),
      "v = global[i];   // warp stalls → scheduler.pick(next_ready)   # 0-cycle switch",
      (c) => (c.vendor === "amd" ? "waves_per_simd = 128 KiB / (64 * vgprs * 4 B)" : "warps_per_partition = 64 KB / (32 * regs * 4 B)"),
      (c) => (c.vendor === "amd" ? "D = v_mfma_f32_16x16x4_f32(A, B, C)   # one wavefront" : "wmma::mma_sync(D, A, B, C);   // 16x16x16, one warp"),
      "warpSize: 32 (NVIDIA) vs 64 (CDNA)",
      "keep pools stocked → issue every cycle → feed the matrix units",
    ],
  });
})();
