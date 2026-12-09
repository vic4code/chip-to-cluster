/* Lesson 01 · What is inside a computer.
   Opens one machine part by part (CPU with cores and caches, RAM on memory channels, NVMe SSD,
   GPU with its own memory over PCIe, NIC, and the operating system) and follows one chat request
   through it. The Machine switch compares an example laptop with two 8-GPU AI servers.
   Drawings are self-drawn schematics (not to scale). Spec numbers come from the linked vendor
   pages; latencies, meter levels and model sizes are teaching examples and are labelled so. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    dgx: ["NVIDIA · DGX B200 (8 GPUs, 1,440 GB HBM3e, 64 TB/s, 2 Xeon 8570, 2 TB RAM, ConnectX-7, NVMe)", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    dgxGuide: ["NVIDIA · DGX B200 user guide: components (PCIe Gen5 CPUs, 32 DIMMs, NVMe drives, 8 ConnectX-7)", "https://docs.nvidia.com/dgx/dgxb200-user-guide/introduction-to-dgxb200.html"],
    hopper: ["NVIDIA · Hopper architecture in depth (PCIe Gen 5 x16: 64 GB/s in each direction)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    best: ["NVIDIA · CUDA C++ Best Practices Guide (minimize host-device transfers)", "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html"],
    rtx: ["NVIDIA · GeForce RTX 50 Series laptops (RTX 5090 Laptop GPU: 24 GB GDDR7, 896 GB/s)", "https://www.nvidia.com/en-us/geforce/laptops/50-series/"],
    ryzen: ["AMD · Ryzen 9 9955HX3D (16 cores, 128 MB L3, 2 DDR5 channels, PCIe 5.0)", "https://www.amd.com/en/products/processors/laptop/ryzen/9000-series/amd-ryzen-9-9955hx3d.html"],
    mi355x: ["AMD · Instinct MI355X (288 GB HBM3E, 8 TB/s, PCIe 5.0 x16)", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    mi350: ["AMD · Instinct MI350 Series platforms (8 GPUs, 2.3 TB HBM3E, 64 TB/s)", "https://www.amd.com/en/products/accelerators/instinct/mi350.html"],
    epyc: ["AMD · EPYC 9575F (64 cores, 256 MB L3, 12 DDR5 channels, 614 GB/s per socket)", "https://www.amd.com/en/products/processors/server/epyc/9005-series/amd-epyc-9575f.html"],
    pollara: ["AMD · Pensando Pollara 400 AI NIC product brief (400 Gbps, PCIe Gen5 x16)", "https://www.amd.com/content/dam/amd/en/documents/pensando-technical-docs/product-briefs/pollara-product-brief.pdf"],
    rocm: ["AMD · ROCm system requirements (supported Linux distributions)", "https://rocm.docs.amd.com/projects/install-on-linux/en/latest/reference/system-requirements.html"],
    nvme: ["NVM Express · specifications overview (NVMe over PCIe for SSDs)", "https://nvmexpress.org/specifications/"],
    mm: ["Linux kernel · memory management concepts (virtual memory, page cache)", "https://www.kernel.org/doc/html/latest/admin-guide/mm/concepts.html"],
    eevdf: ["Linux kernel · EEVDF scheduler", "https://docs.kernel.org/scheduler/sched-eevdf.html"],
  };

  /* ------------------------------------------------------------------ the three machines */
  const M = {
    laptop: {
      name: "Laptop (example)", short: "Laptop", server: false,
      cpu: "Ryzen 9 9955HX3D", cpuCard: [["CPU", "Ryzen 9 9955HX3D"], ["Cores", "16 (32 threads)"], ["L2 / L3 cache", "16 MB / 128 MB", "kv"], ["Clock", "2.5 → 5.4 GHz"]],
      cores: 16, coresTxt: "CPU · 16 cores",
      ram: "DDR5 · 2 channels", ramPill: ["DDR5-5600 · 2 channels", "up to 96 GB"], ramCapGB: 96,
      gpu: "RTX 5090 Laptop", gpus: 1, gmem: "GDDR7", gmemGB: 24, gbw: 896, gbwTxt: "896 GB/s",
      gpuPill: ["RTX 5090 Laptop GPU", "24 GB GDDR7 · 896 GB/s"],
      ssdPill: ["NVMe SSD on PCIe", "keeps files when off"],
      nic: "Wi-Fi / Ethernet", nicPill: ["Wi-Fi / Ethernet", "the door to the internet"],
      os: "Windows 11 or Ubuntu",
      modelB: 8, modelGB: 16,
    },
    nvidia: {
      name: "NVIDIA DGX B200", short: "DGX B200", server: true,
      cpu: "2 × Xeon Platinum 8570", cpuCard: [["CPUs", "2 × Xeon Platinum 8570"], ["Cores", "2 × 56 = 112", "kv"], ["Clock", "2.1 → 4 GHz"], ["PCIe", "Gen5"]],
      cores: 112, coresTxt: "2 CPUs · 112 cores",
      ram: "2 TB · 32 DIMMs", ramPill: ["2 TB in 32 DIMMs", "upgradable to 4 TB"], ramCapGB: 2000,
      gpu: "B200", gpus: 8, gmem: "HBM3e", gmemGB: 180, gbw: 8000, gbwTxt: "8 TB/s",
      gpuPill: ["8 × B200 GPUs", "180 GB HBM3e · 8 TB/s each"],
      ssdPill: ["8 × 3.84 TB NVMe U.2", "+ 2 × 1.9 TB for the OS"],
      nic: "8 × ConnectX-7", nicPill: ["8 × ConnectX-7", "up to 400 Gb/s each"],
      os: "DGX OS / Ubuntu",
      modelB: 70, modelGB: 140,
    },
    amd: {
      name: "AMD MI355X platform", short: "MI355X", server: true,
      cpu: "EPYC 9575F (example host)", cpuCard: [["Host CPU (example)", "EPYC 9575F"], ["Cores", "64 (128 threads)", "kv"], ["L3 cache", "256 MB"], ["PCIe lanes", "PCIe 5.0 × 128"]],
      cores: 64, coresTxt: "CPU · 64 cores",
      ram: "DDR5 · 12 channels", ramPill: ["DDR5-6400 · 12 channels", "614 GB/s per socket"], ramCapGB: null,
      gpu: "MI355X", gpus: 8, gmem: "HBM3E", gmemGB: 288, gbw: 8000, gbwTxt: "8 TB/s",
      gpuPill: ["8 × MI355X GPUs", "288 GB HBM3E · 8 TB/s each"],
      ssdPill: ["NVMe drives", "picked by the server maker"],
      nic: "400 Gbps AI NIC", nicPill: ["AI NIC, e.g. Pollara 400", "400 Gbps on PCIe 5.0 x16"],
      os: "Linux + ROCm",
      modelB: 70, modelGB: 140,
    },
  };
  const mOf = (c) => M[c.machine] ?? M.laptop;
  const fmt = (n) => n.toLocaleString("en-US");
  // Bottleneck arithmetic (sourced bandwidths, example model sizes).
  const pcieGBs = 64;
  const ratio = (m) => Math.round(m.gbw / pcieGBs);
  const copyS = (m) => (m.modelGB / pcieGBs).toFixed(m.modelGB < 64 ? 2 : 1);
  const readMs = (m) => Math.round(m.modelGB / m.gbw * 1000);

  /* ------------------------------------------------------------------ geometry */
  const Z = 12; // top of the mainboard
  const CPU_H = 20;
  const CPUS = {
    laptop: [{ x: 220, y: 160, w: 120, d: 100 }],
    nvidia: [{ x: 190, y: 160, w: 80, d: 100 }, { x: 290, y: 160, w: 80, d: 100 }],
    amd: [{ x: 210, y: 150, w: 140, d: 120 }],
  };
  const cpuBox = (c) => {
    const list = CPUS[c.machine] ?? CPUS.laptop;
    const x0 = Math.min(...list.map((b) => b.x)), x1 = Math.max(...list.map((b) => b.x + b.w));
    const y0 = Math.min(...list.map((b) => b.y)), y1 = Math.max(...list.map((b) => b.y + b.d));
    return { list, x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, top: Z + CPU_H + 12 };
  };
  const NIC = { x: 20, y: 200, w: 110, d: 60 };
  const NIC_MID = NIC.y + NIC.d / 2, NIC_FRONT = NIC.y + NIC.d;
  const OS = { x: 20, y: 30, w: 120, d: 90 };
  const CLOUD = { x: 40, y: 480, w: 120, d: 80 };
  const YOU = [200, 640];
  const ramFront = (c) => (mOf(c).server ? 112 : 134);
  const gpuHot = (c) => (mOf(c).server ? [438, 186] : [500, 140]); // the GPU the weights go to
  const hbmOf = (c) => (mOf(c).server ? [[477, 173], [477, 199]] : [[420, 108], [420, 148]]);

  /* ------------------------------------------------------------------ step 1 · you and the laptop */
  // Step 1 floor plan. Wide: you, the laptop, the internet and the server in a row. Portrait
  // phones: the same chain runs top to bottom so the objects stay large.
  const START = {
    wide: { you: [40, 320], lap: [0, 120], cloud: [240, 120], srv: [440, 40] },
    tall: { you: [-80, 200], lap: [0, 120], cloud: [280, 200], srv: [400, 440] },
  };
  function drawStart(p, c) {
    const m = mOf(c);
    const L = START[p.narrow && m.server ? "tall" : "wide"];
    const [lx, ly] = L.lap, [ux, uy] = L.you;
    p.sprite({ key: "lap-base", kind: "laptop", x: lx, y: ly, z: 0, w: 160, d: 80, h: 56, tone: "kv", state: "busy", label: m.server ? "chat app" : "local model", fs: 13, link: 2, sig: "lap" + m.server });
    p.sprite({ key: "you", kind: "person", x: ux, y: uy, tone: "work", label: "you", fs: 13, sig: "you" });
    const screen = [lx + 80, ly + 40, 56];
    p.flow({ path: [[ux + 20, uy, 40], [lx + 80, ly + 80, 20]], tone: "active", count: 2, period: 1400 });
    if (!m.server) {
      p.pill({ key: "start-p", at: [lx + 160, ly, 56], dx: 60, dy: -40, anchor: "start", text: ["You press Enter:", "the model runs right here"], tone: "active", fs: 13, sig: "sp-lap" });
      p.flow({ path: [screen, [lx + 80, ly + 80, 20], [ux + 20, uy, 40]], tone: "pass", count: 2, period: 2200 });
      return;
    }
    const [cx, cy] = L.cloud, [sx, sy] = L.srv;
    p.sprite({ key: "cloud", kind: "cloud", x: cx, y: cy, z: 0, w: 120, d: 80, h: 40, tone: "ghost", label: "internet", fs: 13, sig: "cloud1" });
    p.sprite({ key: "server", kind: "server", x: sx, y: sy, z: 0, w: 120, d: 120, h: 88, tone: "ink", state: "busy", label: m.short, fs: 13, link: 2, sig: "srv" + c.machine });
    const req = [screen, [cx + 60, cy + 40, 46], [sx + 60, sy + 60, 96]];
    p.wire({ key: "net1", path: req, state: "flow", sig: "net1" });
    p.flow({ path: req, tone: "active", count: 3, period: 2200 });
    p.flow({ path: [...req].reverse(), tone: "pass", count: 3, period: 2200 });
    p.pill({ key: "start-p", at: [sx + 60, sy + 60, 96], dx: 40, dy: -70, anchor: "start", text: ["Your request flies", "to an AI server"], tone: "active", fs: 13, sig: "sp-" + c.machine });
  }

  /* ------------------------------------------------------------------ the open machine (steps 2-9) */
  // show: which parts exist yet. focus: the part this step is about.
  function drawMachine(p, c, show, focus) {
    const m = mOf(c), cb = cpuBox(c), all = focus === "all";
    const linkTo = (n) => (all || focus === "bottle" ? n : undefined);
    // The board grows with the parts: a full board under a close-up camera would run off the
    // canvas and under the legend and cards.
    const bd = NARROW_BOARD[c.step]; // the board grows with the parts at every width
    p.sprite({ key: "board", kind: "mainboard", x: bd[0], y: bd[1], z: 0, w: bd[2], d: bd[3], h: Z, sig: "board" + c.machine + bd.join(",") });

    // CPU: one chip per socket. Its own step opens the lid: four cores (schematic) and a cache strip.
    const open = focus === "cpu";
    cb.list.forEach((b, i) => {
      p.sprite({ key: "sock" + i, kind: "socket", x: b.x - 8, y: b.y - 8, z: Z, w: b.w + 16, d: b.d + 16, h: 4, sig: "sock" + c.machine });
      p.sprite({ key: "cpu" + i, kind: "chip", x: b.x, y: b.y, z: Z, w: b.w, d: b.d, h: CPU_H, tone: "ink", state: open || focus === "os" || all ? "busy" : "idle", top: open ? undefined : "CPU", fs: 13, link: open ? undefined : 2, sig: "cpu" + c.machine + i + open });
      if (!open) return;
      const cw = (b.w - 24) / 2, cd = (b.d - 44) / 2;
      for (let k = 0; k < 4; k += 1) {
        p.block({ key: `core${i}-${k}`, x: b.x + 8 + (k % 2) * (cw + 8), y: b.y + 8 + Math.floor(k / 2) * (cd + 6), z: Z + CPU_H, w: cw, d: cd, h: 12, tone: k === 0 ? "active" : "work", sig: "core" + focus });
      }
      p.block({ key: "cache" + i, x: b.x + 8, y: b.y + b.d - 28, z: Z + CPU_H, w: b.w - 16, d: 20, h: 6, tone: "kv", sig: "cache" + c.machine });
    });

    // RAM: flat SO-DIMMs on a laptop, upright DIMMs on a server, wired to the CPU by memory channels.
    if (show.ram) {
      const hot = focus === "ram" || focus === "ssd";
      if (m.server) {
        for (let i = 0; i < 6; i += 1) p.sprite({ key: "dimm" + i, kind: "dimm", x: 180, y: 24 + i * 16, z: Z, w: 200, d: 8, h: 40, tone: "kv", state: hot ? "busy" : "idle", sig: "dimm" + c.machine + hot });
      } else {
        p.sprite({ key: "dimm0", kind: "dimm", x: 200, y: 30, z: Z, w: 160, d: 44, h: 8, tone: "kv", state: hot ? "busy" : "idle", top: p.compact ? undefined : "DDR5", fs: 12, sig: "sodimm0" + hot });
        p.sprite({ key: "dimm1", kind: "dimm", x: 200, y: 90, z: Z, w: 160, d: 44, h: 8, tone: "kv", state: hot ? "busy" : "idle", sig: "sodimm1" + hot });
      }
      const xs = m.server ? [220, 260, 300, 340] : [250, 310];
      xs.forEach((x, i) => p.wire({ key: "ch" + i, path: [[x, cb.y0, Z + 2], [x, ramFront(c), Z + 2]], state: hot ? "kv" : "idle", sig: "ch" + hot + c.machine }));
    }

    // SSD: one M.2 stick on a laptop, a row of U.2 drives on a server.
    if (show.ssd) {
      const hot = focus === "ssd";
      if (m.server) {
        for (let i = 0; i < 4; i += 1) p.sprite({ key: "ssd" + i, kind: "u2", x: 196 + i * 44, y: 320, z: Z, w: 36, d: 90, h: 12, tone: "work", state: hot ? "busy" : "idle", link: linkTo(4), sig: "ssd" + c.machine + hot });
      } else {
        p.sprite({ key: "ssd0", kind: "nvme", x: 210, y: 340, z: Z, w: 140, d: 36, h: 8, tone: "work", state: hot ? "busy" : "idle", top: p.compact ? undefined : "NVMe SSD", fs: 12, link: linkTo(4), sig: "m2" + hot });
      }
      p.wire({ key: "pcie-ssd", path: [[280, cb.y1, Z + 2], [280, m.server ? 320 : 340, Z + 2]], state: hot ? "flow" : "idle", sig: "pssd" + hot + c.machine });
    }

    // GPU: a laptop GPU chip with GDDR chips around it; on a server, a baseboard with 8 GPU
    // packages, each a GPU chip with two HBM stacks beside it.
    if (show.gpu) {
      const hot = focus === "gpu" || focus === "bottle" || all;
      if (m.server) {
        p.sprite({ key: "gpus", kind: "mainboard", x: 404, y: 8, z: Z, w: 192, d: 288, h: 6, sig: "gpus" + c.machine });
        for (let r = 0; r < 4; r += 1) for (let k = 0; k < 2; k += 1) {
          const x = 412 + k * 94, y = 16 + r * 70, n = r * 2 + k;
          const lit = hot && (focus !== "gpu" || n === 4);
          p.block({ key: "pkg" + n, x, y, z: Z + 6, w: 84, d: 60, h: 4, tone: "base", sig: "pkg" + c.machine });
          p.sprite({ key: "die" + n, kind: "chip", x: x + 4, y: y + 8, z: Z + 10, w: 44, d: 44, h: 14, tone: lit || focus === "gpu" ? "active" : "weights", state: lit ? "busy" : "idle", link: focus === "gpu" ? undefined : 5, sig: "die" + c.machine + lit });
          p.sprite({ key: "hbm" + n + "a", kind: "hbm", x: x + 52, y: y + 6, z: Z + 10, w: 26, d: 22, h: 20, tone: "kv", state: lit ? "busy" : undefined, sig: "hbm" + c.machine + lit });
          p.sprite({ key: "hbm" + n + "b", kind: "hbm", x: x + 52, y: y + 32, z: Z + 10, w: 26, d: 22, h: 20, tone: "kv", state: lit ? "busy" : undefined, sig: "hbm" + c.machine + lit });
        }
      } else {
        p.sprite({ key: "die0", kind: "chip", x: 440, y: 80, z: Z, w: 120, d: 120, h: 18, tone: "active", state: hot ? "busy" : "idle", top: "GPU", fs: 13, link: focus === "gpu" ? undefined : 5, sig: "die-lap" + hot });
        [[408, 96], [408, 136], [408, 176], [452, 208], [492, 208], [532, 208]].forEach(([x, y], i) => p.block({ key: "gddr" + i, x, y, z: Z, w: 24, d: 24, h: 6, tone: "kv", sig: "gddr" }));
      }
      const pcie = m.server ? [[cb.x1, 200, Z + 2], [404, 200, Z + 2]] : [[cb.x1, 190, Z + 2], [440, 190, Z + 2]];
      p.wire({ key: "pcie-gpu", path: pcie, state: focus === "bottle" ? "stop" : hot || focus === "nic" || focus === "os" ? "flow" : "idle", width: focus === "bottle" ? "wide" : undefined, sig: "pgpu" + focus + c.machine });
    }

    // NIC and the network outside the box.
    if (show.nic) {
      p.sprite({ key: "nic", kind: "nic", labelAt: "face", x: NIC.x, y: NIC.y, z: Z, w: NIC.w, d: NIC.d, h: 18, label: "NIC", fs: 12, link: linkTo(6), sig: "nic" + c.machine + (focus === "nic") });
      p.wire({ key: "pcie-nic", path: [[NIC.x + NIC.w, NIC_MID, Z + 2], [cb.x0, NIC_MID, Z + 2]], state: focus === "nic" || focus === "os" || all ? "flow" : "idle", sig: "pnic" + focus });
    }
    if (show.cloud) {
      p.sprite({ key: "cloud", kind: "cloud", x: CLOUD.x, y: CLOUD.y, z: 0, w: CLOUD.w, d: CLOUD.d, h: 40, tone: "ghost", sig: "cloud" + c.machine });
      p.wire({ key: "cable", path: [[60, NIC_FRONT, Z + 4], [60, 440, Z + 4], [70, 480, 18]], state: show.nic ? "flow" : "idle", sig: "cable" + Boolean(show.nic) + c.machine });
      p.sprite({ key: "you", kind: "person", x: YOU[0], y: YOU[1], tone: "work", label: "you", fs: 13, sig: "you" });
    }

    // The operating system: software in RAM, running on the cores, talking to every device.
    if (show.os) {
      const hot = focus === "os";
      p.block({ key: "os", x: OS.x, y: OS.y, z: Z, w: OS.w, d: OS.d, h: 34, tone: "glass", icon: "gear", label: p.compact ? "OS" : ["OS", "kernel"], fs: 12, link: linkTo(7), sig: "os" + c.machine + hot });
      if (hot) {
        const from = [OS.x + 60, OS.y + 40, Z + 40];
        const targets = [[cb.cx, cb.cy, cb.top], [...gpuHot(c), Z + 30], [280, 365, Z + 30], [NIC.x + 55, NIC.y + 30, Z + 20]];
        targets.forEach((t, i) => p.wire({ key: "osw" + i, path: [from, [from[0], from[1], 110], [t[0], t[1], 110], t], state: "soft", sig: "osw" + i + c.machine }));
      }
    }
  }

  // Data paths (3D points) shared by the flows of several steps.
  const PATH = {
    keys: (c) => [[YOU[0], YOU[1], 34], [160, 300, 60], [cpuBox(c).x0, 230, Z + CPU_H]],
    reqIn: (c) => [[YOU[0], YOU[1], 34], [80, 520, 50], [60, 440, Z + 6], [60, NIC_FRONT, Z + 6], [NIC.x + NIC.w, NIC_MID, Z + 6], [cpuBox(c).x0, NIC_MID, Z + 6], [cpuBox(c).cx, cpuBox(c).cy, cpuBox(c).top]],
    reqNoNic: (c) => [[-40, 300, Z + 6], [cpuBox(c).x0, 230, Z + CPU_H]],
    ramCpu: (c) => [[280, 60, Z + 44], [280, cpuBox(c).y0, Z + 20], [cpuBox(c).cx, cpuBox(c).cy, cpuBox(c).top]],
    cpuRam: (c) => [[cpuBox(c).cx - 30, cpuBox(c).cy, cpuBox(c).top], [250, cpuBox(c).y0, Z + 20], [250, 60, Z + 44]],
    file: (c) => [[280, 365, Z + 30], [280, cpuBox(c).y1, Z + 8], [cpuBox(c).cx, cpuBox(c).cy, cpuBox(c).top + 8], [280, 60, Z + 44]],
    weights: (c) => {
      const cb = cpuBox(c), [gx, gy] = gpuHot(c), srv = mOf(c).server;
      return [[280, 60, Z + 44], [cb.cx, cb.cy, cb.top + 8], [cb.x1, srv ? 200 : 190, Z + 6], [srv ? 404 : 440, srv ? 200 : 190, Z + 6], [gx, gy, Z + 34]];
    },
    tokensOut: (c) => {
      const cb = cpuBox(c), [gx, gy] = gpuHot(c), srv = mOf(c).server;
      return [[gx, gy, Z + 34], [srv ? 404 : 440, srv ? 200 : 190, Z + 6], [cb.x1, srv ? 200 : 190, Z + 6], [cb.cx, cb.cy, cb.top], [cb.x0, NIC_MID, Z + 6], [NIC.x + NIC.w, NIC_MID, Z + 6], [60, NIC_FRONT, Z + 6], [60, 440, Z + 6], [80, 520, 50], [YOU[0], YOU[1], 34]];
    },
    tokensLocal: (c) => {
      const cb = cpuBox(c), [gx, gy] = gpuHot(c);
      return [[gx, gy, Z + 34], [440, 190, Z + 6], [cb.x1, 190, Z + 6], [cb.cx, cb.cy, cb.top], [160, 300, 60], [YOU[0], YOU[1], 34]];
    },
    hbm: (c, i) => {
      const [gx, gy] = gpuHot(c), h = hbmOf(c)[i];
      return [[gx, gy, Z + 30], [h[0], h[1], Z + 32]];
    },
  };
  const request = (p, c, nic) => {
    const m = mOf(c);
    if (!nic) {
      const path = p.narrow ? [[150, 300, Z + 6], ...PATH.reqNoNic(c).slice(1)] : PATH.reqNoNic(c);
      p.wire({ key: "req-w", path, state: "flow", sig: "reqw" + c.machine + p.narrow });
      p.flow({ path, tone: "active", count: 2, period: 1600 });
      return;
    }
    if (!m.server) p.flow({ path: PATH.keys(c), tone: "active", count: 2, period: 1600 });
    else p.flow({ path: PATH.reqIn(c), tone: "active", count: 3, period: 3000 });
  };

  /* ------------------------------------------------------------------ per-step drawing */
  const SHOW = [
    null,
    { cpu: true },
    { cpu: true, ram: true },
    { cpu: true, ram: true, ssd: true },
    { cpu: true, ram: true, ssd: true, gpu: true },
    { cpu: true, ram: true, ssd: true, gpu: true, nic: true, cloud: true },
    { cpu: true, ram: true, ssd: true, gpu: true, nic: true, cloud: true, os: true },
    { cpu: true, ram: true, ssd: true, gpu: true, nic: true, cloud: true, os: true },
    { cpu: true, ram: true, ssd: true, gpu: true, nic: true, cloud: true, os: true },
  ];
  // The camera starts close on the CPU and pulls back as parts are added.
  const FULL = "-500 -90 1080 650";
  const VB = [null, "-300 30 680 400", "-330 -30 760 450", "-400 -50 860 500", "-380 -70 960 560", FULL, FULL, FULL, FULL];
  const VBC = [null, "-170 40 440 360", "-160 10 530 370", "-260 10 620 430", "-260 10 800 530", "-480 -60 1040 620", "-480 -60 1040 620", "-480 -60 1040 620", "-480 -60 1040 620"];
  const NARROW_BOARD = [null, [160, 120, 240, 200], [160, 0, 240, 320], [160, 0, 240, 440], [160, 0, 440, 440], [0, 0, 600, 440], [0, 0, 600, 440], [0, 0, 600, 440], [0, 0, 600, 440]];
  const FOCUS = [null, "cpu", "ram", "ssd", "gpu", "nic", "os", "bottle", "all"];

  function draw(p, c) {
    if (c.step === 0) return drawStart(p, c);
    const m = mOf(c), cb = cpuBox(c);
    const show = SHOW[c.step];
    drawMachine(p, c, show, FOCUS[c.step]);
    const cpuTop = [cb.x0, cb.y1, Z + CPU_H];
    const gpuAt = m.server ? [596, 296, Z + 6] : [560, 200, Z + 8];
    const [gx, gy] = gpuHot(c);
    // Phones list the worksheet under the drawing; its number sits past the board's front corner,
    // clear of the Replay and Pause buttons at the top of the canvas.
    const bd = NARROW_BOARD[c.step]; // the board grows with the parts at every width
    const card = (o) => p.card({ ...o, at: p.compact ? [bd[0] + bd[2] + 20, bd[1] + bd[3] + 20, 0] : undefined });

    if (c.step === 1) {
      request(p, c, false);
      p.wire({ key: "core-feed", path: [[cb.x0 + 20, cb.y1 - 18, Z + CPU_H + 6], [cb.x0 + 20, cb.y0 + 20, Z + CPU_H + 14]], state: "kv", sig: "cf" + c.machine });
      p.flow({ path: [[cb.x0 + 20, cb.y1 - 18, Z + CPU_H + 8], [cb.x0 + 20, cb.y0 + 20, Z + CPU_H + 16]], tone: "kv", count: 3, period: 900 });
      p.pill({ key: "cpu-p", at: [cb.x0, cb.y0, Z + CPU_H + 12], dx: -40, dy: -80, anchor: "end", text: ["cores run the program", "caches sit right next to them"], tone: "dark", fs: 13, sig: "cpup" + c.machine });
      const busy = m.server ? 2 : 1;
      p.gauge({ key: "cpu-g", at: cpuTop, dx: -40, dy: 90, anchor: "end", value: busy, max: m.cores, text: busy + "/" + m.cores, label: "cores busy", sig: "cg1" + c.machine });
      card({ key: "card", corner: "tr", title: m.short + " · CPU", rows: m.cpuCard, sig: "card1" + c.machine });
    }
    if (c.step === 2) {
      request(p, c, false);
      p.flow({ path: PATH.ramCpu(c), tone: "kv", count: 4, period: 1500 });
      p.flow({ path: PATH.cpuRam(c), tone: "kv", count: 2, period: 1500 });
      p.pill({ key: "ram-p", at: [180, 40, Z + (m.server ? 40 : 8)], dx: -60, dy: -60, anchor: "end", text: m.ramPill, tone: "kv", fs: 13, sig: "ramp" + c.machine });
      p.gauge({ key: "cpu-g", at: cpuTop, dx: -40, dy: 90, anchor: "end", value: 95, text: "95%", label: "cache hits", tone: "pass", sig: "cg2" });
      card({ key: "card", corner: "br", title: "If 1 ns were 1 second", rows: [["Cache · ~1 ns", "1 s", "kv"], ["RAM · ~100 ns", "≈ 2 min", true], ["SSD · ~100 µs", "≈ 1 day", "work"], ["Internet · ~10 ms", "≈ 4 months", "stop"]], sig: "card2" });
    }
    if (c.step === 3) {
      request(p, c, false);
      p.wire({ key: "file-w", path: PATH.file(c).slice(0, 2), state: "flow", sig: "filew" });
      p.flow({ path: PATH.file(c), tone: "kv", count: 4, period: 2200 });
      p.pill({ key: "ssd-p", at: [196, m.server ? 410 : 376, Z + (m.server ? 12 : 8)], dx: -60, dy: 70, anchor: "end", text: m.ssdPill, tone: "work", fs: 13, sig: "ssdp" + c.machine });
      const ramText = { laptop: "16 GB of 96 GB max", nvidia: "140 GB of 2 TB", amd: "140 GB loaded" }[c.machine];
      p.gauge({ key: "ram-g", at: [m.server ? 380 : 360, m.server ? 112 : 134, Z + (m.server ? 40 : 8)], dx: 30, dy: 60, anchor: "start", value: m.modelGB, max: m.ramCapGB ?? 1000, text: ramText, label: "RAM", tone: m.ramCapGB ? "auto" : "pass", sig: "rg" + c.machine });
      card({ key: "card", corner: "tl", title: "Open the model file", rows: [["Model (example)", m.modelB + "B parameters"], ["Bytes per weight (BF16)", "2"], ["File size", m.modelB + "B × 2 B = " + m.modelGB + " GB", true], [c.machine === "nvidia" ? "Data drives" : "Path", c.machine === "nvidia" ? "8 × 3.84 TB NVMe" : "SSD → PCIe → RAM", "work"]], sig: "card3" + c.machine });
    }
    if (c.step === 4) {
      p.wire({ key: "w-path", path: PATH.weights(c).slice(0, 2), state: "kv", sig: "wpath" + c.machine });
      p.flow({ path: PATH.weights(c), tone: "kv", count: 4, period: 2600 });
      p.pill({ key: "gpu-p", at: gpuAt, dx: 30, dy: 70, anchor: "start", text: m.gpuPill, tone: "active", fs: 13, sig: "gpup" + c.machine });
      p.pill({ key: "pcie-p", at: [(cb.x1 + (m.server ? 404 : 440)) / 2, m.server ? 200 : 190, Z + 2], dx: -120, dy: 120, text: [m.server ? "PCIe 5.0 x16 per GPU" : "PCIe 5.0 (x16 assumed)", "64 GB/s each way"], tone: "dark", fs: 13, sig: "pciep" + c.machine });
      p.gauge({ key: "gmem-g", at: [...hbmOf(c)[m.server ? 1 : 0], Z + 30], dx: m.server ? -10 : 140, dy: m.server ? 185 : -170, anchor: m.server ? "end" : "start", value: m.modelGB, max: m.gmemGB, text: m.modelGB + " of " + m.gmemGB + " GB", label: m.gmem, sig: "gg" + c.machine });
      card({ key: "card", corner: "tl", title: "Copy weights to the GPU", rows: [["Weights", m.modelGB + " GB"], ["PCIe 5.0 x16, one way", "64 GB/s"], ["Copy time", m.modelGB + " ÷ 64 ≈ " + copyS(m) + " s", true], ["GPU memory", m.server ? m.gmemGB + " GB per GPU" : "24 GB GDDR7", "kv"]], sig: "card4" + c.machine });
    }
    if (c.step === 5) {
      request(p, c, true);
      if (m.server) p.flow({ path: PATH.tokensOut(c), tone: "pass", count: 4, period: 3400 });
      else {
        p.flow({ path: [[80, 520, 50], [60, 440, Z + 6], [60, NIC_FRONT, Z + 6], [NIC.x + NIC.w, NIC_MID, Z + 6], [cb.x0, NIC_MID, Z + 6], [cb.cx, cb.cy, cb.top], [280, 60, Z + 44]], tone: "kv", count: 3, period: 3000 });
        p.flow({ path: PATH.tokensLocal(c), tone: "pass", count: 3, period: 2600 });
      }
      p.pill({ key: "nic-p", at: [NIC.x, NIC.y, Z + 18], dx: -40, dy: -70, anchor: "end", text: m.nicPill, tone: "pass", fs: 13, sig: "nicp" + c.machine });
      p.gauge({ key: "nic-g", at: [NIC.x, NIC.y + NIC.d, Z + 18], dx: -60, dy: 50, anchor: "end", value: 1, max: 100, text: "< 1%", label: "NIC busy", tone: "pass", sig: "ng" + c.machine });
      card({ key: "card", corner: "tr", title: m.server ? "Request in, tokens out" : "What crosses the NIC", rows: m.server
        ? [["NIC speed", c.machine === "nvidia" ? "400 Gb/s" : "400 Gbps"], ["In bytes", "400 ÷ 8 = 50 GB/s"], ["Prompt (illustrative)", "4 KB"], ["Wire time", "4 KB ÷ 50 GB/s < 1 µs", true]]
        : [["Model download (once)", "16 GB", "kv"], ["Prompt to a cloud app", "a few KB"], ["Keystrokes", "keyboard, not NIC"]], sig: "card5" + c.machine });
    }
    if (c.step === 6) {
      request(p, c, true);
      p.flow({ path: m.server ? PATH.tokensOut(c) : PATH.tokensLocal(c), tone: "pass", count: 3, period: 3400 });
      p.pill({ key: "os-p", at: [OS.x, OS.y, Z + 34], dx: -40, dy: -30, anchor: "end", text: ["kernel: software in RAM,", "running on the cores"], tone: "dark", fs: 13, sig: "osp" });
      const busy = m.server ? 9 : 3;
      p.gauge({ key: "cpu-g", at: [cb.x1, cb.y1, Z + CPU_H], dx: 120, dy: 110, anchor: "start", value: busy, max: m.cores, text: busy + "/" + m.cores, label: "cores busy", sig: "cg6" + c.machine });
      card({ key: "card", corner: "tr", title: "The kernel's four jobs", rows: [["Scheduler", "which thread, which core"], ["Virtual memory", "who owns which RAM", "kv"], ["Drivers", "talk to GPU, SSD, NIC"], ["Page cache", "file data kept in RAM"]], sig: "card6" });
    }
    if (c.step === 7) {
      p.flow({ path: [[cb.x1, m.server ? 200 : 190, Z + 6], [m.server ? 404 : 440, m.server ? 200 : 190, Z + 6]], tone: "stop", count: 1, period: 3200 });
      p.flow({ path: PATH.hbm(c, 0), tone: "kv", count: 3, period: 420 });
      p.flow({ path: PATH.hbm(c, 1), tone: "kv", count: 3, period: 460 });
      p.gauge({ key: "pcie-g", at: [(cb.x1 + (m.server ? 404 : 440)) / 2, m.server ? 200 : 190, Z + 2], dx: 20, dy: 170, anchor: "start", value: pcieGBs, max: m.gbw, text: "64 GB/s", label: "PCIe", tone: "stop", sig: "pg" + c.machine });
      p.gauge({ key: "hbm-g", at: [...hbmOf(c)[1], Z + 30], dx: 160, dy: 90, anchor: "start", value: m.gbw, max: m.gbw, text: m.gbwTxt, label: m.gmem, tone: "pass", sig: "hg" + c.machine });
      card({ key: "card", corner: "tr", title: "Where is the bottleneck?", rows: [[m.gmem + " per GPU", fmt(m.gbw) + " GB/s", "kv"], ["PCIe 5.0 x16", "64 GB/s"], ["Ratio", fmt(m.gbw) + " ÷ 64 ≈ " + ratio(m) + "×", "stop"], ["Per token from " + m.gmem, "≈ " + readMs(m) + " ms", true], ["Per token over PCIe", "≈ " + copyS(m) + " s", "stop"]], sig: "card7" + c.machine });
    }
    if (c.step === 8) {
      request(p, c, true);
      p.flow({ path: PATH.hbm(c, 0), tone: "kv", count: 2, period: 600 });
      p.flow({ path: m.server ? PATH.tokensOut(c) : PATH.tokensLocal(c), tone: "pass", count: 3, period: 3400 });
      card({ key: "card", corner: m.server ? "tr" : "br", title: m.short + " · one line per part", rows: [["CPU", "runs the program"], ["RAM", "holds what is in use", "kv"], ["SSD", "keeps files when off"], ["GPU + " + m.gmem, "does the heavy math", true], ["NIC", "door to the network"], ["OS", "shares it all"]], sig: "card8" + c.machine });
      p.pill({ key: "rc-p", at: [gx, gy, Z + 30], dx: m.server ? 90 : 60, dy: m.server ? 110 : -150, anchor: "start", text: ["cross PCIe once,", "keep weights here"], tone: "active", fs: 13, sig: "rcp" + c.machine });
    }
  }

  /* ------------------------------------------------------------------ text */
  const steps = [
    {
      name: "Press Enter",
      tag: "Problem",
      title: (c) => (mOf(c).server ? "You press Enter, and a server far away starts to answer" : "You press Enter, and a moment later the answer starts to appear"),
      copy: (c) => "You type a question into a chat app and press Enter; a moment later words start to appear. In that moment a computer read your text, loaded a model, did billions of multiply-adds and sent the words back, and every part of the machine took a share of the time. Think of a restaurant kitchen: an order comes in, cooks work, ingredients come from the counter, the fridge and the warehouse, and a manager keeps it all running. "
        + (mOf(c).server ? "Here the app sends your text over the internet to an 8-GPU AI server; click the server to open it." : "Here the model runs on your own laptop; click the laptop to open it."),
      note: ["How to read this", "Use the Machine switch to compare a laptop with two 8-GPU AI servers. Moving dots are data: red is your request, blue is files and weights, green is words coming back. Drawings are schematic."],
    },
    {
      name: "CPU",
      tag: "Compute",
      title: "The CPU runs the program: a few fast cores, with caches right beside them",
      copy: (c) => "The CPU (central processing unit) is the head chef: it runs the chat app and the operating system, reads your keystrokes, turns the text into tokens and decides what happens next. Each core is one chef following one list of instructions very fast, and the caches are the counter beside the chef: small, but anything on it is at hand almost at once. "
        + ({ laptop: "This laptop's Ryzen 9 9955HX3D has 16 cores (32 threads), 16 MB of L2 and 128 MB of L3 cache.", nvidia: "The DGX B200 has two Intel Xeon Platinum 8570 CPUs with 56 cores each, 112 in total.", amd: "AMD sells the 8-GPU board; the server maker picks the host CPU, for example an EPYC 9575F with 64 cores and 256 MB of L3 cache." })[c.machine],
      note: ["Schematic", "Four cubes stand for all the cores; the blue strip is the cache. The “cores busy” meter is illustrative. In later steps, click the CPU to come back here."],
    },
    {
      name: "Memory",
      tag: "Memory",
      title: "RAM holds everything in use: far bigger than cache, but much slower",
      copy: (c) => "Caches hold only megabytes, so the program, its data and the model live in RAM (DRAM): the fridge, much bigger but a walk away. RAM sticks connect to the CPU through memory channels, and more channels move more bytes at once. A trip to RAM takes on the order of 100 times longer than a cache hit, which is why the CPU keeps recently used data in its caches. "
        + ({ laptop: "This laptop CPU has 2 DDR5 channels for SO-DIMMs (DDR5-5600, up to 96 GB).", nvidia: "The DGX B200 has 2 TB of system memory in 32 DIMMs, upgradable to 4 TB.", amd: "An EPYC 9575F has 12 DDR5 channels per socket, up to DDR5-6400, for 614 GB/s per socket." })[c.machine],
      note: ["Illustrative numbers", "The latencies in the card are rough orders of magnitude for teaching, not measurements of these machines. The 95% cache-hit meter is also an example."],
    },
    {
      name: "Storage",
      tag: "Storage",
      title: (c) => `The ${mOf(c).modelGB} GB model file comes from the SSD into RAM`,
      copy: (c) => {
        const m = mOf(c);
        return "RAM forgets everything when the power goes off, so files live on the SSD: the warehouse, huge and permanent but slow to fetch from (about a thousand times slower than RAM in the worksheet's terms). The SSD speaks NVMe over PCIe; when the app opens the model file, the bytes flow from the SSD through the CPU into RAM, and the operating system keeps a copy in its page cache so the next read can skip the disk. "
          + `An example ${m.modelB}-billion-parameter model stored in 16-bit numbers is ${m.modelB} × 2 = ${m.modelGB} GB. `
          + ({ laptop: "It fits easily in a laptop that has 32 GB or more of RAM.", nvidia: "The DGX B200 keeps such files on 8 × 3.84 TB NVMe drives and has 2 TB of RAM to hold them.", amd: "How many NVMe drives the server has is the server maker's choice." })[c.machine];
      },
      note: ["Formula", "Model size ≈ parameters × bytes per parameter (BF16 = 2 bytes). The model sizes are examples, not tied to a product."],
    },
    {
      name: "GPU",
      tag: "Accelerator",
      title: "Weights cross PCIe into the GPU's own memory, where thousands of lanes do the math",
      copy: (c) => "The GPU is a specialised team of many line cooks: each does simple steps, but thousands work at once, which is exactly what the multiply-adds of a neural network need. It has its own memory right beside it (HBM stacked on a server GPU's package, GDDR chips around a laptop GPU), because it reads the whole model for every token. Before it can start, the weights are copied from RAM across PCIe, the expansion link between the CPU and its devices. "
        + ({ laptop: "The RTX 5090 Laptop GPU has 24 GB of GDDR7 at 896 GB/s, so the 16 GB model fits.", nvidia: "Each of the 8 B200 GPUs has 180 GB of HBM3e (1,440 GB ÷ 8) at 8 TB/s (64 TB/s ÷ 8), so the 140 GB model fits on one GPU.", amd: "Each of the 8 MI355X GPUs has 288 GB of HBM3E at 8 TB/s and a PCIe 5.0 x16 link to the host, so the 140 GB model fits on one GPU." })[c.machine],
      note: (c) => (c.machine === "laptop"
        ? ["Assumption", "NVIDIA's laptop page does not list the GPU's PCIe lane count, so the copy time assumes a full PCIe 5.0 x16 link (64 GB/s each way): a best case."]
        : ["Source", "PCIe Gen 5 x16 carries 64 GB/s in each direction (NVIDIA). GPUs also talk to each other directly over NVLink or Infinity Fabric, covered in a later lesson."]),
    },
    {
      name: "Network",
      tag: "Network",
      title: (c) => (mOf(c).server ? "Your request arrives through the network card, and the words leave the same way" : "The network card is the laptop's door to the internet"),
      copy: (c) => "The NIC (network interface card) is the delivery door: everything that comes from or goes to another machine passes through it. "
        + (mOf(c).server
          ? "On the AI server your request arrives here, lands in RAM for the CPU to read, and every token the GPU produces goes back out through the same door. A prompt is only a few kilobytes, so time on the wire is tiny; what takes time is the computing. "
            + (c.machine === "nvidia" ? "The DGX B200 has 8 ConnectX-7 cards at up to 400 Gb/s each, one per GPU." : "MI355X servers pair the GPUs with fast NICs, for example AMD's Pollara 400 AI NIC (400 Gbps on PCIe 5.0 x16).")
          : "On the laptop your keystrokes come from the keyboard and the answer appears on the screen, so the NIC (Wi-Fi or Ethernet) is not on the chat's path. It is how the 16 GB model file was downloaded once, and how a cloud chat app would send your prompt away instead."),
      note: (c) => (mOf(c).server ? ["Units", "Network speeds are quoted in bits: 400 Gb/s ÷ 8 = 50 GB/s. The 4 KB prompt and the NIC meter are illustrative."] : ["Compare", "Switch to an AI server: there the NIC is the front door for every request and every token."]),
    },
    {
      name: "OS",
      tag: "Software",
      title: "The operating system decides who runs and who owns the hardware",
      copy: (c) => "The operating system is the kitchen manager. Its kernel's scheduler decides which thread runs on which core and for how long; virtual memory gives each program its own private view of RAM; drivers are the code that talks to the GPU, SSD and NIC; and the page cache keeps recently read files in RAM. Apps never touch the hardware themselves: they ask the kernel through system calls, which keeps programs from trampling each other. "
        + ({ laptop: "AMD lists this laptop CPU for Windows 11 and Ubuntu.", nvidia: "The DGX B200 ships with NVIDIA DGX OS / Ubuntu.", amd: "MI355X servers run Linux with AMD's ROCm software stack." })[c.machine],
      note: ["Interview detail", "Linux began moving its scheduler to EEVDF in kernel 6.6. The “cores busy” meter is illustrative; the next two lessons open one CPU core and the OS in detail."],
    },
    {
      name: "Bottleneck",
      tag: "Problem",
      title: (c) => `PCIe is about ${ratio(mOf(c))}× narrower than ${mOf(c).gmem}, so the weights must stay on the GPU`,
      copy: (c) => {
        const m = mOf(c);
        return `To produce each new token, the GPU reads all of the weights once. From its own memory that takes about ${m.modelGB} GB ÷ ${m.gbwTxt} ≈ ${readMs(m)} ms; if the weights had to cross PCIe every time it would take ${m.modelGB} GB ÷ 64 GB/s ≈ ${copyS(m)} s per token. That is the classic bottleneck: the narrowest pipe on the data path sets the speed. The fix is to cross PCIe once, keep the weights resident in ${m.gmem}, and send only small things (prompts and tokens) over the slow links.`;
      },
      note: ["Official advice", "NVIDIA's CUDA Best Practices Guide: minimize data transfer between the host and the device, even if some kernels then run on the GPU without a speedup. “Read all weights per token” is a simplification."],
    },
    {
      name: "Recap",
      tag: "Recap",
      title: "One machine, six parts, one data path",
      copy: (c) => (mOf(c).server
        ? "Your request comes in through the NIC, the CPU runs the program from RAM, the model file comes once from the SSD, the weights cross PCIe once into HBM, the GPUs do the math, and tokens go back out through the NIC. "
        : "Your keystrokes reach the CPU, which runs the program from RAM; the model file comes once from the SSD, the weights cross PCIe once into GDDR7, the GPU does the math, and tokens appear on your screen. ")
        + "The operating system manages all of it. In kitchen terms: chefs and their counter, the fridge, the warehouse, the line cooks, the delivery door and the manager. Click any part to revisit its step.",
      note: ["One-line pitch", "Keep data as close as possible to the part that uses it; the slowest link on the path decides the speed."],
    },
  ];

  L["machine"] = {
    id: "machine",
    title: "What is inside a computer",
    goal: "Open one machine and meet its parts: CPU cores and caches, RAM, SSD, GPU with its own memory, network card, and the operating system, and follow one chat request through them.",
    viewBox: (c) => (c.step === 0 ? (c.machine === "laptop" ? "-470 -190 760 480" : "-470 -190 960 620") : VB[c.step]),
    compactViewBox: (c) => (c.step === 0 ? (c.machine === "laptop" ? "-400 -170 600 460" : "-300 -40 480 640") : VBC[c.step]),
    legend: [["CPU", "#3a3439"], ["Memory · cache, RAM, HBM", "#356283"], ["GPU", "#a84028"], ["Storage", "#a87a25"], ["Network", "#2e7556"]],
    toggles: [{ id: "machine", label: "Machine", options: [["laptop", "Laptop"], ["nvidia", "NVIDIA DGX B200"], ["amd", "AMD MI355X server"]] }],
    steps,
    status: (c) => {
      const m = mOf(c);
      return [
        m.server ? "You → internet → " + m.short : "You → laptop (local model)",
        m.coresTxt,
        "RAM · " + m.ram,
        "Model file " + m.modelGB + " GB: SSD → RAM",
        "Weights → " + m.gmem + " over PCIe",
        m.server ? "Request in · tokens out via NIC" : "NIC · Wi-Fi / Ethernet",
        "OS kernel manages every part",
        "PCIe vs " + m.gmem + " · " + ratio(m) + "×",
        "Recap · " + m.short,
      ][c.step];
    },
    draw,
    readouts(c) {
      const m = mOf(c);
      const focus = [
        m.server ? "You + an AI server" : "You + your laptop",
        m.coresTxt,
        "RAM · " + m.ram,
        "SSD → RAM (NVMe)",
        m.server ? m.gpus + " × " + m.gpu + " · " + m.gmemGB + " GB each" : "GPU · 24 GB GDDR7",
        "NIC · " + m.nic,
        "OS kernel",
        "PCIe vs " + m.gmem,
        "The whole machine",
      ][c.step];
      const moving = [
        m.server ? "Prompt → internet" : "Keystrokes → app",
        "Instructions + data",
        "Bytes, CPU ↔ RAM",
        "Model file · " + m.modelGB + " GB",
        "Weights · " + m.modelGB + " GB → GPU",
        m.server ? "Prompt in · tokens out" : "Model download (once)",
        "Who runs, who owns RAM",
        "Weights stay in " + m.gmem,
        m.server ? "Request in → tokens out" : "Keys in → tokens on screen",
      ][c.step];
      const slow = [
        "—",
        "—",
        "RAM ~100× cache (illus.)",
        "SSD ~1,000× RAM (illus.)",
        "PCIe · 64 GB/s each way",
        "PCIe · 64 GB/s each way",
        "PCIe · 64 GB/s each way",
        "PCIe · " + ratio(m) + "× below " + m.gmem,
        "PCIe · " + ratio(m) + "× below " + m.gmem,
      ][c.step];
      const detail = [
        m.server ? "The request leaves your laptop" : "The model runs on this laptop",
        m.cpu,
        ({ laptop: "2 DDR5 channels · up to 96 GB", nvidia: "2 TB · 32 DIMMs · up to 4 TB", amd: "12 DDR5 channels · 614 GB/s per socket" })[c.machine],
        m.modelB + "B × 2 B = " + m.modelGB + " GB (example)",
        m.modelGB + " GB ÷ 64 GB/s ≈ " + copyS(m) + " s",
        m.server ? "400 Gb/s ÷ 8 = 50 GB/s per NIC" : "Keyboard and screen carry the chat",
        "Scheduler · virtual memory · drivers · page cache",
        m.modelGB + " GB ÷ " + m.gbwTxt + " ≈ " + readMs(m) + " ms vs " + copyS(m) + " s",
        "NIC → CPU / RAM → PCIe → GPU → back",
      ][c.step];
      return [
        ["In focus", focus],
        ["Moving now", moving, c.step >= 3 && c.step <= 4 ? "kv" : null],
        ["Slowest link", slow, c.step === 7 ? "stop" : null],
        ["Machine", m.name],
        ["GPU memory", m.server ? m.gpus + " × " + m.gmemGB + " GB " + m.gmem + " · " + m.gbwTxt + " each" : "24 GB GDDR7 · 896 GB/s"],
        ["This step", detail, "log"],
      ];
    },
    quiz: [
      {
        q: "A server copies a 140 GB model from RAM into one GPU over PCIe 5.0 x16 (64 GB/s each way). About how long does that take?",
        options: ["About 2 seconds", "About 2 milliseconds", "About 2 minutes"],
        answer: 0,
        why: "140 GB ÷ 64 GB/s ≈ 2.2 s. That is why the weights cross PCIe once and then stay in HBM, which the GPU reads at about 8 TB/s.",
      },
      {
        q: "Why does a program run from RAM instead of straight from the SSD?",
        options: ["RAM is roughly a thousand times quicker to reach, so the CPU waits far less", "An SSD cannot store programs", "RAM keeps its data when the power is off"],
        answer: 0,
        why: "Each level trades size for speed: the SSD is big and permanent but slow to reach, RAM is smaller and loses its data at power-off but is much faster, and the caches are faster still.",
      },
    ],
    sources: [SRC.dgx, SRC.dgxGuide, SRC.mi355x, SRC.mi350, SRC.epyc, SRC.ryzen, SRC.rtx, SRC.hopper, SRC.best, SRC.pollara, SRC.nvme, SRC.mm, SRC.eevdf, SRC.rocm],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    machine: {
      minutes: 10, level: "Beginner",
      metrics: ["In focus", "Moving now", "Slowest link"],
      learn: [
        ["What the CPU, its cores and caches do", 1],
        ["Why RAM and an SSD both exist, and how far apart they are", 3],
        ["How model weights reach the GPU's own memory over PCIe", 4],
        ["What the NIC and the operating system are for", 6],
        ["How to spot the bottleneck on a data path", 7],
      ],
      ideas: [
        "Every request is shared out between the parts of a machine; each part costs some of the time.",
        "CPU cores run the instructions; caches beside them keep the data they are using right now.",
        "RAM is the big working memory; it is about a hundred times slower to reach than cache (illustrative).",
        "The SSD keeps files when the power is off; files are read into RAM before they are used.",
        "The GPU computes from its own memory; the weights cross PCIe from RAM once before work starts.",
        "The NIC is the only door to other machines: requests in, tokens out.",
        "The OS kernel schedules threads onto cores, gives each program its own memory and drives the devices.",
        "The narrowest link on the path sets the speed, so keep big data where it is used.",
        "NIC, CPU, RAM, SSD, PCIe, GPU memory and the OS: one machine, one data path.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    machine: [
      (c) => (c.machine === "laptop" ? 'prompt = input("> ")   # you press Enter' : 'requests.post(server, json={"prompt": prompt})'),
      "tokens = tokenize(prompt)   # runs on a CPU core",
      "x = ram[addr]   # cache miss: a trip to DRAM",
      'weights = load_file("model.safetensors")   # SSD → RAM',
      'weights = weights.to("cuda")   # RAM → PCIe → GPU memory',
      (c) => (c.machine === "laptop" ? "download(model_url)   # once, through Wi-Fi" : "req = sock.recv()  ...  sock.send(token)   # through the NIC"),
      "kernel: schedule(thread, core); map(page); driver.submit(io)",
      (c) => `# each token reads ${mOf(c).modelGB} GB from ${mOf(c).gmem}, never over PCIe`,
      "NIC → CPU + RAM → (SSD once) → PCIe once → GPU → tokens out",
    ],
  });
})();
