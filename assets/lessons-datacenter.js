/* Clusters at scale · 19: From data center to one GPU lane.
   Zooms like a strategy-game map from a data hall to a pod, a rack, its scale-up and scale-out
   fabrics, one compute tray, one GPU package and one SM / CU. Drawings are simplified schematics
   (not to scale). Rack, tray, package and SM / CU figures come from the linked vendor pages; hall
   layout, plant equipment and meter levels are illustrative and labelled so in the step notes. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    nvl72: ["NVIDIA · GB200 NVL72", "https://www.nvidia.com/en-us/data-center/gb200-nvl72/"],
    spod: ["NVIDIA · DGX SuperPOD GB200 reference architecture", "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/index.html"],
    spodArch: ["NVIDIA · DGX SuperPOD GB200: architecture (scalable unit, 1.2 MW)", "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/dgx-superpod-architecture.html"],
    spodParts: ["NVIDIA · DGX SuperPOD GB200: compute tray, switch tray, power shelves", "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/dgx-superpod-components.html"],
    spodNet: ["NVIDIA · DGX SuperPOD GB200: NVLink and compute fabrics", "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/network-fabrics.html"],
    blackwell: ["NVIDIA · Blackwell architecture (two dies, 10 TB/s link)", "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/"],
    dgxb200: ["NVIDIA · DGX B200", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    nvlink: ["NVIDIA · NVLink and NVLink Switch", "https://www.nvidia.com/en-us/data-center/nvlink/"],
    ib: ["NVIDIA · InfiniBand networking", "https://www.nvidia.com/en-us/networking/products/infiniband/"],
    bwTuning: ["NVIDIA · Blackwell tuning guide (SM occupancy, shared memory)", "https://docs.nvidia.com/cuda/blackwell-tuning-guide/index.html"],
    cudaModel: ["NVIDIA · CUDA programming guide: warps and SIMT", "https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html"],
    hopper: ["NVIDIA · Hopper architecture in depth (SM layout)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    helios: ["AMD · Helios rackscale solution", "https://www.amd.com/en/products/rackscale-solutions/helios.html"],
    heliosBrief: ["AMD · Helios solution brief (18 4-GPU compute trays, 6 switch trays, 3 × 800 Gb/s per GPU)", "https://www.amd.com/content/dam/amd/en/documents/products/accelerators/instinct/amd-instinct-helios-blueprint-brochure.pdf"],
    heliosLaunch: ["AMD · Helios launch blog", "https://www.amd.com/en/blogs/2026/amd-launches-helios-the-highest-performing-rackscale-ai-infrastructure-solution.html"],
    mi400: ["AMD · Instinct MI400 series (Open Rack Wide FAQ)", "https://www.amd.com/en/products/accelerators/instinct/mi400.html"],
    mi455x: ["AMD · Instinct MI455X", "https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html"],
    vulcano: ["AMD · AI networking built for scale (Vulcano 800 AI NIC)", "https://www.amd.com/en/blogs/2026/ai-networking-built-for-scale.html"],
    mi355x: ["AMD · Instinct MI355X", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    mi350arch: ["AMD ROCm · MI350 series microarchitecture (CDNA 4 CU, LDS, cooling)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch/mi350.html"],
    hipModel: ["AMD ROCm · HIP programming model (wavefront size)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/programming_model.html"],
    hipHw: ["AMD ROCm · HIP hardware implementation (four SIMDs per CU)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html"],
  };

  const isNv = (c) => c.vendor !== "amd";
  const pick = (c, nvValue, amdValue) => (isNv(c) ? nvValue : amdValue);

  /* ---------------------------------------------------------------- shared drawing helpers */

  // A point on the floor just in front of an object's front corner: where its name goes.
  const under = (x, y, w, d, gap = 24) => { const k = (w + d) / 4 + gap; return [x + w / 2 + k, y + d / 2 + k, 0]; };

  // One rack as a cutaway tower of thin trays. NVL72: 18 compute trays, 9 NVLink switch trays,
  // 8 power shelves (counts from NVIDIA's reference architecture; order schematic). Helios: 18
  // compute trays of 4 GPUs and 6 switch trays (AMD's Helios solution brief), drawn as one switch
  // block; AMD does not publish the power-shelf count. It is double-wide (Open Rack Wide).
  function rackCut(p, c, ox, oy, focus, key = "rk", dimOthers = true) {
    // focus: "all", "plain" (nothing dimmed) or roles joined by "+": c compute, s switch, p power, cool.
    const amd = !isNv(c);
    const W = amd ? 240 : 120, D = 120;
    const sw = amd ? 196 : 90;
    const lit = (role) => focus === "all" || focus === "plain" || focus.split("+").includes(role);
    const dim = (role) => dimOthers && !lit(role);
    p.block({ key: key + "-base", x: ox, y: oy, z: 0, w: W, d: D, h: 8, tone: "base", sig: key + "b" + c.vendor + focus });
    const parts = amd ? [["c", 9], ["s", 1], ["c", 9], ["p", 1]] : [["p", 4], ["c", 8], ["s", 9], ["c", 10], ["p", 4]];
    const hOf = { c: 9, s: amd ? 34 : 7, p: amd ? 14 : 6 };
    const tone = { c: "active", s: "pass", p: "work" };
    const link = { c: 7, s: 5, p: 2 };
    // Compute trays are servers, switch trays switches, power shelves power gear.
    const KIND = { c: "server", s: "switch", p: "power" };
    const groups = { c: [], s: [], p: [] };
    const n = { c: 0, s: 0, p: 0 };
    let z = 8;
    for (const [role, count] of parts) {
      const start = z;
      for (let i = 0; i < count; i += 1) {
        const h = hOf[role];
        const label = amd && role === "s" ? ["UALoE switches"] : undefined;
        p.sprite({ key: `${key}-${role}${n[role]}`, kind: KIND[role], x: ox + 8, y: oy + 10, z, w: sw, d: 100, h, tone: lit(role) && focus !== "plain" ? tone[role] : "base", state: dim(role) ? "idle" : "busy", dim: dim(role), label, fs: 12, link: link[role], sig: [role, n[role], lit(role), focus, c.vendor].join("|") });
        n[role] += 1;
        z += h + 2;
      }
      groups[role].push([start, z - 2]);
    }
    // Thin strips on the visible right face: coolant manifold (both racks), vertical busbar (Helios).
    const sx = ox + sw + 14;
    p.block({ key: key + "-cool", x: sx, y: oy + 14, z: 8, w: 12, d: 18, h: z - 8, tone: lit("cool") ? "kv" : "base", dim: dim("cool"), sig: "cool" + focus + c.vendor });
    if (amd) p.block({ key: key + "-bus", x: sx, y: oy + 40, z: 8, w: 12, d: 18, h: z - 8, tone: lit("p") ? "work" : "base", dim: dim("p"), sig: "bus" + focus });
    return { W, D, top: z, sw, groups, mid: (role, i = 0) => (groups[role][i][0] + groups[role][i][1]) / 2 };
  }

  /* ----------------------------------------------------------------------------- data */

  const V = {
    nvidia: { rack: "GB200 NVL72", gpu: "B200", cpu: "Grace", nic: "ConnectX-7", mem: "HBM3E", lane: "SM", core: "Tensor Core", up: "NVLink 5", comm: "NCCL" },
    amd: { rack: "Helios", gpu: "MI455X", cpu: "EPYC Venice", nic: "Vulcano", mem: "HBM4", lane: "CU", core: "Matrix core", up: "UALink over Ethernet", comm: "RCCL" },
  };

  // Metric cards and live state: [Level, GPUs in view, Memory in view, Key link, Power/cooling].
  const READ = [
    { nvidia: ["Data hall · 2 rows", "1,152 · 16 racks", "214 TB HBM3E", "IB NDR 400 Gb/s per GPU", "2 SUs × 1.2 MW TDP"],
      amd: ["Data hall · 2 rows", "1,152 · 16 racks", "496 TB HBM4", "Up to 2.4 Tb/s per GPU", "Rack power not published"] },
    { nvidia: ["Power & cooling", "72 · one rack", "13.4 TB HBM3E", "8 shelves × 33 kW", "Liquid GPUs/CPUs + air"],
      amd: ["Power & cooling", "72 · one rack", "31 TB HBM4", "Power shelf + busbar", "Liquid manifold"] },
    { nvidia: ["Scalable unit · 8 racks", "576", "107 TB HBM3E", "Rails: 1 hop inside SU", "1.2 MW TDP per SU"],
      amd: ["Row · 8 racks (illustr.)", "576", "248 TB HBM4", "Ethernet, UEC-ready NICs", "Liquid-cooled racks"] },
    { nvidia: ["Rack · GB200 NVL72", "72 + 36 Grace CPUs", "13.4 TB HBM3E", "NVLink 130 TB/s", "8 power shelves × 33 kW"],
      amd: ["Rack · Helios (ORW)", "72 MI455X", "31 TB HBM4", "UALoE 260 TB/s", "Busbar + liquid manifold"] },
    { nvidia: ["Scale-up fabric", "72 · one NVLink domain", "13.4 TB HBM3E", "1.8 TB/s per GPU", "Liquid GPUs/CPUs + air"],
      amd: ["Scale-up fabric", "72 · one UALoE domain", "31 TB HBM4", "3.6 TB/s per GPU, bi-dir", "Liquid-cooled switch trays"] },
    { nvidia: ["Scale-out network", "72 → other racks", "13.4 TB HBM3E", "400 Gb/s per GPU", "Ports face the cold aisle"],
      amd: ["Scale-out network", "72 → other racks", "31 TB HBM4", "Up to 2.4 Tb/s per GPU", "Liquid-cooled rack"] },
    { nvidia: ["Compute tray", "4 B200 + 2 Grace", "744 GB HBM3E", "NVLink-C2C 900 GB/s", "GPUs, CPUs liquid-cooled"],
      amd: ["Compute tray", "4 MI455X + EPYC CPU", "1,728 GB HBM4", "Infinity Fabric CPU-GPU", "Liquid quick-disconnects"] },
    { nvidia: ["GPU package · B200", "1 GPU · 2 dies", "186 GB HBM3E", "HBM 8 TB/s", "Liquid-cooled in NVL72"],
      amd: ["GPU package · MI455X", "1 GPU · chiplets", "432 GB HBM4 · 12 stacks", "HBM 23.3 TB/s", "Direct liquid cooling"] },
    { nvidia: ["One SM (Blackwell)", "1 SM of 1 GPU", "256 KB regs · 228 KB smem", "64 warps × 32 threads", "—"],
      amd: ["One CU (CDNA 4)", "1 CU of 1 GPU", "160 KB LDS per CU", "Wavefront: 64 threads", "—"] },
    { nvidia: ["All levels · one step", "1,152 in the hall", "214 TB HBM3E", "8 → 1.8 → 0.05 TB/s", "2.4 MW TDP (2 SUs)"],
      amd: ["All levels · one step", "1,152 in the hall", "496 TB HBM4", "23.3 → 3.6 → 0.6 TB/s", "Liquid-cooled racks"] },
    { nvidia: ["Recap · 6 levels", "1,152 in the hall", "214 TB HBM3E", "Widest link inside", "2.4 MW TDP (2 SUs)"],
      amd: ["Recap · 6 levels", "1,152 in the hall", "496 TB HBM4", "Widest link inside", "Liquid-cooled racks"] },
  ];

  // Worksheet card per step: sourced arithmetic only.
  const SHEET = [
    { nvidia: ["Hall worksheet", [["SUs in this hall", "2"], ["Racks: 2 × 8", "16"], ["GPUs: 16 × 72", "1,152", true], ["HBM: 16 × 13.4 TB", "214 TB"], ["Power: 2 × 1.2 MW", "2.4 MW", "work"]]],
      amd: ["Hall worksheet", [["Racks (illustrative)", "16"], ["GPUs: 16 × 72", "1,152", true], ["HBM: 16 × 31 TB", "496 TB", "kv"], ["Rack power", "not published"]]] },
    { nvidia: ["Rack power", [["PSUs per shelf", "6 × 5.5 kW"], ["Per shelf", "33 kW"], ["Shelves: 8 × 33 kW", "264 kW", "work"], ["Liquid", "GPUs, CPUs", "kv"], ["Air", "other parts"]]],
      amd: ["Air vs liquid", [["MI350X (air)", "1,000 W"], ["MI355X (liquid)", "1,400 W", "kv"], ["1,400 ÷ 1,000", "1.4×"], ["MI455X", "direct liquid", "kv"]]] },
    { nvidia: ["Scalable unit", [["Racks per SU", "8"], ["GPUs: 8 × 72", "576", true], ["TDP per SU", "1.2 MW", "work"], ["IB leaf switches", "32"], ["IB spine switches", "24"]]],
      amd: ["Row of racks", [["Racks (illustrative)", "8"], ["GPUs: 8 × 72", "576", true], ["HBM: 8 × 31 TB", "248 TB", "kv"], ["Scale-out per rack", "43 TB/s"]]] },
    { nvidia: ["Rack worksheet", [["Compute trays × GPUs", "18 × 4 = 72"], ["HBM: 72 × 186 GB", "13.4 TB", "kv"], ["NVLink switch trays", "9"], ["Power shelves", "8"]]],
      amd: ["Rack worksheet", [["GPUs ÷ 4 per tray", "72 ÷ 4 = 18"], ["HBM: 72 × 432 GB", "31 TB", "kv"], ["Rack standard", "OCP ORW"], ["Width", "double-wide"]]] },
    { nvidia: ["NVLink worksheet", [["Switch chips: 9 × 2", "18"], ["Links per GPU", "18"], ["Per GPU", "1.8 TB/s"], ["Rack: 72 × 1.8 TB/s", "130 TB/s", true]]],
      amd: ["UALoE worksheet", [["Scale-up cartridges", "4"], ["ASICs per switch tray", "2"], ["Per GPU (bi-dir)", "3.6 TB/s"], ["Rack: 72 × 3.6 TB/s", "260 TB/s", true]]] },
    { nvidia: ["Scale-out worksheet", [["NICs per tray", "4 × CX-7"], ["Per GPU", "400 Gb/s"], ["400 Gb/s ÷ 8", "50 GB/s", "stop"], ["NVLink per GPU", "1,800 GB/s", true]]],
      amd: ["Scale-out worksheet", [["Vulcano NIC", "800 Gb/s"], ["Per GPU", "up to 2.4 Tb/s"], ["Scale-out (bi-dir)", "600 GB/s", "stop"], ["3.6 TB/s ÷ 600 GB/s", "6×", true]]] },
    { nvidia: ["Tray worksheet", [["Superchips × GPUs", "2 × 2 = 4"], ["HBM: 4 × 186 GB", "744 GB", "kv"], ["NVLink-C2C", "900 GB/s"], ["NVMe: 4 × 3.84 TB", "15.36 TB"]]],
      amd: ["Tray worksheet", [["1 CPU : 4 GPUs", "per tray"], ["HBM: 4 × 432 GB", "1,728 GB", "kv"], ["Venice cores", "up to 256"], ["Scale-out per GPU", "3 × 800 Gb/s"]]] },
    { nvidia: ["Package worksheet", [["Dies", "2 (NV-HBI 10 TB/s)"], ["HBM3e stacks", "8"], ["B200 raw: 8 × 24 GB", "192 GB"], ["Listed in NVL72", "186 GB", "kv"], ["HBM bandwidth", "8 TB/s", true]]],
      amd: ["Package worksheet", [["HBM4 stacks", "12"], ["432 GB ÷ 12", "36 GB per stack", "kv"], ["HBM bandwidth", "23.3 TB/s", true], ["L2 cache", "192 MB"]]] },
    { nvidia: ["SM worksheet", [["Threads: 64 × 32", "2,048", true], ["Registers: 64K × 4 B", "256 KB", "kv"], ["Shared memory", "up to 228 KB", "kv"], ["L1 + shared", "256 KB"]]],
      amd: ["CU worksheet", [["SIMDs per CU", "4"], ["Matrix: 1,024 ÷ 256 CUs", "4 per CU", true], ["Wavefront", "64 threads"], ["LDS per CU", "160 KB", "kv"]]] },
    { nvidia: ["Per GPU, each hop out", [["HBM", "8,000 GB/s", "kv"], ["NVLink (rack)", "1,800 GB/s", true], ["NIC (other racks)", "50 GB/s", "stop"]]],
      amd: ["Per GPU, each hop out", [["HBM", "23,300 GB/s", "kv"], ["UALoE (rack, bi-dir)", "3,600 GB/s", true], ["Scale-out (bi-dir)", "600 GB/s", "stop"]]] },
    { nvidia: ["Rules of thumb", [["Decode speed", "HBM bandwidth", "kv"], ["TP / EP", "inside the rack", true], ["DP / PP", "across racks", "work"]]],
      amd: ["Rules of thumb", [["Decode speed", "HBM bandwidth", "kv"], ["TP / EP", "inside the rack", true], ["DP / PP", "across racks", "work"]]] },
  ];

  /* ------------------------------------------------------------------- step 1 · data hall */
  function drawHall(p, c) {
    const amd = !isNv(c);
    const N = p.narrow;
    // Wide: two parallel rows. Portrait phones: the second row is staggered to the front so the
    // map stays tall rather than wide. Each row is one SU of 8 racks either way.
    const rowX = (r) => (N ? 120 + r * 160 : 200);
    const rowY = (r) => (N ? 160 + r * 160 : 200 + r * 200);
    const span = 8 * 80;
    const RH = 120; // rack height; the overhead busway and coolant lines run just above it
    // The spine: one network rack at the head of each row, linked to each other.
    const spines = N ? [{ x: 0, y: 160 }, { x: 0, y: 320 }] : [{ x: 40, y: 200 }, { x: 40, y: 400 }];
    const pow = N ? { x: 600, y: 0 } : { x: 680, y: 0 }, cool = N ? { x: 400, y: 0 } : { x: 440, y: 0 };
    if (!N) p.zone({ key: "floor", x: 0, y: 0, w: 880, d: 560, sig: "floor" });
    p.sprite({ key: "power", kind: "power", ...pow, w: 160, d: 80, h: 64, tone: "work", state: "busy", top: "Power", fs: 13, link: 2, sig: "power" + c.vendor });
    p.sprite({ key: "cooling", kind: "cooling", ...cool, w: 160, d: 80, h: 64, tone: "kv", state: "busy", top: "Cooling", fs: 13, link: 2, sig: "cool" + c.vendor });
    spines.forEach((sp, i) => p.sprite({ key: i ? "spine2" : "spine", kind: "rack", ...sp, w: 80, d: 80, h: RH, tone: "pass", state: "busy", link: 6, sig: "spine" + i + c.vendor }));
    p.wire({ key: "spine-link", path: [[spines[0].x + 40, spines[0].y + 80, 24], [spines[1].x + 40, spines[1].y, 24]], state: "flow", sig: "spl" + N });
    for (let r = 0; r < 2; r += 1) {
      const x0 = rowX(r), y = rowY(r), mid = y + 40, sp = spines[r];
      const toSpine = [[x0, mid, 24], [sp.x + 80, mid, 24]];
      p.zone({ key: "row" + r, x: x0 - 20, y: y - 20, w: span + 40, d: 120, sig: "row" + r + c.vendor });
      p.caption({ key: "rowcap" + r, at: [x0 + span + 30, y + 60, 0], text: (amd ? "Row " : "SU ") + (r + 1) + " · 576 GPUs", tone: "active", fs: 13, anchor: "start", sig: "rowcap" + r + c.vendor });
      p.wire({ key: "net" + r, path: toSpine, state: "flow", sig: "net" + c.vendor + N });
      for (let i = 0; i < 8; i += 1) {
        p.sprite({ key: `rack${r}-${i}`, kind: "rack", x: x0 + i * 80, y, w: amd ? 80 : 40, d: 80, h: RH, state: "busy", link: 3, sig: "hr" + c.vendor + r + i });
      }
      p.flow({ path: [[x0 + span - 20, mid, RH + 4], [x0 + 20, mid, RH + 4], ...toSpine], tone: "pass", count: 3, period: 2600 + r * 300 });
    }
    // Overhead power busway and coolant line along each row, fed from the plant at the back.
    const PX = pow.x + 80, CX = cool.x + 80, ZB = RH + 12, ZC = RH + 16;
    p.wire({ key: "busway", path: [[PX, 80, 30], [PX, 110, ZB], [PX, rowY(1) + 20, ZB]], state: "idle", width: "wide", sig: "bus" + c.vendor + N });
    p.wire({ key: "coolant", path: [[CX, 80, 30], [CX, 110, ZC], [CX, rowY(1) + 60, ZC]], state: "kv", width: "wide", sig: "coolant" + c.vendor + N });
    for (let r = 0; r < 2; r += 1) {
      const x0 = rowX(r);
      p.wire({ key: "bus" + r, path: [[x0, rowY(r) + 20, ZB], [x0 + span, rowY(r) + 20, ZB]], state: "idle", width: "wide", sig: "busr" + r + c.vendor + N });
      p.wire({ key: "cl" + r, path: [[x0, rowY(r) + 60, ZC], [x0 + span, rowY(r) + 60, ZC]], state: "kv", sig: "clr" + r + c.vendor + N });
      p.flow({ path: [[CX, 80, 30], [CX, 110, ZC], [CX, rowY(r) + 60, ZC], [x0, rowY(r) + 60, ZC]], tone: "kv", count: 4, period: 3600 + r * 400 });
    }
    p.caption({ key: "spine-cap", at: under(spines[1].x, spines[1].y, 80, 80), text: "Spine", tone: "pass", fs: 13, sig: "spinecap" });
    p.sprite({ key: "op1", kind: "engineer", x: N ? 560 : 640, y: N ? 280 : 320, sig: "op1" });
    p.sprite({ key: "op2", kind: "engineer", x: N ? 360 : 360, y: N ? 280 : 320, tone: "pass", sig: "op2" });
    p.pill({ key: "hall-p", at: [rowX(0), rowY(0), RH], dx: -30, dy: -110, anchor: "end", text: amd ? ["16 Helios racks", "click a rack to zoom"] : ["2 SUs × 8 NVL72 racks", "click a rack to zoom"], tone: "active", fs: 13, sig: "hallp" + c.vendor });
  }

  /* --------------------------------------------------------------- step 2 · power & cooling */
  function drawPlant(p, c) {
    const amd = !isNv(c);
    const R = [360, 160];
    const W = amd ? 240 : 120;
    const feed = { x: 0, y: 0, w: 120, d: 80 }, ups = { x: 0, y: 160, w: 120, d: 80 };
    const cdu = { x: R[0] + W + 120, y: 160, w: 80, d: 80 }, tower = { x: R[0] + W + 120, y: 320, w: 120, d: 80 };
    const air = { x: 360, y: 360, w: 160, d: 80 };
    p.sprite({ key: "feed", kind: "power", ...feed, h: 64, tone: "work", state: "busy", top: "Utility", fs: 12, sig: "feed" + c.vendor });
    p.wire({ key: "pw1", path: [[60, 80, 24], [60, 160, 24]], state: "idle", width: "wide", sig: "pw1" });
    p.sprite({ key: "ups", kind: "power", ...ups, h: 48, tone: "work", state: "idle", label: ["UPS"], fs: 12, sig: "ups" + c.vendor });
    p.wire({ key: "pw2", path: [[120, 200, 24], [R[0], 200, 24]], state: "idle", width: "wide", sig: "pw2" + c.vendor });
    const rk = rackCut(p, c, R[0], R[1], "p+cool", "pr", false);
    const right = R[0] + W;
    p.wire({ key: "supply", path: [[cdu.x, 200, 20], [right, 200, 20]], state: "kv", width: "wide", sig: "sup" + c.vendor });
    p.wire({ key: "ret", path: [[right, 180, rk.top - 40], [cdu.x + 20, 180, rk.top - 40], [cdu.x + 20, 180, 60]], state: "stop", sig: "ret" + c.vendor });
    p.sprite({ key: "cdu", kind: "cooling", ...cdu, h: 64, tone: "kv", state: "busy", top: "CDU", fs: 12, sig: "cdu" + c.vendor });
    p.wire({ key: "fw", path: [[cdu.x + 40, 240, 20], [cdu.x + 40, 320, 20]], state: "kv", sig: "fw" });
    p.sprite({ key: "tower", kind: "cooling", ...tower, h: 48, tone: "kv", state: "busy", label: ["Facility", "water"], fs: 12, sig: "tower" + c.vendor });
    p.flow({ path: [[cdu.x, 200, 20], [right, 200, 20], [right, 190, rk.top - 40], [cdu.x + 20, 180, rk.top - 40], [cdu.x + 20, 180, 60]], tone: "kv", count: 5, period: 3200 });
    p.sprite({ key: "crah", kind: "cooling", ...air, h: 36, tone: "ink", state: "busy", top: "Air handler", fs: 12, sig: "air" + c.vendor });
    if (!amd) p.flow({ path: [[440, 360, 30], [440, 300, 30], [440, 300, 220]], tone: "stop", count: 3, period: 2200 });
    p.sprite({ key: "tech", kind: "engineer", x: 560, y: 400, sig: "tech" });
    p.gauge({ key: "g-pw", at: amd ? [cdu.x + 80, cdu.y + 80, 30] : [0, 240, 10], dx: amd ? 40 : -20, dy: amd ? 60 : 120, anchor: amd ? "start" : "middle", label: amd ? "MI355X liquid" : "Shelves 8 × 33 kW", value: amd ? 1400 : 264, max: amd ? 1400 : 264, text: amd ? "1,400 W" : "264 kW", tone: amd ? "kv" : "work", sig: "gpw" + c.vendor });
    if (amd) p.gauge({ key: "g-air", at: [air.x, air.y + air.d, 10], dx: -40, dy: 50, anchor: "end", label: "MI350X air", value: 1000, max: 1400, text: "1,000 W", tone: "work", sig: "gair" });
    p.pill({ key: "plant-p", at: [R[0] + rk.sw + 20, R[1] + 23, rk.top * 0.35], dx: 130, dy: 40, anchor: "start", text: amd ? ["Manifold → compute", "and switch trays"] : ["Liquid: GPUs, CPUs", "air: everything else"], tone: "kv", fs: 13, sig: "plp" + c.vendor });
  }

  /* -------------------------------------------------------------------- step 3 · pod / SU */
  function drawPod(p, c) {
    const amd = !isNv(c);
    const y0 = 200;
    const leaves = amd ? 2 : 4;
    const lx = (k) => 80 + k * (640 / leaves) + 60;
    p.sprite({ key: "pspine", kind: "switch", x: 80, y: -120, w: 560, d: 40, h: 36, tone: "pass", state: "busy", label: [amd ? "Ethernet spine" : "InfiniBand spine"], fs: 12, link: 1, sig: "pspine" + c.vendor });
    for (let k = 0; k < leaves; k += 1) p.wire({ key: "sp" + k, path: [[lx(k), 40, 24], [lx(k), -80, 18]], state: "soft", sig: "sp" + k });
    for (let k = 0; k < leaves; k += 1) {
      p.sprite({ key: "leaf" + k, kind: "switch", x: lx(k) - 60, y: 40, w: 120, d: 40, h: 26, tone: "pass", state: "busy", top: amd ? "Leaf" : "Rail " + k, fs: 12, link: 6, sig: "leaf" + k + c.vendor });
      p.wire({ key: "up" + k, path: [[lx(k), 80, 16], [lx(k), y0, 120]], state: "flow", sig: "up" + k + c.vendor });
      p.flow({ path: [[lx(k), y0, 120], [lx(k), 80, 16]], tone: "pass", count: 2, period: 1600 + k * 200 });
    }
    for (let i = 0; i < 8; i += 1) {
      p.sprite({ key: "pod" + i, kind: "rack", x: 80 + i * 80, y: y0, w: amd ? 80 : 40, d: 80, h: 120, state: "busy", link: 4, sig: "pod" + c.vendor + i });
    }
    p.sprite({ key: "pod-op", kind: "engineer", x: 760, y: 320, sig: "podop" });
    p.pill({ key: "pod-p", at: [400, y0 + 80, 0], dx: 0, dy: 70, text: amd ? ["8 Helios racks (illustrative)", "click a rack to open it"] : ["1 SU = 8 racks = 576 GPUs", "click a rack to open it"], tone: "active", fs: 13, sig: "podp" + c.vendor });
  }

  /* --------------------------------------------------------------------- step 4 · one rack */
  function drawRack(p, c) {
    const amd = !isNv(c);
    const ox = amd ? 120 : 160, oy = 120;
    const rk = rackCut(p, c, ox, oy, "all");
    const right = (z) => [ox + 8 + rk.sw, oy + 10, z];
    p.pill({ key: "rk-pc", at: right(rk.mid("c", 1)), dx: 100, dy: amd ? 20 : -30, anchor: "start", text: amd ? ["18 compute trays", "× 4 MI455X"] : ["18 compute trays", "× 4 B200 (10 + 8)"], tone: "active", fs: 13, sig: "pc" + c.vendor });
    p.pill({ key: "rk-ps", at: right(rk.mid("s")), dx: 110, dy: amd ? 70 : 40, anchor: "start", text: amd ? ["6 UALoE switch trays", "single switch hop"] : ["9 NVLink switch trays", "2 switch chips each"], tone: "pass", fs: 13, sig: "ps" + c.vendor });
    p.pill({ key: "rk-pp", at: amd ? right(rk.mid("p")) : [ox + 8, oy + 110, rk.mid("p", 0)], dx: amd ? 100 : -80, dy: amd ? -50 : 30, anchor: amd ? "start" : "end", text: amd ? ["Power shelf", "+ vertical busbar"] : ["8 power shelves", "6 × 5.5 kW each"], tone: "work", fs: 13, sig: "pp" + c.vendor });
    p.gauge({ key: "g-hbm", at: [ox + rk.W, oy + rk.D, 8], dx: 40, dy: 50, anchor: "start", label: "HBM / rack", value: amd ? 31 : 13.4, max: 31, text: amd ? "31 TB" : "13.4 TB", tone: "kv", sig: "ghbm" + c.vendor });
  }

  /* ------------------------------------------------------------- step 5 · scale-up fabric */
  function drawScaleUp(p, c) {
    const amd = !isNv(c);
    const N = p.narrow;
    const rk = rackCut(p, c, 0, 0, "s");
    // One GPU's links: NVIDIA 18 links, one per switch chip; AMD 4 scale-up cartridges.
    // Wide: beside the rack. Portrait phones: in front of it.
    const bw = amd ? 360 : 400;
    const bx = N ? (amd ? 40 : 0) : (amd ? 360 : 280), by = N ? 200 : 0;
    p.block({ key: "plane", x: bx, y: by, w: bw, d: 80, h: 8, tone: "base", sig: "plane" + c.vendor });
    const chips = [];
    if (amd) {
      for (let k = 0; k < 4; k += 1) {
        const x = bx + 12 + k * 88;
        p.sprite({ key: "cart" + k, kind: "switch", x, y: by + 14, z: 8, w: 72, d: 52, h: 26, tone: "pass", state: "busy", top: "UALoE", fs: 11, sig: "cart" + k });
        chips.push([x + 36, by + 40, 34]);
      }
    } else {
      for (let k = 0; k < 18; k += 1) {
        const x = bx + 10 + Math.floor(k / 2) * 43, y = by + 8 + (k % 2) * 36;
        p.sprite({ key: "chip" + k, kind: "chip", x, y, z: 8, w: 34, d: 28, h: 12, tone: "pass", state: k % 3 === 0 ? "busy" : "idle", sig: "chip" + k });
        chips.push([x + 17, y + 14, 22]);
      }
    }
    const g = { x: bx + bw / 2 - 40, y: by + 160, w: 80, d: 80 };
    const gTop = [g.x + 40, g.y + 20, 34];
    chips.forEach((pt, i) => p.wire({ key: "ln" + i, path: [gTop, pt], state: i % 3 === 0 ? "flow" : "soft", sig: "ln" + i + c.vendor }));
    p.sprite({ key: "su-gpu", kind: "chip", ...g, h: 24, tone: "active", state: "busy", top: V[c.vendor].gpu, fs: 12, link: 8, sig: "sugpu" + c.vendor });
    [0, Math.floor(chips.length / 2), chips.length - 1].forEach((i) => p.flow({ path: [gTop, chips[i]], tone: "active", count: 2, period: 1400 }));
    p.gauge({ key: "g-up", at: [g.x + 80, g.y + 80, 0], dx: 40, dy: 50, anchor: "start", label: "Scale-up / GPU", value: amd ? 3.6 : 1.8, max: 3.6, text: amd ? "3.6 TB/s" : "1.8 TB/s", tone: "pass", sig: "gup" + c.vendor });
    p.pill({ key: "su-p", at: [bx + bw, by, 22], dx: 30, dy: N ? -60 : -130, anchor: "start", text: amd ? ["4 scale-up cartridges", "all-to-all, multi-plane"] : ["18 switch chips", "1 link from every GPU"], tone: "pass", fs: 13, sig: "sup" + c.vendor });
    p.pill({ key: "su-r", at: [8, 110, rk.mid("s")], dx: -80, dy: 30, anchor: "end", text: amd ? ["Switch trays", "in the rack"] : ["9 switch trays", "in the rack"], tone: "dark", fs: 13, sig: "sur" + c.vendor });
  }

  /* ------------------------------------------------------------ step 6 · scale-out network */
  function drawScaleOut(p, c) {
    const amd = !isNv(c);
    const leaves = amd ? 2 : 4;
    const lx = (k) => (amd ? 220 + k * 240 : 160 + k * 120);
    p.sprite({ key: "osp", kind: "switch", x: 120, y: -200, w: 480, d: 80, h: 36, tone: "pass", state: "busy", label: [amd ? "Ethernet spine" : "InfiniBand spine"], fs: 12, link: 1, sig: "osp" + c.vendor });
    for (let k = 0; k < leaves; k += 1) p.wire({ key: "ls" + k, path: [[lx(k), 0, 24], [lx(k), -120, 18]], state: "soft", sig: "ls" + k });
    for (let k = 0; k < leaves; k += 1) p.sprite({ key: "lf" + k, kind: "switch", x: lx(k) - 40, y: 0, w: 80, d: 40, h: 24, tone: "pass", state: "busy", top: amd ? "Leaf" : "Rail " + k, fs: 11, sig: "lf" + k + c.vendor });
    const trays = [["trA", 0, "Rack A tray"], ["trB", 400, "Rack B tray"]];
    const nicX = (ox, k) => ox + 34 + k * 58;
    for (const [key, ox] of trays) {
      for (let k = 0; k < 4; k += 1) {
        const leaf = amd ? Math.floor(k / 2) : k;
        p.wire({ key: "rw" + key + k, path: [[nicX(ox, k), 225, 22], [nicX(ox, k), 120, 16], [lx(leaf), 120, 16], [lx(leaf), 40, 12]], state: k === 0 ? "flow" : "soft", sig: "rw" + k + c.vendor });
      }
    }
    for (const [key, ox, name] of trays) {
      p.block({ key, x: ox, y: 200, w: 240, d: 120, h: 10, tone: "base", link: 7, sig: key + c.vendor + name });
      if (amd) p.block({ key: key + "-nic", x: ox + 10, y: 210, z: 10, w: 222, d: 30, h: 12, tone: "pass", top: "Vulcano NICs", fs: 12, sig: key + "nicA" });
      else for (let k = 0; k < 4; k += 1) p.block({ key: key + "-nic" + k, x: ox + 10 + k * 58, y: 210, z: 10, w: 48, d: 30, h: 12, tone: "pass", top: p.compact ? undefined : "CX7", fs: 11, sig: key + "nic" + k });
      for (let k = 0; k < 4; k += 1) p.sprite({ key: key + "-g" + k, kind: "chip", x: ox + 10 + k * 58, y: 252, z: 10, w: 48, d: 56, h: 16, tone: "active", state: "busy", link: 7, sig: key + "g" + k });
    }
    const leaf0 = lx(0);
    p.flow({ path: [[nicX(0, 0), 280, 28], [nicX(0, 0), 225, 22], [nicX(0, 0), 120, 16], [leaf0, 120, 16], [leaf0, 40, 12], [leaf0, 120, 16], [nicX(400, 0), 120, 16], [nicX(400, 0), 225, 22], [nicX(400, 0), 280, 28]], tone: "pass", count: 4, period: 3400 });
    p.gauge({ key: "g-out", at: [120, 320, 10], dx: -20, dy: 110, anchor: "end", label: "Scale-out / GPU", value: amd ? 2.4 : 0.4, max: 2.4, text: amd ? "2.4 Tb/s" : "400 Gb/s", tone: "stop", sig: "gout" + c.vendor });
    p.pill({ key: "so-p", at: [leaf0 - 40, 20, 24], dx: -60, dy: -60, anchor: "end", text: amd ? ["Ethernet, UEC-ready RDMA", "43 TB/s out of each rack"] : ["GPU k → NIC k → rail k", "1 hop inside the SU"], tone: "pass", fs: 13, sig: "sop" + c.vendor });
    p.caption({ key: "cap-a", at: [230, 340, 0], text: "Rack A tray", tone: "active", fs: 13, anchor: "end", sig: "capa" });
    p.caption({ key: "cap-b", at: [630, 340, 0], text: "Rack B tray", tone: "active", fs: 13, anchor: "end", sig: "capb" });
  }

  /* ------------------------------------------------------------------ step 7 · compute tray */
  function drawTray(p, c) {
    const amd = !isNv(c);
    p.block({ key: "board", x: 0, y: 0, w: 520, d: 360, h: 12, tone: "base", sig: "board" + c.vendor });
    const loop = [[0, 22, 48], [396, 22, 48], [396, 168, 48], [0, 168, 48]];
    const gpus = [[160, 40], [280, 40], [160, 200], [280, 200]];
    gpus.forEach(([x, y], i) => p.sprite({ key: "tg" + i, kind: "chip", x, y, z: 12, w: 96, d: 96, h: 22, tone: "active", state: "busy", top: V[c.vendor].gpu, fs: 12, link: 8, sig: "tg" + i + c.vendor }));
    if (amd) {
      p.sprite({ key: "tcpu0", kind: "chip", x: 30, y: 120, z: 12, w: 100, d: 100, h: 20, tone: "ink", state: "busy", top: "Venice", fs: 12, sig: "venice" });
      p.block({ key: "tnic", x: 150, y: 306, z: 12, w: 340, d: 44, h: 14, tone: "pass", top: "Vulcano AI NICs", fs: 12, link: 6, sig: "vnic" });
      p.block({ key: "tdpu", x: 30, y: 260, z: 12, w: 100, d: 60, h: 16, tone: "pass", top: "Salina", fs: 12, sig: "salina" });
    } else {
      [[30, 40], [30, 200]].forEach(([x, y], i) => p.sprite({ key: "tcpu" + i, kind: "chip", x, y, z: 12, w: 100, d: 96, h: 20, tone: "ink", state: "busy", top: "Grace", fs: 12, sig: "grace" + i }));
      for (let k = 0; k < 4; k += 1) p.block({ key: "tnic" + k, x: 410, y: 30 + k * 66, z: 12, w: 80, d: 56, h: 16, tone: "pass", top: "CX-7", fs: 11, link: 6, sig: "cx7" + k });
      for (let k = 0; k < 4; k += 1) p.sprite({ key: "tssd" + k, kind: "nvme", x: 160 + k * 56, y: 310, z: 12, w: 44, d: 36, h: 10, tone: "work", sig: "ssd" + k });
      p.wire({ key: "c2cx", path: [[80, 136, 36], [80, 200, 36]], state: "flow", sig: "c2cx" });
    }
    // Coolant: cold plates on GPUs and CPUs, fed through quick-disconnects at the tray's back edge.
    p.wire({ key: "tcool", path: loop, state: "kv", width: "wide", sig: "tcool" + c.vendor });
    p.flow({ path: loop, tone: "kv", count: 5, period: 3600 });
    p.gauge({ key: "g-tray", at: [200, 360, 12], dx: -30, dy: 70, anchor: "end", label: "HBM / tray", value: amd ? 1728 : 744, max: 1728, text: amd ? "1,728 GB" : "744 GB", tone: "kv", sig: "gtray" + c.vendor });
    p.pill({ key: "tr-p", at: amd ? [80, 170, 36] : [80, 168, 36], dx: -100, dy: -80, anchor: "end", text: amd ? ["Infinity Fabric", "CPU ↔ GPU"] : ["NVLink-C2C", "900 GB/s"], tone: amd ? "dark" : "active", fs: 13, sig: "trp" + c.vendor });
    p.pill({ key: "tr-q", at: amd ? [490, 328, 26] : [490, 300, 28], dx: 70, dy: 40, anchor: "start", text: amd ? ["Vulcano 800 Gb/s", "to the scale-out network"] : ["4 × ConnectX-7", "IB NDR 400 Gb/s"], tone: "pass", fs: 13, sig: "trq" + c.vendor });
  }

  /* ---------------------------------------------------------------- step 8 · GPU package */
  function drawPackage(p, c) {
    const amd = !isNv(c);
    if (!amd) {
      p.block({ key: "sub", x: 0, y: 0, w: 400, d: 320, h: 14, tone: "base", sig: "subN" });
      for (let j = 0; j < 2; j += 1) p.block({ key: "die" + j, x: 104 + j * 104, y: 50, z: 14, w: 88, d: 220, h: 20, tone: "ink", icon: "lane", top: "die " + j, fs: 12, link: 9, sig: "bdie" + j });
      p.block({ key: "hbi", x: 192, y: 110, z: 14, w: 16, d: 100, h: 12, tone: "pass", sig: "nvhbi" });
      for (let i = 0; i < 8; i += 1) p.sprite({ key: "hbm" + i, kind: "hbm", x: i < 4 ? 30 : 316, y: 40 + (i % 4) * 62, z: 14, w: 54, d: 54, h: 24, tone: "kv", top: "HBM", fs: 11, sig: "bhbm" + i });
      p.flow({ path: [[57, 71, 38], [150, 100, 34]], tone: "kv", count: 2, period: 1200 });
      p.flow({ path: [[343, 257, 38], [250, 220, 34]], tone: "kv", count: 2, period: 1300 });
      p.pill({ key: "pk-p", at: [200, 270, 26], dx: -110, dy: 80, anchor: "end", text: ["NV-HBI 10 TB/s", "two dies, one GPU"], tone: "pass", fs: 13, sig: "pkpN" });
    } else {
      p.block({ key: "sub", x: 0, y: 0, w: 480, d: 320, h: 14, tone: "base", sig: "subA" });
      p.block({ key: "die0", x: 110, y: 50, z: 14, w: 260, d: 220, h: 20, tone: "ink", icon: "lane", top: "Compute chiplets", fs: 12, link: 9, sig: "adie" });
      for (let i = 0; i < 12; i += 1) p.sprite({ key: "hbm" + i, kind: "hbm", x: i < 6 ? 24 : 402, y: 18 + (i % 6) * 48, z: 14, w: 54, d: 42, h: 26, tone: "kv", top: "HBM4", fs: 11, sig: "ahbm" + i });
      p.flow({ path: [[51, 39, 40], [180, 100, 34]], tone: "kv", count: 2, period: 1200 });
      p.flow({ path: [[429, 279, 40], [300, 220, 34]], tone: "kv", count: 2, period: 1300 });
      p.pill({ key: "pk-p", at: [110, 270, 34], dx: -80, dy: 70, anchor: "end", text: ["12 HBM4 stacks", "432 GB · 23.3 TB/s"], tone: "kv", fs: 13, sig: "pkpA" });
    }
    p.gauge({ key: "g-bw", at: [amd ? 480 : 400, 320, 14], dx: 40, dy: 50, anchor: "start", label: "HBM bandwidth", value: amd ? 23.3 : 8, max: 23.3, text: amd ? "23.3 TB/s" : "8 TB/s", tone: "kv", sig: "gbw" + c.vendor });
  }

  /* ------------------------------------------------------------------ step 9 · SM / CU lane */
  function drawLane(p, c) {
    const amd = !isNv(c);
    p.block({ key: "sm", x: 0, y: 0, w: 400, d: 480, h: 12, tone: "base", sig: "sm" + c.vendor });
    const q = [[10, 10], [210, 10], [10, 210], [210, 210]];
    // Phones name the parts of the first partition only; the other three repeat it.
    const named = (i) => !p.compact || i === 0;
    q.forEach(([x, y], i) => {
      p.block({ key: "part" + i, x, y, z: 12, w: 180, d: 180, h: 6, tone: "base", sig: "part" + i + c.vendor });
      p.block({ key: "sch" + i, x: x + 10, y: y + 10, z: 18, w: 70, d: 44, h: 14, tone: "work", top: named(i) ? (amd ? "SIMD" : "Sched") : undefined, fs: 11, sig: "sch" + i + c.vendor });
      p.block({ key: "reg" + i, x: x + 10, y: y + 66, z: 18, w: 70, d: 100, h: 20, tone: "kv", top: named(i) ? (amd ? "VGPR" : "Regs") : undefined, fs: 11, sig: "reg" + i + c.vendor });
      p.block({ key: "core" + i, x: x + 92, y: y + 66, z: 18, w: 80, d: 100, h: 26, tone: "active", icon: "matrix", top: named(i) ? (amd ? "Matrix" : "Tensor") : undefined, fs: 11, link: 10, sig: "core" + i + c.vendor });
    });
    p.block({ key: "smem", x: 10, y: 410, z: 12, w: 380, d: 60, h: 14, tone: "kv", label: [amd ? "LDS 160 KB" : "Shared mem / L1"], fs: 12, sig: "smem" + c.vendor });
    for (let k = 0; k < 6; k += 1) {
      p.block({ key: "wq" + k, x: 440, y: k * 80, w: 40, d: 40, h: 12 + (k % 2) * 6, tone: k < 4 ? "work" : "base", sig: "wq" + k + c.vendor });
    }
    q.forEach(([x, y], i) => {
      const path = [[460, 20 + i * 80, 14], [x + 45, y + 32, 32], [x + 132, y + 116, 44]];
      p.wire({ key: "wf" + i, path, state: i === 0 ? "flow" : "soft", sig: "wf" + i + c.vendor });
      p.flow({ path, tone: "work", count: 2, period: 1600 + i * 300 });
    });
    p.pill({ key: "ln-p", at: [480, 20, 14], dx: 60, dy: -50, anchor: "start", text: amd ? ["Wavefronts of 64", "wait for a SIMD"] : ["Warps of 32 threads", "up to 64 resident"], tone: "work", fs: 13, sig: "lnp" + c.vendor });
    p.pill({ key: "ln-q", at: [342, 326, 44], dx: 150, dy: 110, anchor: "start", text: amd ? ["4 Matrix cores per CU", "(1,024 ÷ 256 CUs)"] : ["4 Tensor Cores per SM", "(Hopper layout)"], tone: "active", fs: 13, sig: "lnq" + c.vendor });
    p.pill({ key: "ln-n", at: [0, 240, 12], dx: -60, dy: -40, anchor: "end", text: [amd ? "CDNA 4 compute unit" : "Blackwell SM", amd ? "4 SIMDs" : "4 partitions"], tone: "dark", fs: 13, sig: "lnn" + c.vendor });
    p.gauge({ key: "g-ln", at: [400, 480, 12], dx: -20, dy: 60, anchor: "end", label: amd ? "Wave width" : "Warp width", value: amd ? 64 : 32, max: 64, text: amd ? "64 threads" : "32 threads", tone: "work", sig: "gln" + c.vendor });
  }

  /* ----------------------------------------------------- steps 10–11 · the zoom ladder */
  // Six mini models from the whole hall (top right) down to one SM or CU (bottom left).
  const LEVELS = [
    { key: "lv-hall", name: "Hall", step: 1, tone: "work" },
    { key: "lv-pod", name: "Pod", step: 3, tone: "pass" },
    { key: "lv-rack", name: "Rack", step: 4, tone: "active" },
    { key: "lv-tray", name: "Tray", step: 7, tone: "active" },
    { key: "lv-gpu", name: "GPU", step: 8, tone: "kv" },
    { key: "lv-lane", name: "SM", step: 9, tone: "active" },
  ];
  const TOKEN_TOP = [36, 46, 82, 22, 28, 24];
  function token(p, c, k, x, y, lit) {
    const lv = LEVELS[k];
    const at = (o) => ({ ...o, x: x + o.x, y: y + o.y, link: lv.step, sig: (o.sig ?? o.key) + lit + c.vendor });
    const B = (o) => p.block(at(o));
    const Sp = (o) => p.sprite(at(o));
    const t = (tone) => (lit ? tone : "base");
    const st = lit ? "busy" : "idle";
    p.block({ key: lv.key, x, y, w: 120, d: 120, h: 6, tone: "base", link: lv.step, sig: lv.key + lit + c.vendor });
    const amd = !isNv(c);
    // Each level is a small model of the real thing: a hall building, a row of racks, one rack,
    // a tray of GPU chips, a GPU package with HBM stacks, and the SM / CU partitions.
    if (k === 0) Sp({ key: "lvh", kind: "datahall", x: 8, y: 24, z: 6, w: 104, d: 72, h: 30, dim: !lit, state: st });
    if (k === 1) {
      Sp({ key: "lvp-l", kind: "switch", x: 10, y: 10, z: 6, w: 100, d: 18, h: 10, tone: t("pass"), state: st });
      for (let i = 0; i < 4; i += 1) Sp({ key: "lvp" + i, kind: "rack", x: 12 + i * 26, y: 50, z: 6, w: amd ? 22 : 14, d: 44, h: 40, dim: !lit, state: st });
    }
    if (k === 2) Sp({ key: "lvr", kind: "rack", x: amd ? 14 : 30, y: 20, z: 6, w: amd ? 92 : 60, d: 80, h: 76, dim: !lit, state: st });
    if (k === 3) {
      for (let i = 0; i < 4; i += 1) Sp({ key: "lvt" + i, kind: "chip", x: 12 + (i % 2) * 46, y: 12 + Math.floor(i / 2) * 50, z: 6, w: 38, d: 42, h: 12, tone: t("active"), state: st });
      B({ key: "lvt-n", x: 102, y: 12, z: 6, w: 12, d: 92, h: 10, tone: t("pass") });
    }
    if (k === 4) {
      B({ key: "lvg-d", x: 32, y: 22, z: 6, w: 56, d: 76, h: 16, tone: lit ? "ink" : "base" });
      const n = amd ? 6 : 4;
      for (let i = 0; i < 2 * n; i += 1) Sp({ key: "lvg" + i, kind: "hbm", x: i < n ? 8 : 94, y: 14 + (i % n) * (92 / n), z: 6, w: 18, d: 92 / n - 3, h: 22, tone: t("kv") });
    }
    if (k === 5) for (let i = 0; i < 4; i += 1) B({ key: "lvl" + i, x: 12 + (i % 2) * 52, y: 12 + Math.floor(i / 2) * 52, z: 6, w: 44, d: 44, h: 18, tone: t(i % 2 ? "active" : "work") });
  }
  const ROLE = {
    nvidia: [
      ["Hall: 2 SUs, storage", "checkpoints land here"],
      ["Pod: DP all-reduce", "IB 400 Gb/s per GPU"],
      ["Rack: TP / EP traffic", "NVLink 1.8 TB/s per GPU"],
      ["Tray: 4 GPUs + 2 Grace", "NVLink-C2C 900 GB/s"],
      ["GPU: weights from HBM", "8 TB/s per GPU"],
      ["SM: Tensor Cores", "64 warps hide waits"],
    ],
    amd: [
      ["Hall: racks, storage", "checkpoints land here"],
      ["Pod: DP all-reduce", "up to 2.4 Tb/s per GPU"],
      ["Rack: TP / EP traffic", "UALoE 3.6 TB/s per GPU"],
      ["Tray: 4 GPUs + EPYC", "Infinity Fabric"],
      ["GPU: weights from HBM4", "23.3 TB/s per GPU"],
      ["CU: Matrix cores", "wavefronts of 64"],
    ],
  };
  function drawLadder(p, c, recap) {
    const N = p.narrow;
    // Portrait phones: a 2 × 3 zig-zag (hall, pod / rack, tray / GPU, SM) so the map stays compact.
    const ZIG = [[-160, 40], [40, -160], [240, 40], [40, 240], [200, 440], [400, 240]];
    const pos = LEVELS.map((lv, k) => (N ? ZIG[k] : [0, k * 200]));
    const lit = (k) => recap || k === 1 || k === 2 || k === 4 || k === 5;
    const mid = (k, du = 0) => [pos[k][0] + 60 + du, pos[k][1] + 60 - du, TOKEN_TOP[k] + 6];
    const upPath = LEVELS.map((lv, k) => mid(5 - k, 14));
    const downPath = LEVELS.map((lv, k) => mid(k, -14));
    LEVELS.forEach((lv, k) => token(p, c, k, pos[k][0], pos[k][1], lit(k)));
    p.wire({ key: "lad-up", path: upPath, state: "flow", sig: "ladup" + recap });
    p.wire({ key: "lad-dn", path: downPath, state: "kv", sig: "laddn" + recap });
    p.flow({ path: upPath, tone: "active", count: 4, period: 4600 });
    p.flow({ path: downPath, tone: "kv", count: 4, period: 4600 });
    // Below-right (wide) or right (narrow) of the ladder: callouts; above-left / left: meters.
    const out = (k, sign, len = 120) => (N ? { dx: sign * len, dy: 0, anchor: sign > 0 ? "start" : "end" } : { dx: sign * len * 0.45, dy: sign * len * 0.8, anchor: sign > 0 ? "start" : "end" });
    const nv = isNv(c);
    if (recap) {
      ROLE[c.vendor].forEach((text, k) => {
        const s = k % 2 === 0 ? 1 : -1;
        p.pill({ key: "rc" + k, at: mid(k), ...out(k, s, 120), text, tone: LEVELS[k].tone === "work" ? "dark" : LEVELS[k].tone, fs: 12.5, sig: "rc" + k + c.vendor });
      });
    } else {
      p.pill({ key: "rt-a", at: mid(5), ...out(5, 1), text: ["1 · " + (nv ? "SM: GEMM on Tensor Cores" : "CU: GEMM on Matrix cores"), "weights stream from HBM"], tone: "active", fs: 12.5, sig: "rta" + c.vendor });
      p.pill({ key: "rt-b", at: mid(2), ...out(2, 1), text: ["2 · Rack: TP all-reduce", "on " + (nv ? "NVLink" : "UALoE")], tone: "active", fs: 12.5, sig: "rtb" + c.vendor });
      p.pill({ key: "rt-c", at: mid(1), ...(N ? out(1, 1, 150) : { dx: 130, dy: 40, anchor: "start" }), text: ["3 · Pod: DP all-reduce", "over " + (nv ? "InfiniBand" : "Ethernet")], tone: "pass", fs: 12.5, sig: "rtc" + c.vendor });
      p.pill({ key: "rt-d", at: mid(0), ...(N ? out(0, 1, 110) : { dx: -40, dy: -90, anchor: "end" }), text: ["4 · new weights", "flow back down"], tone: "kv", fs: 12.5, sig: "rtd" + c.vendor });
      const hbm = nv ? 8 : 23.3;
      p.gauge({ key: "g-l1", at: mid(4), ...out(4, -1), label: "GPU · HBM", value: 100, max: 100, text: hbm + " TB/s", tone: "kv", sig: "gl1" + c.vendor });
      p.gauge({ key: "g-l2", at: mid(2), ...out(2, -1), label: nv ? "Rack · NVLink" : "Rack · UALoE", value: nv ? 1.8 : 3.6, max: hbm, text: nv ? "1.8 TB/s" : "3.6 TB/s", tone: "pass", sig: "gl2" + c.vendor });
      p.gauge({ key: "g-l3", at: mid(1), ...out(1, -1, 100), label: nv ? "Pod · NIC" : "Pod · scale-out", value: nv ? 0.05 : 0.6, max: hbm, text: nv ? "50 GB/s" : "600 GB/s", tone: "stop", sig: "gl3" + c.vendor });
    }
  }

  /* --------------------------------------------------------------------------- lesson */
  const STEP_BOX = [
    "-500 -70 1290 800", "-300 -160 1140 740", "-500 -170 1160 680", "-440 -270 1040 680",
    "-430 -390 1290 870", "-340 -130 1100 720", "-380 -150 1060 660", "-420 -140 1060 620",
    "-470 -120 1120 720", "-1010 -80 1340 780", "-1010 -80 1340 780",
  ];
  const STEP_BOX_NARROW = [
    "-290 -95 1265 785", "-265 -95 935 735", "-185 -120 855 675", "-120 -215 355 555",
    "-255 -355 480 765", "-415 -125 1195 630", "-325 -50 815 505", "-290 -32 745 505",
    "-430 -25 930 575", "-325 -88 635 540", "-325 -88 635 540",
  ];
  const CARD = ["tr", "tr", "tl", "tl", "tr", "br", "tr", "tr", "tr", "br", "br"];
  // Phones list the worksheet under the diagram; its numbered marker sits near an empty corner.
  const CARD_AT = [
    (c, p) => (p.narrow ? [840, 40, 0] : [880, 40, 0]), () => [760, 40, 0], () => [40, -120, 40],
    (c) => (isNv(c) ? [280, 120, 380] : [360, 120, 290]), (c) => [120, 0, isNv(c) ? 380 : 290], () => [640, -200, 40],
    () => [520, 0, 12], (c) => [isNv(c) ? 400 : 480, 0, 14], () => [400, 0, 12],
    (c, p) => (p.narrow ? [160, -160, 40] : [120, 0, 40]), (c, p) => (p.narrow ? [160, -160, 40] : [120, 0, 40]),
  ];

  L.datacenter = {
    id: "datacenter",
    title: "From data center to one GPU lane",
    goal: "Zoom like a strategy-game map from a whole data hall to a pod, a rack, its fabrics, one tray, one GPU package and one SM or CU, then follow a training step back up.",
    viewBox: (c) => STEP_BOX[c.step],
    compactViewBox: (c) => STEP_BOX_NARROW[c.step],
    legend: [["GPU / compute", "#a84028"], ["Network / switch", "#2e7556"], ["Memory / coolant", "#356283"], ["Power", "#a87a25"]],
    toggles: [{ id: "vendor", label: "Vendor", options: [["nvidia", "NVIDIA · GB200 NVL72"], ["amd", "AMD · Helios"]] }],
    steps: [
      {
        name: "Data hall",
        tag: "Level 1 · Hall",
        title: "A data hall is a map of rows, power, cooling and network",
        copy: (c) => isNv(c)
          ? "Read the hall like a strategy-game map: rows of racks are the buildings, and power lines, coolant pipes and the network spine are the roads. This hall holds two NVIDIA DGX SuperPOD scalable units (SUs), each one row of 8 GB200 NVL72 racks, so 16 racks × 72 = 1,152 GPUs. For a data scientist the hall sets how many GPUs one job can get and how many switch hops separate them. Click a rack to zoom into its row, or the power and cooling plant to see what keeps it running."
          : "Read the hall like a strategy-game map: rows of racks are the buildings, and power lines, coolant pipes and the network spine are the roads. This hall holds 16 AMD Helios racks of 72 MI455X GPUs, 1,152 GPUs; Helios racks are double-wide, so the rows are longer. For a data scientist the hall sets how many GPUs one job can get and how many switch hops separate them. Click a rack to zoom into its row, or the power and cooling plant to see what keeps it running.",
        note: (c) => ["Schematic hall", isNv(c)
          ? "Row count, plant and positions are illustrative. NVIDIA's reference architecture defines one SU as 8 GB200 racks (576 GPUs) laid out in one row, with a 1.2 MW thermal design power."
          : "Row count, plant and positions are illustrative: AMD does not publish a hall or scalable-unit layout for Helios. Rack contents come from AMD's Helios page."],
      },
      {
        name: "Power & cooling",
        tag: "Level 1 · Plant",
        title: "Power comes in on wires; heat leaves in water and air",
        copy: (c) => isNv(c)
          ? "A rack is a fridge-sized heater: every watt that goes in comes out as heat, so a power chain and a cooling loop are drawn to every rack. GB200 NVL72 uses hybrid cooling: GPUs and CPUs sit on liquid cold plates, other parts are air-cooled, and 8 power shelves of up to 33 kW each feed the trays. NVIDIA notes that liquid cooling raises compute density, which is what lets 72 GPUs share one NVLink domain in a single rack; the air-cooled DGX B200 stops at 8 GPUs."
          : "A rack is a fridge-sized heater: every watt that goes in comes out as heat, so a power chain and a cooling loop are drawn to every rack. Helios sends coolant to compute and switch trays through a manifold with quick-disconnects, and a power shelf feeds the rack through a vertical busbar. The MI350 generation shows the trade-off: MI350X runs at 1,000 W air-cooled, MI355X at 1,400 W with direct liquid cooling, and MI455X is liquid-cooled; more watts per GPU means more compute in one scale-up domain.",
        note: ["Schematic plant", "The utility feed, UPS, CDU, facility water and air handler are generic, illustrative equipment; the vendor pages describe what is inside the rack, not the facility."],
      },
      {
        name: "Pod",
        tag: "Level 2 · Scalable unit",
        title: (c) => (isNv(c) ? "One row of 8 racks is NVIDIA's building block: 576 GPUs" : "A row of Helios racks shares one Ethernet scale-out fabric"),
        copy: (c) => isNv(c)
          ? "An SU is like a city block that is built and wired as one piece: 8 NVL72 racks in a row, 576 GPUs, 1.2 MW of thermal design power. Its InfiniBand compute fabric is rail-optimized: GPU k of every tray plugs into rail k, so same-rail traffic is one switch hop away inside the SU and everything else crosses the spine. A scheduler that keeps your job inside one SU gives faster, steadier all-reduce times; click a rack to open it."
          : "Racks on a row are like houses on one street, joined by the same road: Helios racks reach each other through Pensando Vulcano AI NICs on a standard Ethernet fabric with UEC-ready RDMA. AMD lists 43 TB/s of scale-out bandwidth per rack. A job placed on nearby racks crosses fewer switches, so its collectives run faster and vary less; click a rack to open it.",
        note: (c) => (isNv(c)
          ? ["From the reference architecture", "One SU has 4 rails (one per GPU in a compute tray). Each rail group has 8 leaf and 6 spine InfiniBand switches: 32 leaf and 24 spine switches per SU. The drawing shows one block per rail."]
          : ["Illustrative row", "AMD does not publish a scalable-unit size for Helios; the row of eight racks and the two leaf switches are schematic."]),
      },
      {
        name: "Rack",
        tag: "Level 3 · Rack",
        title: (c) => (isNv(c) ? "NVL72: 18 compute trays and 9 NVLink switch trays in one rack" : "Helios: 72 MI455X GPUs in a double-wide Open Rack Wide frame"),
        copy: (c) => isNv(c)
          ? "A rack is a tower of drawers: compute trays hold the GPUs, switch trays tie them together and power shelves feed them. GB200 NVL72 has 18 compute trays of 4 GPUs, 9 NVLink switch trays and 8 power shelves, so 72 GPUs × 186 GB = 13.4 TB of HBM3E sits in one NVLink domain. That is the largest memory pool one tensor- or expert-parallel group can reach at NVLink speed; click a compute tray, a switch tray or a power shelf to zoom in."
          : "A rack is a tower of drawers: compute trays hold the GPUs, switch trays tie them together and a power shelf feeds them. Helios puts 4 MI455X GPUs in each compute tray, so 72 GPUs fill 18 trays, and 72 × 432 GB = 31 TB of HBM4 sits in one scale-up domain on a double-wide OCP Open Rack Wide frame. That is the largest memory pool one tensor- or expert-parallel group can reach at scale-up speed; click a compute tray, the switch block or the power shelf to zoom in.",
        note: (c) => ["Schematic order", isNv(c)
          ? "Tray counts are from NVIDIA's reference architecture; the vertical order of trays is drawn schematically."
          : "AMD's Helios solution brief lists 18 one-OU compute trays (1 CPU : 4 GPUs) and 6 Helios switch trays. It does not list power shelves, so power is drawn as one block."],
      },
      {
        name: "Scale-up",
        tag: "Level 3 · Rack fabric",
        title: (c) => (isNv(c) ? "Every GPU has one NVLink to each of 18 switch chips" : "UALink over Ethernet joins all 72 GPUs into one domain"),
        copy: (c) => isNv(c)
          ? "Picture 72 desks and 18 mail rooms, where every desk has its own chute to every mail room: any GPU reaches any other in one switch hop. Each of the 9 NVLink switch trays holds 2 switch chips, and each B200 has 18 NVLink 5 links, one to each chip, for 1.8 TB/s per GPU and 130 TB/s across the rack. Tensor and expert parallelism exchange data every layer, so keep them inside this domain; click the GPU to open its package."
          : "Picture 72 desks wired through a few shared sorting centres, so any desk reaches any other without leaving the building. Helios uses four scale-up cartridges carrying UALink over Ethernet (UALoE) in a multi-plane, all-to-all network; each switch tray has two 512-lane UALoE switch ASICs, and AMD lists 3.6 TB/s bi-directional per MI455X and 260 TB/s per rack. Tensor and expert parallelism exchange data every layer, so keep them inside this domain; click the GPU to open its package.",
        note: (c) => (isNv(c)
          ? ["Arithmetic", "9 trays × 2 chips = 18 switch chips, one link from every GPU to each. 72 GPUs × 1.8 TB/s ≈ 130 TB/s. Links in the drawing are schematic."]
          : ["Arithmetic", "72 GPUs × 3.6 TB/s ≈ 260 TB/s aggregate scale-up bandwidth. Links in the drawing are schematic."]),
      },
      {
        name: "Scale-out",
        tag: "Level 2 · Network",
        title: "Leaving the rack, traffic moves from the scale-up fabric to NICs",
        copy: (c) => isNv(c)
          ? "Inside the rack is a private motorway; leaving it means taking a NIC on-ramp onto the city's road network. Each compute tray has four ConnectX-7 NICs on InfiniBand NDR at 400 Gb/s, one per GPU, wired rail by rail to leaf switches and then to spines. 400 Gb/s is 50 GB/s per direction, against 900 GB/s per direction on NVLink (1.8 TB/s counting both ways), an 18× gap, so place data parallelism and pipeline stages, which talk less often, across racks; click a tray to open it."
          : "Inside the rack is a private motorway; leaving it means taking a NIC on-ramp onto the city's road network. Helios uses Pensando Vulcano AI NICs at 800 Gb/s each, up to 2.4 Tb/s per GPU, on standard Ethernet: 43 TB/s leaves each rack. MI455X still lists 600 GB/s of scale-out against 3.6 TB/s of scale-up (both bi-directional), six times less, so place data parallelism and pipeline stages, which talk less often, across racks; click a tray to open it.",
        note: (c) => (isNv(c)
          ? ["Arithmetic", "18 trays × 4 NICs × 400 Gb/s = 28.8 Tb/s, about 3.6 TB/s per direction out of one rack. Storage and management use two BlueField-3 DPUs per tray on a separate Ethernet fabric."]
          : ["Schematic network", "72 GPUs × 2.4 Tb/s × 2 directions ≈ 43 TB/s per rack. AMD does not publish a Helios rail layout, so the leaf and spine blocks are schematic."]),
      },
      {
        name: "Tray",
        tag: "Level 4 · Compute tray",
        title: (c) => (isNv(c) ? "One tray: two GB200 superchips, four GPUs, four NICs" : "One tray: four MI455X GPUs, an EPYC CPU and AI NICs"),
        copy: (c) => isNv(c)
          ? "A tray is one node, like one house on the street: it runs a single OS image. It holds two GB200 superchips, each one Grace CPU plus two B200 GPUs joined by NVLink-C2C at 900 GB/s, with four ConnectX-7 NICs, two BlueField-3 DPUs and 4 × 3.84 TB of local NVMe. This is the host your training script sees: 4 GPUs whose Grace CPU memory sits on a coherent link; click a GPU to open its package."
          : "A tray is one node, like one house on the street: it runs a single OS image. A Helios compute tray carries four MI455X GPUs (4 × 432 GB = 1,728 GB of HBM4), an EPYC \"Venice\" CPU with up to 256 Zen 6 cores, Pensando Vulcano AI NICs and a Salina DPU, with Infinity Fabric between CPU and GPU. This is the host your training script sees: 4 GPUs and their CPU; click a GPU to open its package.",
        note: (c) => (isNv(c)
          ? ["From the reference architecture", "Compute tray = 2 GB200 superchips = 4 B200 GPUs + 2 Grace CPUs. Positions on the board and the coolant loop are schematic."]
          : ["Schematic tray", "AMD's solution brief lists one EPYC Venice CPU and 4 MI455X GPUs per compute tray, and up to 3 × 800 Gb/s of Vulcano scale-out per GPU. The NIC and DPU count per tray is not listed, so one block of each kind is drawn."]),
      },
      {
        name: "Package",
        tag: "Level 5 · GPU package",
        title: (c) => (isNv(c) ? "B200: two dies act as one GPU, fed by 8 HBM3e stacks" : "MI455X: compute chiplets fed by 12 HBM4 stacks"),
        copy: (c) => isNv(c)
          ? "A GPU package is a small town of its own: compute dies in the middle, towers of memory around them. B200 joins two reticle-limited dies with a 10 TB/s link (NV-HBI) so software sees one GPU, built on TSMC 4NP, and 8 HBM3e stacks deliver 8 TB/s; in NVL72 each GPU lists 186 GB. Decoding one token reads every weight once, so HBM bandwidth, not FLOPS, usually sets your tokens per second; click a die to zoom into one SM."
          : "A GPU package is a small town of its own: compute in the middle, towers of memory around it. MI455X (CDNA 5, TSMC 2 nm and 3 nm, 320 billion transistors) surrounds its compute chiplets with 12 HBM4 stacks: 432 GB and 23.3 TB/s per GPU, plus 192 MB of L2 cache. Decoding one token reads every weight once, so HBM bandwidth, not FLOPS, usually sets your tokens per second; click the compute block to zoom into one CU.",
        note: (c) => (isNv(c)
          ? ["Raw vs listed", "B200 carries 8 × 24 GB = 192 GB of HBM3e; GB200 NVL72 lists 186 GB per GPU (13.4 TB ÷ 72)."]
          : ["Schematic dies", "AMD lists 12 HBM4 stacks (432 GB ÷ 12 = 36 GB each) but not the MI455X die layout, so the compute area is one block."]),
      },
      {
        name: "GPU lane",
        tag: "Level 6 · SM / CU",
        title: (c) => (isNv(c) ? "One SM: warps take turns feeding the Tensor Cores" : "One CU: wavefronts take turns feeding the Matrix cores"),
        copy: (c) => isNv(c)
          ? "This is the GPU lane: a workshop where crews (warps of 32 threads) queue, and each cycle a scheduler lets a ready crew use the machines. A Blackwell SM (compute capability 10.0) keeps up to 64 warps, 2,048 threads, resident with a 64K-register (256 KB) file and up to 228 KB of shared memory, so while one warp waits for HBM another uses the Tensor Cores. Your matmuls run fast only when tiles fit in shared memory and enough warps are resident to hide memory latency; click a Tensor Core to follow a training step back up."
          : "This is the GPU lane: a workshop where crews (wavefronts of 64 threads) queue, and each cycle a SIMD picks a ready crew to run. A CDNA 4 compute unit has four SIMDs and four Matrix cores (MI355X: 1,024 matrix cores across 256 CUs) and stages tiles in a 160 KB Local Data Share (LDS), so while one wavefront waits for HBM another uses the Matrix cores. Your matmuls run fast only when tiles fit in the LDS and enough wavefronts are resident to hide memory latency; click a Matrix core to follow a training step back up.",
        note: (c) => (isNv(c)
          ? ["Two sources", "Warp, register and shared-memory limits are from NVIDIA's Blackwell tuning guide; the four-partition layout follows the published Hopper SM (4 Tensor Cores per SM). The queue drawing is illustrative."]
          : ["Generation", "AMD has not published MI455X compute-unit details, so this level shows the CDNA 4 CU of MI355X from AMD's ROCm documentation. The queue drawing is illustrative."]),
      },
      {
        name: "Round trip",
        tag: "All levels",
        title: "One training step climbs every level and comes back down",
        copy: (c) => isNv(c)
          ? "Follow one training step like a parcel through the map: Tensor Cores multiply tiles while weights stream from HBM at 8 TB/s, tensor-parallel results cross NVLink at 1.8 TB/s, and data-parallel gradients leave through a 400 Gb/s NIC to other racks before updated weights flow back down. Each level out is a narrower road, and the step is only as fast as its slowest exchange. Map the chattiest parallelism to the widest link: TP and EP inside the rack, DP and PP across racks; click any level to revisit it."
          : "Follow one training step like a parcel through the map: Matrix cores multiply tiles while weights stream from HBM at 23.3 TB/s, tensor-parallel results cross UALoE at 3.6 TB/s, and data-parallel gradients leave through Vulcano NICs to other racks before updated weights flow back down. Each level out is a narrower road, and the step is only as fast as its slowest exchange. Map the chattiest parallelism to the widest link: TP and EP inside the rack, DP and PP across racks; click any level to revisit it.",
        note: ["Units", "HBM figures are total bandwidth; NVIDIA's NIC figure (400 Gb/s = 50 GB/s) is per direction, while AMD lists UALoE and scale-out per GPU as bi-directional. Packet timing is illustrative."],
      },
      {
        name: "Recap",
        tag: "Recap",
        title: "Six zoom levels, one rule: keep the busiest traffic on the widest link",
        copy: (c) => `Hall and pod decide how many GPUs you get and how many switch hops lie between them. The rack is one scale-up domain of 72 GPUs with ${isNv(c) ? "13.4 TB of HBM3E on NVLink" : "31 TB of HBM4 on UALoE"}, ${isNv(c) ? "18×" : "6×"} wider per GPU, per direction, than the NICs that leave it. Inside the tray, package and ${isNv(c) ? "SM" : "CU"}, HBM bandwidth and resident ${isNv(c) ? "warps" : "wavefronts"} decide how busy the ${isNv(c) ? "Tensor Cores" : "Matrix cores"} stay; click any level to jump back to it.`,
        note: ["Takeaway", "Put TP and EP inside the rack, DP and PP across racks, and check HBM bandwidth before FLOPS when decoding is slow."],
      },
    ],
    status: (c) => `${isNv(c) ? "NVIDIA · GB200 NVL72" : "AMD · Helios"} · ${READ[c.step][c.vendor][0]}`,
    draw(p, c) {
      const draws = [drawHall, drawPlant, drawPod, drawRack, drawScaleUp, drawScaleOut, drawTray, drawPackage, drawLane];
      if (c.step <= 8) draws[c.step](p, c);
      else drawLadder(p, c, c.step === 10);
      const [title, rows] = SHEET[c.step][c.vendor];
      p.card({ key: "sheet", title, rows, corner: CARD[c.step], at: p.compact ? CARD_AT[c.step](c, p) : undefined, sig: "sheet" + c.step + c.vendor });
    },
    readouts(c) {
      const r = READ[c.step][c.vendor];
      return [
        ["Level", r[0]],
        ["GPUs in view", r[1], "pass"],
        ["Memory in view", r[2], "log"],
        ["Key link", r[3], "pass"],
        ["Power/cooling", r[4]],
        ["Zoom", c.step <= 8 ? "Click a drawn object to zoom in" : "Click a level to jump to it"],
      ];
    },
    quiz: [
      {
        q: "A GB200 NVL72 rack has 72 GPUs that each list 186 GB of HBM3E. How much GPU memory does one NVLink domain hold?",
        options: ["1.5 TB", "13.4 TB", "31 TB"],
        answer: 1,
        why: "72 × 186 GB ≈ 13.4 TB. 31 TB is AMD Helios (72 × 432 GB of HBM4).",
      },
      {
        q: "Which kind of parallelism should stay inside one rack's scale-up domain?",
        options: ["Tensor or expert parallelism, which exchanges data every layer", "Data parallelism, which all-reduces gradients once per step", "Writing checkpoints to storage"],
        answer: 0,
        why: "The scale-up fabric (NVLink or UALoE) is many times wider per GPU than the NICs that leave the rack, so the chattiest traffic belongs inside it.",
      },
    ],
    sources: [SRC.nvl72, SRC.spod, SRC.spodArch, SRC.spodParts, SRC.spodNet, SRC.blackwell, SRC.dgxb200, SRC.nvlink, SRC.ib, SRC.bwTuning, SRC.cudaModel, SRC.hopper, SRC.helios, SRC.heliosBrief, SRC.heliosLaunch, SRC.mi400, SRC.mi455x, SRC.vulcano, SRC.mi355x, SRC.mi350arch, SRC.hipModel, SRC.hipHw],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    datacenter: {
      minutes: 14, level: "Intermediate",
      metrics: ["Level", "GPUs in view", "Memory in view", "Key link", "Power/cooling"],
      learn: [
        ["How a data hall is laid out: rows, power, cooling, network", 0],
        ["Why liquid cooling makes 72-GPU racks possible", 1],
        ["How the scale-up fabric differs from scale-out NICs", 5],
        ["What sits inside a tray, a GPU package and one SM or CU", 8],
        ["How one training step uses every level", 9],
      ],
      ideas: [
        "The hall is the map: rows of racks fed by power, cooling and a network spine; it sets how many GPUs a job can get.",
        "Every watt in becomes heat; liquid cold plates carry it away so 72 GPUs fit in one rack.",
        "A pod or scalable unit is wired as one piece, so traffic inside it takes few switch hops.",
        "One rack is one scale-up domain: 72 GPUs and their pooled HBM on one fast fabric.",
        "Every GPU reaches every other GPU in the rack through the switch chips in one hop.",
        "Leaving the rack drops each GPU to its NIC: many times less bandwidth than the scale-up fabric.",
        "A tray is one node and one OS image: 4 GPUs, their CPU, NICs and local storage.",
        "A package is compute dies ringed by HBM stacks; stacks × size gives capacity, and HBM bandwidth paces decoding.",
        "Inside one SM or CU, many resident warps or wavefronts take turns so the matrix units never wait on memory.",
        "A training step uses every level; the slowest exchange on the narrowest link sets the pace.",
        "Keep the chattiest parallelism on the widest link: TP and EP in the rack, DP and PP across racks.",
      ],
    },
  });

  Object.assign(lessonTraces, {
    datacenter: [
      "hall = 2 * rows(racks=8)  # 16 racks × 72 GPUs = 1,152",
      (c) => (c.vendor === "amd" ? "rack.cool(manifold='liquid', quick_disconnect=True); rack.power(busbar=True)" : "rack.cool(liquid=['GPU', 'CPU'], air='rest'); shelves = 8 * 33  # kW"),
      (c) => (c.vendor === "amd" ? "row = racks(8)  # illustrative; scale_out = ethernet(uec_ready=True)" : "su = racks(8); assert gpus(su) == 576  # 1.2 MW TDP"),
      (c) => (c.vendor === "amd" ? "rack = 18 * tray(gpus=4) + ualoe_switch_trays()  # 72 × 432 GB" : "rack = 18 * tray(gpus=4) + 9 * nvlink_switch_tray()  # 72 × 186 GB"),
      (c) => (c.vendor === "amd" ? "connect(gpu, ualoe_planes, all_to_all=True)  # 3.6 TB/s bi-dir" : "for chip in range(18): link(gpu, switch_chip[chip])  # 1.8 TB/s"),
      (c) => (c.vendor === "amd" ? "send(grads, nic='vulcano', rate='800 Gb/s')  # up to 2.4 Tb/s per GPU" : "nic[k] = rail[k]  # 400 Gb/s per GPU, 1 hop inside the SU"),
      (c) => (c.vendor === "amd" ? "tray = 4 * mi455x + epyc_venice + vulcano_nics" : "tray = 2 * superchip(grace=1, b200=2)  # NVLink-C2C 900 GB/s"),
      (c) => (c.vendor === "amd" ? "hbm_gb = 12 * 36  # 432 GB HBM4, 23.3 TB/s" : "dies = 2; hbm_stacks = 8  # NV-HBI 10 TB/s, 8 TB/s"),
      (c) => (c.vendor === "amd" ? "cu.wavefront = 64; cu.lds_kb = 160" : "sm.resident_warps <= 64  # 64 × 32 = 2,048 threads"),
      "y = mma(x, w); all_reduce(tp_group); all_reduce(dp_group)",
      "place(tp='rack', ep='rack', dp='across racks', pp='across racks')",
    ],
  });
})();
