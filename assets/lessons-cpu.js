/* Lesson 02 · Inside a CPU: zoom from the socket package to one core.
   Package, die and core drawings are self-drawn schematics (not to scale, unit positions are not
   floor plans). Spec numbers come from Intel's Xeon 6980P specification page, Xeon 6 product brief
   and Xeon 6 HPC tuning guide, and from AMD's EPYC 9005 product pages, data sheet and 5th Gen EPYC
   architecture white paper. Cycle counts, the out-of-order window and busy percentages are teaching
   illustrations and are labelled as such in the step notes. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    ark: ["Intel · Xeon 6980P specifications (128 cores, 256 threads, 504 MB cache, 12 memory channels, DDR5-6400 / MRDIMM 8800, 96 PCIe 5.0 lanes, AMX)", "https://www.intel.com/content/www/us/en/products/sku/240777/intel-xeon-6980p-processor-504m-cache-2-00-ghz/specifications.html"],
    brief: ["Intel · Xeon 6 processor family product brief (up to 128 P-cores or 288 E-cores, 504 MB L3, AVX-512 with two 512-bit FMA units, AMX)", "https://cdrdv2-public.intel.com/845771/Intel-Xeon6-ProductBrief.pdf"],
    tuning: ["Intel · Xeon 6 with P-cores tuning guide for HPC (3 compute dies, 4 memory channels per die, 2 MB L2 per core, I/O dies)", "https://cdrdv2-public.intel.com/858491/858491-Xeon6_HPC_Tuning_Guide_v1.4.pdf"],
    series: ["AMD · EPYC 9005 series (up to 192 Zen 5 or Zen 5c cores)", "https://www.amd.com/en/products/processors/server/epyc/9005-series.html"],
    e9755: ["AMD · EPYC 9755 (128 cores, 256 threads, 512 MB L3, 12 channels, PCIe 5.0 x128)", "https://www.amd.com/en/products/processors/server/epyc/9005-series/amd-epyc-9755.html"],
    e9965: ["AMD · EPYC 9965 (192 cores, 384 MB L3)", "https://www.amd.com/en/products/processors/server/epyc/9005-series/amd-epyc-9965.html"],
    sheet: ["AMD · EPYC 9005 series data sheet (12 DDR5-6400 channels, 128 PCIe 5.0 lanes, 160 in 2P, full 512-bit data paths)", "https://www.amd.com/content/dam/amd/en/documents/epyc-business-docs/datasheets/amd-epyc-9005-series-processor-datasheet.pdf"],
    wp: ["AMD · 5th Gen EPYC processor architecture white paper (CCDs, I/O die, 1 MB L2, 32 MB L3 per CCD, 48 KB L1D, 512-bit AVX-512 data path)", "https://www.amd.com/content/dam/amd/en/documents/epyc-business-docs/white-papers/5th-gen-amd-epyc-processor-architecture-white-paper.pdf"],
    hopper: ["NVIDIA · Hopper architecture in depth (H100 SXM5: 132 SMs, 128 FP32 cores per SM)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    mi300: ["AMD · ROCm MI300 microarchitecture (304 CUs)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi300.html"],
    mi300x: ["AMD · Instinct MI300X (304 CUs, 19,456 stream processors)", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
  };

  const V = {
    intel: {
      brand: "Intel Xeon 6", sku: "Xeon 6980P", coreName: "P-core", coreNames: "P-cores",
      cores: 128, threads: 256, l2: "2 MB", l3: "504 MB", l3n: 504,
      mem: "12 ch DDR5-6400", memLong: "12 channels of DDR5-6400 (MRDIMM 8800)",
      pcie: "96 PCIe 5.0 lanes", dies: "3 compute + I/O dies", die: "compute die", Die: "Compute die",
      smt: "Hyper-Threading", vec: "2 × 512-bit FMA units", max: "288 E-cores (Xeon 6 E-core)",
      gpu: "H100 SXM", gpuLanes: 16896, gpuLanesTxt: "16,896", gpuHow: "132 SMs × 128",
    },
    amd: {
      brand: "AMD EPYC 9005", sku: "EPYC 9755", coreName: "Zen 5 core", coreNames: "Zen 5 cores",
      cores: 128, threads: 256, l2: "1 MB", l3: "512 MB", l3n: 512,
      mem: "12 ch DDR5-6400", memLong: "12 channels of DDR5-6400",
      pcie: "128 PCIe 5.0 lanes", dies: "16 CCDs + 1 I/O die", die: "CCD", Die: "CCD",
      smt: "SMT", vec: "full 512-bit data path", max: "192 Zen 5c (EPYC 9965)",
      gpu: "MI300X", gpuLanes: 19456, gpuLanesTxt: "19,456", gpuHow: "304 CUs × 64",
    },
  };
  const isAmd = (c) => c.vendor === "amd";
  const vendorToggle = { id: "vendor", label: "CPU", options: [["intel", "Intel Xeon 6"], ["amd", "AMD EPYC 9005"]] };

  // Cache-miss worksheet (illustrative): latency of one load, and how much independent work the
  // out-of-order window can find meanwhile (200 instructions at 4 per cycle = 50 cycles).
  const MISS_STEP = 6;
  const LAT = { l1: 4, l2: 14, l3: 60, ram: 300 };
  const LEVEL = { l1: "L1", l2: "L2", l3: "L3", ram: "RAM" };
  const WINDOW = 200, WIDTH = 4, COVER = WINDOW / WIDTH;
  const levelOf = (c) => (c.step === MISS_STEP ? c.found || "ram" : "ram");
  const stallOf = (lv) => Math.max(0, LAT[lv] - COVER);
  const busyOf = (lv) => Math.round(COVER / Math.max(COVER, LAT[lv]) * 100);
  const missToggle = { id: "found", label: "Data found in", steps: [MISS_STEP], options: [["ram", "RAM"], ["l3", "L3"], ["l2", "L2"], ["l1", "L1"]] };

  // Screen-space placement for callouts: target point (u, v) in view-box units.
  const put = (at, tu, tv) => {
    const [ax, ay] = S.P(...at);
    return { at, dx: tu - ax, dy: tv - ay, anchor: "middle" };
  };

  /* ------------------------------------------------------------ the kitchen ladder (steps 1, 7) */
  // Registers on the core, then L1 / L2, L3 and RAM further away: the chef's board, counter,
  // pantry and fridge. Sizes grow with capacity; distance grows with latency.
  const LAD = {
    core: { x: 0, y: 0, w: 160, d: 160, h: 36 },
    l12: { x: 200, y: 0, w: 80, d: 160, h: 26 },
    l3: { x: 320, y: 0, w: 120, d: 160, h: 46 },
    ram: { x: 480, y: -40, w: 160, d: 240, h: 74 },
  };
  const TOPS = { regs: [80, 80, 46], l1: [240, 80, 30], l2: [240, 80, 30], l3: [380, 80, 50], ram: [560, 80, 78] };

  function ladder(p, c, o = {}) {
    const lv = o.level ?? null;
    const near = (k) => !lv || ["l1", "l2"].includes(lv) ? k === "l12" : k === lv;
    p.sprite({ key: "core", kind: "chip", ...LAD.core, tone: o.stall ? "stop" : "active", state: o.stall ? "hot" : "busy", label: "Core", fs: 15, sig: "core" + Boolean(o.stall), link: 4 });
    // The registers sit on the core's die (the chip's raised centre).
    p.block({ key: "regs", x: 32, y: 40, z: 36, w: 96, d: 80, h: 8, tone: "kv", top: "Registers", fs: 12 });
    p.block({ key: "l12", ...LAD.l12, tone: "kv", dim: Boolean(lv) && !near("l12"), label: ["L1", "L2"], fs: 13, sig: "l12" + (lv || "") });
    p.block({ key: "l3", ...LAD.l3, tone: "kv", dim: Boolean(lv) && !near("l3"), label: ["L3", "shared"], fs: 14, sig: "l3" + (lv || "") });
    // RAM: a bank of DDR5 sticks filling the old footprint, back to front; the front stick is "ram".
    const rd = Boolean(lv) && !near("ram");
    for (let i = 5; i >= 1; i -= 1) p.sprite({ key: "ram" + i, kind: "dimm", x: LAD.ram.x, y: LAD.ram.y + LAD.ram.d - 40 - i * 40, w: LAD.ram.w, d: 40, h: LAD.ram.h, tone: "ink", dim: rd, sig: "ram" + (lv || "") });
    p.sprite({ key: "ram", kind: "dimm", x: LAD.ram.x, y: LAD.ram.y + LAD.ram.d - 40, w: LAD.ram.w, d: 40, h: LAD.ram.h, tone: "ink", dim: rd, label: "RAM · DDR5", labelIcon: "memory", fs: 15, sig: "ram" + (lv || "") });
    if (!p.narrow) p.person({ key: "chef", x: -40, y: 200, tone: o.stall ? "stop" : "work", sig: "chef" + Boolean(o.stall) });
  }

  /* ------------------------------------------------------------ the package (step 2) */
  const PKG = { w: 560, d: 480, h: 12 };
  // Intel: two I/O dies on the long edges, three compute dies between them (memory controllers on
  // the compute dies). AMD: one central I/O die (memory controllers and PCIe) with 16 CCDs around it.
  const IN_DIES = [80, 200, 320];
  const AMD_CCD = (() => {
    const out = [];
    for (const x of [16, 94, 396, 474]) for (const y of [20, 135, 250, 365]) out.push([x, y]);
    return out;
  })();

  function drawPackage(p, c, o = {}) {
    const amd = isAmd(c);
    const hot = o.hot ?? -1;
    p.block({ key: "pkg", x: 0, y: 0, w: PKG.w, d: PKG.d, h: PKG.h, tone: "base", sig: "pkg" + c.vendor });
    if (!amd) {
      p.block({ key: "io0", x: 16, y: 16, z: PKG.h, w: 528, d: 48, h: 8, tone: "ink", top: "I/O die", fs: 12, sig: "io0i" });
      p.block({ key: "io1", x: 16, y: 416, z: PKG.h, w: 528, d: 48, h: 8, tone: "ink", top: "I/O die", fs: 12, sig: "io1i" });
      IN_DIES.forEach((y, i) => {
        const on = hot === -1 || hot === i;
        p.block({ key: "cd" + i, x: 16, y, z: PKG.h, w: 528, d: 80, h: 6, tone: "kv", dim: !on, sig: "cd" + i + on, link: 3 });
        for (let r = 0; r < 2; r += 1) for (let k = 0; k < 10; k += 1) {
          p.block({ key: `cdt${i}-${r}-${k}`, x: 26 + k * 51, y: y + 8 + r * 36, z: PKG.h + 6, w: 40, d: 28, h: 6, tone: "active", dim: !on });
        }
      });
    } else {
      p.block({ key: "io0", x: 180, y: 20, z: PKG.h, w: 200, d: 440, h: 10, tone: "ink", top: "I/O die", fs: 13, sig: "io0a" });
      AMD_CCD.forEach(([x, y], i) => {
        const on = hot === -1 || hot === i;
        p.block({ key: "ccd" + i, x, y, z: PKG.h, w: 70, d: 95, h: 6, tone: "kv", dim: !on, sig: "ccd" + i + on, link: 3 });
        for (let k = 0; k < 8; k += 1) {
          p.block({ key: `ct${i}-${k}`, x: x + 7 + (k % 2) * 30, y: y + 8 + Math.floor(k / 2) * 21, z: PKG.h + 6, w: 26, d: 16, h: 5, tone: "active", dim: !on });
        }
      });
    }
  }

  // A memory bank: DDR5 sticks side by side (40 deep each), back to front; the front stick carries
  // the bank's key and its channel-count pill.
  function dimmBank(p, key, x, y, d, text, sig) {
    for (let k = d / 40 - 1; k >= 1; k -= 1) p.sprite({ key: key + "-" + k, kind: "dimm", x, y: y + d - 40 - k * 40, w: 80, d: 40, h: 30, tone: "ink", sig });
    p.sprite({ key, kind: "dimm", x, y: y + d - 40, w: 80, d: 40, h: 30, tone: "ink", label: text, fs: 12, sig });
  }
  function memBanks(p, c) {
    if (!isAmd(c)) {
      IN_DIES.forEach((y, i) => dimmBank(p, "bank" + i, -160, y, 80, "4 ch", "bank-i" + i));
    } else {
      dimmBank(p, "bank0", -160, 80, 320, "6 ch", "bank-a0");
    }
  }
  // AMD's second bank sits in front of the package, so it is drawn after it.
  function memBankFront(p, c) {
    if (isAmd(c)) dimmBank(p, "bank1", 600, 80, 320, "6 ch", "bank-a1");
  }

  /* ------------------------------------------------------------ one die (step 3) */
  const DIE = { w: 520, d: 320, h: 14 };
  const IOD = { x: 40, y: 400, w: 440, d: 80, h: 18 };
  // Intel compute die: a mesh of tiles (core + private L2 + a slice of L3), memory controllers on
  // the die's edge. AMD Zen 5 CCD: 8 cores (each with 1 MB L2) around one shared 32 MB L3.
  const IN_TILE = (k) => [16 + (k % 4) * 104, 16 + Math.floor(k / 4) * 100];
  const AMD_CORE = (k) => [16 + (k % 4) * 124, k < 4 ? 16 : 216];

  function drawDie(p, c, o = {}) {
    const amd = isAmd(c);
    const lit = o.lit ?? null;
    p.block({ key: "die", x: 0, y: 0, w: DIE.w, d: DIE.d, h: DIE.h, tone: "base", sig: "die" + c.vendor });
    if (!amd) {
      for (let k = 0; k < 12; k += 1) {
        const [x, y] = IN_TILE(k);
        const on = lit === null || lit === k;
        const first = k === 0 && !p.compact;
        p.block({ key: "tc" + k, x, y, z: DIE.h, w: 56, d: 84, h: 16, tone: "active", dim: !on, top: first ? "Core" : null, fs: 11, icon: "chip", link: 4 });
        p.block({ key: "t2" + k, x: x + 58, y, z: DIE.h, w: 14, d: 84, h: 10, tone: "kv", dim: !on });
        p.block({ key: "t3" + k, x: x + 74, y, z: DIE.h, w: 22, d: 84, h: 6, tone: "kv", dim: !on });
      }
      p.block({ key: "imc", x: 440, y: 16, z: DIE.h, w: 64, d: 288, h: 12, tone: "ink", top: "IMC", fs: 12, sig: "imc-i" });
    } else {
      for (let k = 0; k < 8; k += 1) {
        const [x, y] = AMD_CORE(k);
        const on = lit === null || lit === k;
        const first = k === 0 && !p.compact;
        p.block({ key: "tc" + k, x, y, z: DIE.h, w: 80, d: 88, h: 16, tone: "active", dim: !on, top: first ? "Core" : null, fs: 12, icon: "chip", link: 4 });
        p.block({ key: "t2" + k, x: x + 82, y, z: DIE.h, w: 26, d: 88, h: 10, tone: "kv", dim: !on });
      }
      p.block({ key: "l3", x: 16, y: 116, z: DIE.h, w: 488, d: 88, h: 10, tone: "kv", top: "L3 · 32 MB shared", fs: 13, sig: "l3a" });
    }
    p.block({ key: "iod", ...IOD, tone: "ink", top: amd ? "I/O die · 12 mem ctrl" : "I/O die", fs: 13, sig: "iod" + c.vendor });
  }

  function dieMemory(p, c) {
    if (!isAmd(c)) {
      for (let i = 0; i < 4; i += 1) p.sprite({ key: "dimm" + i, kind: "dimm", x: 560, y: i * 80, w: 80, d: 40, h: 30, tone: "ink", sig: "dimm-i" });
    } else {
      p.sprite({ key: "dimm0", kind: "dimm", x: 520, y: 400, w: 80, d: 40, h: 30, tone: "ink", sig: "dimm-a" });
      p.sprite({ key: "dimm1", kind: "dimm", x: 520, y: 440, w: 80, d: 40, h: 30, tone: "ink", sig: "dimm-a" });
    }
    p.sprite({ key: "pcie", kind: "gpu-card", x: 160, y: 520, w: 200, d: 80, h: 26, tone: "pass", label: "PCIe devices", fs: 13 });
  }

  /* ------------------------------------------------------------ one core (steps 4-6) */
  const CORE = { w: 520, d: 400, h: 14 };
  const Z = CORE.h;
  const U = {
    bp: { x: 16, y: 16, w: 120, d: 80 },
    fetch: { x: 152, y: 16, w: 120, d: 80 },
    dec: { x: 288, y: 16, w: 216, d: 80 },
    ren: { x: 16, y: 112, w: 240, d: 80 },
    rob: { x: 272, y: 112, w: 232, d: 80 },
    alu: { x: 16, y: 208, w: 120, d: 80 },
    vec: { x: 152, y: 208, w: 160, d: 80 },
    amx: { x: 328, y: 208, w: 80, d: 80 },
    vecA: { x: 152, y: 208, w: 256, d: 80 },
    ls: { x: 424, y: 208, w: 80, d: 80 },
    regs: { x: 16, y: 304, w: 240, d: 80 },
    l1: { x: 272, y: 304, w: 104, d: 80 },
    l2: { x: 392, y: 304, w: 112, d: 80 },
  };
  const mid = (u, z = Z + 16) => [u.x + u.w / 2, u.y + u.d / 2, z];

  function drawCore(p, c, o = {}) {
    const amd = isAmd(c), v = V[c.vendor];
    const focus = o.focus ?? null; // list of unit names kept bright
    const dim = (k) => Boolean(focus) && !focus.includes(k);
    const H = (k, base) => (o.raise?.includes(k) ? base + 12 : base);
    p.block({ key: "plate", x: 0, y: 0, w: CORE.w, d: CORE.d, h: CORE.h, tone: "base", sig: "plate" + c.vendor });
    p.block({ key: "bp", ...U.bp, z: Z, h: H("bp", 12), tone: "work", dim: dim("bp"), top: "Branch predict", fs: 12 });
    p.block({ key: "fetch", ...U.fetch, z: Z, h: H("fetch", 12), tone: "work", dim: dim("fetch"), top: "Fetch · L1i", fs: 12 });
    p.block({ key: "dec", ...U.dec, z: Z, h: H("dec", 12), tone: "work", dim: dim("dec"), top: "Decode", fs: 13, icon: "gear" });
    p.block({ key: "ren", ...U.ren, z: Z, h: H("ren", 12), tone: "work", dim: dim("ren"), top: "Rename · schedule", fs: 13 });
    p.block({ key: "rob", ...U.rob, z: Z, h: H("rob", 12), tone: "work", dim: dim("rob"), top: "Reorder buffer", fs: 13 });
    p.block({ key: "alu", ...U.alu, z: Z, h: H("alu", 16), tone: "active", dim: dim("alu"), top: "Integer ALUs", fs: 12 });
    if (!amd) {
      p.block({ key: "vec", ...U.vec, z: Z, h: H("vec", 16), tone: "pass", dim: dim("vec"), top: "AVX-512", fs: 13, sig: "vec-i" + H("vec", 16) + dim("vec") });
      p.block({ key: "amx", ...U.amx, z: Z, h: H("amx", 16), tone: "pass", dim: dim("amx"), top: "AMX", fs: 13, icon: "matrix" });
    } else {
      p.block({ key: "vec", ...U.vecA, z: Z, h: H("vec", 16), tone: "pass", dim: dim("vec"), top: "FP · AVX-512", fs: 13, sig: "vec-a" + H("vec", 16) + dim("vec") });
    }
    p.block({ key: "ls", ...U.ls, z: Z, h: H("ls", 16), tone: "ink", dim: dim("ls"), top: "LD/ST", fs: 12 });
    if (o.smt) {
      p.block({ key: "regs", x: 16, y: 304, z: Z, w: 116, d: 80, h: 12, tone: "weights", top: "Regs T0", fs: 12, sig: "regs-t0" });
      p.block({ key: "regs1", x: 140, y: 304, z: Z, w: 116, d: 80, h: 12, tone: "kv", top: "Regs T1", fs: 12, sig: "regs-t1" });
    } else {
      p.block({ key: "regs", ...U.regs, z: Z, h: H("regs", 12), tone: "kv", dim: dim("regs"), top: "Registers", fs: 13 });
    }
    p.block({ key: "l1", ...U.l1, z: Z, h: H("l1", 12), tone: "kv", dim: dim("l1"), top: amd ? "L1D 48 KB" : "L1 data", fs: 12, sig: "l1" + c.vendor + dim("l1") });
    p.block({ key: "l2", ...U.l2, z: Z, h: H("l2", 12), tone: "kv", dim: dim("l2"), top: "L2 · " + v.l2, fs: 12, sig: "l2" + c.vendor + dim("l2") });
  }

  // Instruction path through the pipeline, and the data path from L2 to the registers.
  const instrPath = () => [mid(U.bp, Z + 22), mid(U.fetch, Z + 22), mid(U.dec, Z + 22), [mid(U.dec)[0], mid(U.rob)[1], Z + 22], [mid(U.ren)[0], mid(U.ren)[1], Z + 22], [mid(U.alu)[0], mid(U.alu)[1], Z + 26]];
  const dataPath = () => [mid(U.l2, Z + 20), mid(U.l1, Z + 20), [mid(U.ls)[0], mid(U.l1)[1], Z + 30], mid(U.ls, Z + 26), [mid(U.ls)[0], mid(U.regs)[1] - 8, Z + 34], [mid(U.regs)[0] + 60, mid(U.regs)[1] - 8, Z + 20]];

  /* ------------------------------------------------------------ steps */
  function stepKitchen(p, c) {
    const v = V[c.vendor];
    ladder(p, c);
    const path = [TOPS.ram, [460, 80, 110], TOPS.l3, [310, 80, 70], TOPS.l2, [170, 80, 70], TOPS.regs];
    p.wire({ key: "w-data", path, state: "kv", sig: "k-data" });
    p.flow({ path, tone: "kv", count: 4, period: 3200 });
    p.pill({ key: "p-board", ...put(TOPS.regs, -170, -110), text: ["cutting board:", "registers"], tone: "kv", fs: 13, sig: "pb" });
    p.pill({ key: "p-fridge", ...put(TOPS.ram, 520, 120), text: ["fridge: RAM", "big, far, slow"], tone: "dark", fs: 13, sig: "pf" });
    p.gauge({ key: "g1", ...put([80, 160, 0], -120, 300), value: 100, text: "100%", label: "chef busy", tone: "pass", sig: "g1k" });
    p.card({ key: "card", corner: "tr", title: "Kitchen ↔ CPU", rows: [["Chef", "one core"], ["Cutting board", "registers"], ["Counter", "L1 / L2, private"], ["Pantry", "L3, shared by cores"], ["Fridge", "RAM (" + v.mem + ")", true]], sig: "ck" + c.vendor });
  }

  function stepPackage(p, c) {
    const v = V[c.vendor], amd = isAmd(c);
    memBanks(p, c);
    drawPackage(p, c);
    memBankFront(p, c);
    p.sprite({ key: "dev", kind: "gpu-card", x: 160, y: 560, w: 240, d: 80, h: 28, tone: "pass", label: "PCIe devices", fs: 13, sig: "dev" });
    const pcie = amd ? [[280, 600, 40], [280, 400, 34]] : [[280, 600, 40], [280, 440, 30]];
    p.wire({ key: "w-pcie", path: pcie, state: "flow", sig: "pcie" + c.vendor });
    p.flow({ path: pcie, tone: "pass", count: 2, period: 1800 });
    if (!amd) {
      IN_DIES.forEach((y, i) => {
        const path = [[-80, y + 40, 22], [60, y + 40, 26]];
        p.wire({ key: "w-mem" + i, path, state: "kv", sig: "mem-i" });
        p.flow({ path, tone: "kv", count: 2, period: 1600 + i * 150 });
      });
    } else {
      const left = [[-80, 240, 22], [100, 240, 30], [240, 240, 30]];
      const right = [[600, 240, 22], [460, 240, 30], [320, 240, 30]];
      for (const [k, path] of [["w-mem0", left], ["w-mem1", right]]) {
        p.wire({ key: k, path, state: "kv", sig: "mem-a" });
        p.flow({ path, tone: "kv", count: 3, period: 2000 });
      }
    }
    p.pill({ key: "p-die", ...put(amd ? [51, 67, 24] : [100, 120, 24], amd ? -300 : 60, amd ? -60 : -140), text: amd ? ["CCD: 8 cores + L3", "click to zoom in"] : ["compute die:", "click to zoom in"], tone: "active", fs: 13, sig: "pd" + c.vendor });
    p.pill({ key: "p-io", ...put(amd ? [280, 400, 22] : [280, 440, 20], 120, 470), text: amd ? ["I/O die: memory", "controllers + PCIe"] : ["I/O dies: links", "to PCIe devices"], tone: "dark", fs: 13, sig: "pio" + c.vendor });
    p.gauge({ key: "g1", ...put(amd ? [640, 400, 0] : [-80, 80, 22], amd ? 645 : -300, amd ? 497 : -140), value: 12, max: 12, text: "12", label: "memory channels", tone: "kv", sig: "g1p" + c.vendor });
    p.card({ key: "card", corner: "tr", title: v.sku + " package", rows: amd
      ? [["CCDs × cores", "16 × 8 = 128"], ["L3", "16 × 32 MB = 512 MB", true], ["Memory", v.mem], ["PCIe 5.0", "128 lanes (160 in 2P)"], ["Family max", "192 Zen 5c cores"]]
      : [["Compute dies", "3 + I/O dies"], ["Cores · threads", "128 · 256"], ["L3", "504 MB", true], ["Memory", "12 ch · 4 per die"], ["PCIe 5.0", "96 lanes"]], sig: "cp" + c.vendor });
  }

  function stepDie(p, c) {
    const v = V[c.vendor], amd = isAmd(c);
    dieMemory(p, c);
    drawDie(p, c);
    // Data moves core ↔ L3; misses go to the memory controllers; devices talk through the I/O die.
    if (!amd) {
      const mem = [[124, 58, 34], [472, 58, 34], [580, 20, 30]];
      const mesh = [[44, 158, 34], [440, 158, 34]];
      p.wire({ key: "w-mem", path: mem, state: "kv", sig: "dm-i" });
      p.flow({ path: mem, tone: "kv", count: 3, period: 2200 });
      p.wire({ key: "w-mesh", path: mesh, state: "flow", sig: "mesh" });
      p.flow({ path: mesh, tone: "active", count: 3, period: 2400 });
      p.wire({ key: "w-io", path: [[260, 320, 20], [260, 400, 24]], state: "flow", sig: "io-i" });
    } else {
      const toL3 = [[56, 60, 34], [56, 160, 30], [300, 160, 30]];
      const toMem = [[300, 300, 30], [300, 440, 30], [540, 440, 34]];
      p.wire({ key: "w-l3", path: toL3, state: "kv", sig: "l3w" });
      p.flow({ path: toL3, tone: "kv", count: 2, period: 1800 });
      p.wire({ key: "w-mem", path: toMem, state: "kv", sig: "dm-a" });
      p.flow({ path: toMem, tone: "kv", count: 3, period: 2400 });
    }
    const pcie = [[260, 560, 30], [260, 480, 24]];
    p.wire({ key: "w-pcie", path: pcie, state: "flow", sig: "dp" });
    p.flow({ path: pcie, tone: "pass", count: 2, period: 1800 });
    p.pill({ key: "p-core", ...put(amd ? [56, 60, 30] : [44, 58, 30], -330, -40), text: ["core + private L2", "(" + v.l2 + "): click a core"], tone: "active", fs: 13, sig: "pc" + c.vendor });
    p.pill({ key: "p-mem", ...put(amd ? [540, 460, 26] : [580, 140, 26], amd ? 380 : 520, amd ? 520 : 300), text: amd ? ["12 memory channels", "via the I/O die"] : ["4 channels", "per compute die"], tone: "kv", fs: 13, sig: "pm" + c.vendor });
    p.gauge({ key: "g1", ...put([16, 320, 14], -400, 80), value: amd ? 8 : 12, max: amd ? 8 : 12, text: amd ? "8 + 32 MB L3" : "12 drawn", label: "cores", tone: "active", sig: "g1d" + c.vendor });
    p.card({ key: "card", corner: "tr", title: amd ? "One Zen 5 CCD" : "One compute die", rows: amd
      ? [["Cores", "8, each 1 MB L2"], ["L3", "32 MB, shared by the 8", true], ["Memory controllers", "12, on the I/O die"], ["Per socket", "16 CCDs = 128 cores"]]
      : [["Cores", "each with L1 + 2 MB L2"], ["L3", "a part of 504 MB", true], ["Memory controllers", "4 channels per die"], ["Per socket", "3 dies × 4 = 12 ch"]], sig: "cd" + c.vendor });
  }

  function stepCore(p, c) {
    const v = V[c.vendor], amd = isAmd(c);
    drawCore(p, c);
    const ip = instrPath(), dp = dataPath();
    p.wire({ key: "w-instr", path: ip, state: "flow", sig: "ci" });
    p.flow({ path: ip, tone: "active", count: 4, period: 2600 });
    p.wire({ key: "w-data", path: dp, state: "kv", sig: "cdp" });
    p.flow({ path: dp, tone: "kv", count: 3, period: 2600 });
    p.pill({ key: "p-front", ...put(mid(U.bp), -290, -110), text: ["front end: guess,", "fetch, decode"], tone: "work", fs: 13, sig: "pf" });
    p.pill({ key: "p-ooo", ...put([U.rob.x + U.rob.w, U.rob.y + U.rob.d / 2, Z + 8], 560, 240), text: ["out of order: run", "whatever is ready"], tone: "dark", fs: 13, sig: "po" });
    p.pill({ key: "p-data", ...put([U.l2.x + U.l2.w, U.l2.y + U.l2.d / 2, Z + 8], 480, 400), text: ["data: L2 → L1", "→ registers"], tone: "kv", fs: 13, sig: "pdt" });
    p.gauge({ key: "g1", ...put([U.alu.x + 4, U.alu.y + U.alu.d - 8, Z + 16], -360, 400), value: 4, max: 4, text: "4 / cycle", label: "issue (illus.)", tone: "pass", sig: "g1c" });
    p.card({ key: "card", corner: "tr", title: "One " + v.coreName, rows: amd
      ? [["Front end", "dual-pipe fetch, parallel decode"], ["Integer pipeline", "8 instructions wide"], ["Vector", "full 512-bit data path", true], ["L1 data · L2", "48 KB · 1 MB"]]
      : [["Core", "Redwood Cove"], ["Vector", "AVX-512, 2 × 512-bit FMA", true], ["Matrix", "AMX tiles"], ["L2", "2 MB per core"]], sig: "cc" + c.vendor });
  }

  function stepVector(p, c) {
    const amd = isAmd(c);
    drawCore(p, c, { focus: ["vec", "amx", "regs"], raise: ["vec", "amx"] });
    const u = amd ? U.vecA : U.vec;
    const zTop = Z + 28;
    const n = 16, pitch = (u.w - 16) / n;
    for (let k = 0; k < n; k += 1) p.block({ key: "lane" + k, x: u.x + 8 + k * pitch, y: u.y + 26, z: zTop, w: pitch - 2, d: 30, h: 8, tone: "active" });
    if (!amd) for (let k = 0; k < 9; k += 1) p.block({ key: "tile" + k, x: U.amx.x + 10 + (k % 3) * 21, y: U.amx.y + 12 + Math.floor(k / 3) * 20, z: zTop, w: 18, d: 17, h: 6, tone: "weights" });
    const feed = [mid(U.regs, Z + 20), [mid(U.regs)[0], mid(u)[1] + 26, Z + 46], [mid(u)[0], mid(u)[1] + 26, Z + 46]];
    const back = [[mid(u)[0] + 30, mid(u)[1] - 20, Z + 46], [mid(U.regs)[0] + 60, mid(u)[1] - 20, Z + 56], [mid(U.regs)[0] + 60, mid(U.regs)[1], Z + 20]];
    p.wire({ key: "w-feed", path: feed, state: "kv", sig: "vf" });
    p.flow({ path: feed, tone: "kv", count: 3, period: 1500 });
    p.wire({ key: "w-back", path: back, state: "flow", sig: "vb" });
    p.flow({ path: back, tone: "pass", count: 2, period: 1500 });
    p.pill({ key: "p-vec", ...put([mid(U.vec)[0] - 20, u.y + u.d, Z + 20], -40, 400), text: ["1 instruction:", "16 FP32 lanes"], tone: "active", fs: 13, sig: "pv" });
    if (!amd) p.pill({ key: "p-amx", ...put([U.amx.x + U.amx.w, U.amx.y + U.amx.d / 2, Z + 20], 520, 230), text: ["AMX: tile matrix", "multiply (P-cores)"], tone: "pass", fs: 13, sig: "pamx" });
    else p.pill({ key: "p-amx", ...put([u.x + u.w, u.y + u.d / 2, Z + 20], 520, 230), text: ["AVX-512 runs on a", "full 512-bit path"], tone: "pass", fs: 13, sig: "pamd" });
    p.gauge({ key: "g1", ...put([U.regs.x + 10, U.regs.y + 40, Z + 8], -230, -45), value: 16, max: 16, text: "16 vs 1", label: "numbers per instr.", tone: "pass", sig: "g1v" });
    p.card({ key: "card", corner: "tr", title: "One AVX-512 FMA, FP32", rows: amd
      ? [["Vector width", "512 bits"], ["FP32 numbers", "512 ÷ 32 = 16", true], ["FLOPs (mul + add)", "16 × 2 = 32"], ["Data path", "full 512-bit (Zen 5)"], ["AMX", "not listed for Zen 5"]]
      : [["Vector width", "512 bits"], ["FP32 numbers", "512 ÷ 32 = 16"], ["FLOPs (mul + add)", "16 × 2 = 32"], ["FMA units per core", "2 → 64 FLOPs / cycle", true], ["AMX vs AVX-512", "up to 16× more MACs"]], sig: "cv" + c.vendor });
  }

  function stepSMT(p, c) {
    const v = V[c.vendor];
    drawCore(p, c, { smt: true, focus: ["bp", "fetch", "dec", "ren", "rob", "alu", "vec", "amx", "ls", "regs"] });
    const t0 = [[74, 344, Z + 26], [74, 250, Z + 50], [74, 56, Z + 40], [212, 56, Z + 30], [396, 56, Z + 30], [396, 152, Z + 30], [136, 152, Z + 26], [76, 248, Z + 26]];
    const t1 = [[198, 344, Z + 26], [198, 270, Z + 60], [232, 152, Z + 40], [232, 248, Z + 26]];
    p.wire({ key: "w-t0", path: t0, state: "flow", sig: "t0" });
    p.flow({ path: t0, tone: "weights", count: 4, period: 3000 });
    p.wire({ key: "w-t1", path: t1, state: "kv", sig: "t1" });
    p.flow({ path: t1, tone: "kv", count: 3, period: 2000 });
    p.pill({ key: "p-t0", ...put([74, 344, Z + 12], -270, 400), text: ["thread 0 waits", "on a load"], tone: "dark", fs: 13, sig: "pt0" });
    p.pill({ key: "p-t1", ...put([mid(U.vec)[0] - 20, U.vec.y + U.vec.d, Z + 20], -40, 400), text: ["thread 1 uses", "the idle units"], tone: "kv", fs: 13, sig: "pt1" });
    p.pill({ key: "p-shared", ...put([U.rob.x + U.rob.w, U.rob.y + U.rob.d / 2, Z + 8], 560, 240), text: ["shared: front end,", "units, L1, L2"], tone: "work", fs: 13, sig: "psh" });
    p.gauge({ key: "g1", ...put(mid(U.bp), -290, -110), value: 2, max: 2, text: "2", label: "threads per core", tone: "kv", sig: "g1s" });
    p.card({ key: "card", corner: "tr", title: "What the OS sees", rows: [["Physical cores", String(v.cores)], ["Threads per core", "2 (" + v.smt + ")"], ["Logical CPUs", v.cores + " × 2 = " + v.threads, true], ["Each has its own", "registers + program counter"]], sig: "cs" + c.vendor });
  }

  function stepMiss(p, c) {
    const lv = levelOf(c), lat = LAT[lv], stall = stallOf(lv), busy = busyOf(lv);
    ladder(p, c, { level: lv, stall: stall > 0 && lv === "ram" });
    const from = TOPS[lv];
    const path = lv === "l1" || lv === "l2" ? [TOPS.l2, [170, 80, 64], TOPS.regs]
      : lv === "l3" ? [TOPS.l3, [310, 80, 76], [170, 80, 64], TOPS.regs]
        : [TOPS.ram, [460, 80, 110], [310, 80, 80], [170, 80, 64], TOPS.regs];
    p.wire({ key: "w-load", path, state: "kv", sig: "load" + lv });
    p.flow({ path, tone: stall > 0 ? "stop" : "kv", count: 2, period: 700 + lat * 9 });
    p.pill({ key: "p-lat", ...put(from, lv === "ram" ? 640 : 90, lv === "ram" ? 110 : -110), text: [LEVEL[lv] + ": " + lat + " cycles", "(illustrative)"], tone: stall > 0 ? "stop" : "kv", fs: 13, sig: "pl" + lv });
    p.gauge({ key: "g1", ...put([80, 160, 0], -120, 300), value: busy, text: busy + "%", label: "core busy", tone: busy >= 100 ? "pass" : busy >= 60 ? "work" : "stop", sig: "g1m" + lv });
    p.gauge({ key: "g2", ...put([160, 160, 0], 215, 394), value: stall, max: 250, text: stall + " cyc", label: "stall", tone: stall ? "stop" : "pass", sig: "g2m" + lv });
    p.card({ key: "card", corner: "tr", title: "Illustrative: one load", rows: [["Load from " + LEVEL[lv], lat + " cycles"], ["Window covers", WINDOW + " ÷ " + WIDTH + " = " + COVER + " cycles"], ["Stall", stall ? lat + " − " + COVER + " = " + stall + " cycles" : "none: " + lat + " ≤ " + COVER, stall ? "stop" : true], ["Core busy", stall ? COVER + " ÷ " + lat + " = " + busy + "%" : "100%"]], sig: "cm" + lv });
  }

  function stepVsGpu(p, c) {
    const v = V[c.vendor];
    // CPU: four big cores (control + caches dominate the area), GPU: rows of small lanes.
    p.block({ key: "cpu", x: 0, y: 0, w: 280, d: 320, h: 14, tone: "base", sig: "cpu" });
    [[12, 12], [146, 12], [12, 146], [146, 146]].forEach(([x, y], i) => {
      p.block({ key: "cc" + i, x, y, z: 14, w: 122, d: 52, h: 18, tone: "work", top: i === 0 && !p.compact ? "Control" : null, fs: 12, link: 4 });
      p.block({ key: "cm" + i, x, y: y + 54, z: 14, w: 122, d: 40, h: 12, tone: "kv", top: i === 0 && !p.compact ? "Cache" : null, fs: 12, link: 4 });
      p.block({ key: "ca" + i, x, y: y + 96, z: 14, w: 122, d: 26, h: 22, tone: "active", link: 4 });
    });
    p.block({ key: "cl3", x: 12, y: 280, z: 14, w: 256, d: 30, h: 8, tone: "kv", top: "Shared L3", fs: 12 });
    const gx = 360;
    p.block({ key: "gpu", x: gx, y: 0, w: 280, d: 320, h: 14, tone: "base", sig: "gpu" });
    for (let r = 0; r < 6; r += 1) {
      const y = 12 + r * 50;
      p.block({ key: "gw" + r, x: gx + 12, y, z: 14, w: 20, d: 44, h: 10, tone: "work" });
      for (let k = 0; k < 10; k += 1) p.block({ key: `gl${r}-${k}`, x: gx + 36 + k * 23, y, z: 14, w: 20, d: 44, h: 12, tone: "active" });
    }
    p.wire({ key: "w-cpu", path: [[70, 40, 40], [70, 130, 40]], state: "flow", sig: "wc" });
    p.flow({ path: [[70, 40, 40], [70, 130, 40]], tone: "active", count: 2, period: 900 });
    p.wire({ key: "w-gpu", path: [[gx + 30, 34, 30], [gx + 270, 34, 30]], state: "flow", sig: "wg" });
    for (let r = 0; r < 6; r += 1) p.flow({ path: [[gx + 30, 34 + r * 50, 30], [gx + 270, 34 + r * 50, 30]], tone: "active", count: 3, period: 2600 + r * 90 });
    p.pill({ key: "p-cpu", ...put([140, 320, 0], -260, 470), text: ["CPU: few big cores,", "low latency per thread"], tone: "dark", fs: 13, sig: "pcpu" });
    p.pill({ key: "p-gpu", ...put([gx + 280, 320, 0], 380, 470), text: ["GPU: many small lanes,", "throughput"], tone: "active", fs: 13, sig: "pgpu" });
    const cpuLanes = v.cores * 16;
    const r1 = Math.ceil(1e6 / cpuLanes), r2 = Math.ceil(1e6 / v.gpuLanes);
    p.gauge({ key: "g1", ...put([gx + 280, 0, 14], 530, 120), value: cpuLanes, max: v.gpuLanes, text: cpuLanes.toLocaleString("en-US") + " vs " + v.gpuLanesTxt, label: "FP32 lanes", tone: "work", sig: "g1g" + c.vendor });
    p.card({ key: "card", corner: "tl", title: "1,000,000 multiply-adds", rows: [[v.sku + " lanes", "128 × 16 = " + cpuLanes.toLocaleString("en-US")], [v.gpu + " lanes", v.gpuHow + " = " + v.gpuLanesTxt], ["Rounds, CPU", "≈ " + r1], ["Rounds, GPU", "≈ " + r2, true]], sig: "cg" + c.vendor });
  }

  // Recap: the zoom chain package → die → core, each clickable.
  function stepRecap(p, c) {
    const v = V[c.vendor], amd = isAmd(c);
    // Mini package.
    p.block({ key: "r-pkg", x: 0, y: 0, w: 200, d: 200, h: 10, tone: "base", sig: "rp" + c.vendor, link: 2 });
    if (!amd) {
      p.block({ key: "r-io0", x: 8, y: 8, z: 10, w: 184, d: 22, h: 6, tone: "ink", link: 2 });
      p.block({ key: "r-io1", x: 8, y: 170, z: 10, w: 184, d: 22, h: 6, tone: "ink", link: 2 });
      for (let i = 0; i < 3; i += 1) p.block({ key: "r-cd" + i, x: 8, y: 38 + i * 44, z: 10, w: 184, d: 38, h: 8, tone: "active", link: 2 });
    } else {
      p.block({ key: "r-io0", x: 66, y: 8, z: 10, w: 68, d: 184, h: 8, tone: "ink", link: 2 });
      for (let i = 0; i < 16; i += 1) {
        const x = [8, 36, 140, 168][Math.floor(i / 4)], y = 8 + (i % 4) * 47;
        p.block({ key: "r-cd" + i, x, y, z: 10, w: 24, d: 42, h: 8, tone: "active", link: 2 });
      }
    }
    // Mini die.
    p.block({ key: "r-die", x: 280, y: 0, w: 200, d: 200, h: 10, tone: "base", sig: "rd" + c.vendor, link: 3 });
    for (let k = 0; k < 8; k += 1) p.block({ key: "r-dc" + k, x: 288 + (k % 4) * 47, y: k < 4 ? 8 : 128, z: 10, w: 42, d: 64, h: 12, tone: "active", link: 3 });
    p.block({ key: "r-dl3", x: 288, y: 80, z: 10, w: 184, d: 40, h: 8, tone: "kv", link: 3 });
    // Mini core.
    p.block({ key: "r-core", x: 560, y: 0, w: 200, d: 200, h: 10, tone: "base", sig: "rc", link: 4 });
    p.block({ key: "r-fe", x: 568, y: 8, z: 10, w: 184, d: 50, h: 10, tone: "work", link: 4 });
    p.block({ key: "r-ex", x: 568, y: 66, z: 10, w: 90, d: 60, h: 14, tone: "active", link: 4 });
    p.block({ key: "r-vx", x: 662, y: 66, z: 10, w: 90, d: 60, h: 14, tone: "pass", link: 5 });
    p.block({ key: "r-mm", x: 568, y: 134, z: 10, w: 184, d: 58, h: 10, tone: "kv", link: 7 });
    const zoom = [[100, 100, 40], [380, 100, 40], [660, 100, 40]];
    p.wire({ key: "w-zoom", path: zoom, state: "flow", sig: "rz" });
    p.flow({ path: zoom, tone: "active", count: 3, period: 2600 });
    p.pill({ key: "p-pkg", ...put([100, 200, 0], -300, 260), text: [v.cores + " cores · " + v.l3 + " L3", v.mem], tone: "dark", fs: 13, sig: "rpk" + c.vendor });
    p.pill({ key: "p-die", ...put([380, 200, 0], 60, 400), text: [amd ? "CCD: 8 cores share L3" : "die: cores share L3,", amd ? "I/O die: memory, PCIe" : "4 memory channels"], tone: "kv", fs: 13, sig: "rdi" + c.vendor });
    p.pill({ key: "p-core", ...put([660, 200, 0], 420, 500), text: ["core: predict, decode,", "run out of order"], tone: "work", fs: 13, sig: "rco" });
    p.card({ key: "card", corner: "tr", title: v.brand + " in one card", rows: [["Package", v.dies], ["Core", "front end → OoO → units"], ["Vector", "AVX-512 · " + (amd ? "512-bit path" : "AMX too")], ["SMT", "2 threads per core"], ["Golden rule", "keep data close", true]], sig: "cr" + c.vendor });
  }

  const DRAW = [stepKitchen, stepPackage, stepDie, stepCore, stepVector, stepSMT, stepMiss, stepVsGpu, stepRecap];

  /* ------------------------------------------------------------ lesson */
  const BOX = [
    "-330 -190 1080 690", // kitchen
    "-440 -190 1180 760", // package
    "-560 -190 1220 760", // die
    "-420 -170 1100 620", // core
    "-420 -170 1100 620", // vector
    "-420 -170 1100 620", // SMT
    "-330 -190 1080 690", // cache miss
    "-420 -230 1100 720", // CPU vs GPU
    "-340 -190 1060 720", // recap
  ];
  const COMPACT = [
    "-170 -110 760 560",
    "-300 -60 880 720",
    "-500 -40 1060 640",
    "-370 -20 840 460",
    "-370 -20 840 460",
    "-370 -20 840 460",
    "-170 -110 760 560",
    "-300 -20 900 540",
    "-200 -40 900 520",
  ];

  L["cpu-core"] = {
    id: "cpu-core",
    title: "Inside a CPU",
    goal: "Zoom from the CPU package to one core: chiplets, shared L3, memory controllers and PCIe, then the core's front end, out-of-order engine, vector units, SMT, and why a trip to RAM stalls it.",
    viewBox: (c) => BOX[c.step],
    compactViewBox: (c) => COMPACT[c.step],
    legend: [["Cores · execution", "#a84028"], ["Control: predict, decode, schedule", "#a87a25"], ["Caches · registers · memory", "#356283"], ["Vector / matrix · PCIe devices", "#2e7556"]],
    toggles: [vendorToggle, missToggle],
    steps: [
      {
        name: "Kitchen",
        tag: "Intuition",
        title: "A CPU core is a chef: fast hands, but only as fast as the ingredients arrive",
        copy: (c) => `Picture one chef (a core): the cutting board in front of them is the registers, a few values the core can use this very cycle. The counter is the private L1 and L2 caches, the shared pantry is the L3 cache that all cores on the chip use, and the fridge in the back room is RAM (${V[c.vendor].memLong} on a ${V[c.vendor].sku}). Each step back holds more but takes longer to reach, so a fast chef with an empty board just stands and waits. This lesson zooms from the whole chip down to one core, then shows what that waiting costs.`,
        note: ["Schematic", "Distances and sizes are not to scale. Click the core to jump to step 4, where it opens up."],
      },
      {
        name: "Package",
        tag: "Anatomy",
        title: (c) => (isAmd(c) ? "An EPYC 9005 package: up to 16 core chiplets (CCDs) around one I/O die" : "A Xeon 6900P package: three compute dies between I/O dies"),
        copy: (c) => (isAmd(c)
          ? "The CPU you drop into the socket is a package of several chips. AMD's EPYC 9005 puts up to 16 Zen 5 core dies (CCDs, 8 cores and 32 MB of L3 each) around one central I/O die, which holds the 12 memory controllers and the PCIe 5.0 lanes. An EPYC 9755 is 16 × 8 = 128 cores with 512 MB of L3; the dense EPYC 9965 instead uses 12 Zen 5c dies of 16 cores for 192. GPUs, NICs and SSDs plug into the PCIe lanes: 128 per socket, up to 160 in a two-socket server."
          : "The CPU you drop into the socket is a package of several chips. Intel's tuning guide says a Xeon 6900-series part has three compute dies, each holding cores, a part of the L3 cache and memory controllers for 4 channels, plus separate I/O dies. A Xeon 6980P has 128 P-cores, 256 threads, 504 MB of L3 and 12 DDR5-6400 channels (MRDIMM 8800). GPUs, NICs and SSDs plug into its 96 PCIe 5.0 lanes; the whole package is 104.5 × 70.5 mm."),
        note: (c) => (isAmd(c)
          ? ["Schematic", "Chiplet positions are drawn, not traced from a photo. Each CCD shows its 8 cores; click one to zoom in. Memory is drawn as two banks of 6 channels."]
          : ["Schematic", "Die positions and tile counts are drawn, not traced; Intel does not list the number of I/O dies on this page, so two are drawn. Click a compute die to zoom in. Xeon 6 with E-cores reaches 288 cores but has no AVX-512."]),
      },
      {
        name: "Die",
        tag: "Anatomy",
        title: (c) => (isAmd(c) ? "One CCD: 8 cores share a 32 MB L3; memory and PCIe sit on the I/O die" : "One compute die: cores with private L2, a part of the L3, and its own memory controllers"),
        copy: (c) => (isAmd(c)
          ? "Inside one Zen 5 CCD, eight cores each keep a private 1 MB L2 and share one 32 MB L3. The CCD has no memory controller of its own: a miss in L3 travels over AMD's Infinity Fabric to the I/O die, which drives all 12 DDR5 channels and the PCIe lanes. So all 128 cores reach memory and devices through the same I/O die, whichever CCD they sit on. Click a core to open it."
          : "Inside one compute die sit many cores, each with a private L1 and a 2 MB L2, next to the die's part of the shared L3. Memory controllers on the die's edge drive 4 DDR5 channels, so three dies give 12. Because each die owns its memory, a core reaches its own die's channels fastest; the BIOS can expose each die as its own NUMA node (sub-NUMA clustering), while PCIe traffic goes through the I/O dies. Click a core to open it."),
        note: (c) => (isAmd(c)
          ? ["Official wording", "AMD: “The ‘Zen 5’ CCD has a dedicated 1MB L2 cache per core and a shared 32MB L3 cache for up to eight cores per die.” Wire routes are schematic."]
          : ["Official wording", "Intel: “A single compute die includes compute cores (each with a private L1 and L2 cache), a part of L3 cache, and Integrated Memory Controllers (IMC) supporting 4 memory channels.” 12 cores are drawn, each with an L2 strip and a strip of L3 beside it; the real core count per die and the L3 layout are not shown."]),
      },
      {
        name: "Core",
        tag: "Anatomy",
        title: "One core: a front end that guesses ahead, an out-of-order engine, and execution units",
        copy: (c) => `Instructions flow top to bottom. The front end predicts which way each branch will go, fetches instructions from the L1 instruction cache and decodes them into simple operations, so it never waits to find out where the program goes next. The out-of-order engine renames registers, holds dozens of operations in the reorder buffer and sends each to an integer ALU, the vector unit${isAmd(c) ? "" : ", the AMX matrix unit"} or the load/store unit as soon as its inputs are ready; results still retire in program order. Data flows the other way: from L2 (${V[c.vendor].l2} per core) to L1 to the registers.`,
        note: (c) => (isAmd(c)
          ? ["Official wording", "AMD: dual-pipe instruction fetching, “highly accurate branch prediction”, an integer pipeline “8 instructions wide”, 48 KB L1 data cache. The 4-per-cycle gauge is illustrative."]
          : ["Official wording", "Intel: P-cores use the Redwood Cove core; “The core implements a mid-level cache (MLC) of 2MB capacity.” Unit sizes are schematic; the 4-per-cycle gauge is illustrative."]),
      },
      {
        name: "Vector",
        tag: "Technique",
        title: (c) => (isAmd(c) ? "One AVX-512 instruction does 16 FP32 operations on Zen 5's full 512-bit path" : "One AVX-512 instruction does 16 FP32 operations; AMX multiplies whole tiles"),
        copy: (c) => (isAmd(c)
          ? "A scalar instruction adds two numbers; one AVX-512 (SIMD) instruction works on a 512-bit register holding 16 FP32 values, and a fused multiply-add (FMA) does a multiply and an add on each, 32 operations at once. Zen 5 gives its floating-point and vector units a full 512-bit data path, so a 512-bit instruction does not have to be split into two halves. AMD supports the AVX-512 set of 4th Gen Xeon except the FP16 data types. This is how CPU math libraries, video codecs and CPU inference get their speed."
          : "A scalar instruction adds two numbers; one AVX-512 (SIMD) instruction works on a 512-bit register holding 16 FP32 values, and a fused multiply-add (FMA) does a multiply and an add on each, 32 operations at once. Intel lists two 512-bit FMA units per P-core, so 64 FP32 operations per cycle per core. On top of that, AMX adds tile registers and a matrix unit for INT8, BF16 and FP16, with up to 16× more multiply-accumulates than AVX-512: the CPU's small cousin of a GPU Tensor Core."),
        note: (c) => (isAmd(c)
          ? ["Official wording", "AMD: “the floating-point and vector ALUs have been equipped with a full, 512-bit data path.” AMD lists no AMX for Zen 5. 64 FLOPs per cycle is not claimed here because AMD does not list FMA unit counts on these pages."]
          : ["Derived number", "2 FMA units × 16 lanes × 2 operations = 64 FP32 FLOPs per cycle per core. Intel: AVX-512 “is only supported on Intel Xeon 6 processors with P-cores”."]),
      },
      {
        name: "SMT",
        tag: "Technique",
        title: "Two hardware threads share one core, so the OS sees two logical CPUs",
        copy: (c) => `Simultaneous multithreading (${isAmd(c) ? "AMD calls it SMT" : "Intel calls it Hyper-Threading"}) gives a core two sets of registers and program counters, but one set of execution units, caches and front end. When thread 0 stalls on a load, thread 1's ready instructions use the units that would otherwise sit idle. The ${V[c.vendor].sku} lists ${V[c.vendor].cores} cores and ${V[c.vendor].threads} threads, so Linux shows ${V[c.vendor].threads} CPUs. Two threads on one core share its throughput, so HPC jobs often pin one thread per physical core; the OS lesson that follows shows how threads are scheduled onto these logical CPUs.`,
        note: ["Official numbers", "Threads = 2 × cores on both product pages (128 cores, 256 threads). How much a second thread helps depends on the code; no figure is claimed here."],
      },
      {
        name: "Cache miss",
        tag: "Problem",
        title: (c) => {
          const lv = levelOf(c);
          return stallOf(lv) ? `A load that goes to ${LEVEL[lv]} stalls the core: it runs out of independent work` : `A load that hits in ${LEVEL[lv]} is hidden: the core keeps working while it waits`;
        },
        copy: (c) => {
          const lv = levelOf(c), lat = LAT[lv], stall = stallOf(lv), busy = busyOf(lv);
          const head = `Back in the kitchen, the chef needs one ingredient: out-of-order execution lets the core run later, independent instructions while the load is in flight, but only as many as fit in its window (here ${WINDOW} instructions at ${WIDTH} per cycle, which covers ${COVER} cycles). `;
          if (!stall) return head + `A hit in ${LEVEL[lv]} returns in about ${lat} cycles, well inside that, so the wait is invisible and the core stays 100% busy. That is why caches matter: most loads should never leave the counter. Try RAM to see a miss.`;
          if (lv === "l3") return head + `A hit in the shared L3 takes about ${lat} cycles, so the window runs dry ${stall} cycles early and the core is ${busy}% busy. Walking to the pantry costs a little.`;
          return head + `A miss all the way to RAM takes about ${lat} cycles: after ${COVER} cycles the window is full of instructions waiting on that load, and the core stalls for ${stall}. It is busy only ${busy}% of the time, even though top would still show that CPU as 100% busy. Fixes: reuse data while it is in cache, walk memory in order so prefetchers help, or give the core another thread (SMT).`;
        },
        note: ["Illustrative numbers", "4, 14, 60 and 300 cycles and the 200-instruction window are teaching values, not measurements of either vendor's chip. Real latencies vary by chip, clock and load."],
      },
      {
        name: "CPU vs GPU",
        tag: "Trade-off",
        title: "A CPU spends its area on making one thread fast; a GPU spends it on many lanes",
        copy: (c) => `Everything you saw in a CPU core (branch prediction, out-of-order scheduling, large private caches) exists to finish one thread's next instruction as soon as possible: low latency. A GPU drops most of that and fills the chip with simple lanes that run the same instruction on many data items, hiding memory waits by switching between thousands of threads instead of caching and guessing. Counting FP32 lanes, the ${V[c.vendor].sku} has 128 cores × 16 = ${(V[c.vendor].cores * 16).toLocaleString("en-US")}, an ${V[c.vendor].gpu} ${V[c.vendor].gpuLanesTxt}. The next GPU lessons, Inside a GPU and Inside one SM, open that chip the same way.`,
        note: ["Rough comparison", "Lane counts only: clock speeds, FMA units per lane and memory bandwidth differ, so this is not a FLOPS comparison. CPU lanes = cores × 16 FP32 lanes per AVX-512 instruction."],
      },
      {
        name: "Recap",
        tag: "Recap",
        title: (c) => (isAmd(c) ? "EPYC 9005, top to bottom: chiplets, a shared L3 per CCD, wide cores, and data kept close" : "Xeon 6, top to bottom: compute dies, cores sharing L3, wide cores, and data kept close"),
        copy: (c) => (isAmd(c)
          ? "Package: up to 16 CCDs around an I/O die that owns the 12 memory channels and 128 PCIe lanes (EPYC 9755: 128 cores, 512 MB L3). Die: 8 cores share a 32 MB L3, each with 1 MB L2. Core: a front end that predicts and decodes, an out-of-order engine, integer units and a full 512-bit AVX-512 path, with 2 SMT threads. The golden rule for fast CPU code: keep the data on the board and the counter, because a trip to the fridge stalls even the best chef."
          : "Package: three compute dies and I/O dies (Xeon 6980P: 128 P-cores, 504 MB L3, 12 channels, 96 PCIe 5.0 lanes). Die: cores with 2 MB L2 each, a part of the L3, and its own 4 memory channels. Core: a front end that predicts and decodes, an out-of-order engine, integer units, AVX-512 with two FMA units and AMX, and 2 Hyper-Threads. The golden rule for fast CPU code: keep the data on the board and the counter, because a trip to the fridge stalls even the best chef."),
        note: ["Click to revisit", "Click the package, the die or a core part to jump back to its step."],
      },
    ],
    status: (c) => {
      const v = V[c.vendor], lv = levelOf(c);
      return [
        "One core as a chef · " + v.sku,
        v.sku + " package · " + v.dies,
        "One " + v.die + " · cores + L3 + memory",
        "One " + v.coreName + " · instructions top to bottom",
        "AVX-512 · 16 FP32 lanes per instruction",
        "SMT · " + v.cores + " cores → " + v.threads + " logical CPUs",
        "Load from " + LEVEL[lv] + " · core busy " + busyOf(lv) + "% (illustrative)",
        "CPU latency vs GPU throughput",
        "Recap · " + v.brand,
      ][c.step];
    },
    draw(p, c) {
      DRAW[c.step](p, c);
    },
    readouts(c) {
      const v = V[c.vendor], amd = isAmd(c), lv = levelOf(c), step = c.step;
      const focus = ["Kitchen analogy", "Package · " + (amd ? "16 CCDs" : "3 compute dies"), "One " + v.die, "One core", "Vector units", "SMT", "Cache miss", "CPU vs GPU", "Recap"][step];
      const cores = step === 0 ? "—" : step === 2 ? (amd ? "8 per CCD · 128 total" : "128 P-cores in 3 dies") : step >= 3 && step <= 6 ? "1 core in focus · " + v.cores + " total" : v.cores + " · " + v.threads + " threads";
      const wait = [
        "0 cycles · on the board",
        "—",
        "—",
        "L1 / L2 hits hidden",
        "—",
        "other thread fills gaps",
        stallOf(lv) ? stallOf(lv) + "-cycle stall (illus.)" : "hidden (illus.)",
        "GPU: switch threads",
        "keep data close",
      ][step];
      const detail = [
        "board → counter → pantry → fridge",
        v.dies + " · " + v.pcie,
        amd ? "8 × 1 MB L2 + 32 MB L3" : "4 memory channels per die",
        "predict → fetch → decode → schedule → execute",
        amd ? "512 ÷ 32 = 16 lanes · full 512-bit path" : "2 FMA × 16 × 2 = 64 FLOPs / cycle",
        v.cores + " × 2 = " + v.threads + " logical CPUs",
        LEVEL[lv] + " " + LAT[lv] + " cycles vs " + COVER + " covered",
        (v.cores * 16).toLocaleString("en-US") + " vs " + v.gpuLanesTxt + " FP32 lanes",
        "package → die → core → caches",
      ][step];
      const tone = step === MISS_STEP ? (stallOf(lv) ? "stop" : "pass") : null;
      return [
        ["Focus", focus],
        ["Cores", cores],
        ["Waiting on data", wait, tone],
        ["L2 · L3", v.l2 + " per core · " + v.l3],
        ["Memory · PCIe", v.mem + " · " + v.pcie],
        ["This step", detail, "log"],
      ];
    },
    quiz: [
      {
        q: "A loop reads a huge array in random order and every load misses all the way to RAM. What happens inside the core?",
        options: ["It keeps running independent instructions until its out-of-order window fills, then stalls until the data arrives", "It switches to another process in one cycle, so nothing is lost", "It raises its clock speed to make the RAM respond sooner"],
        answer: 0,
        why: "Out-of-order execution hides only as much latency as the window holds. A RAM access takes far longer, so the window fills with work that depends on the load and the core waits. SMT can fill some gaps with a second thread; a switch to another process is an OS context switch that takes far longer.",
      },
      {
        q: "On an AMD EPYC 9005, where are the memory controllers?",
        options: ["On the central I/O die, shared by all CCDs", "One per core, next to its L2", "On each CCD, 4 channels per CCD"],
        answer: 0,
        why: "AMD's CCDs hold cores and L3 only; the I/O die drives the 12 DDR5 channels and the PCIe lanes. Intel's Xeon 6900P is different: each compute die has memory controllers for 4 of the 12 channels.",
      },
    ],
    sources: [SRC.ark, SRC.brief, SRC.tuning, SRC.series, SRC.e9755, SRC.e9965, SRC.sheet, SRC.wp, SRC.hopper, SRC.mi300, SRC.mi300x],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "cpu-core": {
      minutes: 14, level: "Beginner",
      metrics: ["Focus", "Cores", "Waiting on data"],
      learn: [
        ["How a server CPU package is built from chiplets: compute dies or CCDs plus I/O dies", 1],
        ["What one core does: predict, fetch, decode, run out of order", 3],
        ["How AVX-512 (and AMX on Xeon) does many operations per instruction", 4],
        ["Why 2 SMT threads make 2 logical CPUs per core", 5],
        ["Why a cache miss to RAM stalls even an out-of-order core", 6],
      ],
      ideas: [
        "Registers, L1/L2, L3 and RAM are the chef's board, counter, pantry and fridge: bigger means farther.",
        "A server CPU is a package of chiplets: compute dies or CCDs, plus I/O for memory and PCIe.",
        "Cores share the L3 of their die; memory controllers sit on the compute die (Intel) or the I/O die (AMD).",
        "A core predicts and decodes ahead, then runs whatever operations are ready, out of order.",
        "One AVX-512 instruction processes 16 FP32 values; AMX on Xeon multiplies whole tiles.",
        "SMT gives one core two hardware threads, so the OS sees two logical CPUs.",
        "Out-of-order hides a cache hit, not a trip to RAM: keep data close.",
        "CPUs spend area on one thread's latency; GPUs spend it on many lanes for throughput.",
        "Package → die → core → caches: fast CPU code keeps its data on the board and the counter.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "cpu-core": [
      "value = registers.get(x) or l1(x) or l2(x) or l3(x) or ram(x)   # nearer is faster",
      (c) => (c.vendor === "amd" ? "socket = 16 * ccd(8 cores, l3=32 MB) + io_die(mem=12 ch, pcie=128)" : "socket = 3 * compute_die(cores, l3_part, mem=4 ch) + io_dies(pcie)"),
      (c) => (c.vendor === "amd" ? "ccd.l3 = 32 MB shared by 8 cores; miss -> io_die -> DDR5" : "die = cores(l1, l2=2 MB) + l3_part + imc(4 ch); miss -> imc -> DDR5"),
      "predict(pc) -> fetch -> decode -> rename -> schedule(ready) -> execute -> retire(in order)",
      (c) => (c.vendor === "amd" ? "c = _mm512_fmadd_ps(a, b, c)   // 16 FP32 lanes, 512-bit path" : "c = _mm512_fmadd_ps(a, b, c)   // 16 lanes x 2 FMA units; AMX: _tile_dpbf16ps"),
      "lscpu | grep 'Thread(s) per core'   # 2",
      (c) => `x = a[i]   // ${LEVEL[levelOf(c)]}: ${LAT[levelOf(c)]} cycles, ${COVER} covered (illustrative)`,
      "cpu: few threads, low latency   vs   gpu: many threads, high throughput",
      "keep data close: registers > L1 > L2 > L3 > RAM",
    ],
  });
})();
