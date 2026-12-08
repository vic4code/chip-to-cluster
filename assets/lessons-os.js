/* What the operating system does: programs, processes and threads, system calls, the scheduler and
   its run queue, blocking on I/O, context switches, interrupts, virtual memory, and why all of it
   matters for AI jobs. It replaces the two hand-drawn desk lessons ("One desk, two workbooks" and
   "What does the CPU save?"); the desk and bookmark analogy carries over. The drawing is a
   self-drawn schematic (positions are not physical). Timings are teaching illustrations and are
   labelled as such; facts come from the Linux kernel docs, man7.org man pages, PyTorch and NVIDIA. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;

  const SRC = {
    syscalls: ["man7.org · syscalls(2): the system call is the interface between an application and the kernel", "https://man7.org/linux/man-pages/man2/syscalls.2.html"],
    read: ["man7.org · read(2)", "https://man7.org/linux/man-pages/man2/read.2.html"],
    pthreads: ["man7.org · pthreads(7): threads share global memory, each has its own stack", "https://man7.org/linux/man-pages/man7/pthreads.7.html"],
    clone: ["man7.org · clone(2): CLONE_VM, same memory space", "https://man7.org/linux/man-pages/man2/clone.2.html"],
    sched: ["man7.org · sched(7): the scheduler decides which runnable thread runs next", "https://man7.org/linux/man-pages/man7/sched.7.html"],
    eevdf: ["Linux kernel docs · EEVDF scheduler (transition from CFS began in 6.6)", "https://docs.kernel.org/scheduler/sched-eevdf.html"],
    cfs: ["Linux kernel docs · CFS scheduler", "https://docs.kernel.org/scheduler/sched-design-CFS.html"],
    irq: ["Linux kernel docs · Generic IRQ handling (request_irq, request_threaded_irq)", "https://docs.kernel.org/core-api/genericirq.html"],
    pageTables: ["Linux kernel docs · Page tables (4KB pages, MMU, TLB, page faults)", "https://docs.kernel.org/mm/page_tables.html"],
    mmConcepts: ["Linux kernel docs · Memory management concepts (virtual memory, TLB, huge pages)", "https://docs.kernel.org/admin-guide/mm/concepts.html"],
    pti: ["Linux kernel docs · x86 Page Table Isolation (CR3 switches, PCID)", "https://docs.kernel.org/arch/x86/pti.html"],
    pytorch: ["PyTorch · torch.utils.data (num_workers, worker processes, pin_memory)", "https://docs.pytorch.org/docs/stable/data.html"],
    cudaBest: ["NVIDIA · CUDA C++ Best Practices Guide (pinned memory, cudaMemcpyAsync)", "https://docs.nvidia.com/cuda/cuda-c-best-practices-guide/index.html"],
    nvKernel: ["NVIDIA · Linux open GPU kernel modules (nvidia.ko)", "https://github.com/NVIDIA/open-gpu-kernel-modules"],
    amdgpu: ["Linux kernel docs · drm/amdgpu driver", "https://docs.kernel.org/gpu/amdgpu/index.html"],
    ioctl: ["man7.org · ioctl(2)", "https://man7.org/linux/man-pages/man2/ioctl.2.html"],
  };

  /* ---------------------------------------------------------------- cast and state
     Process 1 "train.py" has threads A (main loop) and B (a helper thread); process 2 is a
     DataLoader "worker" with thread C. Tones follow the process so the learner can tell a thread
     switch (amber to amber) from a process switch (amber to green). */
  const PROC = { A: "train.py", B: "train.py", C: "worker" };
  const TONE = { A: "work", B: "work", C: "pass" };
  const who = (t) => t + " · " + PROC[t];

  // Where every thread is at each step: running on the CPU, ready in the run queue, or waiting.
  function state(c) {
    const next = c.next === "proc" ? "C" : "B";
    const other = next === "B" ? "C" : "B";
    const io = c.load !== "cpu";
    switch (c.step) {
      case 0: case 1: return { run: "A", queue: [], wait: [], next, other };
      case 2: return { run: "A", queue: ["B", "C"], wait: [], next, other };
      case 3: case 4: return io ? { run: next, queue: [other], wait: ["A"], next, other } : { run: next, queue: [other, "A"], wait: [], next, other };
      case 5: return io ? { run: next, queue: [other, "A"], wait: [], next, other } : { run: other, queue: ["A", next], wait: [], next, other };
      case 6: return { run: next, queue: [other, "A"], wait: [], next, other };
      default: return { run: "A", queue: ["B"], wait: ["C"], next, other };
    }
  }

  /* ---------------------------------------------------------------- layout
     Three screen rows: user mode (processes), kernel mode (scheduler, drivers), hardware (RAM,
     CPU, devices). Stations are snapped to the 40-unit floor grid. */
  const WIDE = {
    p1: [-330, -255, 200, 120, 20], p2: [-60, -255, 160, 120, 20],
    sched: [-330, -50, 200, 80, 22], drv: [-40, -50, 160, 80, 22], gdrv: [230, -25, 120, 80, 22],
    ram: [-410, 120, 200, 120, 16], cpu: [-140, 120, 160, 120, 18],
    ssd: [90, 100, 80, 80, 40], nic: [210, 165, 80, 80, 28], gpu: [400, 120, 120, 120, 22],
  };
  const TALL = {
    p1: [-130, -420, 200, 120, 20], p2: [150, -420, 160, 120, 20],
    sched: [-130, -215, 200, 80, 22], drv: [140, -215, 160, 80, 22], gdrv: [10, -110, 120, 80, 22],
    ram: [150, 80, 200, 120, 16], cpu: [-130, 80, 160, 120, 18],
    ssd: [-210, 260, 80, 80, 40], nic: [-80, 260, 80, 80, 28], gpu: [130, 260, 120, 120, 22],
  };
  const BAND = {
    wide: { u1: -556, u2: 556, v1: -135, v2: 40, user: -318 },
    tall: { u1: -286, u2: 286, v1: -300, v2: -50, user: -492 },
  };

  function stations(p) {
    const T = p.narrow ? TALL : WIDE;
    const out = {};
    for (const [k, [u, v, w, d, h]] of Object.entries(T)) out[k] = p.snapStation(S.place(u, v, w, d, h));
    return out;
  }
  const top = (b, dz = 0, fx = 0.5, fy = 0.5) => [b.x + b.w * fx, b.y + b.d * fy, b.h + dz];
  // Sub-block footprints (relative to their station) used for drawing and for anchors.
  const SUB = {
    code1: (b) => [b.x + 8, b.y + 8, 184, 40], stackA: (b) => [b.x + 8, b.y + 62, 88, 50], stackB: (b) => [b.x + 104, b.y + 62, 88, 50],
    code2: (b) => [b.x + 8, b.y + 8, 144, 40], stackC: (b) => [b.x + 8, b.y + 62, 144, 50],
    regs: (b) => [b.x + 12, b.y + 10, 136, 50], tlb: (b) => [b.x + 12, b.y + 70, 80, 40], run: (b) => [b.x + 108, b.y + 70, 40, 40],
    s1: (b) => [b.x + 8, b.y + 8, 88, 50], s2: (b) => [b.x + 104, b.y + 8, 88, 50], s3: (b) => [b.x + 8, b.y + 66, 184, 46],
  };
  const subTop = (F, station, sub, h, dz = 0) => {
    const [x, y, w, d] = SUB[sub](F[station]);
    return [x + w / 2, y + d / 2, F[station].h + h + dz];
  };
  const stackOf = (F, t) => (t === "C" ? subTop(F, "p2", "stackC", 10) : subTop(F, "p1", t === "A" ? "stackA" : "stackB", 10));
  const queueXY = (F, i) => [F.sched.x + 14 + i * 60, F.sched.y + 20];
  const waitXY = (F, i) => [F.drv.x + 14 + i * 52, F.drv.y + 20];
  const runAir = (F, z) => [F.cpu.x + 128, F.cpu.y + 90, z]; // above the running tile on the CPU

  /* ---------------------------------------------------------------- drawing */
  function drawScene(p, c) {
    const F = stations(p);
    const s = state(c);
    const step = c.step;
    const recap = step === 8;
    const io = c.load !== "cpu";
    const showKernel = step >= 1;
    const band = p.narrow ? BAND.tall : BAND.wide;

    // Mode bands first, so everything else is drawn above them.
    p.caption({ key: "lbl-user", at: [band.u1 + 8, band.user], text: "User mode", anchor: "start", fs: 14, tone: "strong" });
    if (showKernel) {
      p.area({ key: "kband", u1: band.u1, v1: band.v1, u2: band.u2, v2: band.v2, label: "Kernel mode", labelEnd: !p.narrow, sig: "kband" });
      p.line([...S.iso(band.u1, band.v1), 0], [...S.iso(band.u2, band.v1), 0], { key: "kline", sig: "kline" + (step === 1) });
      p.caption({ key: "lbl-hw", at: [band.u1 + 8, p.narrow ? band.v2 + 22 : 255], text: "Hardware", anchor: "start", fs: 14, tone: "strong" });
    }

    drawProcesses(p, c, F, s);
    if (showKernel) drawKernel(p, c, F, s);
    drawHardware(p, c, F, s);
    drawTiles(p, c, F, s);

    const at = {
      stackA: stackOf(F, "A"), code1: subTop(F, "p1", "code1", 10), regs: subTop(F, "cpu", "regs", 16),
      drv: top(F.drv, 6), sched: top(F.sched, 6), cpu: top(F.cpu, 30), ram: top(F.ram, 14), ssd: top(F.ssd, 4), nic: top(F.nic, 4),
      s1: subTop(F, "ram", "s1", 12), s2: subTop(F, "ram", "s2", 12), s3: subTop(F, "ram", "s3", 10), gpu: top(F.gpu, 4), gdrv: top(F.gdrv, 6),
      tlb: subTop(F, "cpu", "tlb", 12),
    };
    const route = (key, path, state, tone, count = 3, period = 1800, sig) => {
      p.wire({ key, path, state, sig: sig ?? key + state + step });
      if (!(state === "idle")) p.flow({ path, tone, count, period });
    };

    if (step === 0) {
      // The program file is loaded from the SSD into a new process; the CPU then fetches A's instructions.
      p.travel({ path: [at.ssd, [at.ssd[0], at.ssd[1], 160], [at.code1[0], at.code1[1], 160], at.code1], tone: "kv", label: "exec", duration: 1600, keep: false, r: 13 });
      route("w-fetch", [at.code1, at.regs], "flow", "work", 3, 1600);
      p.card({ key: "card", corner: "tr", title: "Program → process → thread", rows: [["Program", "train.py, a file on the SSD"], ["Process", "address space + threads"], ["train.py", "threads A, B share it", true], ["worker", "thread C, own space"], ["CPUs here", "1 desk, 3 students", "stop"]] });
      p.pill({ key: "pl-cpu", at: [F.cpu.x, F.cpu.y + F.cpu.d * 0.5, F.cpu.h], dx: -60, dy: 10, anchor: "end", text: ["One desk", "one thread at a time"], tone: "dark", fs: 13 });
      p.gauge({ key: "g-cpu", at: [F.cpu.x + F.cpu.w, F.cpu.y + F.cpu.d, 0], dx: 30, dy: 36, anchor: "start", value: 1, max: 3, text: "1 of 3", label: "threads running", tone: "stop" });
    }

    if (step === 1) {
      const down = [at.stackA, [at.stackA[0], at.stackA[1], 40], at.drv, at.s3];
      const up = [at.s3, [at.s3[0], at.s3[1], 60], at.stackA];
      route("w-sys", down, "flow", "active", 3, 2000);
      route("w-ret", up, "kv", "kv", 3, 2000);
      p.travel({ path: down, tone: "active", label: "read()", duration: 1300, keep: false, r: 14 });
      p.card({ key: "card", corner: "tr", title: "read(fd, buf, 4096)", rows: [["1. libc wrapper", "user mode"], ["2. syscall instruction", "→ kernel mode", "work"], ["3. Kernel checks fd", "bytes in page cache"], ["4. Copy to buf", "page cache → A"], ["5. Return", "→ user mode", true]] });
      p.pill({ key: "pl-gate", at: at.drv, dx: p.narrow ? 40 : 90, dy: p.narrow ? 70 : -10, anchor: "start", text: ["System call", "user → kernel"], tone: "active", fs: 13 });
    }

    if (step === 2) {
      const dispatch = [at.sched, at.cpu];
      route("w-disp", dispatch, "flow", "work", io ? 2 : 4, io ? 2400 : 1400);
      if (!io) route("w-timer", [at.cpu, [at.cpu[0], at.cpu[1], 90], [at.sched[0], at.sched[1], 90], at.sched], "stop", "stop", 2, 2200);
      else route("w-burst", [at.stackA, at.drv], "flow", "active", 2, 2200);
      drawSlices(p, c);
      p.gauge({ key: "g-cpu", at: [F.cpu.x + F.cpu.w, F.cpu.y + F.cpu.d, 0], dx: 30, dy: 36, anchor: "start", value: io ? 67 : 100, label: "CPU busy", tone: io ? "work" : "pass", sig: "gb" + io });
      p.card({ key: "card", corner: "tr", title: io ? "I/O-bound threads" : "CPU-bound threads", rows: io
        ? [["A runs", "a short burst"], ["Then A asks for data", "leaves the CPU"], ["Run queue", "B, C get turns"], ["CPU busy", "6 of 9 ticks ≈ 67%", "work"]]
        : [["A runs", "until its slice ends"], ["Timer interrupt", "kernel takes the CPU"], ["Run queue", "A → B → C → A …"], ["CPU busy", "12 of 12 ticks = 100%", true]] });
    }

    if (step === 3) {
      const nextTone = TONE[s.next];
      if (io) {
        route("w-req", [at.drv, at.ssd], "flow", "active", 3, 1600);
        p.travel({ path: [subTop(F, "cpu", "run", 22), runAir(F, 140), [waitXY(F, 0)[0] + 20, waitXY(F, 0)[1] + 20, 140], [waitXY(F, 0)[0] + 20, waitXY(F, 0)[1] + 20, F.drv.h + 22]], tone: "work", label: "A", duration: 1200, keep: false, r: 13 });
      } else {
        route("w-timer", [at.cpu, [at.cpu[0], at.cpu[1], 90], [at.sched[0], at.sched[1], 90], at.sched], "stop", "stop", 2, 2000);
      }
      const q0 = queueXY(F, 0);
      p.travel({ path: [[q0[0] + 20, q0[1] + 20, F.sched.h + 22], [q0[0] + 20, q0[1] + 20, 150], runAir(F, 150), subTop(F, "cpu", "run", 22)], tone: nextTone, label: s.next, delay: 900, duration: 1200, keep: false, r: 13 });
      p.gauge({ key: "g-cpu", at: [F.cpu.x + F.cpu.w, F.cpu.y + F.cpu.d, 0], dx: 30, dy: 36, anchor: "start", value: 100, label: "CPU busy", tone: "pass" });
      p.card({ key: "card", corner: "tr", title: io ? "Is the switch worth it?" : "Preempt A", rows: io
        ? [["SSD read", "≈ 100 µs (illustrative)"], ["Context switch", "≈ 2 µs (illustrative)"], ["Wait ÷ switch", "100 ÷ 2 = 50×", true], ["A meanwhile", "waiting, no CPU", "stop"]]
        : [["A's slice", "used up"], ["Timer interrupt", "kernel runs"], ["A", "→ back of run queue", "work"], ["Next", s.next + (c.next === "proc" ? " (other process)" : " (same process)"), true]] });
      p.pill({ key: "pl-desk", at: io ? at.drv : at.sched, dx: io ? 70 : -60, dy: -70, anchor: io ? "start" : "end", text: io ? ["A waits for its book,", s.next + " takes the desk"] : ["A goes back in line,", s.next + " takes the desk"], tone: "dark", fs: 13 });
    }

    if (step === 4) {
      const proc = c.next === "proc";
      const save = [at.regs, [at.regs[0], at.regs[1], 110], [at.s1[0], at.s1[1], 110], at.s1];
      const load = [at.s2, [at.s2[0], at.s2[1], 130], [at.regs[0], at.regs[1], 130], at.regs];
      route("w-save", save, "flow", "work", 2, 2000);
      route("w-load", load, "kv", TONE[s.next] === "pass" ? "pass" : "work", 2, 2000, "w-load" + s.next);
      p.travel({ path: save, tone: "work", label: "A", duration: 1100, keep: false, r: 12 });
      p.travel({ path: load, tone: TONE[s.next], label: s.next, delay: 1000, duration: 1100, keep: false, r: 12 });
      if (proc) p.travel({ path: [at.s3, [at.s3[0], at.s3[1], 70], at.regs], tone: "kv", label: "PT", delay: 2000, duration: 900, keep: false, r: 12 });
      const saved = [["Program counter", "where A stopped", true], ["Stack pointer", "top of A's stack"], ["Flags, general regs", "A's live values"], ["FP / vector regs", "A's SIMD state"]];
      p.card({ key: "card", corner: "tr", title: "A's bookmark, then " + s.next + "'s", rows: proc
        ? [...saved, ["Page-table root", "→ worker's (CR3 on x86)", "stop"]]
        : [...saved, ["Page tables", "unchanged: shared", "kv"]], sig: "cs" + proc });
      p.pill({ key: "pl-book", at: at.s1, dx: -40, dy: -80, anchor: "end", text: ["Bookmark", "saved registers"], tone: "dark", fs: 13 });
    }

    if (step === 5) {
      if (io) {
        const irq = [at.ssd, [at.ssd[0], at.ssd[1], 100], [at.cpu[0], at.cpu[1], 100], at.cpu];
        route("w-dma", [at.ssd, [at.ssd[0], at.ssd[1], 60], [at.s3[0], at.s3[1], 60], at.s3], "kv", "kv", 3, 2000);
        route("w-irq", irq, "stop", "stop", 2, 1800);
        p.travel({ path: irq, tone: "stop", label: "IRQ", duration: 1000, keep: false, r: 13 });
        const w0 = waitXY(F, 0), q1 = queueXY(F, 1);
        p.travel({ path: [[w0[0] + 20, w0[1] + 20, F.drv.h + 22], [w0[0] + 20, w0[1] + 20, 110], [q1[0] + 20, q1[1] + 20, 110], [q1[0] + 20, q1[1] + 20, F.sched.h + 22]], tone: "work", label: "A", delay: 1100, duration: 1200, keep: false, r: 13 });
        p.pill({ key: "pl-nic", at: at.nic, dx: 60, dy: -50, anchor: "start", text: ["NIC", "same for a socket"], tone: "dark", fs: 13 });
      } else {
        route("w-timer", [at.cpu, [at.cpu[0], at.cpu[1], 90], [at.sched[0], at.sched[1], 90], at.sched], "stop", "stop", 3, 1600);
        p.travel({ path: [subTop(F, "cpu", "run", 22), runAir(F, 150), [queueXY(F, 1)[0] + 20, queueXY(F, 1)[1] + 20, 150], [queueXY(F, 1)[0] + 20, queueXY(F, 1)[1] + 20, F.sched.h + 22]], tone: TONE[s.next], label: s.next, duration: 1200, keep: false, r: 13 });
      }
      p.card({ key: "card", corner: "tr", title: io ? "SSD interrupt" : "Timer interrupt", rows: io
        ? [["1. SSD done", "data in RAM (DMA)"], ["2. Interrupt", "CPU pauses " + s.run, "stop"], ["3. Handler", "driver wakes A"], ["4. A", "waiting → ready", true], ["5. Return", s.run + " carries on"]]
        : [["1. Timer fires", "CPU enters kernel", "stop"], ["2. Slice used?", "yes: preempt " + s.next], ["3. " + s.next, "→ run queue"], ["4. Next", s.run + " runs", true]] });
    }

    if (step === 6) {
      const proc = c.next === "proc";
      const pt = proc ? at.s2 : at.s1;
      const walk = [stackOf(F, s.run), at.tlb, [at.tlb[0], at.tlb[1], 90], [pt[0], pt[1], 90], pt, at.s3];
      route("w-walk", walk, "kv", "kv", 3, 2200, "walk" + proc);
      p.travel({ path: [stackOf(F, s.run), at.tlb], tone: TONE[s.run], label: "VA", duration: 1000, keep: false, r: 12 });
      p.card({ key: "card", corner: "tr", title: "Translate 0x403123", rows: [["Page size", "4 KiB = 4096 = 0x1000"], ["Page number", "0x403123 >> 12 = 0x403"], ["Offset", "0x123 (low 12 bits)"], ["TLB miss", "walk the page table", "work"], [proc ? "C (worker)" : "A and B", proc ? "own page table" : "share one page table", proc ? "stop" : true]], sig: "vm" + proc });
      p.pill({ key: "pl-fault", at: at.s3, dx: -40, dy: 90, anchor: "end", text: ["Not mapped yet", "page fault → kernel"], tone: "stop", fs: 13 });
    }

    if (step === 7) {
      const data = [at.ssd, [at.ssd[0], at.ssd[1], 70], [at.s3[0], at.s3[1], 70], at.s3];
      const dma = [at.s3, [at.s3[0], at.s3[1], 150], [at.gpu[0], at.gpu[1], 150], at.gpu];
      const launch = [at.code1, at.gdrv, at.gpu];
      route("w-data", data, "kv", "kv", 3, 2200);
      route("w-dma", dma, "flow", "pass", 3, 1800);
      route("w-launch", launch, "flow", "work", 3, 1600);
      p.card({ key: "card", corner: "tr", title: "One training step", rows: [["Worker C", "read() → waits on SSD", "stop"], ["Main thread A", "launches GPU work"], ["Pinned buffer", "stays in RAM, DMA-ready", true], ["GPU driver", "a kernel module"], ["num_workers=4", "example value"]] });
      p.gauge({ key: "g-gpu", at: [F.gpu.x + F.gpu.w, F.gpu.y + F.gpu.d * 0.5, F.gpu.h], dx: p.narrow ? 10 : 20, dy: p.narrow ? 70 : 120, anchor: "end", value: 90, label: "GPU busy", tone: "pass" });
    }

    if (recap) {
      route("w-sys", [at.stackA, at.drv, at.ssd], "flow", "active", 2, 2400);
      route("w-irq", [at.ssd, [at.ssd[0], at.ssd[1], 100], [at.cpu[0], at.cpu[1], 100], at.cpu], "stop", "stop", 2, 2400);
      route("w-dma", [at.s3, [at.s3[0], at.s3[1], 150], [at.gpu[0], at.gpu[1], 150], at.gpu], "flow", "pass", 2, 2400);
      p.card({ key: "card", corner: "tr", title: "What the OS does", rows: [["Process / thread", "space / stream"], ["System call", "user → kernel → user"], ["Scheduler", "running · ready · waiting"], ["Context switch", "save, load registers", true], ["Interrupt", "device wakes a thread"], ["Virtual memory", "4 KiB pages + TLB"]] });
    }
  }

  function drawProcesses(p, c, F, s) {
    const step = c.step;
    const recap = step === 8;
    const running = (t) => s.run === t && step !== 4;
    p.block({ key: "p1", x: F.p1.x, y: F.p1.y, z: 0, w: F.p1.w, d: F.p1.d, h: F.p1.h, tone: "base", label: "train.py", fs: 14, sig: "p1", link: recap ? 1 : undefined });
    const [cx, cy, cw, cd] = SUB.code1(F.p1);
    p.block({ key: "code1", x: cx, y: cy, z: F.p1.h, w: cw, d: cd, h: 10, tone: "ghost", top: p.compact ? "Code" : "Code + heap", fs: 12, sig: "code1" + (step === 0) });
    for (const t of ["A", "B"]) {
      const [x, y, w, d] = SUB["stack" + t](F.p1);
      p.block({ key: "stack" + t, x, y, z: F.p1.h, w, d, h: 10, tone: TONE[t], dim: !running(t) && !recap, top: p.compact ? t : "Stack " + t, fs: 12 });
    }
    p.block({ key: "p2", x: F.p2.x, y: F.p2.y, z: 0, w: F.p2.w, d: F.p2.d, h: F.p2.h, tone: "base", label: "worker", fs: 14, sig: "p2" });
    const [x2, y2, w2, d2] = SUB.code2(F.p2);
    p.block({ key: "code2", x: x2, y: y2, z: F.p2.h, w: w2, d: d2, h: 10, tone: "ghost", top: p.compact ? "Code" : "Code + heap", fs: 12 });
    const [xc, yc, wc, dc] = SUB.stackC(F.p2);
    p.block({ key: "stackC", x: xc, y: yc, z: F.p2.h, w: wc, d: dc, h: 10, tone: TONE.C, dim: !running("C") && !recap, top: p.compact ? "C" : "Stack C", fs: 12 });
  }

  function drawKernel(p, c, F) {
    const step = c.step;
    const recap = step === 8;
    if (step >= 2) p.block({ key: "sched", x: F.sched.x, y: F.sched.y, z: 0, w: F.sched.w, d: F.sched.d, h: F.sched.h, tone: "ink", dim: step === 4 || step === 6, label: "Scheduler", fs: 14, sig: "sched" + (step === 2) + (step === 4 || step === 6), link: recap ? 3 : undefined });
    p.block({ key: "drv", x: F.drv.x, y: F.drv.y, z: 0, w: F.drv.w, d: F.drv.d, h: F.drv.h, tone: "ink", dim: step === 4 || step === 6, label: "I/O drivers", fs: 14, sig: "drv" + (step === 1 || step === 3) + (step === 4 || step === 6), link: recap ? 2 : undefined });
    if (step >= 7) p.block({ key: "gdrv", x: F.gdrv.x, y: F.gdrv.y, z: 0, w: F.gdrv.w, d: F.gdrv.d, h: F.gdrv.h, tone: "ink", label: "GPU driver", fs: 13, sig: "gdrv" + recap, link: recap ? 8 : undefined });
  }

  function drawHardware(p, c, F, s) {
    const step = c.step;
    const recap = step === 8;
    const proc = c.next === "proc";
    // RAM: page cache, saved registers (bookmarks), page tables, a pinned buffer, by step.
    if (step >= 1) {
      p.block({ key: "ram", x: F.ram.x, y: F.ram.y, z: 0, w: F.ram.w, d: F.ram.d, h: F.ram.h, tone: "kv", label: "RAM", fs: 14, sig: "ram", link: recap ? 7 : undefined });
      let s1 = null, s2 = null, s3 = ["Page cache", "base"];
      if (step === 4) { s1 = ["Saved A", "work"]; s2 = ["Saved " + s.next, TONE[s.next]]; if (proc) s3 = ["Page tables", "ink"]; }
      if (step === 6) { s1 = ["PT train", proc ? "ghost" : "work"]; s2 = ["PT worker", proc ? "pass" : "ghost"]; s3 = ["Data pages", "base"]; }
      if (step === 7) s3 = ["Pinned buffer", "active"];
      if (recap) { s1 = ["Saved A", "work"]; s2 = ["PT worker", "pass"]; s3 = ["Pinned buffer", "active"]; }
      for (const [k, v] of [["s1", s1], ["s2", s2], ["s3", s3]]) {
        if (!v) continue;
        const [x, y, w, d] = SUB[k](F.ram);
        const short = { "Page cache": "Cache", "Page tables": "PTs", "Data pages": "Data", "Pinned buffer": "Pinned" };
        const name = p.compact ? (short[v[0]] ?? v[0].replace("Saved ", "Reg ").replace("PT train", "PT tr").replace("PT worker", "PT wk")) : v[0];
        p.block({ key: "ram-" + k, x, y, z: F.ram.h, w, d, h: k === "s3" ? 10 : 12, tone: v[1], top: name, fs: 12 });
      }
    }
    // The logical CPU: the desk. Registers take the colour of the thread whose state they hold.
    const inSwitch = step === 4;
    p.block({ key: "cpu", x: F.cpu.x, y: F.cpu.y, z: 0, w: F.cpu.w, d: F.cpu.d, h: F.cpu.h, tone: "base", label: "Logical CPU", fs: 14, sig: "cpu", link: recap || step === 3 ? 5 : undefined });
    const [rx, ry, rw, rd] = SUB.regs(F.cpu);
    const mode = step === 1 || step === 4 || step === 5 ? "kernel" : "user";
    p.block({ key: "regs", x: rx, y: ry, z: F.cpu.h, w: rw, d: rd, h: 16, tone: inSwitch ? "active" : TONE[s.run], top: inSwitch ? "Regs: A → " + s.next : "Regs: " + s.run, fs: 12, sig: "regs" + s.run + inSwitch + mode });
    if (step >= 6) {
      const [tx, ty, tw, td] = SUB.tlb(F.cpu);
      p.block({ key: "tlb", x: tx, y: ty, z: F.cpu.h, w: tw, d: td, h: 12, tone: "kv", top: "TLB", fs: 12, sig: "tlb" + (step === 6) });
    }
    // Hardware you can hold is drawn as sprites with a name pill; the NIC, RAM and logical CPU stay schematic.
    p.sprite({ key: "ssd", kind: "nvme", x: F.ssd.x, y: F.ssd.y, z: 0, w: F.ssd.w, d: F.ssd.d, h: F.ssd.h, tone: "base", state: step === 0 || step === 3 || step === 5 ? "busy" : "idle", label: "SSD", fs: 13, sig: "ssd" + (step === 0 || step === 3 || step === 5), link: recap ? 6 : undefined });
    if (step >= 5) p.block({ key: "nic", x: F.nic.x, y: F.nic.y, z: 0, w: F.nic.w, d: F.nic.d, h: F.nic.h, tone: "base", top: "NIC", fs: 13, icon: "net", sig: "nic" });
    if (step >= 7) p.sprite({ key: "gpu", kind: "gpu-board", x: F.gpu.x, y: F.gpu.y, z: 0, w: F.gpu.w, d: F.gpu.d, h: F.gpu.h, tone: "base", state: "busy", label: "GPU", fs: 13, sig: "gpu" + recap, link: recap ? 8 : undefined });
  }

  // Thread tiles: the kernel's view of each thread (running on the CPU, in the run queue, or waiting).
  function drawTiles(p, c, F, s) {
    const step = c.step;
    const place = { [s.run]: ["cpu", 0] };
    s.queue.forEach((t, i) => { place[t] = ["queue", i]; });
    s.wait.forEach((t, i) => { place[t] = ["wait", i]; });
    for (const t of ["A", "B", "C"]) {
      const where = place[t];
      if (!where) continue;
      if (where[0] !== "cpu" && step < 2) continue;
      let x, y, z;
      if (where[0] === "cpu") { [x, y] = SUB.run(F.cpu); z = F.cpu.h; }
      else if (where[0] === "queue") { [x, y] = queueXY(F, where[1]); z = F.sched.h; }
      else { [x, y] = waitXY(F, where[1]); z = F.drv.h; }
      p.block({ key: "tile-" + t, x, y, z, w: 40, d: 40, h: 22, tone: TONE[t], top: t, fs: 13, sig: "tile" + t + where.join("") });
    }
  }

  // Time-slice strip for the scheduler step (screen space, under the user row on the right).
  function drawSlices(p, c) {
    const io = c.load !== "cpu";
    if (p.narrow) drawStrip(p, io, -270, 370, 540);
    else drawStrip(p, io, 220, 110, 320);
  }
  function drawStrip(p, io, x0, y0, W) {
    const seq = io
      ? [["A", 0, 1], ["B", 1, 2], ["C", 2, 3], ["A", 4, 5], ["B", 6, 7], ["C", 7, 8]]
      : [["A", 0, 3], ["B", 3, 6], ["C", 6, 9], ["A", 9, 12]];
    const T = io ? 9 : 12, k = W / T;
    p.caption({ key: "ts-cap", at: [x0, y0 - 10], text: io ? "1 CPU · bursts, then wait" : "1 CPU · full slices", anchor: "start", fs: 13, tone: "strong", sig: "tsc" + io });
    p.rect({ key: "ts-track", x: x0, y: y0, w: W, h: 18, tone: "track" });
    seq.forEach(([t, a, b], i) => p.rect({ key: "ts" + i, x: x0 + a * k, y: y0, w: (b - a) * k - 2, h: 18, tone: TONE[t] === "pass" ? "pass" : "work", text: t, fs: 12, sig: "ts" + io + i }));
  }

  /* ---------------------------------------------------------------- lesson */
  const nextWord = (c) => (c.next === "proc" ? "C, a thread of the worker process" : "B, the other thread of train.py");

  L["os-basics"] = {
    id: "os-basics",
    title: "What the operating system does",
    goal: "See how the OS turns one CPU into many running programs: processes and threads, system calls, the scheduler and its run queue, context switches, interrupts and virtual memory, and why each matters for an AI training job.",
    viewBox: "-560 -340 1120 610",
    compactViewBox: "-290 -510 580 910",
    legend: [["train.py threads A, B", "#a87a25"], ["worker thread C", "#2e7556"], ["Kernel", "#2b262a"], ["Memory", "#356283"], ["Interrupt", "#9f2b26"]],
    toggles: [
      { id: "load", label: "Workload", steps: [2, 3, 5], options: [["io", "I/O-bound"], ["cpu", "CPU-bound"]] },
      { id: "next", label: "Next thread", steps: [3, 4, 6], options: [["thread", "Same process (thread switch)"], ["proc", "Other process (process switch)"]] },
    ],
    steps: [
      {
        name: "Processes",
        tag: "Problem",
        title: "One CPU, three threads: something has to share the desk",
        copy: "A program is just a file, here train.py on the SSD; running it makes the OS create a process: a private address space (code, heap, data) plus one or more threads. A thread is one stream of instructions with its own program counter, registers and stack, and all threads of a process share its address space: A and B in train.py see the same memory, while thread C in the DataLoader worker process has its own. Picture one desk (a logical CPU) and three students with workbooks: only one can write at a time, so something must decide who sits down and remember where everyone stopped. That something is the operating system kernel.",
        note: ["Interview detail", "On Linux, threads and processes are both tasks made by clone(): with CLONE_VM the new task runs “in the same memory space” (a thread); without it, it gets its own (a process). pthreads(7): threads “share the same global memory (data and heap segments), but each thread has its own stack”."],
      },
      {
        name: "System call",
        tag: "Mechanism",
        title: "read() is a system call: the thread steps down into the kernel and comes back",
        copy: "User code runs in user mode, where it cannot touch devices or another process's memory. To read a file (or a socket), thread A calls read(), a thin libc wrapper that executes a special instruction: the CPU switches to kernel mode and jumps to the kernel's system-call entry. The kernel checks the file descriptor, finds the bytes (here already cached in RAM, in the page cache), copies them into A's buffer and returns to user mode, so A simply continues on the next line. The man page calls the system call “the fundamental interface between an application and the Linux kernel”.",
        note: ["Illustrative numbers", "A simple system call costs very roughly 0.1 to 1 µs on a modern CPU: an order of magnitude, not a spec. On x86 with Page Table Isolation (the Meltdown mitigation), every kernel entry and exit also switches page tables (a CR3 write)."],
      },
      {
        name: "Scheduler",
        tag: "Mechanism",
        title: (c) => (c.load === "cpu" ? "The scheduler hands out time slices: A, B, C take turns" : "The scheduler keeps a run queue: I/O-bound threads give the CPU back early"),
        copy: (c) => "The scheduler is “the kernel component that decides which runnable thread will be executed by the CPU next” (sched(7)). Every thread is running (on a CPU), ready (runnable, waiting in the run queue) or waiting (blocked until something happens). "
          + (c.load === "cpu"
            ? "A CPU-bound thread would keep the CPU forever, so a timer interrupt lets the kernel take it back when its slice is used up and give the next ready thread a turn: A, B, C, A and so on. "
            : "An I/O-bound thread rarely uses a whole slice: it computes a short burst, asks for data and leaves the CPU on its own, so the queue moves on quickly. ")
          + "Linux's default fair scheduler gives runnable threads of equal priority an equal share of CPU time; since Linux 6.6 it has been moving from CFS to EEVDF, which runs the eligible thread with the earliest virtual deadline.",
        note: ["Kernel docs", "“The Linux kernel began transitioning to EEVDF in version 6.6 … moving away from the earlier Completely Fair Scheduler (CFS).” Each logical CPU has its own run queue; the drawing shows one. The time strip is illustrative."],
      },
      {
        name: "Blocking",
        tag: (c) => (c.load === "cpu" ? "Preemption" : "Problem → fix"),
        title: (c) => (c.load === "cpu" ? `A used up its slice, so the scheduler gives the CPU to ${state(c).next}` : `A waits for the SSD, so the scheduler gives the CPU to ${state(c).next}`),
        copy: (c) => (c.load === "cpu"
          ? `A never waits for anything, so it would hold the desk forever. When its time slice runs out, the timer interrupt brings the CPU into the kernel, which puts A at the back of the run queue (A is still ready, not waiting) and runs ${nextWord(c)}. Preemption is what keeps one busy loop from freezing everything else on the machine.`
          : `This is the one-desk lesson. A calls read() for a part of the file that is not in RAM, so the driver asks the SSD and A has nothing to do until the data arrives. Sitting at the desk doing nothing would waste the CPU, so the kernel marks A as waiting, parks it on the device's wait queue and runs ${nextWord(c)}. Waiting is not computing: an SSD read takes far longer than a switch, so it pays to give the desk away.`),
        note: (c) => (c.load === "cpu"
          ? ["Interview detail", "A preempted thread stays runnable; a blocked thread is not runnable until an event (an interrupt, a lock release, a timer) wakes it. Only runnable threads compete for the CPU."]
          : ["Illustrative numbers", "SSD read ≈ 100 µs and context switch ≈ 2 µs are teaching numbers; real values vary widely by device, CPU and kernel. The point is the ratio: the wait is much longer than the switch."]),
      },
      {
        name: "Context switch",
        tag: "Mechanism",
        title: (c) => (c.next === "proc" ? "A process switch saves A's registers, loads the worker's page tables, then C's registers" : "A context switch saves A's registers to memory and loads B's"),
        copy: (c) => "A thread's live state sits in CPU registers: the program counter (the next instruction), the stack pointer (the top of its stack) and the general-purpose, flag and vector registers. To switch, kernel code saves A's registers into A's kernel memory, the bookmark in A's workbook, then loads the registers the next thread saved last time; once its program counter is restored, that thread continues at the exact instruction where it stopped. "
          + (c.next === "proc"
            ? "C belongs to another process, so the kernel also loads the worker's page-table root into the CPU (CR3 on x86); translations the TLB cached for train.py no longer apply, which is why a process switch costs more than a thread switch."
            : "B is in the same process, so the address space and page tables stay as they are: everything A and B share stays mapped and cached translations stay valid."),
        note: (c) => (c.next === "proc"
          ? ["Kernel docs", "PCID on x86 lets the kernel “skip flushing the entire TLB when switching page tables” by tagging entries per address space, which softens the cost of a process switch (PTI docs)."]
          : ["Illustrative numbers", "A context switch takes on the order of microseconds of CPU time, and the cache and TLB misses afterwards add more. Values vary by CPU and kernel; treat them as orders of magnitude."]),
      },
      {
        name: "Interrupt",
        tag: "Mechanism",
        title: (c) => (c.load === "cpu" ? "A timer interrupt hands control back to the kernel" : "The SSD's interrupt wakes A: waiting → ready"),
        copy: (c) => {
          const s = state(c);
          return c.load === "cpu"
            ? `With CPU-bound threads no device needs attention, but a timer interrupt keeps arriving. Each time, the kernel checks whether ${s.next} has used its slice; if so it puts ${s.next} back in the run queue and switches to ${s.run}. Interrupts are how the kernel regains control from user code that would otherwise never give it up.`
            : `The SSD copies the data into RAM by itself (DMA) and then raises an interrupt. The CPU stops ${s.run} between two instructions and jumps to the kernel's interrupt handler; the driver sees that A's read is complete, moves A from the wait queue to the run queue and returns, so ${s.run} carries on. A does not run at once: it is ready again and gets the CPU on a later turn. A network card raises the same kind of interrupt when a packet arrives for a socket a thread is waiting on.`;
        },
        note: ["Interview detail", "Drivers register handlers through the kernel's generic IRQ layer (request_irq(), or request_threaded_irq() to move slow work into a kernel thread). Handlers must be short, because they interrupt whatever was running."],
      },
      {
        name: "Virtual memory",
        tag: "Mechanism",
        title: "Every address is virtual: page tables map 4 KiB pages, and the TLB caches the answers",
        copy: (c) => "Programs never see physical RAM addresses. The CPU's MMU splits each virtual address into a page number and an offset (with 4 KiB pages the low 12 bits are the offset), looks the page up in the TLB, a small cache of recent translations, and on a miss walks the process's page tables in RAM. If the page is not mapped yet (first touch, or swapped out), the MMU raises a page fault: the kernel allocates or reads the page, fixes the table and retries the instruction. "
          + (c.next === "proc"
            ? "Thread C in the worker has its own page tables, so the same virtual address leads to a different physical page: that is how processes are kept apart."
            : "Threads A and B share one set of page tables, so the same address means the same byte to both: that is what sharing an address space means."),
        note: ["Kernel docs", "“Linux supports larger page sizes than the usual 4KB” (huge pages); fewer, larger pages mean fewer TLB misses for big working sets. The address in the card is an example."],
      },
      {
        name: "AI work",
        tag: "Why it matters",
        title: "A training job rides on all of this: loader waits, pinned copies and a kernel driver",
        copy: "Python threads cannot run Python code in parallel because of the GIL, so PyTorch's DataLoader with num_workers > 0 starts worker processes; each calls read() on dataset files and blocks while the SSD works, and the scheduler runs the main training loop meanwhile. Batches are copied into pinned (page-locked) host memory, which stays resident in RAM so the GPU can copy it directly; PyTorch notes that host-to-GPU copies “are much faster when they originate from pinned (page-locked) memory”. Every CUDA or ROCm call ends in the GPU driver, a kernel module (nvidia.ko, or amdgpu in the Linux tree) that user-space libraries reach through system calls such as ioctl().",
        note: ["Practical", "Too few workers and the GPU idles while workers wait on I/O. Too much pinned memory hurts the whole machine: NVIDIA calls pinned memory “a scarce resource”. cudaMemcpyAsync needs pinned memory to overlap copies with compute. num_workers=4 and the 90% GPU gauge are illustrative."],
      },
      {
        name: "Recap",
        tag: "Recap",
        title: "The OS shares one CPU safely and remembers where every thread stopped",
        copy: "A process is an address space with one or more threads, and a system call is the only door from user mode into the kernel. The scheduler moves threads between running, ready and waiting; a context switch saves and restores registers (plus the page tables when the next thread is in another process); interrupts let devices and timers bring the kernel back. Virtual memory gives each process its own view of RAM in 4 KiB pages, with the TLB keeping translation fast, and the same machinery carries an AI job from its data loader to the GPU driver. Click an object to revisit its step.",
        note: ["One-line pitch", "Waiting is not computing: the OS parks waiting threads, keeps the CPU busy with ready ones, and restores each thread exactly where it left off."],
      },
    ],
    status: (c) => {
      const s = state(c);
      return [
        "3 threads · 1 logical CPU",
        "A in read() · kernel mode",
        (c.load === "cpu" ? "CPU-bound" : "I/O-bound") + " · run queue B, C",
        c.load === "cpu" ? "A preempted · " + s.next + " runs" : "A waits on SSD · " + s.next + " runs",
        "Context switch A → " + s.next + (c.next === "proc" ? " · new page tables" : " · same page tables"),
        c.load === "cpu" ? "Timer interrupt · " + s.run + " runs" : "SSD interrupt · A ready",
        "Virtual → physical · 4 KiB pages",
        "DataLoader worker waits · GPU fed",
        "Recap · what the OS does",
      ][c.step];
    },
    draw: drawScene,
    readouts(c) {
      const s = state(c);
      const step = c.step;
      const io = c.load !== "cpu";
      const list = (a) => (a.length ? a.join(", ") : "empty");
      const running = [
        who("A"), "A · inside read()", who("A"), who(s.run), "A → " + s.next + " (switching)", who(s.run), who(s.run), "A · main loop", "A, B, C take turns",
      ][step];
      const queue = step < 2 ? "—" : step === 8 ? "ready threads" : list(s.queue);
      const waiting = step < 2 ? "—" : step === 8 ? "blocked threads" : s.wait.length ? s.wait.map((t) => t + (step === 7 ? " (dataset read)" : " (SSD read)")).join(", ") : "nobody";
      const mode = [
        "user", "user → kernel → user", io ? "user (short bursts)" : "user (full slices)", "kernel, then user", "kernel (switch code)", "kernel (interrupt handler)", "user", "user + kernel driver", "user ↔ kernel",
      ][step];
      const proc = PROC[s.run];
      const pt = step === 4 ? (c.next === "proc" ? "train.py's → worker's" : "train.py's (kept)") : step === 8 ? "one per process" : proc + "'s";
      const detail = [
        "train.py: threads A, B share 1 address space",
        "read() crosses into the kernel and returns",
        io ? "A bursts, then gives the CPU back" : "Timer ends A's slice; next ready thread runs",
        io ? "A blocked on the SSD; " + s.next + " dispatched" : "A preempted, still ready; " + s.next + " dispatched",
        c.next === "proc" ? "Save A · load page-table root · load C" : "Save A · load B · page tables unchanged",
        io ? "IRQ: driver moves A waiting → ready" : "IRQ: timer preempts " + s.next,
        "0x403123 → page 0x403, offset 0x123",
        "Workers block on read(); pinned buffer → GPU",
        "Process · syscall · scheduler · switch · IRQ · VM",
      ][step];
      return [
        ["Running", running, step === 4 ? "stop" : null],
        ["Run queue", queue],
        ["Waiting", waiting, s.wait.length && step >= 2 && step < 8 ? "stop" : null],
        ["CPU mode", mode],
        ["Page tables in use", pt],
        ["This step", detail, "log"],
      ];
    },
    quiz: [
      {
        q: "Thread A calls read() on a file that is not in RAM. What does the CPU do while the SSD works?",
        options: ["It runs another ready thread; A waits off the CPU until an interrupt makes it ready", "It spins on A until the data arrives, so nothing is lost", "It moves A's code onto the SSD controller to run there"],
        answer: 0,
        why: "A blocked thread is not runnable. The kernel parks it on the device's wait queue and the scheduler runs a ready thread; the SSD's interrupt later moves A back to the run queue.",
      },
      {
        q: "Which switch makes the CPU start using a different set of page tables?",
        options: ["Switching to a thread of another process", "Switching between two threads of the same process", "Returning from read() to the thread that called it"],
        answer: 0,
        why: "Threads of one process share one address space and its page tables. Only a switch into another process loads a new page-table root (CR3 on x86), which also makes old TLB entries useless unless they are tagged with a PCID.",
      },
    ],
    sources: [SRC.syscalls, SRC.read, SRC.pthreads, SRC.clone, SRC.sched, SRC.eevdf, SRC.cfs, SRC.irq, SRC.pageTables, SRC.mmConcepts, SRC.pti, SRC.pytorch, SRC.cudaBest, SRC.nvKernel, SRC.amdgpu, SRC.ioctl],
  };

  Object.assign(window.SystemsAnatomyMeta, {
    "os-basics": {
      minutes: 12, level: "Beginner",
      metrics: ["Running", "Run queue", "Waiting"],
      learn: [
        ["Program vs process vs thread", 0],
        ["How a system call crosses into the kernel and back", 1],
        ["Why a waiting thread gives the CPU away", 3],
        ["What a context switch saves and restores", 4],
        ["How page tables and the TLB translate addresses", 6],
      ],
      ideas: [
        "A process is an address space plus threads; each thread has its own program counter, registers and stack.",
        "A system call is the only way from user mode into the kernel, and it returns to the next line.",
        "Threads are running, ready or waiting; the scheduler picks the next ready thread for each CPU.",
        "Waiting is not computing: a blocked thread leaves the CPU to a ready one.",
        "A context switch saves the old thread's registers to memory and loads the next one's; another process also needs its page tables.",
        "An interrupt lets a device or the timer pull the kernel in; a finished I/O makes its thread ready again.",
        "Each process sees virtual addresses; page tables map 4 KiB pages and the TLB caches translations.",
        "Loader workers block on I/O, pinned memory feeds GPU copies, and the GPU driver is a kernel module.",
        "Processes, system calls, the scheduler, context switches, interrupts and virtual memory share one CPU safely.",
      ],
    },
  });
  Object.assign(lessonTraces, {
    "os-basics": [
      "spawn('python train.py')   # 1 process, threads A + B",
      "n = read(fd, buf, 4096)   # user → kernel → user",
      (c) => (c.load === "cpu" ? "while True: run(pick_next()) until slice_ends()" : "run(A) until A.blocks()   # short burst"),
      (c) => (c.load === "cpu" ? `timer → preempt(A); dispatch(${c.next === "proc" ? "C" : "B"})` : `read(fd, buf, n)   # A blocks → dispatch(${c.next === "proc" ? "C" : "B"})`),
      (c) => (c.next === "proc" ? "save(A.regs); load_page_table(worker); load(C.regs)" : "save(A.regs); load(B.regs)   # same page tables"),
      (c) => (c.load === "cpu" ? "irq(timer) → preempt(current); dispatch(next)" : "irq(ssd) → wake(A)   # waiting → ready"),
      "phys = page_table[vaddr >> 12] + (vaddr & 0xfff)",
      "DataLoader(ds, num_workers=4, pin_memory=True)",
      "spawn → syscall → schedule → switch → interrupt → translate",
    ],
  });
})();
