/* Clusters at scale: GPU packages side by side, a Slurm GPU cluster, and multi-node optimization.
   Package and rack drawings are simplified schematics (not to scale); figures come from the linked
   vendor pages. Timings and the checkpoint example are teaching illustrations. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    h100: ["NVIDIA · H100 Tensor Core GPU", "https://www.nvidia.com/en-us/data-center/h100/"],
    b200: ["NVIDIA · DGX B200", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    nvl72: ["NVIDIA · GB200 NVL72", "https://www.nvidia.com/en-us/data-center/gb200-nvl72/"],
    mi300x: ["AMD · Instinct MI300X", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
    mi355x: ["AMD · Instinct MI355X", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    mi455x: ["AMD · Instinct MI455X", "https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html"],
    mi400: ["AMD · Instinct MI400 series and Helios rack", "https://www.amd.com/en/products/accelerators/instinct/mi400.html"],
    blackwell: ["NVIDIA · Blackwell architecture (two dies, 10 TB/s link)", "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/"],
    rocmHpc: ["AMD · ROCm for HPC", "https://www.amd.com/en/products/software/rocm/hpc.html"],
    slurmGres: ["Slurm · Generic Resource (GRES) scheduling", "https://slurm.schedmd.com/gres.html"],
    slurmSbatch: ["Slurm · sbatch", "https://slurm.schedmd.com/sbatch.html"],
    slurmSrun: ["Slurm · srun", "https://slurm.schedmd.com/srun.html"],
    slurmTopo: ["Slurm · Topology guide", "https://slurm.schedmd.com/topology.html"],
    pyxis: ["NVIDIA · Pyxis (Slurm container plugin)", "https://github.com/NVIDIA/pyxis"],
    nccl: ["NVIDIA · NCCL environment variables", "https://docs.nvidia.com/deeplearning/nccl/user-guide/docs/env.html"],
    rccl: ["AMD · RCCL Documentation", "https://rocm.docs.amd.com/projects/rccl/en/latest/"],
    ncclTests: ["NVIDIA · nccl-tests (busbw)", "https://github.com/NVIDIA/nccl-tests/blob/master/doc/PERFORMANCE.md"],
    rcclTests: ["AMD · rccl-tests", "https://github.com/ROCm/rccl-tests"],
    dcgm: ["NVIDIA · DCGM diagnostics", "https://docs.nvidia.com/datacenter/dcgm/latest/user-guide/dcgm-diagnostics.html"],
    rvs: ["AMD · ROCm Validation Suite", "https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/"],
    ddp: ["PyTorch · DistributedDataParallel (gradient buckets)", "https://docs.pytorch.org/docs/stable/notes/ddp.html"],
  };

  /* --------------------------------------------------- 14 · Inside the package */
  const pkg = [
    {
      left: { name: "NVIDIA H100 SXM", arch: "Hopper", dies: "1 GH100 die", hbm: "80 GB · 5 HBM3 × 16 GB", bw: "3.35 TB/s", link: "NVLink 4 · 900 GB/s" },
      right: { name: "AMD MI300X", arch: "CDNA 3", dies: "8 XCDs on 4 I/O dies", hbm: "192 GB · 8 HBM3 × 24 GB", bw: "5.3 TB/s", link: "8 Infinity Fabric links × 128 GB/s · 7 reach peer GPUs" },
    },
    {
      left: { name: "NVIDIA B200", arch: "Blackwell", dies: "2 dies joined by 10 TB/s NV-HBI", hbm: "192 GB · 8 HBM3e × 24 GB", bw: "8 TB/s", link: "NVLink 5 · 1.8 TB/s" },
      right: { name: "AMD MI355X", arch: "CDNA 4", dies: "8 XCDs on 2 I/O dies", hbm: "288 GB · 8 HBM3E × 36 GB", bw: "8 TB/s", link: "7 Infinity Fabric links × 144 GB/s" },
    },
    {
      left: { name: "HGX 8-GPU board", arch: "NVSwitch", dies: "8 GPUs, every GPU wired to NVSwitch chips", hbm: "8 × 80–192 GB", bw: "Any pair: full NVLink bandwidth", link: "Switched (any-to-any)" },
      right: { name: "AMD 8-GPU platform", arch: "xGMI mesh", dies: "8 GPUs, one direct link per pair", hbm: "8 × 192–288 GB", bw: "One pair: one link · all 7 links in collectives", link: "Full mesh (no switch)" },
    },
    {
      left: { name: "GB200 NVL72 rack", arch: "Blackwell", dies: "72 GPUs + 36 Grace CPUs in 18 compute trays", hbm: "13.4 TB HBM3E · 72 × 186 GB", bw: "130 TB/s NVLink · 9 switch trays", link: "One 72-GPU NVLink domain" },
      right: { name: "AMD Helios rack", arch: "MI455X", dies: "72 MI455X GPUs", hbm: "31 TB HBM4 · 72 × 432 GB", bw: "260 TB/s scale-up · UALink over Ethernet", link: "One 72-GPU scale-up domain" },
    },
  ];

  // Where each side sits. Wide screens: AMD to the right of NVIDIA. Portrait phones (p.narrow):
  // packages and boards stack top to bottom, racks stand side by side.
  function origin(p, side, kind) {
    if (side === "left") return kind === "rack" ? [120, 40] : [0, 0];
    if (kind === "rack") return p.narrow ? [360, -200] : [600, 40];
    return p.narrow ? [400, 400] : [480, 0];
  }

  function drawPackage(p, side, step) {
    const [ox, oy] = origin(p, side, "package");
    const s = side;
    const B = (o) => p.block({ ...o, x: ox + o.x, y: oy + o.y });
    // HBM stacks are real parts: drawn as stacked-memory sprites on the substrate.
    const M = (o) => p.sprite({ ...o, kind: "hbm", x: ox + o.x, y: oy + o.y });
    B({ key: s + "-sub", x: 0, y: 0, z: 0, w: 400, d: 320, h: 14, tone: "base", sig: s + "sub" + step });
    if (step === 0 && side === "left") {
      B({ key: s + "-die0", x: 120, y: 60, z: 14, w: 160, d: 200, h: 20, tone: "ink", top: "GH100", fs: 12, sig: "gh100" });
      // Six HBM sites, five populated in the 80 GB part.
      for (let i = 0; i < 6; i += 1) {
        const col = i < 3 ? 0 : 1;
        const ghost = i === 5;
        (ghost ? B : M)({ key: s + "-hbm" + i, x: col ? 300 : 40, y: 50 + (i % 3) * 76, z: 14, w: 60, d: 64, h: 24, tone: ghost ? "ghost" : "kv", top: ghost ? "off" : "16GB", fs: 10.5, sig: "h100hbm" + i });
      }
    }
    if (step === 0 && side === "right") {
      for (let i = 0; i < 4; i += 1) {
        const ix = 112 + (i % 2) * 92, iy = 64 + Math.floor(i / 2) * 100;
        B({ key: s + "-iod" + i, x: ix, y: iy, z: 14, w: 84, d: 92, h: 8, tone: "base", sig: "iod3" + i });
        for (let j = 0; j < 2; j += 1) B({ key: s + "-xcd" + i + j, x: ix + 6 + j * 38, y: iy + 8, z: 22, w: 34, d: 76, h: 16, tone: "ink", sig: "xcd3" + i + j });
      }
      for (let i = 0; i < 8; i += 1) {
        M({ key: s + "-hbm" + i, x: i < 4 ? 30 : 316, y: 40 + (i % 4) * 62, z: 14, w: 54, d: 54, h: 24, tone: "kv", top: "24GB", fs: 10.5, sig: "mi300hbm" + i });
      }
    }
    if (step === 1 && side === "left") {
      for (let j = 0; j < 2; j += 1) B({ key: s + "-die" + j, x: 104 + j * 104, y: 50, z: 14, w: 88, d: 220, h: 20, tone: "ink", top: "die " + j, fs: 11, sig: "b200die" + j });
      B({ key: s + "-hbi", x: 192, y: 110, z: 14, w: 16, d: 100, h: 12, tone: "pass", sig: "nvhbi" });
      for (let i = 0; i < 8; i += 1) {
        M({ key: s + "-hbm" + i, x: i < 4 ? 30 : 316, y: 40 + (i % 4) * 62, z: 14, w: 54, d: 54, h: 24, tone: "kv", top: "24GB", fs: 10.5, sig: "b200hbm" + i });
      }
    }
    if (step === 1 && side === "right") {
      for (let i = 0; i < 2; i += 1) {
        const ix = 112 + i * 92;
        B({ key: s + "-iod" + i, x: ix, y: 50, z: 14, w: 84, d: 220, h: 8, tone: "base", sig: "iod4" + i });
        for (let j = 0; j < 4; j += 1) B({ key: s + "-xcd" + i + j, x: ix + 8, y: 58 + j * 52, z: 22, w: 68, d: 46, h: 16, tone: "ink", top: "XCD", fs: 9.5, sig: "xcd4" + i + j });
      }
      for (let i = 0; i < 8; i += 1) {
        M({ key: s + "-hbm" + i, x: i < 4 ? 30 : 316, y: 40 + (i % 4) * 62, z: 14, w: 54, d: 54, h: 30, tone: "kv", top: "36GB", fs: 10.5, sig: "mi355hbm" + i });
      }
    }
  }

  function drawNode(p, side) {
    const [ox, oy] = origin(p, side, "node");
    p.block({ key: side + "-board", x: ox, y: oy, z: 0, w: 400, d: 320, h: 14, tone: "base", sig: side + "board" });
    const spots = [];
    for (let i = 0; i < 8; i += 1) {
      const gx = ox + 30 + (i % 4) * 92, gy = oy + (i < 4 ? 30 : 220);
      spots.push([gx + 32, gy + 32]);
      p.sprite({ key: side + "-gpu" + i, kind: "chip", x: gx, y: gy, z: 14, w: 64, d: 64, h: 26, tone: "active", state: "busy", top: "GPU" + i, fs: 10.5, sig: side + "g" + i });
    }
    if (side === "left") {
      p.block({ key: "nvswitch", x: ox + 60, y: oy + 128, z: 14, w: 280, d: 64, h: 22, tone: "pass", top: "NVSwitch", fs: 12, sig: "nvs" });
      spots.forEach(([x, y], i) => p.wire({ key: "nvw" + i, path: [[x, y, 40], [x, oy + 160, 36]], state: "flow" }));
    } else {
      let n = 0;
      for (let a = 0; a < 8; a += 1) for (let b = a + 1; b < 8; b += 1) {
        p.wire({ key: "mesh" + n, path: [[spots[a][0], spots[a][1], 40], [spots[b][0], spots[b][1], 40]], state: "soft" });
        n += 1;
      }
    }
  }

  function drawRack(p, side) {
    const [ox, oy] = origin(p, side, "rack");
    p.block({ key: side + "-floor", x: ox - 40, y: oy, z: 0, w: 200, d: 160, h: 10, tone: "base", sig: side + "rf" });
    const slabs = side === "left"
      ? [["Compute trays", "active"], ["9 NVLink switch trays", "pass"], ["Compute trays", "active"]]
      : [["Compute trays", "active"], ["Scale-up switches", "pass"], ["Compute trays", "active"]];
    // Each group is a stack of real trays: compute trays as servers, switch trays as switches.
    // One tray per group carries the group's name on its front face.
    let z = 10;
    slabs.forEach(([label, tone], i) => {
      // Phones draw each group as one tall tray: their larger labels need the whole face.
      const sw = tone === "pass", n = p.compact ? 1 : sw ? 2 : 3;
      for (let k = 0; k < n; k += 1) {
        // The named tray is taller so its two-line face label fits without growing into the next tray.
        const named = k === (sw || p.compact ? 0 : 1), th = p.compact ? 96 : named ? 64 : sw ? 20 : 28;
        p.sprite({ key: side + "-slab" + i + (k ? "-" + k : ""), kind: sw ? "switch" : "server", x: ox - 20, y: oy + 20, z, w: 160, d: 120, h: th, tone, state: sw ? undefined : "busy", label: named ? [label] : undefined, labelAt: "face", fs: 11, sig: side + label + i + k });
        z += th;
      }
      z += p.compact ? 24 : 6;
    });
  }

  L["gpu-packages"] = {
    id: "gpu-packages",
    title: "Inside the package: NVIDIA vs AMD",
    goal: "Compare GPU packages, 8-GPU boards and 72-GPU racks side by side: dies, HBM stacks and the links between GPUs.",
    viewBox: (c) => (c.step <= 2 ? "-300 -50 1090 720" : "-240 -230 900 800"),
    compactViewBox: (c) => (c.step <= 2 ? "-320 -40 700 820" : "-180 -440 700 700"),
    legend: [["Compute die", "#3a3439"], ["HBM stack", "#356283"], ["GPU / tray", "#a84028"], ["Switch / link", "#2e7556"]],
    steps: [
      {
        name: "Hopper vs CDNA 3",
        tag: "Package",
        title: "H100 is one big die; MI300X is eight chiplets",
        copy: "H100 puts one large GH100 die next to six HBM sites, five of them populated in the 80 GB part. MI300X stacks eight compute dies (XCDs) on four I/O dies and surrounds them with eight 24 GB HBM3 stacks.",
        note: ["Capacity is stacks × size", "Memory per GPU is simply the number of HBM stacks times the size of one stack: 5 × 16 GB = 80 GB, 8 × 24 GB = 192 GB."],
      },
      {
        name: "Blackwell vs CDNA 4",
        tag: "Package",
        title: "Both vendors now use more than one die",
        copy: "B200 joins two dies with a 10 TB/s chip-to-chip link so software sees one GPU, with eight HBM3e stacks. MI355X moves to two larger I/O dies carrying eight XCDs and eight 36 GB HBM3E stacks: 288 GB per GPU.",
        note: ["Raw vs usable", "Eight 24 GB stacks are 192 GB raw; NVIDIA lists DGX B200 with 1,440 GB, about 180 GB usable per GPU."],
      },
      {
        name: "8-GPU node",
        tag: "Scale-up node",
        title: "A switch or a mesh connects eight GPUs",
        copy: "On an HGX board every GPU connects to NVSwitch chips, so any two GPUs talk at full NVLink speed. AMD's 8-GPU platform has no switch: every pair of GPUs shares one direct Infinity Fabric link, so collectives must use all seven links at once to reach full speed.",
        note: ["Interview detail", "Point-to-point traffic between two AMD GPUs uses one link. RCCL reaches full bandwidth by spreading a collective over all seven links."],
      },
      {
        name: "72-GPU rack",
        tag: "Scale-up rack",
        title: "Racks become one 72-GPU domain",
        copy: "GB200 NVL72 joins 72 GPUs and 36 Grace CPUs through nine NVLink switch trays, so the whole rack is one NVLink domain. AMD's Helios rack groups 72 MI455X GPUs, each with 432 GB of HBM4 (31 TB per rack), into one scale-up domain over UALink-over-Ethernet switches.",
        note: ["Simplified drawing", "NVL72 has 18 compute trays and 9 NVLink switch trays; Helios has 72 GPUs. Tray positions in both racks are schematic."],
      },
    ],
    status: (c) => ["H100 vs MI300X · package", "B200 vs MI355X · package", "8 GPUs · switch vs mesh", "72-GPU rack · NVL72 vs Helios"][c.step],
    draw(p, c) {
      if (c.step <= 1) { drawPackage(p, "left", c.step); drawPackage(p, "right", c.step); }
      if (c.step === 2) { drawNode(p, "left"); drawNode(p, "right"); }
      if (c.step === 3) { drawRack(p, "left"); drawRack(p, "right"); }
      const v = pkg[c.step];
      const kind = c.step === 3 ? "rack" : "package";
      const [lx, ly] = origin(p, "left", kind), [rx, ry] = origin(p, "right", kind);
      const front = kind === "rack" ? [60, 160] : [200, 320];
      p.pill({ key: "name-l", at: [lx + front[0], ly + front[1], 10], dx: -40, dy: 60, text: [v.left.name, v.left.hbm], tone: "dark", fs: 12, sig: "nl" + c.step });
      p.pill({ key: "name-r", at: [rx + front[0], ry + front[1], 10], dx: 40, dy: p.narrow ? 60 : 78, text: [v.right.name, v.right.hbm], tone: "kv", fs: 12, sig: "nr" + c.step });
    },
    readouts(c) {
      const v = pkg[c.step];
      return [
        ["NVIDIA memory", v.left.hbm],
        ["AMD memory", v.right.hbm, "log"],
        ["NVIDIA", v.left.name + " · " + v.left.arch + " · " + v.left.dies],
        ["AMD", v.right.name + " · " + v.right.arch + " · " + v.right.dies],
        ["NVIDIA bandwidth / links", v.left.bw + " · " + v.left.link, "pass"],
        ["AMD bandwidth / links", v.right.bw + " · " + v.right.link, "pass"],
      ];
    },
    quiz: [
      {
        q: "MI355X has eight HBM3E stacks of 36 GB. How much memory does one GPU have?",
        options: ["192 GB", "288 GB", "432 GB"],
        answer: 1,
        why: "Capacity is stacks × stack size: 8 × 36 GB = 288 GB.",
      },
      {
        q: "Why can point-to-point traffic between two GPUs be slower on an AMD 8-GPU platform than an all-reduce?",
        options: ["The pair shares one direct link, while a collective can use all seven links at once.", "AMD GPUs have no HBM.", "Infinity Fabric only works across nodes."],
        answer: 0,
        why: "The 8-GPU platform is a full mesh: one link per pair. Collectives spread traffic over every link; a single copy cannot.",
      },
    ],
    sources: [SRC.h100, SRC.blackwell, SRC.b200, SRC.nvl72, SRC.mi300x, SRC.mi355x, SRC.mi455x, SRC.mi400],
  };

  /* --------------------------------------------------- 15 · Slurm GPU cluster */
  const slurmVendor = {
    nvidia: { name: "NVIDIA cluster", gres: "AutoDetect=nvml", comm: "NCCL", fabric: "InfiniBand", health: "DCGM diagnostics", ctr: "Pyxis + Enroot containers", gpu: "H100" },
    amd: { name: "AMD cluster", gres: "AutoDetect=rsmi", comm: "RCCL", fabric: "RoCEv2 Ethernet", health: "ROCm Validation Suite + amd-smi", ctr: "Apptainer containers", gpu: "MI300X" },
  };
  const slurmSteps = ["Submit", "Allocate", "Launch", "Communicate", "Recover"];

  // Floor plans: wide screens put the control plane on the left; portrait phones put it on top.
  // Each entry is [x, y, w, d] on the 40-unit floor grid. The operator ("you" with a laptop) logs in
  // to the login node; the three GPU nodes hang off one leaf switch.
  const SLURM_WIDE = { you: [-80, 440, 40, 40], laptop: [-40, 360, 80, 40], login: [0, 200, 80, 80], ctld: [0, 0, 80, 80], fs: [200, 400, 80, 80], leaf: [240, 40, 280, 40], A: [200, 160, 120, 120], B: [440, 160, 120, 120], C: [680, 160, 120, 120] };
  const SLURM_TALL = { you: [-200, 120, 40, 40], laptop: [-200, 40, 80, 40], login: [-160, -80, 80, 80], ctld: [-80, -240, 80, 80], fs: [200, 440, 80, 80], leaf: [40, 40, 200, 40], A: [0, 160, 80, 80], B: [160, 160, 80, 80], C: [320, 160, 80, 80] };
  const mid = ([x, y, w, d], z = 0) => [x + w / 2, y + d / 2, z];
  // Each GPU node is a server with its 8 GPUs and its NIC on top: the NIC along the back edge
  // (toward the leaf switch), the GPUs in two rows of four in front of it.
  const NODE_H = 56;
  const slurmParts = (F, id) => {
    const [nx, ny, nw] = F[id];
    const big = nw >= 120;
    const nic = big ? { x: nx + 20, y: ny + 8, w: 80, d: 28 } : { x: nx + 12, y: ny + 6, w: 56, d: 20 };
    const gpus = [];
    for (let g = 0; g < 8; g += 1) {
      const k = g % 4, r = Math.floor(g / 4);
      gpus.push(big ? { x: nx + 8 + k * 27, y: ny + 44 + r * 36, w: 24, d: 30 } : { x: nx + 6 + k * 17, y: ny + 32 + r * 22, w: 15, d: 18 });
    }
    return { nic, gpus };
  };
  // Where a node's cable leaves its NIC, and where that cable meets the leaf switch.
  const slurmCable = (F, id) => {
    const { nic } = slurmParts(F, id), [lx, ly, lw, ld] = F.leaf;
    const x = nic.x + nic.w / 2, from = [x, nic.y + nic.d / 2, NODE_H + 10];
    if (x >= lx && x <= lx + lw) return [from, [x, ly + ld, 22]];
    const side = x < lx ? lx : lx + lw;
    return [from, [x, ly + ld / 2, 22], [side, ly + ld / 2, 22]];
  };
  // The scheduler's control link to node A runs on the floor around the other objects.
  const slurmCtl = (F) => {
    const [cx, cy, cw, cd] = F.ctld, [ax, ay, , ad] = F.A;
    const lane = ax - 40, am = ay + ad / 2;
    return [[cx + cw / 2, cy + cd, 12], [cx + cw / 2, cy + cd + 40, 12], [lane, cy + cd + 40, 12], [lane, am, 12], [ax, am, 12]];
  };

  function drawCluster(p, c) {
    const F = p.narrow ? SLURM_TALL : SLURM_WIDE;
    const at = (k) => ({ x: F[k][0], y: F[k][1], w: F[k][2], d: F[k][3] });
    // The operator and the login node (control plane), the scheduler and shared storage.
    // Each sprite's label is its name, drawn under the object; the floor in front stays clear.
    p.sprite({ key: "you", kind: "engineer", ...at("you"), tone: "work", label: "you", fs: 13, sig: "you" });
    p.sprite({ key: "laptop", kind: "laptop", ...at("laptop"), tone: c.step === 0 ? "active" : "base", state: c.step === 0 ? "busy" : "idle", sig: "laptop" + (c.step === 0) });
    p.wire({ key: "ssh", path: [mid(F.laptop, 12), [F.login[0] + 40, F.laptop[1] + 20, 12], [F.login[0] + 40, F.login[1] + 80, 12]], state: c.step === 0 ? "flow" : "idle", sig: "ssh" + (c.step === 0) });
    p.sprite({ key: "login", kind: "server", ...at("login"), h: 56, tone: c.step === 0 ? "active" : "base", state: c.step === 0 ? "busy" : "idle", label: "Login", fs: 13, sig: "login" + (c.step === 0) });
    p.sprite({ key: "ctld", kind: "server", ...at("ctld"), h: 72, tone: c.step <= 1 ? "work" : "base", state: c.step <= 1 ? "busy" : "idle", label: "slurmctld", fs: 13, sig: "ctld" + (c.step <= 1) });
    p.sprite({ key: "fs", kind: "storage", ...at("fs"), h: 80, tone: c.step === 4 ? "kv" : "base", state: c.step === 4 ? "busy" : "idle", label: "Storage", fs: 13, sig: "fs" + (c.step === 4) });
    p.sprite({ key: "leaf", kind: "switch", ...at("leaf"), h: 22, tone: c.step === 3 ? "pass" : "base", top: "Leaf switch", fs: 12, state: c.step === 3 ? "busy" : "idle", sig: "leaf" + (c.step === 3) });
    // GPU nodes: 8-GPU servers. Allocated nodes turn green, running ones busy, a failed one red.
    for (const id of ["A", "B", "C"]) {
      const spare = id === "C";
      const failed = c.step === 4 && id === "B";
      const live = spare ? c.step === 4 : c.step >= 1 && !failed;
      const busy = live && (spare || c.step >= 2);
      const tone = failed ? "stop" : busy ? "active" : live ? "pass" : "base";
      const state = failed ? "off" : busy ? "busy" : "idle";
      p.sprite({ key: "node" + id, kind: "server", ...at(id), h: NODE_H, tone, state, label: spare ? "Spare C" : "Node " + id, fs: 13, sig: "n" + id + tone + state });
      // Its 8 GPUs (one rank each once srun starts) and its NIC.
      const { nic, gpus } = slurmParts(F, id);
      const comm = c.step === 3 && !spare;
      p.sprite({ key: "nic" + id, kind: "switch", ...nic, z: NODE_H, h: 10, tone: comm ? "pass" : "base", state: comm ? "busy" : failed ? "off" : "idle", top: p.narrow ? undefined : "NIC", fs: 11, sig: "nic" + id + comm + failed });
      const gTone = failed ? "stop" : busy ? "active" : live ? "pass" : "base";
      const gState = failed ? "off" : busy ? "busy" : "idle";
      gpus.forEach((g, i) => p.sprite({ key: "g" + id + i, kind: "chip", ...g, z: NODE_H, h: 8, tone: gTone, state: gState, sig: "g" + id + i + gTone + gState }));
      // Communicate: inside the node the ranks talk over NVLink / Infinity Fabric, a ring through the 8 GPUs.
      if (comm) {
        const ring = [0, 1, 2, 3, 7, 6, 5, 4, 0].map((i) => [gpus[i].x + gpus[i].w / 2, gpus[i].y + gpus[i].d / 2, NODE_H + 10]);
        p.wire({ key: "ring" + id, path: ring, state: "kv", width: "thin", sig: "ring" + id });
      }
      p.wire({ key: "up" + id, path: slurmCable(F, id), state: comm ? "flow" : "idle", width: "wide", sig: "up" + id + (c.step === 3) });
    }
    p.wire({ key: "ctl-a", path: slurmCtl(F), state: c.step === 1 || c.step === 2 ? "flow" : "idle", sig: "ca" + c.step });
    return F;
  }

  L["slurm-cluster"] = {
    id: "slurm-cluster",
    title: "Deploy a training job on a Slurm GPU cluster",
    goal: "Follow one multi-node training job from sbatch to running ranks, collective traffic and recovery after a node fails.",
    viewBox: "-470 -150 1110 750",
    compactViewBox: "-330 -230 620 700",
    legend: [["Scheduler / queue", "#a87a25"], ["Allocated node / GPU", "#a84028"], ["Fabric traffic", "#2e7556"], ["Checkpoint data", "#356283"]],
    toggles: [{ id: "vendor", label: "Cluster", options: [["nvidia", "NVIDIA · InfiniBand"], ["amd", "AMD · RoCEv2"]] }],
    steps: [
      {
        name: "Submit",
        tag: "sbatch",
        title: "Ask for nodes and GPUs, not machines",
        copy: "From the login node you submit a batch script. It asks for 2 nodes, 8 GPUs per node and one task per GPU; the job waits in the slurmctld queue until resources are free.",
        note: ["Job script", "#SBATCH --nodes=2 --gpus-per-node=8 --ntasks-per-node=8 --exclusive"],
      },
      {
        name: "Allocate",
        tag: "Scheduling",
        title: "The scheduler picks two nodes on the same switch",
        copy: (c) => `slurmctld finds two idle nodes with 8 free GPUs each. GPUs are tracked as generic resources (GRES); gres.conf can discover them with ${slurmVendor[c.vendor].gres}. A topology plugin prefers nodes that share a leaf switch, as A and B do here, so traffic takes fewer hops.`,
      },
      {
        name: "Launch",
        tag: "srun",
        title: "srun starts one rank per GPU",
        copy: (c) => `srun starts 16 tasks: 8 per node, and each task drives the GPU that matches its local rank (SLURM_LOCALID). SLURM_PROCID gives the global rank; the script sets MASTER_ADDR to the first host in the job's node list. Tasks usually run inside ${slurmVendor[c.vendor].ctr}.`,
      },
      {
        name: "Communicate",
        tag: "Collectives",
        title: (c) => `${slurmVendor[c.vendor].comm} links the ranks across nodes`,
        copy: (c) => `${slurmVendor[c.vendor].comm} builds rings and trees: traffic inside a node stays on ${c.vendor === "amd" ? "Infinity Fabric" : "NVLink"}, traffic between nodes goes GPU → NIC → leaf switch → NIC over ${slurmVendor[c.vendor].fabric} with GPUDirect RDMA.`,
        note: ["Example pairing", "Either vendor can run on InfiniBand or RoCE Ethernet. The toggle pairs each with a common choice."],
      },
      {
        name: "Recover",
        tag: "Resilience",
        title: "Checkpoint often, requeue on failure",
        copy: (c) => `Every N steps ranks write a checkpoint to the parallel file system. When node B fails, a health check (${slurmVendor[c.vendor].health}) drains it, the job is requeued, and it restarts from the last checkpoint on spare node C.`,
      },
    ],
    status: (c) => `${slurmVendor[c.vendor].name} · ${slurmSteps[c.step]}`,
    draw(p, c) {
      const v = slurmVendor[c.vendor];
      const F = drawCluster(p, c);
      if (c.step === 0) {
        p.travel({ path: [mid(F.laptop, 12), [F.login[0] + 40, F.laptop[1] + 20, 12], [F.login[0] + 40, F.login[1] + 80, 12], mid(F.login, 56), mid(F.ctld, 72)], tone: "work", label: "job", duration: 1300, keep: false, r: 13 });
        p.pill({ key: "s-p", at: mid(F.laptop, 24), dx: p.narrow ? 0 : -60, dy: p.narrow ? -80 : -130, anchor: "middle", text: ["sbatch train.sh", "2 nodes × 8 GPUs"], tone: "dark", fs: 12, sig: "sub" });
      }
      if (c.step === 1) {
        p.travel({ path: [...slurmCtl(F), mid(F.A, NODE_H), mid(F.B, NODE_H)], tone: "pass", label: "alloc", duration: 1000, keep: false, r: 14 });
        p.pill({ key: "s-p", at: mid(F.ctld, 72), dx: -30, dy: -60, anchor: "end", text: ["GRES gpu:8 per node", v.gres], tone: "pass", fs: 12, sig: "gres" + c.vendor });
      }
      if (c.step === 2) {
        p.pill({ key: "s-p", at: mid(F.B, 56), dx: p.narrow ? 0 : -60, dy: p.narrow ? -80 : 210, anchor: p.narrow ? "middle" : "end", text: ["16 ranks · 1 per GPU", "MASTER_ADDR = node A"], tone: "active", fs: 12, sig: "srun" });
      }
      if (c.step === 3) {
        // GPU → NIC → leaf switch → NIC → GPU (GPUDirect RDMA: the CPU stays out of the path).
        const gpuTop = (id, i) => { const g = slurmParts(F, id).gpus[i]; return [g.x + g.w / 2, g.y + g.d / 2, NODE_H + 10]; };
        p.travel({ path: [gpuTop("A", 1), ...slurmCable(F, "A"), ...slurmCable(F, "B").reverse(), gpuTop("B", 1)], tone: "pass", label: "AR", duration: 1400, keep: false, r: 12 });
        p.pill({ key: "s-p", at: [F.leaf[0] + F.leaf[2] / 2, F.leaf[1], 22], dx: p.narrow ? 0 : 60, dy: -90, anchor: "middle", text: [v.comm + " ring + tree", "GPUDirect RDMA · " + v.fabric], tone: "pass", fs: 12, sig: "comm" + c.vendor });
      }
      if (c.step === 4) {
        p.travel({ path: [mid(F.A, 30), mid(F.fs, 40)], tone: "kv", label: "ckpt", duration: 1000, keep: false, r: 14 });
        p.pill({ key: "s-p", at: mid(F.B, 56), dx: p.narrow ? 0 : -60, dy: p.narrow ? -80 : 210, anchor: p.narrow ? "middle" : "end", text: ["Node B fails → drain", "requeue · resume on node C"], tone: "stop", fs: 12, sig: "rec" + c.vendor });
      }
    },
    readouts(c) {
      const v = slurmVendor[c.vendor];
      return [
        ["Job state", ["PENDING · in queue", "RUNNING · nodes allocated", "RUNNING · 16 ranks started", "RUNNING · training", "REQUEUED → RUNNING"][c.step], c.step === 4 ? "stop" : "pass"],
        ["Nodes", ["none yet · spare: C", "A, B (same leaf switch)", "A, B", "A, B", "A, C (B drained)"][c.step]],
        ["GPUs (GRES)", ["requested gpu:8 × 2", "gpu:8 on A and B · " + v.gres, "16 GPUs · 1 rank each", "16 GPUs · 1 rank each", "16 GPUs after restart"][c.step]],
        ["Launch", c.step < 2 ? "—" : "srun → 16 tasks · " + v.ctr],
        ["Collectives", c.step < 3 ? "—" : v.comm + " over " + v.fabric],
        ["Recovery", c.step < 4 ? "checkpoint every N steps" : "health check (" + v.health + ") drains B · --requeue"],
      ];
    },
    quiz: [
      {
        q: "A job needs 16 GPUs as 2 nodes × 8. Which request matches one rank per GPU?",
        options: ["--nodes=2 --gpus-per-node=8 --ntasks-per-node=8", "--nodes=16 --ntasks=1", "--gpus=16 --ntasks=1"],
        answer: 0,
        why: "Two nodes, eight GPUs each, and eight tasks per node gives one task (rank) per GPU.",
      },
      {
        q: "Why does the scheduler try to keep both nodes under one leaf switch?",
        options: ["Fewer switch hops between nodes lower latency and contention for collectives.", "Slurm cannot run jobs across switches.", "It makes checkpoints smaller."],
        answer: 0,
        why: "Collectives cross the fabric every step; fewer hops and less shared uplink traffic keep them fast.",
      },
    ],
    sources: [SRC.slurmSbatch, SRC.slurmGres, SRC.slurmSrun, SRC.slurmTopo, SRC.pyxis, SRC.nccl, SRC.rccl, SRC.dcgm, SRC.rvs, SRC.rocmHpc],
  };

  /* --------------------------------------------------- 16 · Cluster optimization */
  const optVendor = {
    nvidia: { comm: "NCCL", test: "nccl-tests all_reduce_perf", health: "DCGM diag", link: "NVLink" },
    amd: { comm: "RCCL", test: "rccl-tests all_reduce_perf", health: "RVS", link: "Infinity Fabric" },
  };

  const OPT_WIDE = { n0: [0, 0], n1: [0, 280], rails: [[440, 80], [440, 280]] };
  const OPT_TALL = { n0: [0, 0], n1: [120, 240], rails: [[400, 80], [400, 160]] };

  L["cluster-optimization"] = {
    id: "cluster-optimization",
    title: "Optimize a multi-node GPU job",
    goal: "Bind each rank near its GPU and NIC, keep traffic on its rail, measure collectives, overlap them with compute, and protect goodput.",
    viewBox: "-410 -210 940 730",
    compactViewBox: (c) => (c.step === 3 ? "-300 -220 740 740" : "-300 -110 740 650"),
    legend: [["Good path", "#2e7556"], ["Slow path", "#9f2b26"], ["GPU work", "#a84028"], ["Measured traffic", "#356283"]],
    toggles: [
      { id: "vendor", label: "Platform", options: [["nvidia", "NVIDIA"], ["amd", "AMD"]] },
      { id: "bind", label: "Binding", steps: [0], options: [["good", "Bound to NUMA node"], ["bad", "Unbound"]] },
    ],
    steps: [
      {
        name: "Affinity",
        tag: "Placement",
        title: (c) => c.bind === "bad" ? "An unbound rank crosses sockets" : "Bind each rank near its GPU and NIC",
        copy: (c) => c.bind === "bad"
          ? "Without binding, a rank for GPU 0 may run on socket 1 and send through socket 1's NIC, so every transfer crosses the link between sockets."
          : "Bind each rank to CPU cores on its GPU's NUMA node, for example srun --cpu-bind=map_ldom:0*4,1*4 on a whole node (--exclusive) where NUMA node 0 holds GPUs 0–3 (the drawing shows two GPUs per socket to stay readable). NCCL or RCCL then uses the NIC under the same PCIe switch, so data stays local.",
      },
      {
        name: "Rails",
        tag: "Topology",
        title: "GPU k on every node uses NIC k and switch k",
        copy: "In a rail-optimized fabric, GPU 0 on every node connects through NIC 0 to the same leaf switch, GPU 1 through NIC 1, and so on. Most collective traffic then stays one switch hop away.",
      },
      {
        name: "Measure",
        tag: "Benchmark",
        title: (c) => `Measure collectives with ${optVendor[c.vendor].test}`,
        copy: "Run the collective benchmark across the same nodes before training. Its bus bandwidth (busbw) should approach the per-GPU network or link speed; a much lower value points to cabling, settings or a bad node.",
        note: ["busbw", "Bus bandwidth normalizes algorithm bandwidth by 2(n−1)/n for all-reduce, so it can be compared with the hardware link speed."],
      },
      {
        name: "Overlap",
        tag: "Schedule",
        title: "Hide gradient traffic under the backward pass",
        copy: "Gradients are grouped into buckets. As soon as a bucket is ready its all-reduce starts while backward keeps computing earlier layers, so only the last bucket's traffic is exposed.",
      },
      {
        name: "Goodput",
        tag: "Resilience",
        title: "One slow GPU stalls everyone; checkpoint on a schedule",
        copy: (c) => `Every rank waits at each collective, so one throttled GPU slows the whole job. Run preflight checks (${optVendor[c.vendor].health}) and drain bad nodes. Checkpoint at roughly √(2 × checkpoint time × mean time between failures).`,
        note: ["Illustrative numbers", "With a 2-minute checkpoint and one failure every 8 hours, √(2 × 2 × 480) ≈ 44 minutes between checkpoints (Young's approximation)."],
      },
    ],
    status: (c) => [c.bind === "bad" ? "Unbound · crosses sockets" : "Bound · local NUMA, GPU, NIC", "Rail-optimized fabric", "Benchmark busbw", "Compute / comm overlap", "Stragglers & checkpoint interval"][c.step],
    draw(p, c) {
      const v = optVendor[c.vendor];
      const F = p.narrow ? OPT_TALL : OPT_WIDE;
      const node = (key, [ox, oy], label) => {
        p.block({ key: key, x: ox, y: oy, z: 0, w: 360, d: 160, h: 14, tone: "base", label: [label], fs: 11, sig: key + c.step });
        // CPU sockets and GPUs are chips on the node's board; the NICs stay plain cards.
        p.sprite({ key: key + "-s0", kind: "chip", x: ox + 20, y: oy + 20, z: 14, w: 60, d: 120, h: 18, tone: c.step === 0 && c.bind === "good" ? "pass" : "ink", state: c.step === 0 && c.bind === "good" ? "busy" : "idle", top: "CPU0", fs: 10, sig: key + "s0" + c.step + c.bind });
        p.sprite({ key: key + "-s1", kind: "chip", x: ox + 280, y: oy + 20, z: 14, w: 60, d: 120, h: 18, tone: c.step === 0 && c.bind === "bad" ? "stop" : "ink", state: c.step === 0 && c.bind === "bad" ? "hot" : "idle", top: "CPU1", fs: 10, sig: key + "s1" + c.step + c.bind });
        for (let g = 0; g < 2; g += 1) {
          const slow = c.step === 4 && key === "n1" && g === 1;
          p.sprite({ key: key + "-g" + g, kind: "chip", x: ox + 100 + g * 90, y: oy + 20, z: 14, w: 70, d: 56, h: 22, tone: slow ? "stop" : "active", state: slow ? "hot" : "busy", top: slow ? "slow" : "GPU" + g, fs: 10, sig: key + "g" + g + slow });
          p.block({ key: key + "-nic" + g, x: ox + 100 + g * 90, y: oy + 100, z: 14, w: 70, d: 40, h: 14, tone: c.step === 1 ? "pass" : "base", top: "NIC" + g, fs: 10, sig: key + "nic" + g + (c.step === 1) });
        }
      };
      node("n0", F.n0, "Node 0");
      node("n1", F.n1, "Node 1");
      const nicFront = (n, g) => [F[n][0] + 135 + g * 90, F[n][1] + 140, 28];
      const railIn = (r) => [F.rails[r][0], F.rails[r][1] + 20, 22];
      for (let r = 0; r < 2; r += 1) {
        p.sprite({ key: "rail" + r, kind: "switch", x: F.rails[r][0], y: F.rails[r][1], z: 0, w: 160, d: 40, h: 22, tone: c.step === 1 ? "pass" : "base", state: c.step === 1 || c.step === 2 ? "busy" : "idle", top: "Leaf " + r, fs: 11, sig: "rail" + r + c.step });
        if (c.step === 1 || c.step === 2) {
          for (const n of ["n0", "n1"]) {
            const [x, y] = nicFront(n, r);
            p.wire({ key: "rw" + r + n, path: [[x, y, 28], [x, y + 10, 14], railIn(r)], state: c.step === 2 ? "kv" : "flow", sig: "rw" + c.step });
          }
        }
      }
      const [ax, ay] = F.n0;
      if (c.step === 0) {
        if (c.bind === "good") {
          p.wire({ key: "aff", path: [[ax + 50, ay + 80, 38], [ax + 135, ay + 48, 38], [ax + 135, ay + 120, 28]], state: "flow", width: "wide", sig: "good" });
          p.pill({ key: "o-p", at: [ax + 50, ay + 20, 38], dx: -30, dy: -60, anchor: "end", text: ["--cpu-bind=", "map_ldom:0*4,1*4"], tone: "pass", fs: 12, sig: "bindgood" });
        } else {
          p.wire({ key: "aff", path: [[ax + 310, ay + 80, 38], [ax + 135, ay + 48, 38], [ax + 225, ay + 120, 28]], state: "stop", width: "wide", sig: "bad" });
          p.pill({ key: "o-p", at: [ax + 310, ay + 20, 38], dx: 30, dy: -60, anchor: "start", text: ["rank on CPU1, GPU0", "crosses sockets"], tone: "stop", fs: 12, sig: "bindbad" });
        }
      }
      if (c.step === 1) p.pill({ key: "o-p", at: [F.rails[0][0] + 80, F.rails[0][1], 22], dx: p.narrow ? 0 : 60, dy: p.narrow ? -70 : -170, anchor: "middle", text: ["GPU k → NIC k → leaf k", "one hop for collectives"], tone: "pass", fs: 12, sig: "rails" });
      if (c.step === 2) {
        p.travel({ path: [nicFront("n0", 0), railIn(0), nicFront("n1", 0)], tone: "kv", label: "bw", duration: 1100, keep: false, r: 12 });
        p.pill({ key: "o-p", at: [F.rails[1][0] + 80, F.rails[1][1] + 40, 22], dx: p.narrow ? 0 : -190, dy: p.narrow ? 70 : 70, anchor: "middle", text: [v.test, "busbw vs link speed"], tone: "kv", fs: 12, sig: "test" + c.vendor });
      }
      if (c.step === 3) {
        const tx = p.narrow ? -260 : 40;
        p.rect({ key: "bw-comp", x: tx, y: -190, w: 340, h: 26, tone: "active", text: "backward compute", fs: 12 });
        for (let k = 0; k < 3; k += 1) p.rect({ key: "bw-comm" + k, x: tx + 100 + k * 112, y: -150, w: 104, h: 26, tone: "kv", sig: "bucket" + k });
        p.pill({ key: "o-p", at: [tx + 385, -124], dx: -60, dy: 50, anchor: "end", text: [v.comm + " all-reduce · 3 buckets", "exposed: last bucket only"], tone: "dark", fs: 12, sig: "overlap" + c.vendor });
      }
      if (c.step === 4) {
        p.pill({ key: "o-p", at: [F.n1[0] + 225, F.n1[1] + 48, 38], dx: 40, dy: 120, anchor: "start", text: ["1 slow GPU → all ranks wait", v.health + " · drain node"], tone: "stop", fs: 12, sig: "strag" + c.vendor });
      }
    },
    readouts(c) {
      const v = optVendor[c.vendor];
      return [
        ["Focus", ["CPU / GPU / NIC affinity", "Rail-optimized fabric", "Collective benchmark", "Compute / comm overlap", "Stragglers & checkpoints"][c.step]],
        ["Data path", c.step === 0 ? (c.bind === "bad" ? "CPU1 → socket link → GPU0 → NIC1 (slow)" : "CPU0 → GPU0 → NIC0 (local)") : c.step === 1 ? "GPU k → NIC k → leaf k" : c.step === 2 ? v.comm + " across both nodes" : c.step === 3 ? v.link + " + RDMA, overlapped" : "barrier at every collective", c.step === 0 && c.bind === "bad" ? "stop" : "pass"],
        ["Tool", ["srun --cpu-bind=map_ldom · nvidia-smi topo -m", "fabric topology / Slurm topology plugin", v.test, "DDP buckets / FSDP prefetch", v.health + " · checkpoint timer"][c.step]],
        ["What to look for", ["no cross-socket traffic", "one hop per collective", "busbw close to link speed", "only the last bucket exposed", "all ranks equally fast"][c.step]],
        ["Checkpoint interval", c.step === 4 ? "√(2 × 2 min × 480 min) ≈ 44 min (illustrative)" : "—"],
      ];
    },
    quiz: [
      {
        q: "A two-node all-reduce benchmark shows busbw far below the NIC speed on one node pair only. What is the likely next step?",
        options: ["Suspect that node pair (cabling, NIC settings, health) and test it in isolation.", "Increase the learning rate.", "Disable checkpoints."],
        answer: 0,
        why: "Low busbw on one pair points to a hardware or configuration problem on those nodes, not to the model.",
      },
      {
        q: "Why does bucketed gradient all-reduce speed up training?",
        options: ["It overlaps communication with the rest of the backward pass.", "It removes the need for gradients.", "It compresses weights to FP4."],
        answer: 0,
        why: "Buckets let all-reduce start while backward is still computing earlier layers, hiding most of the traffic.",
      },
    ],
    sources: [SRC.slurmSrun, SRC.slurmTopo, SRC.ncclTests, SRC.rcclTests, SRC.nccl, SRC.rccl, SRC.ddp, SRC.dcgm, SRC.rvs],
  };
})();
