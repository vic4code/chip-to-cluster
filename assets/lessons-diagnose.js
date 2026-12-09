/* Diagnose and decide: decode a GPU product name, find where a GPU job waits, and choose an
   optimization by its trade-off. Package, board and rack drawings are simplified schematics (not to
   scale); spec figures come from the linked vendor pages. "Bites" scores, picks per goal and the
   worked timings are teaching judgement or illustrations and are labelled as such. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;
  const isoPt = (u, v, z = 0) => [...S.iso(u, v), z];
  const topOf = (b, dz = 0) => [b.x + b.w / 2, b.y + b.d / 2, b.h + dz];

  const SRC = {
    cudaGpus: ["NVIDIA · CUDA GPU compute capability", "https://developer.nvidia.com/cuda-gpus"],
    a100: ["NVIDIA · A100 (Ampere)", "https://www.nvidia.com/en-us/data-center/a100/"],
    l40s: ["NVIDIA · L40S (Ada Lovelace)", "https://www.nvidia.com/en-us/data-center/l40s/"],
    h100: ["NVIDIA · H100 Tensor Core GPU (SXM vs NVL)", "https://www.nvidia.com/en-us/data-center/h100/"],
    h200: ["NVIDIA · H200 (141 GB HBM3e)", "https://www.nvidia.com/en-us/data-center/h200/"],
    dgxH100: ["NVIDIA · DGX H100 user guide (2 × Xeon 8480C)", "https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html"],
    dgxB200: ["NVIDIA · DGX B200", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    dgxB300: ["NVIDIA · DGX B300 (Blackwell Ultra)", "https://www.nvidia.com/en-us/data-center/dgx-b300/"],
    gb200: ["NVIDIA · GB200 NVL72", "https://www.nvidia.com/en-us/data-center/gb200-nvl72/"],
    gb300: ["NVIDIA · GB300 NVL72", "https://www.nvidia.com/en-us/data-center/gb300-nvl72/"],
    vr: ["NVIDIA · Vera Rubin NVL72", "https://www.nvidia.com/en-us/data-center/vera-rubin-nvl72/"],
    rtxPro: ["NVIDIA · RTX PRO 6000 Blackwell", "https://www.nvidia.com/en-us/products/workstations/professional-desktop-gpus/rtx-pro-6000/"],
    nvlink: ["NVIDIA · NVLink bandwidth by generation", "https://www.nvidia.com/en-us/data-center/nvlink/"],
    hopperBlog: ["NVIDIA · Hopper architecture in depth (PCIe Gen5, NVLink 4)", "https://developer.nvidia.com/blog/nvidia-hopper-architecture-in-depth/"],
    ultraBlog: ["NVIDIA · Inside Blackwell Ultra (PCIe Gen6, NVLink 5)", "https://developer.nvidia.com/blog/inside-nvidia-blackwell-ultra-the-chip-powering-the-ai-factory-era/"],
    supernic: ["NVIDIA · ConnectX-8 SuperNIC (800 Gb/s)", "https://www.nvidia.com/en-us/networking/products/ethernet/supernic/"],
    mi300x: ["AMD · Instinct MI300X", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
    mi300a: ["AMD · Instinct MI300A APU", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300a.html"],
    mi325x: ["AMD · Instinct MI325X", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi325x.html"],
    mi350x: ["AMD · Instinct MI350X", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi350x.html"],
    mi355x: ["AMD · Instinct MI355X", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    mi400: ["AMD · Instinct MI400 series and Helios", "https://www.amd.com/en/products/accelerators/instinct/mi400.html"],
    mi455x: ["AMD · Instinct MI455X", "https://www.amd.com/en/products/accelerators/instinct/mi400/mi455x.html"],
    mi430x: ["AMD · Instinct MI430X", "https://www.amd.com/en/products/accelerators/instinct/mi400/mi430x.html"],
    cdna3: ["AMD · CDNA 3 white paper", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-3-white-paper.pdf"],
    cdna4: ["AMD · CDNA 4 white paper (MI350X air, MI355X liquid)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/white-papers/amd-cdna-4-architecture-whitepaper.pdf"],
    mi300xDs: ["AMD · MI300X data sheet (7 × 128 GB/s links)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300x-data-sheet.pdf"],
    mi300aDs: ["AMD · MI300A data sheet (El Capitan)", "https://www.amd.com/content/dam/amd/en/documents/instinct-tech-docs/data-sheets/amd-instinct-mi300a-data-sheet.pdf"],
    archSpecs: ["AMD ROCm · GPU hardware specifications (gfx942, gfx950)", "https://rocm.docs.amd.com/en/latest/reference/gpu-arch-specs.html"],
    hipHw: ["AMD HIP · Hardware implementation (CDNA vs RDNA)", "https://rocm.docs.amd.com/projects/HIP/en/latest/understand/hardware_implementation.html"],
    epyc: ["AMD · EPYC 9005 series", "https://www.amd.com/en/products/processors/server/epyc/9005-series.html"],
    pollara: ["AMD · Pensando Pollara 400 product brief", "https://www.amd.com/content/dam/amd/en/documents/pensando-technical-docs/product-briefs/pollara-product-brief.pdf"],
    gaudiArch: ["Intel Gaudi · Architecture overview (Gaudi 3)", "https://docs.habana.ai/en/latest/Gaudi_Overview/Gaudi_Architecture.html"],
    gaudiPt: ["Intel Gaudi · Getting started with PyTorch (device 'hpu')", "https://docs.habana.ai/en/latest/PyTorch/Getting_Started_with_PyTorch_and_Gaudi/Getting_Started_with_PyTorch.html"],
    gaudiSmi: ["Intel Gaudi · hl-smi", "https://docs.habana.ai/en/latest/Management_and_Monitoring/Embedded_System_Tools_Guide/System_Management_Interface_Tool.html"],
    gaudiMatrix: ["Intel Gaudi · Support matrix (HL-325L, HL-338A)", "https://docs.habana.ai/en/latest/Support_Matrix/Support_Matrix.html"],
    intcXeonGaudi: ["Intel · Xeon 6 and Gaudi 3 launch", "https://www.intc.com/news-events/press-releases/detail/1713/intel-unveils-next-generation-ai-solutions-with-the-launch"],
    intcXeon6: ["Intel · Xeon 6 E-core and P-core", "https://www.intc.com/news-events/press-releases/detail/1697/intel-accelerates-ai-everywhere-at-computex-2024-redefines"],
    intcGpuD: ["Intel · GPU D-series (Crescent Island) at OCP 2026", "https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era"],
    intc10k24: ["Intel · FY2024 10-K (Falcon Shores, Jaguar Shores)", "https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000009/intc-20241228.htm"],
    intc10k25: ["Intel · FY2025 10-K (Jaguar Shores, Crescent Island)", "https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-26-000011/intc-20251227.htm"],
    nsys: ["NVIDIA · Nsight Systems user guide", "https://docs.nvidia.com/nsight-systems/UserGuide/index.html"],
    ncu: ["NVIDIA · Nsight Compute profiling guide (roofline)", "https://docs.nvidia.com/nsight-compute/ProfilingGuide/index.html"],
    rocprofSys: ["AMD · ROCm Systems Profiler (rocprof-sys)", "https://rocm.docs.amd.com/projects/rocprofiler-systems/en/latest/"],
    rocprofv3: ["AMD · Using rocprofv3", "https://rocm.docs.amd.com/projects/rocprofiler-sdk/en/latest/how-to/using-rocprofv3.html"],
    rocprofCompute: ["AMD · ROCm Compute Profiler (rocprof-compute)", "https://rocm.docs.amd.com/projects/rocprofiler-compute/en/latest/"],
    nvsmi: ["NVIDIA · nvidia-smi (clocks event reasons)", "https://docs.nvidia.com/deploy/nvidia-smi/index.html"],
    amdsmi: ["AMD · amd-smi CLI (metric, topology)", "https://rocm.docs.amd.com/projects/amdsmi/en/latest/how-to/amdsmi-cli-tool.html"],
    iostat: ["Linux man page · iostat", "https://man7.org/linux/man-pages/man1/iostat.1.html"],
    ncclTests: ["NVIDIA · nccl-tests", "https://github.com/NVIDIA/nccl-tests"],
    rcclTests: ["AMD · rccl-tests", "https://github.com/ROCm/rccl-tests"],
    cudaGraphs: ["PyTorch · CUDA Graphs (reduced CPU overhead)", "https://docs.pytorch.org/docs/stable/notes/cuda.html"],
    hipGraph: ["AMD HIP · HIP graphs", "https://rocm.docs.amd.com/projects/HIP/en/latest/how-to/hip_runtime_api/hipgraph.html"],
    dataloader: ["PyTorch · DataLoader (workers, pinned memory)", "https://docs.pytorch.org/docs/stable/data.html"],
    flash: ["Dao et al. · FlashAttention (arXiv 2205.14135)", "https://arxiv.org/abs/2205.14135"],
    paged: ["Kwon et al. · PagedAttention / vLLM (arXiv 2309.06180)", "https://arxiv.org/abs/2309.06180"],
    vllmKv: ["vLLM · Quantized KV cache (FP8)", "https://docs.vllm.ai/en/latest/features/quantization/quantized_kvcache.html"],
    mmGuide: ["NVIDIA · Matrix multiplication performance guide", "https://docs.nvidia.com/deeplearning/performance/dl-performance-matrix-multiplication/index.html"],
    hipblaslt: ["AMD · hipBLASLt", "https://rocm.docs.amd.com/projects/hipBLASLt/en/latest/"],
    cublas: ["NVIDIA · cuBLAS and cuBLASLt", "https://docs.nvidia.com/cuda/cublas/index.html"],
    ddp: ["PyTorch · DistributedDataParallel (gradient buckets)", "https://docs.pytorch.org/docs/stable/notes/ddp.html"],
    zero: ["Rajbhandari et al. · ZeRO (arXiv 1910.02054)", "https://arxiv.org/abs/1910.02054"],
    fsdp: ["PyTorch · FullyShardedDataParallel", "https://docs.pytorch.org/docs/stable/fsdp.html"],
    ckpt: ["PyTorch · Activation checkpointing", "https://docs.pytorch.org/docs/stable/checkpoint.html"],
    chen: ["Chen et al. · Sublinear memory cost (arXiv 1604.06174)", "https://arxiv.org/abs/1604.06174"],
  };

  /* ====================================================== A · Decode a GPU product name */
  const VEND = { nvidia: "NVIDIA", amd: "AMD", intel: "Intel" };
  const PN_STEPS = ["Family", "Architecture", "Suffix", "Memory", "CPU + GPU", "System", "Software ID", "Recap"];
  // Product lines drawn in step 1: [front label lines, top label].
  const LINES = {
    nvidia: [[["Data center"], "Tensor Core"], [["RTX PRO"], "workstation"], [["GeForce"], "gaming"]],
    amd: [[["Instinct"], "CDNA"], [["Radeon"], "RDNA"], [["EPYC"], "server CPU"]],
    intel: [[["Gaudi"], "accelerator"], [["GPU", "D-series"], "Xe3P"], [["Xeon"], "server CPU"]],
  };
  // What sits on the board in the package schematic.
  const KIND = {
    h100: { dies: ["GH100"], hbm: 6, ghost: 5, cpu: "Xeon", link: "NVLink 4" },
    gb: { dies: ["GPU", "GPU"], hbm: 8, cpu: "Grace", link: "NVLink 5" },
    mi300x: { dies: ["8 XCDs"], hbm: 8, cpu: "host CPU", link: "Infinity Fabric" },
    mi355x: { dies: ["8 XCDs"], hbm: 8, cpu: "host CPU", link: "Infinity Fabric", cold: true },
    apu: { dies: ["CPU", "GPU"], cpuDie: true, hbm: 8, cpu: null, link: "Infinity Fabric" },
    gaudi: { dies: ["die", "die"], hbm: 8, cpu: "Xeon", link: "24 × 200GbE" },
    dgx: { dies: ["B200"], hbm: 8, cpu: "2× Xeon", link: "NVLink 5" },
  };
  const ZONE_WIDE = { x: 20, y: 20, w: 440, d: 260 };
  const ZONE_PKG = { x: 180, y: 20, w: 280, d: 260 };

  const PN = {
    nvidia: [
      {
        view: "lines", plate: ["NVIDIA", "H100", "Tensor Core GPU"], hi: [2],
        product: "NVIDIA H100 Tensor Core GPU", seg: "Tensor Core GPU", mean: "Data-center GPU line",
        cmp: "RTX PRO 6000: workstation · GeForce: gaming", check: "The line decides memory, links and support",
        pill: ["A100 · H100 · B200 · GB300", "HBM + NVLink, in servers"],
        title: "The first words tell you the market",
        copy: "NVIDIA sells three GPU lines that share architectures but not markets. Data-center Tensor Core GPUs (A100, H100, B200) carry HBM and NVLink and ship in servers; RTX PRO workstation cards such as the RTX PRO 6000 Blackwell carry 96 GB of GDDR7; GeForce is the gaming line. Name the line first: it tells a customer which memory, links and support model they are buying.",
      },
      {
        view: "board", kind: "h100", focus: "die", plate: ["H", "100"], hi: [0],
        product: "H100", seg: "H", mean: "H = Hopper architecture",
        cmp: "A100 = Ampere · B200 = Blackwell · L40S = Ada", check: "The digits only separate models",
        pill: ["Hopper: one GH100 die", "the letter = generation"], at: "die",
        title: "The leading letter is the architecture",
        copy: "NVIDIA's data-center names lead with the architecture: A100 is Ampere, H100 and H200 are Hopper, B200 is Blackwell, B300 is Blackwell Ultra, and Vera Rubin comes next. The rule has exceptions: L40S starts with L but is an Ada Lovelace part. The architecture fixes the instruction set, the number formats the Tensor Cores support and the NVLink generation, so decode it before comparing any other number.",
      },
      {
        view: "board", kind: "h100", focus: "form", form: "nvidia", plate: ["H100", "SXM"], hi: [1],
        product: "H100 SXM", seg: "SXM", mean: "SXM = server module",
        cmp: "H100 NVL: PCIe card, 600 GB/s NVLink bridge", check: "Same chip, different power and links",
        pill: ["H100 SXM module", "up to 700 W · 900 GB/s"], at: "pkg", pill2: ["H100 NVL · PCIe card", "350–400 W · 600 GB/s"],
        title: "The suffix tells you the form factor",
        copy: "H100 SXM is a module that mounts on an HGX baseboard, rated up to 700 W with 900 GB/s of NVLink to the other GPUs. H100 NVL is a dual-slot, air-cooled PCIe card (350–400 W, 94 GB) whose NVLink bridge gives 600 GB/s. A changed number can also mean a new tier: B300 is Blackwell Ultra, not just a faster B200.",
      },
      {
        view: "board", kind: "h100", focus: "hbm", plate: ["H100", "80GB", "HBM3"], hi: [1, 2],
        product: "H100 SXM · 80 GB", seg: "80GB HBM3", mean: "Capacity + memory type",
        cmp: "H200: 141 GB HBM3e · RTX PRO 6000: 96 GB GDDR7", check: "Capacity is on the spec label",
        pill: ["5 × 16 GB HBM3 stacks", "3.35 TB/s"], at: "hbm",
        title: "Memory is on the label, not in the name",
        copy: "Capacity and memory type live on the spec sheet: H100 SXM has 80 GB of HBM3 at 3.35 TB/s, built from five 16 GB stacks beside the die (one of six sites is empty). H200 keeps the Hopper chip but carries 141 GB of HBM3e at 4.8 TB/s, so 'H200' is really a memory upgrade. The RTX PRO 6000 Blackwell uses 96 GB of GDDR7 instead of HBM.",
      },
      {
        view: "board", kind: "gb", focus: "cpu", zone: "superchip", plate: ["G", "B", "200"], hi: [0],
        product: "GB200 superchip", seg: "G", mean: "G = Grace CPU attached",
        cmp: "DGX H100: 2 × Xeon 8480C · DGX B200: 2 × Xeon Platinum 8570", check: "1 Grace CPU per 2 Blackwell GPUs",
        pill: ["1 Grace + 2 Blackwell", "372 GB HBM3E (2 GPUs)"], at: "cpu",
        title: "A leading G means a Grace CPU is built in",
        copy: "GB200 is a superchip, not a single GPU: one Grace CPU connected to two Blackwell GPUs, with 372 GB of HBM3E across the two GPUs. CPU and GPUs ship as one unit, which is how NVIDIA builds its rack-scale systems. Classic DGX boxes use x86 hosts instead: DGX H100 has two Intel Xeon 8480C CPUs and DGX B200 two Xeon Platinum 8570.",
      },
      {
        view: "rack", plate: ["GB200", "NVL72"], hi: [1],
        product: "GB200 NVL72", seg: "NVL72", mean: "72 GPUs, one NVLink domain",
        cmp: "Vera Rubin NVL72: 72 Rubin GPUs + 36 Vera CPUs", check: "DGX = NVIDIA system · HGX = GPU board",
        pill: ["72 GPUs + 36 Grace CPUs", "130 TB/s NVLink"], slabs: [["Compute", "trays"], ["NVLink", "switches"], ["Compute", "trays"]],
        title: "NVL plus a number counts the GPUs in one NVLink domain",
        copy: "GB200 NVL72 is a liquid-cooled rack: 36 Grace CPUs and 72 Blackwell GPUs joined by NVLink switches into one 72-GPU domain with 130 TB/s of NVLink bandwidth. Vera Rubin NVL72 keeps the shape with 72 Rubin GPUs, 36 Vera CPUs and the NVLink 6 switch. DGX names NVIDIA's own complete systems; HGX names the GPU baseboard that partners build servers around.",
      },
      {
        view: "board", kind: "h100", focus: "isa", isa: "sm_90", plate: ["H100", "→ CC 9.0"], hi: [1],
        product: "H100", seg: "CC 9.0", mean: "CUDA target: sm_90",
        cmp: "A100 8.0 · L40S 8.9 · B200 10.0 · B300 10.3", check: "Build for each compute capability",
        pill: ["Compiler sees CC 9.0", "not the name 'H100'"], at: "isa",
        title: "The compiler sees a number, not the name",
        copy: "CUDA identifies each GPU by its compute capability: A100 is 8.0, L40S 8.9, H100 and H200 9.0, B200 and GB200 10.0, B300 and GB300 10.3, and the RTX PRO 6000 Blackwell 12.0. Build flags such as -arch=sm_90 name that number. Two Blackwell products can therefore be different compiler targets, so check that a library ships code for the exact capability before a migration.",
      },
      {
        view: "board", kind: "gb", focus: "all", isa: "CC 10.3", plate: ["G", "B300", "NVL72"], hi: [0, 1, 2],
        product: "GB300 NVL72", seg: "every slot", mean: "",
        rows: ["G = Grace CPU (36 per rack)", "B300 = Blackwell Ultra GPU", "NVL72 = 72-GPU NVLink rack", "CUDA target: CC 10.3"],
        cmp: "Same questions decode H100 SXM or GB200", check: "Line · architecture · variant · system",
        title: "Decode GB300 NVL72 slot by slot",
        copy: "Read left to right: G means each superchip carries a Grace CPU, B300 means Blackwell Ultra GPUs, and NVL72 means 72 of them share one NVLink domain with 36 Grace CPUs. The spec label adds memory and power, and the compiler sees compute capability 10.3. The same four questions (line, architecture, variant, system) decode any NVIDIA name.",
      },
    ],
    amd: [
      {
        view: "lines", plate: ["AMD", "Instinct", "MI300X"], hi: [1],
        product: "AMD Instinct MI300X", seg: "Instinct", mean: "Data-center accelerator line",
        cmp: "Radeon: RDNA graphics · EPYC: server CPU", check: "Instinct = CDNA architecture",
        pill: ["Instinct · CDNA", "MI300X · MI355X · MI455X"],
        title: "The first words tell you the market",
        copy: "AMD splits its lines by job. Instinct accelerators use the CDNA architecture, which AMD built for HPC and machine learning; Radeon graphics cards use RDNA, tuned for graphics and lower-latency compute; EPYC is the server CPU family (5th Gen 'Turin', up to 192 cores). In an AI server, Instinct GPUs do the matrix math while a host CPU such as EPYC feeds them.",
      },
      {
        view: "board", kind: "mi300x", focus: "die", plate: ["MI", "300", "X"], hi: [1],
        product: "MI300X", seg: "300", mean: "MI300 series = CDNA 3",
        cmp: "MI350 series = CDNA 4 · MI455X = CDNA 5", check: "MI325X is still MI300 series",
        pill: ["CDNA 3: 8 XCD chiplets", "304 compute units"], at: "die",
        title: "The hundreds digit is the generation",
        copy: "The hundreds digit of an Instinct name marks the generation: the MI300 series is CDNA 3, the MI350 series CDNA 4, and the MI400 series (for example MI455X) CDNA 5. The digits after it pick a model inside the generation, so MI325X is still a CDNA 3 part, with 256 GB of HBM3E. MI300X itself is built from eight compute chiplets (XCDs) with 304 compute units in total.",
      },
      {
        view: "board", kind: "mi355x", focus: "form", form: "amd", plate: ["MI", "355", "X"], hi: [1, 2],
        product: "MI355X", seg: "355 · X", mean: "X = GPU · 355 = liquid SKU",
        cmp: "MI350X: 1000 W air · MI355X: 1400 W liquid", check: "Same 288 GB, different cooling",
        pill: ["MI355X · 1400 W", "direct liquid cooling"], at: "pkg", pill2: ["MI350X · 1000 W", "air-cooled"],
        title: "The suffix and last digit tell you GPU vs APU and cooling",
        copy: "X marks a discrete GPU and A an APU, a CPU and GPU in one package (step 5). Inside the MI350 series, MI350X is a 1000 W air-cooled GPU and MI355X a 1400 W direct-liquid-cooled GPU; both carry 288 GB of HBM3E at 8 TB/s. The higher power limit buys more peak math, 2.5 versus 2.3 PFLOPs of dense BF16, if the data center can cool it.",
      },
      {
        view: "board", kind: "mi300x", focus: "hbm", plate: ["MI300X", "192GB", "HBM3"], hi: [1, 2],
        product: "MI300X · 192 GB", seg: "192GB HBM3", mean: "Capacity + memory type",
        cmp: "MI325X 256 GB · MI355X 288 GB · MI455X 432 GB HBM4", check: "More stacks: more GB and TB/s",
        pill: ["8 HBM3 stacks × 24 GB", "5.3 TB/s"], at: "hbm",
        title: "Memory is on the label, not in the name",
        copy: "Instinct capacity grows each generation: MI300X carries 192 GB of HBM3 (eight 24 GB stacks, 5.3 TB/s), MI325X 256 GB of HBM3E, MI350X and MI355X 288 GB of HBM3E at 8 TB/s, and MI455X 432 GB of HBM4 in 12 stacks at 23.3 TB/s. Capacity decides how many GPUs a model needs; bandwidth decides how fast decode can stream the weights.",
      },
      {
        view: "board", kind: "apu", focus: "cpu", zone: "one APU", zoneBox: ZONE_PKG, plate: ["MI", "300", "A"], hi: [2],
        product: "MI300A APU", seg: "A", mean: "A = APU: CPU + GPU",
        cmp: "MI300X: GPU only, needs a host CPU", check: "Powers El Capitan at LLNL",
        pill: ["24 Zen 4 cores + 228 CUs", "share 128 GB HBM3"], at: "cpuDie",
        title: "A means CPU and GPU share one package",
        copy: "MI300A has six GPU compute dies (228 CUs) instead of eight and adds 24 Zen 4 CPU cores in the same package, all sharing one 128 GB pool of HBM3. Because CPU and GPU address the same memory, data does not have to be copied between a host and a device. MI300A mounts in an SH5 socket and powers the El Capitan supercomputer at Lawrence Livermore National Laboratory.",
      },
      {
        view: "rack", plate: ["Helios", "72 × MI455X"], hi: [0],
        product: "Helios rack", seg: "Helios", mean: "Rack: 72 MI455X / MI450X",
        cmp: "MI430X: MI400 part for sovereign AI and HPC", check: "Scale-up over UALink over Ethernet",
        pill: ["72 MI455X GPUs", "31 TB HBM4 per rack"], slabs: [["MI455X", "trays"], ["Scale-up", "switches"], ["MI455X", "trays"]],
        title: "Helios is the rack-scale name",
        copy: "Helios is AMD's rack-scale system: 72 MI455X or MI450X GPUs in one scale-up domain. Each MI455X is an Enhanced Accelerator Module (EAM) with 432 GB of HBM4 and 3.6 TB/s of bidirectional scale-up bandwidth over UALink over Ethernet (UALoE). Its sibling MI430X targets sovereign AI and HPC, with up to 288 TFLOPs of FP64.",
      },
      {
        view: "board", kind: "mi300x", focus: "isa", isa: "gfx942", plate: ["MI300X", "→ gfx942"], hi: [1],
        product: "MI300X", seg: "gfx942", mean: "ROCm target: gfx942",
        cmp: "MI300A, MI325X: gfx942 · MI350X, MI355X: gfx950", check: "Ship gfx950 code before MI355X",
        pill: ["Compiler sees gfx942", "not the name 'MI300X'"], at: "isa",
        title: "The compiler sees a gfx ID, not the name",
        copy: "ROCm names the instruction set with an LLVM target ID. MI300X, MI300A and MI325X share gfx942; MI350X and MI355X are gfx950. Kernels, wheels and containers are compiled per target (for example --offload-arch=gfx942), so before moving a customer to MI355X, check that every library they use ships gfx950 code.",
      },
      {
        view: "board", kind: "mi355x", focus: "all", isa: "gfx950", plate: ["Instinct", "MI", "355", "X"], hi: [0, 1, 2, 3],
        product: "Instinct MI355X", seg: "every slot", mean: "",
        rows: ["Instinct = CDNA data center", "355 = MI350 series, CDNA 4", "X = GPU · 1400 W liquid", "288 GB HBM3E · 8 TB/s", "ROCm target: gfx950"],
        cmp: "MI455X: MI400 series, CDNA 5, 432 GB HBM4", check: "Line · generation · variant · target",
        title: "Decode Instinct MI355X slot by slot",
        copy: "Read MI355X left to right: Instinct is the CDNA data-center line, 35x the MI350 series (CDNA 4), the final 5 the 1400 W liquid-cooled model, and X a discrete GPU rather than an APU. The label adds 288 GB of HBM3E at 8 TB/s, and the compiler sees gfx950. The same slots decode MI455X: MI400 series, CDNA 5, 432 GB of HBM4.",
      },
    ],
    intel: [
      {
        view: "lines", plate: ["Intel", "Gaudi", "3"], hi: [1],
        product: "Intel Gaudi 3", seg: "Gaudi", mean: "AI accelerator line",
        cmp: "Xeon: server CPU · GPU D-series: inference GPU", check: "Jaguar Shores: next GPU architecture",
        pill: ["Gaudi 3 · 128 GB HBM2e", "24 × 200 Gb Ethernet"],
        title: "The first words tell you the market",
        copy: "Intel's AI portfolio has three names to know. Gaudi is the AI accelerator line (Gaudi 3 today); Xeon is the server CPU family, which also hosts many NVIDIA and AMD GPU servers; and Intel GPU D-series (code-named Crescent Island) is a new data-center GPU for inference, with customer sampling underway. Intel's filings name Jaguar Shores as its next-generation GPU architecture.",
      },
      {
        view: "board", kind: "gaudi", focus: "die", plate: ["Gaudi", "3"], hi: [1],
        product: "Gaudi 3", seg: "3", mean: "Third Gaudi generation",
        cmp: "GPU D-series: Xe3P architecture", check: "Gaudi uses MME + TPC engines",
        pill: ["2 compute dies:", "8 MME + 64 TPC"], at: "die",
        title: "A plain number counts the generation",
        copy: "Gaudi counts generations with a plain number: Gaudi 2, then Gaudi 3. Gaudi 3 has two compute dies holding 8 matrix multiplication engines (MME) for matrix math and 64 programmable tensor processor cores (TPC) for everything else. Intel's newer GPU D-series is built on a different architecture (Xe3P), so treat it as a separate product line, not as Gaudi 4.",
      },
      {
        view: "board", kind: "gaudi", focus: "form", form: "intel", plate: ["Xeon", "6", "P-cores"], hi: [2],
        product: "Xeon 6 with P-cores", seg: "P-cores", mean: "Core type: P or E",
        cmp: "Xeon 6 E-core (Sierra Forest): core density", check: "DGX B300 host: Xeon 6776P",
        pill: ["P-cores: Granite Rapids", "for AI and HPC work"], at: "alt", pill2: ["E-cores: Sierra Forest", "density, perf per watt"], pill2At: "pkg",
        title: "For Xeon the variant is the core type",
        copy: "Xeon 6 comes in two core types. Xeon 6 with Efficient-cores (code-named Sierra Forest) aims at core density and performance per watt; Xeon 6 with Performance-cores (Granite Rapids) aims at AI and HPC work. GPU servers often use P-core parts as hosts: NVIDIA's DGX B300 lists Intel Xeon 6776P processors.",
      },
      {
        view: "board", kind: "gaudi", focus: "hbm", plate: ["Gaudi 3", "128GB", "HBM2e"], hi: [1, 2],
        product: "Gaudi 3 · 128 GB", seg: "128GB HBM2e", mean: "Capacity + memory type",
        cmp: "GPU D-series: up to 480 GB LPDDR5X, 1.5 TB/s", check: "HBM: bandwidth · LPDDR: capacity",
        pill: ["8 HBM2e chips · 128 GB", "3.7 TB/s"], at: "hbm",
        title: "Memory is on the label, not in the name",
        copy: "Gaudi 3 carries eight HBM2e chips: 128 GB at 3.7 TB/s, next to its two compute dies. Intel GPU D-series makes the opposite trade: up to 480 GB of LPDDR5X on partner-built cards (160 GB on Intel's own PCIe card) at 1.5 TB/s within a 350 W envelope, betting that inference needs capacity more than peak bandwidth. Read both numbers, capacity and TB/s, before comparing with an H200 or an MI325X.",
      },
      {
        view: "board", kind: "dgx", focus: "cpu", zone: "one node", plate: ["Xeon", "Platinum", "8570"], hi: [0],
        product: "Xeon Platinum 8570", seg: "Xeon", mean: "Host CPU in DGX B200",
        cmp: "DGX H100: 2 × Xeon 8480C (56 cores each)", check: "Intel: 73% of GPU servers use Xeon",
        pill: ["2 × Xeon Platinum 8570", "112 cores host 8 GPUs"], at: "cpu",
        title: "Intel's CPU is often the host next to someone's GPU",
        copy: "Intel's biggest role in many AI servers is the host CPU: Intel says 73% of GPU-accelerated servers use Xeon as the host. NVIDIA's DGX H100 has two Xeon 8480C CPUs (56 cores each) and DGX B200 two Xeon Platinum 8570 (112 cores total). The host loads and tokenizes data, launches kernels and drives the network cards, so a weak host can starve fast GPUs.",
      },
      {
        view: "rack", plate: ["Gaudi 3", "24 × 200GbE"], hi: [1],
        product: "Gaudi 3 system", seg: "24 × 200GbE", mean: "Ethernet ports on the chip",
        cmp: "NVIDIA: NVLink switch · AMD: UALink over Ethernet", check: "Scale with standard Ethernet switches",
        pill: ["24 × 200 Gb RDMA ports", "on every Gaudi 3"], slabs: [["Gaudi 3", "servers"], ["Ethernet", "switches"], ["Gaudi 3", "servers"]],
        title: "The system is built from Ethernet",
        copy: "Gaudi 3 builds its network into the accelerator: 24 RDMA ports at 200 Gb/s each, running over standard Ethernet. Servers and racks therefore scale with ordinary Ethernet switches instead of a proprietary GPU switch. For the GPU D-series, Intel showed new Xeon-based rack designs at the 2026 OCP Global Summit.",
      },
      {
        view: "board", kind: "gaudi", focus: "isa", isa: "hpu", plate: ["Gaudi 3", "→ hpu"], hi: [1],
        product: "Gaudi 3", seg: "hpu", mean: "PyTorch device: 'hpu'",
        cmp: "hl-smi plays the role of nvidia-smi / amd-smi", check: "Boards: HL-325L, HL-338A",
        pill: ["torch.device('hpu')", "compile: hpu_backend"], at: "isa",
        title: "Software sees device 'hpu', not the name",
        copy: "On Gaudi, PyTorch addresses the accelerator as device 'hpu' (torch.device('hpu')), and torch.compile uses the 'hpu_backend'. Monitoring uses hl-smi, the counterpart of nvidia-smi and amd-smi. Firmware tables list Gaudi 3 boards by model numbers such as HL-325L and HL-338A, which is what you will see in an inventory.",
      },
      {
        view: "board", kind: "gaudi", focus: "all", isa: "hpu", plate: ["Intel", "Gaudi", "3"], hi: [0, 1, 2],
        product: "Intel Gaudi 3", seg: "every slot", mean: "",
        rows: ["Gaudi = AI accelerator line", "3 = third generation", "128 GB HBM2e · 3.7 TB/s", "24 × 200 Gb Ethernet ports", "PyTorch device: hpu"],
        cmp: "Roadmap: GPU D-series, Jaguar Shores", check: "Line · generation · memory · network",
        title: "Decode Intel Gaudi 3 slot by slot",
        copy: "Read Intel Gaudi 3 the same way: Gaudi is the accelerator line and 3 the generation; the label adds 128 GB of HBM2e at 3.7 TB/s and 24 Ethernet ports at 200 Gb/s, and software sees device 'hpu'. Next to it in the rack, Xeon is the host CPU, while the GPU D-series and Jaguar Shores are Intel's GPU roadmap.",
      },
    ],
  };
  // Worksheet: the slots decoded so far (one row per step, the current one highlighted).
  // Each value names the example product it was read from, because the examples change between steps.
  const DECODE = {
    nvidia: [["Line", "data center GPU"], ["Architecture", "H100 → Hopper"], ["Variant", "H100 SXM → module"], ["Memory", "H100 → 80 GB"], ["CPU", "GB200 → Grace"], ["System", "GB200 NVL72"], ["Compiler", "H100 → CC 9.0"]],
    amd: [["Line", "Instinct (CDNA)"], ["Architecture", "MI300 → CDNA 3"], ["Variant", "MI355X → X = GPU"], ["Memory", "MI300X → 192 GB"], ["CPU", "MI300A → APU"], ["System", "Helios rack"], ["Compiler", "MI300X → gfx942"]],
    intel: [["Line", "Gaudi"], ["Architecture", "Gaudi 3 → 3rd gen"], ["Variant", "Xeon 6 → P or E"], ["Memory", "Gaudi 3 → 128 GB"], ["CPU", "Xeon host"], ["System", "24 × 200GbE"], ["Compiler", "Gaudi 3 → hpu"]],
  };
  const CAPACITY = { nvidia: 80, amd: 192, intel: 128 };
  const POWER = { nvidia: [700, "700 W · H100 SXM"], amd: [1400, "1400 W · MI355X"] };
  const PN_NOTES = [
    ["Interview tip", "When a customer names a part, repeat it back as line + generation + variant: 'an MI355X, so CDNA 4, liquid-cooled, 288 GB'. It shows you can read a quote correctly."],
    ["Watch out", "Letters are conventions, not laws: L40S is Ada, not a new 'L' architecture. Confirm the architecture on the vendor page."],
    ["Schematic", "Package, card and core drawings are simplified schematics; counts and shapes are not to scale."],
    ["Capacity vs bandwidth", "Capacity (GB) decides whether the model and KV cache fit; bandwidth (TB/s) caps decode speed. The previous lesson compared capacity across generations."],
    ["Why it matters", "A built-in CPU changes the memory path: CPU and GPU share memory or a fast chip-to-chip link instead of PCIe."],
    ["Simplified rack", "Tray order and counts in the rack drawing are schematic."],
    ["Migration check", "List every compiled dependency and the targets it ships (CUDA compute capabilities or gfx IDs) before promising a customer a hardware move."],
    ["Recipe", "Line → architecture → variant → memory → CPU → system → compiler target. Seven questions decode any accelerator name."],
  ];

  // u0 is the centre, or the left edge when left is true (wide layout keeps the top-right corner free).
  function plate(p, segs, hi, u0, v0, left) {
    const s = p.sz(14);
    const h = Math.round(s * 1.7), gap = 6;
    const widths = segs.map((t) => Math.round(t.length * s * 0.62 + s * 1.3 + 8));
    const total = widths.reduce((a, b) => a + b, 0) + gap * (segs.length - 1);
    let x = left ? u0 : u0 - total / 2;
    segs.forEach((t, i) => {
      p.rect({ key: "pn-seg" + i, x, y: v0, w: widths[i], h, tone: hi.includes(i) ? "active" : "base", text: t, fs: 14 });
      x += widths[i] + gap;
    });
    return { total, h, s };
  }
  function textRows(p, rows, u0, v0, s, keyBase, tone, left) {
    const h = Math.round(s * 1.7);
    const w = Math.round(Math.max(...rows.map((r) => r.length)) * s * 0.62 + s * 1.3 + 8);
    rows.forEach((t, i) => p.rect({ key: keyBase + i, x: left ? u0 : u0 - w / 2, y: v0 + i * (h + 6), w, h, tone, text: t, fs: 14 }));
  }

  // Each product line as the object it sells: a data-center board, a workstation or gaming card, a CPU.
  const LINE_KIND = { "Data center": "gpu-board", Instinct: "gpu-board", Gaudi: "gpu-board", EPYC: "chip", Xeon: "chip" };
  function drawLines(p, c) {
    LINES[c.vendor].forEach(([label, top], i) => {
      const kind = LINE_KIND[label[0]] ?? "gpu-card";
      // Laid out left to right on screen (x up, y down by the same step) so the name pills have room.
      // Phones stack them top to bottom instead.
      const x0 = p.narrow ? i * 280 - 160 : i * 160 - 40, y0 = p.narrow ? i * 200 - 120 : -i * 160;
      const box = kind === "gpu-card" ? { x: x0, y: y0 + 120, w: 160, d: 40, h: 36 } : kind === "chip" ? { x: x0 + 40, y: y0 + 80, w: 80, d: 80, h: 24 } : { x: x0, y: y0 + 40, w: 160, d: 120, h: 36 };
      p.sprite({ key: "pn-line" + i, kind, ...box, z: 0, tone: i === 0 ? "active" : "base", state: i === 0 ? "busy" : "idle", label: [label.join(" "), top], fs: 13, sig: c.vendor + "line" + i, link: i === 0 ? 2 : undefined });
    });
  }

  function drawRack(p, c, e) {
    p.block({ key: "pn-rfloor", x: 200, y: 80, z: 0, w: 200, d: 160, h: 10, tone: "base", sig: "rf" });
    let z = 10;
    e.slabs.forEach((label, i) => {
      const sw = i === 1;
      const h = sw ? 40 : 64;
      // Trays stacked as in the rack: compute trays are servers, the middle tier is the switch trays.
      p.sprite({ key: "pn-slab" + i, kind: sw ? "switch" : "server", x: 220, y: 100, z, w: 160, d: 120, h, tone: sw ? "pass" : "active", state: "busy", label, labelAt: "face", fs: 12, sig: c.vendor + "slab" + i, link: sw ? undefined : 5 });
      z += h + 6;
    });
  }

  const ANCHOR = {
    die: { at: [320, 140, 38], dx: 170, dy: -150, anchor: "start" },
    pkg: { at: [320, 140, 30], dx: 170, dy: -150, anchor: "start" },
    isa: { at: [320, 140, 46], dx: 170, dy: -150, anchor: "start" },
    hbm: { at: [406, 120, 36], dx: 130, dy: 40, anchor: "start" },
    cpu: { at: [100, 140, 40], dx: -30, dy: -170, anchor: "end" },
    cpuDie: { at: [293, 140, 38], dx: 170, dy: -150, anchor: "start" },
    alt: { at: [100, 150, 56], dx: -110, dy: -130, anchor: "end" },
  };

  function drawBoard(p, c, e) {
    const k = KIND[e.kind];
    const f = e.focus, all = f === "all";
    const dim = (part) => !all && f !== part;
    const sig = (part) => c.vendor + c.step + part;
    p.block({ key: "pn-board", x: 0, y: 0, z: 0, w: 480, d: 280, h: 12, tone: "base", sig: "board" });
    if (e.zone) p.zone({ key: "pn-zone", ...(e.zoneBox || ZONE_WIDE), z: 12, tone: "active", label: e.zone, sig: "zone" + c.vendor });
    if (e.form === "intel") {
      // Xeon 6: a P-core part (few large cores) and an E-core part (many small cores). Schematic counts.
      p.block({ key: "pn-cpu", x: 40, y: 80, z: 12, w: 120, d: 120, h: 10, tone: "work", sig: sig("pcpu") });
      for (let i = 0; i < 4; i += 1) p.block({ key: "pn-pcore" + i, x: 50 + (i % 2) * 54, y: 90 + Math.floor(i / 2) * 54, z: 22, w: 46, d: 46, h: 14, tone: "active", sig: sig("pc" + i) });
      p.block({ key: "pn-pkg", x: 200, y: 40, z: 12, w: 240, d: 200, h: 10, tone: "ink", dim: true, sig: sig("ecpu") });
      for (let i = 0; i < 16; i += 1) p.block({ key: "pn-ecore" + i, x: 214 + (i % 4) * 54, y: 54 + Math.floor(i / 4) * 44, z: 22, w: 46, d: 36, h: 10, tone: "base", sig: sig("ec" + i) });
      return;
    }
    if (e.form === "nvidia") {
      p.sprite({ key: "pn-alt", kind: "gpu-card", x: 40, y: 140, z: 12, w: 120, d: 40, h: 56, tone: "base", label: ["NVL", "card"], labelAt: "face", fs: 12, sig: sig("nvl") });
    } else if (e.form === "amd") {
      p.sprite({ key: "pn-alt", kind: "cooling", x: 40, y: 80, z: 12, w: 120, d: 120, h: 44, tone: "base", label: ["MI350X", "air"], labelAt: "face", fs: 12, sig: sig("air") });
    } else if (k.cpu) {
      p.sprite({ key: "pn-cpu", kind: "chip", x: 40, y: 80, z: 12, w: 120, d: 120, h: 28, tone: "work", dim: dim("cpu"), top: k.cpu, fs: 12, sig: sig("cpu" + k.cpu), link: 5 });
    }
    p.block({ key: "pn-pkg", x: 200, y: 40, z: 12, w: 240, d: 200, h: 8, tone: f === "form" ? "active" : "base", dim: !all && f !== "form" && f !== "die" && f !== "hbm", sig: sig("pkg") });
    const n = k.dies.length;
    k.dies.forEach((t, i) => {
      const cpuDie = k.cpuDie && i === 0;
      p.block({ key: "pn-die" + i, x: n === 1 ? 270 : 270 + i * 54, y: 90, z: 20, w: n === 1 ? 100 : 46, d: 100, h: 18, tone: cpuDie ? "work" : "ink", dim: cpuDie ? dim("cpu") : dim("die") && f !== "isa" && f !== "form", top: t, fs: 11, sig: sig("die" + t), link: cpuDie ? 5 : 2 });
    });
    const rows = k.hbm === 6 ? [62, 122, 182] : [52, 98, 144, 190];
    for (let i = 0; i < k.hbm; i += 1) {
      const col = i < k.hbm / 2 ? 0 : 1;
      const ghost = i === k.ghost;
      const hb = { key: "pn-hbm" + i, x: col ? 388 : 216, y: rows[i % rows.length], z: 20, w: 36, d: 36, h: 16, tone: ghost ? "ghost" : "kv", dim: dim("hbm") && f !== "form", sig: sig("hbm" + i), link: 4 };
      // A ghost slot is an empty (disabled) stack, so it stays an outline block.
      if (ghost) p.block(hb); else p.sprite({ ...hb, kind: "hbm", h: 22 });
    }
    if (!e.zone) p.block({ key: "pn-link", x: 200, y: 248, z: 12, w: 240, d: 24, h: 6, tone: "pass", dim: !all, top: k.link, fs: 11, sig: sig("link"), icon: "lane", link: 6 });
    if (k.cold && (f === "form" || all)) p.block({ key: "pn-cold", x: 262, y: 82, z: 38, w: 116, d: 116, h: 8, tone: "kv", top: f === "form" ? "liquid" : null, fs: 11, sig: sig("cold") });
    if (f === "isa" || all) p.block({ key: "pn-isa", x: 280, y: 94, z: k.cold && all ? 46 : 38, w: 80, d: 44, h: 8, tone: "kv", top: e.isa, fs: 11, sig: sig("isa" + e.isa) });
  }

  L["product-names"] = {
    id: "product-names",
    title: "Decode a GPU product name",
    goal: "Read any accelerator name slot by slot: product line, architecture, variant, memory, built-in CPU, system and the ID the compiler really sees, for NVIDIA, AMD and Intel.",
    viewBox: "-340 -290 940 700",
    compactViewBox: "-300 -450 780 860",
    legend: [["Decoded segment", "#a84028"], ["Memory / compiler ID", "#356283"], ["CPU", "#a87a25"], ["Link / switch", "#2e7556"]],
    toggles: [{ id: "vendor", label: "Vendor", options: [["nvidia", "NVIDIA"], ["amd", "AMD"], ["intel", "Intel"]] }],
    steps: PN_STEPS.map((name, i) => ({
      name,
      tag: ["Product line", "Generation", "Variant", "Memory", "Superchip / APU", "System", "Compiler target", "Recap"][i],
      title: (c) => PN[c.vendor][i].title,
      copy: (c) => PN[c.vendor][i].copy,
      note: PN_NOTES[i],
    })),
    status: (c) => { const n = PN[c.vendor][c.step].product; return (n.startsWith(VEND[c.vendor]) ? n : VEND[c.vendor] + " · " + n) + " · " + PN_STEPS[c.step]; },
    draw(p, c) {
      const e = PN[c.vendor][c.step];
      const top = p.narrow ? -336 : -276;
      const left = !p.narrow, u0 = left ? -326 : 100;
      const pl = plate(p, e.plate, e.hi, u0, top, left);
      const below = top + pl.h + 8;
      if (e.rows) textRows(p, e.rows, u0, below, pl.s, "pn-row", "kv", left);
      else textRows(p, [e.mean], u0, below, pl.s, "pn-mean", "kv", left);
      if (e.view === "lines") {
        drawLines(p, c);
        p.pill({ key: "pn-p1", at: [40, 100, 36], dx: -60, dy: -110, anchor: "end", text: e.pill, tone: "active", fs: 12, sig: "l" + c.vendor });
      } else if (e.view === "rack") {
        drawRack(p, c, e);
        p.pill({ key: "pn-p1", at: [380, 160, 120], dx: 140, dy: -40, anchor: "start", text: e.pill, tone: "pass", fs: 12, sig: "r" + c.vendor });
      } else {
        drawBoard(p, c, e);
        if (e.pill) { const a = ANCHOR[e.at]; p.pill({ key: "pn-p1", at: a.at, dx: a.dx, dy: a.dy, anchor: a.anchor, text: e.pill, tone: e.focus === "hbm" || e.focus === "isa" ? "kv" : "active", fs: 12, sig: c.vendor + c.step }); }
        if (e.pill2) { const a = ANCHOR[e.pill2At || "alt"]; p.pill({ key: "pn-p2", at: a.at, dx: e.pill2At === "pkg" ? 170 : a.dx, dy: e.pill2At === "pkg" ? 90 : a.dy, anchor: a.anchor, text: e.pill2, tone: "dark", fs: 12, sig: c.vendor + c.step + "b" }); }
        // Live meters and traffic for the part being decoded.
        if (e.focus === "hbm") {
          p.gauge({ key: "pn-g", at: [216, 200, 36], dx: -200, dy: 140, anchor: "end", value: CAPACITY[c.vendor], max: 432, text: CAPACITY[c.vendor] + " GB", label: "capacity", tone: "kv", sig: "cap" + c.vendor });
          p.flow({ path: [[234, 116, 36], [320, 140, 38]], tone: "kv", count: 3, period: 1600 });
        }
        if (e.focus === "form" && POWER[c.vendor]) p.gauge({ key: "pn-g", at: [320, 140, 30], dx: -120, dy: 200, anchor: "end", value: POWER[c.vendor][0], max: 1400, text: POWER[c.vendor][1], label: "power", tone: "work", sig: "pw" + c.vendor });
        if (e.focus === "cpu") p.flow({ path: e.kind === "apu" ? [[293, 140, 38], [347, 140, 38]] : [[100, 140, 40], [320, 140, 38]], tone: "work", count: 3, period: 1600 });
      }
      if (c.step < 7) {
        const rows = DECODE[c.vendor].slice(0, c.step + 1).map(([a, b], i) => [a, b, i === c.step ? "kv" : undefined]);
        p.card({ key: "pn-card", title: "Decoded so far", rows, corner: "tr", at: p.compact ? (p.narrow ? [330, -330] : [450, -260]) : undefined, sig: "card" + c.vendor + c.step });
      }
    },
    readouts(c) {
      const e = PN[c.vendor][c.step];
      return [
        ["Product", e.product],
        ["Segment", e.seg],
        ["Means", e.rows ? e.rows.join(" · ") : e.mean, "log"],
        ["Same slot elsewhere", e.cmp],
        ["Check", e.check, "pass"],
      ];
    },
    quiz: [
      {
        q: "A customer asks for 'MI300A' instead of 'MI300X'. What changes?",
        options: ["MI300A adds 24 Zen 4 CPU cores in the package and shares 128 GB HBM3 between CPU and GPU.", "MI300A is the air-cooled version of MI300X.", "MI300A is the next generation after MI300X."],
        answer: 0,
        why: "X marks a discrete GPU, A an APU: CPU and GPU dies share one package and one HBM pool (MI300A powers El Capitan).",
      },
      {
        q: "A library ships kernels only for gfx942. Which move needs a rebuild first?",
        options: ["MI300X → MI355X", "MI300X → MI325X", "MI300X → MI300A"],
        answer: 0,
        why: "MI300X, MI300A and MI325X are all gfx942; MI355X is gfx950, a different compiler target.",
      },
    ],
    sources: [SRC.a100, SRC.l40s, SRC.h100, SRC.h200, SRC.rtxPro, SRC.dgxH100, SRC.dgxB200, SRC.dgxB300, SRC.gb200, SRC.gb300, SRC.vr, SRC.cudaGpus, SRC.hipHw, SRC.epyc, SRC.cdna3, SRC.cdna4, SRC.mi300x, SRC.mi300a, SRC.mi300aDs, SRC.mi325x, SRC.mi350x, SRC.mi355x, SRC.mi400, SRC.mi455x, SRC.mi430x, SRC.archSpecs, SRC.gaudiArch, SRC.gaudiPt, SRC.gaudiSmi, SRC.gaudiMatrix, SRC.intcXeonGaudi, SRC.intcXeon6, SRC.intcGpuD, SRC.intc10k24, SRC.intc10k25],
  };

  /* ====================================================== B · Where a GPU job waits */
  const WL = { training: "training", prefill: "prefill", decode: "decode" };
  const BN_KEYS = ["storage", "cpu", "pcie", "hbm", "compute", "scaleup", "scaleout", "power"];
  const BN = {
    storage: {
      name: "Storage", limit: "Train state ≈ 16 B per param",
      symptom: "GPU idle at step start; disk busy; ranks wait on checkpoint", tool: "iostat -x · nsys / rocprof-sys timeline",
      bite: { training: "medium", prefill: "low", decode: "low" },
      why: { training: "loader and checkpoint writes can stall every rank", prefill: "prompts are tiny; weights load once at startup", decode: "weights stay resident in HBM" },
    },
    cpu: {
      name: "CPU host", limit: "Per-kernel launch overhead",
      symptom: "gaps between short kernels; one CPU core at 100%", tool: "nsys · rocprof-sys · PyTorch profiler",
      bite: { training: "medium", prefill: "medium", decode: "high" },
      why: { training: "dataloader workers must keep pace", prefill: "tokenizing long prompts, scheduling requests", decode: "many tiny kernels per generated token" },
    },
    pcie: {
      name: "PCIe", limit: "Gen5 x16: 64 GB/s each way",
      symptom: "long host-to-device copies in the timeline", tool: "nsys / rocprofv3 copy rows · nvidia-smi topo -m / amd-smi topology",
      bite: { training: "low", prefill: "low", decode: "low" },
      why: { training: "low unless optimizer state is offloaded to CPU", prefill: "low: prompts are small", decode: "low unless the KV cache spills to CPU memory" },
    },
    hbm: {
      name: "HBM", limit: "H100 3.35 · MI300X 5.3 · MI355X 8 TB/s",
      symptom: "memory throughput near peak, matrix cores mostly idle", tool: "ncu · rocprof-compute (memory roofline)",
      bite: { training: "medium", prefill: "low", decode: "high" },
      why: { training: "big GEMMs reuse weights; norms and attention still stream", prefill: "each weight is reused across all prompt tokens", decode: "every token rereads all weights and the KV cache" },
    },
    compute: {
      name: "Compute", limit: "Ridge ≈ 245 FLOP/B (MI300X)",
      symptom: "tensor / matrix pipes near peak; time scales with FLOPs", tool: "ncu · rocprof-compute roofline · MFU",
      bite: { training: "high", prefill: "high", decode: "low" },
      why: { training: "about 6 FLOPs per parameter per token", prefill: "many tokens per weight read", decode: "few FLOPs per byte at small batch" },
    },
    scaleup: {
      name: "Scale-up", limit: "NVLink 900 GB/s–1.8 TB/s",
      symptom: "NCCL / RCCL kernels dominate the step", tool: "nccl-tests / rccl-tests on 8 GPUs (busbw)",
      bite: { training: "high", prefill: "medium", decode: "medium" },
      why: { training: "tensor-parallel and FSDP traffic every layer", prefill: "TP all-reduce per layer, large messages", decode: "small TP all-reduces every token, latency-bound" },
    },
    scaleout: {
      name: "Scale-out", limit: "50–100 GB/s per NIC",
      symptom: "all-reduce time grows with node count; one slow NIC stalls all", tool: "multi-node nccl-tests / rccl-tests",
      bite: { training: "high", prefill: "medium", decode: "low" },
      why: { training: "gradient all-reduce across nodes", prefill: "KV transfer when prefill and decode run on separate pools", decode: "a replica usually fits in one node" },
    },
    power: {
      name: "Power & heat", limit: "700 W · 1000 W · 1400 W",
      symptom: "clocks drop under sustained load; power at the cap", tool: "nvidia-smi -q -d PERFORMANCE · amd-smi metric",
      bite: { training: "high", prefill: "medium", decode: "low" },
      why: { training: "sustained full load for days or weeks", prefill: "bursts of full-rate matrix math", decode: "memory-bound work draws less power" },
    },
  };
  const BITE_VALUE = { high: 92, medium: 62, low: 25 };
  const BN_SHORT = { storage: "storage", cpu: "host", pcie: "PCIe", hbm: "HBM", compute: "compute", scaleup: "scale-up", scaleout: "scale-out", power: "power" };
  // The arithmetic behind each stage. Figures are from the step's sources; rows marked (illus.) are teaching numbers.
  const BN_CARD = {
    storage: [["Train state", "16 B × params"], ["70B model", "≈ 1.12 TB"], ["at 10 GB/s (illus.)", "≈ 112 s", "stop"]],
    cpu: [["Kernel (illus.)", "5 µs"], ["Launch gap (illus.)", "10 µs"], ["GPU busy", "5 ÷ 15 ≈ 33%", "stop"]],
    pcie: [["1 GB over Gen5 x16", "≈ 16 ms", "stop"], ["1 GB from HBM", "≈ 0.2 ms"], ["HBM ÷ PCIe", "≈ 80×"]],
    hbm: [["70B weights, BF16", "140 GB"], ["MI300X HBM", "5.3 TB/s"], ["Max tokens/s", "5300 ÷ 140 ≈ 38", "stop"]],
    compute: [["MI300X BF16", "1.3 PFLOP/s"], ["÷ HBM", "5.3 TB/s"], ["Ridge", "≈ 245 FLOP/B", "kv"], ["Decode, batch 1", "≈ 1 FLOP/B", "stop"]],
    scaleup: [["NVLink 4 · Hopper", "900 GB/s"], ["NVLink 5 · Blackwell", "1.8 TB/s"], ["MI300X", "7 × 128 GB/s"], ["1 GB at 450 GB/s (one way)", "≈ 2.2 ms", "kv"]],
    scaleout: [["400 Gb/s ÷ 8", "50 GB/s"], ["800 Gb/s ÷ 8", "100 GB/s"], ["1 GB at 50 GB/s", "20 ms", "stop"]],
    power: [["H100 SXM", "700 W"], ["MI300X", "750 W"], ["MI350X · air", "1000 W"], ["MI355X · liquid", "1400 W", "work"]],
  };
  const HIGH = { training: "compute, links, power", prefill: "compute", decode: "HBM, CPU host" };
  const BITE_TONE = { high: "stop", medium: "work", low: "pass" };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  const BN_WIDE = { storage: [-380, -60, 80, 80, 80], cpu: [-220, -60, 80, 80, 20], pcie: [-60, -60, 80, 40, 22], gpu: [150, 40, 160, 160, 16], power: [400, -40, 80, 80, 70], peer: [-30, 310, 160, 120, 30], nic: [-240, 250, 80, 40, 22], sw: [-400, 270, 120, 40, 20] };
  const BN_TALL = { storage: [-180, -240, 80, 80, 80], cpu: [-20, -260, 80, 80, 20], pcie: [160, -240, 80, 40, 22], gpu: [-40, 10, 160, 160, 16], power: [190, -10, 80, 80, 70], peer: [-160, 240, 160, 120, 30], nic: [40, 240, 80, 40, 22], sw: [200, 240, 120, 40, 20] };

  function bnStations(p) {
    const F = p.narrow ? BN_TALL : BN_WIDE;
    const out = {};
    for (const [k, [u, v, w, d, h]] of Object.entries(F)) out[k] = p.snapStation(S.place(u, v, w, d, h));
    return out;
  }

  L["bottlenecks"] = {
    id: "bottlenecks",
    title: "Where a GPU job waits",
    goal: "Walk the data path from disk to the network and see, for training, prefill and decode, which stage limits the job, what the symptom looks like and which tool proves it.",
    viewBox: "-480 -230 1040 640",
    compactViewBox: "-300 -390 600 740",
    legend: [["Current stage", "#a84028"], ["Bites hard (recap)", "#9f2b26"], ["Medium (recap)", "#a87a25"], ["Low (recap)", "#2e7556"]],
    toggles: [{ id: "workload", label: "Workload", options: [["training", "Training"], ["prefill", "Prefill"], ["decode", "Decode"]] }],
    steps: [
      {
        name: "Storage", tag: "Data in, checkpoints out",
        title: "Storage: data streams in, checkpoints stream out",
        copy: "Training reads a stream of samples and periodically writes a checkpoint of the whole training state; mixed-precision Adam keeps about 16 bytes per parameter (the ZeRO paper's accounting), so checkpoints of large models reach terabytes. If the loader cannot keep up, GPUs sit idle at the start of each step; if checkpoints are written synchronously, every rank waits. Inference touches storage mainly when it loads the weights at startup.",
        note: ["Illustrative numbers", "70B parameters × 16 B ≈ 1.1 TB of training state. Written at an illustrative 10 GB/s, that takes almost 2 minutes, during which a synchronous checkpoint stalls every GPU."],
      },
      {
        name: "CPU host", tag: "Host",
        title: "The host CPU prepares data and launches every kernel",
        copy: "The CPU runs the Python loop: it decodes and tokenizes inputs, collates batches and launches each GPU kernel in order. When kernels are short, as in small-batch decode, the GPU finishes one before the CPU has queued the next, so the timeline shows gaps between kernels. CUDA and HIP graphs replay a recorded sequence with a single launch to remove most of that overhead.",
        note: ["Illustrative numbers", "The 5 µs and 10 µs in the worksheet are teaching numbers. nvidia-smi's GPU utilization is the share of time any kernel was running, not how busy the cores were; a timeline (nsys, rocprof-sys) shows the gaps."],
      },
      {
        name: "PCIe", tag: "Host ↔ GPU",
        title: "PCIe connects the host to each GPU",
        copy: "Inputs, pinned buffers and anything offloaded to CPU memory cross PCIe. A Gen5 x16 slot moves 64 GB/s in each direction and Gen6 x16 (Blackwell Ultra) 256 GB/s in both directions combined; MI300X and MI355X use PCIe 5.0 x16. That is far slower than HBM, so PCIe hurts only when data that should live on the GPU keeps crossing it: CPU offload, KV-cache spills, or tensor parallelism that falls back to PCIe.",
        note: ["Formula", "time = bytes ÷ bandwidth. 1 GB over Gen5 x16 ≈ 1 ÷ 64 GB/s ≈ 16 ms, versus about 0.2 ms from 5.3 TB/s HBM (ideal, no overheads)."],
      },
      {
        name: "HBM", tag: "Memory bandwidth",
        title: "HBM feeds the cores, and decode lives or dies by it",
        copy: "Every decode step reads all model weights, plus the KV cache, from HBM to produce one token per sequence. At batch 1 that is about two FLOPs per weight, too little work to keep the matrix cores busy, so time per token ≈ bytes read ÷ HBM bandwidth: 3.35 TB/s on H100, 5.3 TB/s on MI300X, 8 TB/s on B200 and MI355X. Training and prefill reuse each weight across many tokens and lean on HBM less.",
        note: ["Formula", "Upper bound: tokens/s ≈ HBM bandwidth ÷ bytes read per step. A 70B model in BF16 (140 GB) on MI300X: 5,300 ÷ 140 ≈ 38 tokens/s per sequence at best; measured numbers are lower."],
      },
      {
        name: "Compute", tag: "Roofline",
        title: "Compute limits a kernel only when it does enough math per byte",
        copy: "Arithmetic intensity is the FLOPs a kernel does per byte it moves from HBM. Below the ridge point (peak FLOP/s ÷ HBM bandwidth) a kernel is memory-bound; above it, the tensor or matrix cores are the limit. MI300X has 1.3 PFLOPs of dense BF16 and 5.3 TB/s, a ridge near 245 FLOP/byte; MI355X (2.5 PFLOPs, 8 TB/s) sits near 312. Large training GEMMs and long-prompt prefill cross it; batch-1 decode, at about 1 FLOP/byte in BF16, never does.",
        note: ["Roofline", "Attainable FLOP/s = min(peak, intensity × bandwidth). BF16 decode at batch B does about 2B FLOPs per 2-byte weight, so intensity ≈ B: a batch near 245 reaches MI300X's ridge (illustrative; ignores KV reads)."],
      },
      {
        name: "Scale-up", tag: "GPU ↔ GPU",
        title: "Scale-up links join GPUs inside a node or rack",
        copy: "Tensor parallelism and FSDP exchange activations or weights between GPUs every layer, so they need the fastest links: NVLink at 900 GB/s per GPU on Hopper and 1.8 TB/s on Blackwell, or Infinity Fabric on MI300X with seven 128 GB/s links, one to each peer. On AMD's switchless 8-GPU mesh one pair shares one link, so collectives must use all seven links at once to reach full bandwidth.",
        note: ["Measure it", "Run nccl-tests or rccl-tests all_reduce_perf on 8 GPUs: a busbw far below the link figure points to topology, settings or a bad link."],
      },
      {
        name: "Scale-out", tag: "Node ↔ node",
        title: "Scale-out NICs connect nodes, and they are slower",
        copy: "Between nodes, traffic leaves through a NIC: a 400 Gb/s ConnectX-7 or Pollara 400 (50 GB/s) or an 800 Gb/s ConnectX-8 (100 GB/s), often one per GPU. Per direction a 400 Gb/s NIC is about a ninth of Hopper NVLink (450 GB/s) and an eighteenth of Blackwell NVLink (900 GB/s); even an 800 Gb/s NIC is a ninth of Blackwell NVLink, so data parallelism and pipeline stages, which communicate less often, span nodes while tensor parallelism stays inside one. One slow NIC or congested switch port stalls every rank at the next collective.",
        note: ["Unit check", "Network speeds are quoted in bits: 400 Gb/s ÷ 8 = 50 GB/s. Compare GB/s with GB/s."],
      },
      {
        name: "Power & heat", tag: "Limits",
        title: "Power and heat cap the clock",
        copy: "A GPU holds its rated clocks only while it stays inside its power and thermal limits; past them, firmware lowers the clock and every kernel slows. H100 SXM is rated up to 700 W, MI300X 750 W, MI350X 1000 W with air cooling and MI355X 1400 W with direct liquid cooling; a DGX B200 draws up to about 14.3 kW. Sustained training meets these limits more often than bursty inference.",
        note: ["Tool", "nvidia-smi -q -d PERFORMANCE lists clocks event reasons such as SW Power Cap; amd-smi metric shows power, temperature and clocks."],
      },
      {
        name: "Recap", tag: "Recap",
        title: (c) => `For ${WL[c.workload]}, the slowest stage sets the pace`,
        copy: (c) => ({
          training: "Training keeps the matrix cores busy with huge GEMMs, so compute bites first, then the links: tensor-parallel traffic on scale-up every layer and gradient all-reduce over scale-out every step, all under a sustained power limit. Storage matters at checkpoints and the host at data loading. Start with a timeline to see which one dominates your step.",
          prefill: "Prefill processes the whole prompt at once, so each weight read serves many tokens and compute bites hardest. Scale-up matters if the model is split with tensor parallelism, and scale-out when prefill hands its KV cache to a separate decode pool. HBM, PCIe and storage rarely limit it.",
          decode: "Decode produces one token per sequence per step, rereading every weight, so HBM bandwidth bites hardest, and the host's launch overhead shows up between tiny kernels. Compute sits mostly idle at small batch. Batching, CUDA or HIP graphs and lower-precision weights are the usual answers (see the next lesson, Choose an optimization).",
        }[c.workload]),
        note: ["Teaching judgement", "Low / medium / high are rules of thumb for a typical large-model job, not measurements. Always confirm with a timeline before changing anything."],
      },
    ],
    status: (c) => c.step === 8 ? `${cap(WL[c.workload])} · all stages scored` : `${cap(WL[c.workload])} · ${BN[BN_KEYS[c.step]].name} · bites ${BN[BN_KEYS[c.step]].bite[c.workload]}`,
    draw(p, c) {
      const B = bnStations(p);
      const stage = BN_KEYS[c.step];
      const recap = c.step === 8;
      const tone = (k, base) => recap ? BITE_TONE[BN[k].bite[c.workload]] : (stage === k ? "active" : base);
      // Wires first, so the stations sit on top of them.
      const T = (k, dz = 0) => topOf(B[k], dz);
      const g = B.gpu;
      const core = [g.x + 80, g.y + 80, g.h + 26];
      const hbmTop = [g.x + 28, g.y + 28, g.h + 22];
      const st = (keys) => recap || keys.includes(stage) ? "flow" : "idle";
      p.wire({ key: "bn-w-sc", path: [T("storage"), T("cpu")], state: st(["storage"]), sig: "w1" + st(["storage"]) });
      p.wire({ key: "bn-w-cp", path: [T("cpu"), T("pcie")], state: st(["cpu", "pcie"]), sig: "w2" + st(["cpu", "pcie"]) });
      p.wire({ key: "bn-w-pg", path: [T("pcie"), T("gpu")], state: st(["pcie"]), sig: "w3" + st(["pcie"]) });
      p.wire({ key: "bn-w-up", path: [T("gpu"), T("peer")], state: st(["scaleup"]), width: "wide", sig: "w4" + st(["scaleup"]) });
      p.wire({ key: "bn-w-gn", path: [T("gpu"), T("nic")], state: st(["scaleout"]), sig: "w5" + st(["scaleout"]) });
      p.wire({ key: "bn-w-ns", path: [T("nic"), T("sw")], state: st(["scaleout"]), sig: "w6" + st(["scaleout"]) });
      p.wire({ key: "bn-w-pw", path: [T("power"), T("gpu")], state: stage === "power" ? "stop" : "idle", sig: "w7" + (stage === "power") });
      const blk = (key, b, t, label, extra = {}) => p.block({ key: "bn-" + key, ...b, z: 0, tone: t, label, fs: 12, sig: key + t + c.step + (recap ? c.workload : ""), ...extra });
      // Real hardware is drawn as sprites (name pill under each); PCIe, the NIC and the GPU package stay schematic.
      const spr = (key, kind, b, t, label, extra = {}) => p.sprite({ key: "bn-" + key, kind, ...b, z: 0, tone: t, label, fs: 13, state: t === "active" || t === "stop" ? "busy" : "idle", sig: key + t + c.step + (recap ? c.workload : ""), ...extra });
      spr("storage", "storage", B.storage, tone("storage", "base"), "Storage");
      spr("cpu", "chip", B.cpu, tone("cpu", "base"), "CPU");
      blk("pcie", B.pcie, tone("pcie", "base"), ["PCIe"], { icon: "lane" });
      const gpuHot = stage === "power" || (recap && BN.power.bite[c.workload] === "high");
      blk("gpu", B.gpu, gpuHot ? "work" : "base", ["GPU"]);
      spr("power", "power", B.power, tone("power", "base"), "Power");
      spr("peer", "gpu-board", B.peer, tone("scaleup", "base"), "Peer GPU");
      blk("nic", B.nic, tone("scaleout", "base"), ["NIC"], { icon: "net" });
      spr("sw", "switch", B.sw, tone("scaleout", "base"), "Switch");
      const hbm = [[12, 12], [116, 12], [12, 116], [116, 116]];
      hbm.forEach(([dx, dy], i) => p.sprite({ key: "bn-hbm" + i, kind: "hbm", x: g.x + dx, y: g.y + dy, z: g.h, w: 32, d: 32, h: 26, tone: recap ? BITE_TONE[BN.hbm.bite[c.workload]] : stage === "hbm" ? "active" : "kv", sig: "hbm" + c.step + (recap ? c.workload : "") }));
      p.block({ key: "bn-cores", x: g.x + 56, y: g.y + 56, z: g.h, w: 48, d: 48, h: 26, tone: recap ? BITE_TONE[BN.compute.bite[c.workload]] : stage === "compute" ? "active" : "ink", sig: "cores" + c.step + (recap ? c.workload : ""), icon: "matrix" });
      const routes = {
        storage: [T("storage"), T("cpu")],
        cpu: [T("cpu"), T("pcie")],
        pcie: [T("pcie"), T("gpu")],
        hbm: [hbmTop, core],
        compute: [core, [core[0], core[1], core[2] + 40], core],
        scaleup: [T("gpu"), T("peer")],
        scaleout: [T("gpu"), T("nic"), T("sw")],
        power: [T("power"), T("gpu")],
      };
      // Continuous traffic on the stage being examined (the whole path in the recap).
      const ftone = stage === "hbm" ? "kv" : stage === "scaleup" || stage === "scaleout" ? "pass" : "active";
      if (recap) p.flow({ path: [T("storage"), T("cpu"), T("pcie"), T("gpu"), T("nic"), T("sw")], tone: "active", count: 4, period: 3600 });
      else p.flow({ path: routes[stage], tone: ftone, count: 3, period: stage === "compute" ? 900 : 1600 });
      const s = BN[stage];
      const anchorFor = { storage: T("storage"), cpu: T("cpu"), pcie: T("pcie"), hbm: hbmTop, compute: core, scaleup: T("peer"), scaleout: T("sw"), power: T("power") };
      if (recap) {
        p.pill({ key: "bn-p", at: core, dx: p.narrow ? 0 : 200, dy: -170, anchor: p.narrow ? "middle" : "start", text: [cap(WL[c.workload]) + " · high:", HIGH[c.workload]], tone: "stop", fs: 12, sig: "recap" + c.workload });
      } else {
        // A meter for how hard this stage bites the chosen workload (teaching judgement, not a measurement).
        const b = s.bite[c.workload];
        const up = ["storage", "cpu", "pcie", "hbm", "compute"].includes(stage);
        const side = stage === "scaleup" && !p.narrow;
        p.gauge({ key: "bn-g", at: side ? T("gpu") : anchorFor[stage], dx: side ? -230 : stage === "power" ? 0 : 30, dy: side ? 128 : up || stage === "scaleout" || (stage === "power" && !p.narrow) ? -100 : 100, anchor: stage === "power" ? "start" : "middle", value: BITE_VALUE[b], text: b, label: s.name + " · " + WL[c.workload], tone: BITE_TONE[b], sig: stage + c.workload });
      }
      const card = recap
        ? ["Bites for " + WL[c.workload], ["high", "medium", "low"].map((lvl) => [cap(lvl), BN_KEYS.filter((k) => BN[k].bite[c.workload] === lvl).map((k) => BN_SHORT[k]).join(", ") || "none", lvl === "high" ? "stop" : undefined])]
        : ["Worksheet · " + s.name, BN_CARD[stage]];
      p.card({ key: "bn-card", title: card[0], rows: card[1], corner: "br", at: p.compact ? (p.narrow ? [240, -330] : [480, -200]) : undefined, sig: "card" + c.step + (recap ? c.workload : "") });
    },
    readouts(c) {
      if (c.step === 8) {
        const list = (lvl) => BN_KEYS.filter((k) => BN[k].bite[c.workload] === lvl).map((k) => BN[k].name).join(", ") || "none";
        return [
          ["Stage", "All eight stages"],
          ["Limit", "The slowest stage wins"],
          ["Bites (judgement)", "High: " + HIGH[c.workload]],
          ["High", list("high"), "stop"],
          ["Medium", list("medium")],
          ["Low", list("low"), "pass"],
        ];
      }
      const s = BN[BN_KEYS[c.step]];
      const b = s.bite[c.workload];
      return [
        ["Stage", s.name],
        ["Limit", s.limit],
        ["Bites (judgement)", cap(b) + " for " + WL[c.workload], b === "high" ? "stop" : b === "low" ? "pass" : null],
        ["Why", s.why[c.workload]],
        ["Symptom", s.symptom],
        ["Tool that shows it", s.tool, "log"],
      ];
    },
    quiz: [
      {
        q: "Batch-1 decode of a 70B BF16 model is slow on every GPU you try. Which upgrade helps most?",
        options: ["More HBM bandwidth or smaller weights (FP8 / FP4)", "More dense BF16 TFLOPS", "A faster NVMe drive"],
        answer: 0,
        why: "Each token rereads all weights, at about 1 FLOP per byte; time per token ≈ bytes ÷ HBM bandwidth, far below the compute ridge.",
      },
      {
        q: "A training timeline shows long NCCL all-reduce kernels that grow when you add nodes. Which stage is biting?",
        options: ["Scale-out: NIC and switch bandwidth between nodes", "PCIe between host and GPU", "HBM bandwidth"],
        answer: 0,
        why: "Gradient all-reduce across nodes runs over 50–100 GB/s NICs; its exposed time grows with node count. Confirm with multi-node nccl-tests or rccl-tests.",
      },
    ],
    sources: [SRC.zero, SRC.iostat, SRC.nsys, SRC.rocprofSys, SRC.rocprofv3, SRC.cudaGraphs, SRC.hopperBlog, SRC.ultraBlog, SRC.h100, SRC.mi300x, SRC.mi350x, SRC.mi355x, SRC.dgxB200, SRC.ncu, SRC.rocprofCompute, SRC.nvlink, SRC.mi300xDs, SRC.ncclTests, SRC.rcclTests, SRC.supernic, SRC.pollara, SRC.cdna4, SRC.nvsmi, SRC.amdsmi],
  };

  /* ====================================================== C · Choose an optimization */
  const GOALS = { latency: "latency", throughput: "throughput", cost: "cost" };
  const OP_STEPS = ["Measure", "Idle / host", "Memory-bound", "Compute-bound", "Comm-bound", "Capacity", "Accuracy guard", "Recap"];
  const CLASSES = [["idle", "Idle / host"], ["memory", "Memory"], ["compute", "Compute"], ["comm", "Comm"], ["capacity", "Capacity"]];
  const CLASS_ICON = { idle: "gear", memory: "memory", compute: "matrix", comm: "net", capacity: "db" };
  // The symptom that defines each class (qualitative meter) and the arithmetic behind the pick.
  const OP_GAUGE = [null, ["GPU kernel time", "low, gaps", 35], ["HBM throughput", "near peak", 92], ["Matrix pipes", "near peak", 92], ["Exposed comm", "dominant", 70], ["HBM used", "full, OOM", 100], ["Quality vs BF16", "gated", 60, "work"], null];
  const OP_CARD = [
    (c) => ["Goal metric · " + c.goal, {
      latency: [["TTFT", "p50 and p99"], ["Time per token", "p50 and p99"], ["Measured at", "target load", "kv"]],
      throughput: [["Tokens/s", "at full load"], ["Batch", "as in production"], ["Report", "per GPU", "kv"]],
      cost: [["Tokens per $", "at the SLA"], ["Tokens per W", "if power-limited"], ["Still hold", "latency SLA", "kv"]],
    }[c.goal]],
    () => ["Host overhead", [["Kernel (illus.)", "5 µs"], ["Launch gap (illus.)", "10 µs"], ["Graph replay", "1 launch", "kv"]]],
    () => ["Bytes per token", [["70B weights, BF16", "140 GB"], ["FP8 weights", "70 GB"], ["MI300X max tok/s", "≈ 38 → 76", "kv"]]],
    () => ["Peak math", [["MI355X BF16", "2.5 PFLOPs"], ["MI355X MXFP4", "10.1 PFLOPs"], ["Peak ratio", "≈ 4×", "kv"]]],
    () => ["Link time for 1 GB", [["NVLink 450 GB/s one way", "≈ 2.2 ms", "kv"], ["NIC 50 GB/s", "20 ms", "stop"], ["Keep TP on", "NVLink / xGMI"]]],
    () => ["Training memory", [["Adam states", "16 B / param"], ["70B model", "1.12 TB"], ["FSDP over 8 GPUs", "140 GB / GPU", "kv"]]],
    () => ["Quality gate", [["Baseline", "BF16"], ["Candidate", "FP8 / FP4"], ["Ship if", "delta ≤ threshold", "kv"]]],
    (c) => ["Plan · " + c.goal, [["Classes", "5"], ["Picks", "one per class"], ["Quality gate", "always", "kv"]]],
  ];
  // Technique cards per step: label lines, short name, gain, cost (each ≤ 28 chars for callouts).
  const OP = [
    {
      cls: "Not classified yet", active: [0, 1, 2, 3, 4], dot: null,
      cards: [
        { label: ["Timeline"], short: "Timeline", gain: "+ idle gaps, copies, comm", cost: "− minutes of tracing", ev: "nsys · rocprof-sys" },
        { label: ["Roofline"], short: "Roofline", gain: "+ memory vs compute bound", cost: "− slow per-kernel replay", ev: "ncu · rocprof-compute" },
        { label: ["Goal", "metric"], short: "Goal metric", gain: "+ defines 'better' first", cost: "− needs a fixed benchmark", ev: "fixed benchmark + SLA" },
      ],
      pick: { latency: 0, throughput: 1, cost: 2 },
      why: {
        latency: "Latency lives on the critical path: a timeline of one request shows which serial steps add up to TTFT and time per token.",
        throughput: "At full load the question is kernel efficiency: a roofline of the top kernels shows how far each is from its roof.",
        cost: "Cost needs a definition first: work per dollar or per watt at the latency you must still meet, measured the same way every time.",
      },
    },
    {
      cls: "Idle / host-bound", active: [0], dot: "idle",
      cards: [
        { label: ["CUDA/HIP", "graphs"], short: "Graphs", gain: "+ one launch, many kernels", cost: "− static shapes, mem pool", ev: "timeline gaps close" },
        { label: ["Async", "loading"], short: "Async load", gain: "+ input prep overlaps GPU", cost: "− CPU cores, pinned RAM", ev: "no idle at step start" },
        { label: ["Bigger", "batch"], short: "Bigger batch", gain: "+ fewer launches per item", cost: "− memory, request latency", ev: "items/s up, gaps smaller" },
      ],
      pick: { latency: 0, throughput: 2, cost: 1 },
      why: {
        latency: "Graphs remove launch overhead without making any request wait for others, so per-token latency drops.",
        throughput: "A bigger batch amortizes every launch over more items; latency per request rises but items per second go up.",
        cost: "Async loading is nearly free: no accuracy or latency cost, and it recovers GPU time you are already paying for.",
      },
    },
    {
      cls: "Memory-bound", active: [1], dot: "memory",
      cards: [
        { label: ["Fuse", "kernels"], short: "Fuse", gain: "+ fewer HBM round trips", cost: "− kernel engineering", ev: "fewer bytes per step" },
        { label: ["FP8/FP4", "weights, KV"], short: "FP8/FP4", gain: "+ half or quarter the bytes", cost: "− must pass quality gate", ev: "tokens/s up, gate passes" },
        { label: ["Batch", "more"], short: "Batch", gain: "+ 1 weight read, many tokens", cost: "− latency, KV memory", ev: "intensity rises on roofline" },
      ],
      pick: { latency: 0, throughput: 2, cost: 1 },
      why: {
        latency: "Fusion (FlashAttention for attention) cuts HBM traffic exactly, with no accuracy risk and no waiting for other requests.",
        throughput: "Batching lets one read of every weight serve many sequences, moving the kernel up the roofline slope.",
        cost: "FP8 or FP4 weights and KV shrink the footprint, so the model fits on fewer GPUs with room for bigger batches.",
      },
    },
    {
      cls: "Compute-bound", active: [2], dot: "compute",
      cards: [
        { label: ["FP8/FP4", "math"], short: "FP8/FP4 math", gain: "+ higher peak FLOP/s", cost: "− accuracy, scaling recipe", ev: "MFU and quality gate" },
        { label: ["Aligned", "shapes"], short: "Aligned", gain: "+ full Tensor Core tiles", cost: "− a little padding work", ev: "kernel time per FLOP" },
        { label: ["Tuned", "GEMM"], short: "Tuned GEMM", gain: "+ best kernel per shape", cost: "− tuning time", ev: "hipBLASLt / cuBLASLt perf" },
      ],
      pick: { latency: 2, throughput: 0, cost: 0 },
      why: {
        latency: "Tuned GEMMs shorten the critical path with no accuracy risk; keep precision changes for when the gate allows them.",
        throughput: "Lower-precision matrix math raises the roof itself: MI355X lists 2.5 PFLOPs dense BF16 and 10.1 PFLOPs MXFP4.",
        cost: "More math per GPU-hour from FP8 or FP4 lowers cost per result, once the quality gate passes.",
      },
    },
    {
      cls: "Communication-bound", active: [3], dot: "comm",
      cards: [
        { label: ["Overlap", "+ buckets"], short: "Overlap", gain: "+ comm hides under compute", cost: "− buffers, bucket tuning", ev: "exposed comm time" },
        { label: ["TP inside", "node"], short: "TP in node", gain: "+ TP on 0.9–1.8 TB/s links", cost: "− TP size ≤ GPUs per node", ev: "busbw near link speed" },
        { label: ["Topology", "placement"], short: "Placement", gain: "+ fewer switch hops", cost: "− scheduler setup", ev: "same-leaf allocation" },
      ],
      pick: { latency: 1, throughput: 0, cost: 2 },
      why: {
        latency: "Per-layer tensor-parallel all-reduces sit on the critical path; on NVLink or Infinity Fabric they take far less time than over NICs.",
        throughput: "Overlap hides gradient traffic under backward, so only the last bucket's all-reduce is exposed.",
        cost: "Topology-aware placement is a scheduler setting: no new hardware, fewer hops, less congestion.",
      },
    },
    {
      cls: "Capacity-bound (out of memory)", active: [4], dot: "capacity",
      cards: [
        { label: ["ZeRO /", "FSDP"], short: "ZeRO/FSDP", gain: "+ 16 B/param → 16/N per GPU", cost: "− extra all-gathers", ev: "peak memory per GPU" },
        { label: ["Activation", "recompute"], short: "Recompute", gain: "+ keeps few activations", cost: "− ~one extra forward pass", ev: "memory down, step time up" },
        { label: ["Paged +", "FP8 KV"], short: "Paged KV", gain: "+ near-zero KV waste", cost: "− kernel support, quality", ev: "concurrent sequences" },
      ],
      pick: { latency: 2, throughput: 0, cost: 1 },
      why: {
        latency: "Paged, FP8 KV cache keeps every sequence on the GPU instead of spilling over PCIe, so time per token stays flat.",
        throughput: "Sharding states with ZeRO-3 / FSDP frees memory for larger micro-batches; prefetching hides most of the all-gathers.",
        cost: "Recompute trades spare compute for memory, roughly one extra forward pass, instead of buying more GPUs.",
      },
    },
    {
      cls: "Quality gate (after FP8 / FP4)", active: [1, 2], dot: "memory",
      cards: [
        { label: ["Golden", "set"], short: "Golden set", gain: "+ catches regressions", cost: "− build and maintain evals", ev: "delta vs BF16 baseline" },
        { label: ["Keep layers", "in BF16"], short: "Mixed layers", gain: "+ protects sensitive layers", cost: "− less memory saved", ev: "gate passes, size grows" },
        { label: ["Calibrate", "scales"], short: "Calibrate", gain: "+ fewer outliers clipped", cost: "− calibration data, time", ev: "gate passes at low bits" },
      ],
      pick: { latency: 0, throughput: 2, cost: 1 },
      why: {
        latency: "For latency SLAs, gate on quality and on p99 together: the golden set runs before anything ships.",
        throughput: "To keep low precision everywhere for tokens/s, fix failures by recalibrating scales with representative data.",
        cost: "When the gate fails, keep only the sensitive layers in BF16: the smallest footprint that still passes.",
      },
    },
  ];
  const RECAP = {
    latency: ["Graphs", "Fuse", "Tuned GEMM", "TP in node", "Paged KV"],
    throughput: ["Bigger batch", "Batch", "FP8/FP4", "Overlap", "ZeRO/FSDP"],
    cost: ["Async load", "FP8/FP4", "FP8/FP4", "Placement", "Recompute"],
  };

  function opLayout(p) {
    return p.narrow
      ? { X0: -240, Y0: -80, X1: -60, Y1: -180, chart: { u0: -240, u1: 60, v0: -335, v1: -205 } }
      : { X0: -160, Y0: -40, X1: 40, Y1: -160, chart: { u0: -455, u1: -175, v0: -215, v1: -45 } };
  }

  function drawRoofline(p, c, F) {
    const { u0, u1, v0, v1 } = F.chart;
    const ridgeU = u0 + (u1 - u0) * 0.42, roofV = v0 + 26;
    p.area({ key: "op-chart", u1: u0 - 14, v1: v0 - 10, u2: u1 + 14, v2: v1 + 34, tone: "track", sig: "chart" });
    p.wire({ key: "op-axis-x", path: [isoPt(u0, v1), isoPt(u1, v1)], state: "idle", width: "thin", sig: "ax" });
    p.wire({ key: "op-axis-y", path: [isoPt(u0, v1), isoPt(u0, v0)], state: "idle", width: "thin", sig: "ay" });
    const step = c.step;
    const memHot = step === 2 || step === 6, compHot = step === 3;
    p.wire({ key: "op-roof-mem", path: [isoPt(u0, v1 - 6), isoPt(ridgeU, roofV)], state: memHot ? "flow" : "done", width: "wide", sig: "rm" + memHot });
    p.wire({ key: "op-roof-cmp", path: [isoPt(ridgeU, roofV), isoPt(u1, roofV)], state: compHot ? "flow" : "done", width: "wide", sig: "rc" + compHot });
    p.caption({ key: "op-cap-x", at: [u1, v1 + 24], text: "FLOP per byte →", fs: 12, anchor: "end", sig: "cx" });
    p.caption({ key: "op-cap-mem", at: [u0 + 6, roofV + 4], text: "HBM roof", tone: memHot ? "active" : null, fs: 12, anchor: "start", sig: "cm" + memHot });
    p.caption({ key: "op-cap-cmp", at: [u1, roofV - 12], text: "compute roof", tone: compHot ? "active" : null, fs: 12, anchor: "end", sig: "cc" + compHot });
    const pts = {
      idle: [u0 + (ridgeU - u0) * 0.3, v1 - 18],
      memory: [u0 + (ridgeU - u0) * 0.55, v1 - (v1 - roofV) * 0.55 + 4],
      compute: [ridgeU + (u1 - ridgeU) * 0.55, roofV + 6],
    };
    const which = OP[step] ? OP[step].dot : null;
    if (step === 7) {
      p.travel({ path: [isoPt(u0, v1), isoPt(...pts.memory)], tone: "kv", label: "", keep: true, r: 8 });
      p.travel({ path: [isoPt(u0, v1), isoPt(...pts.compute)], tone: "active", label: "", keep: true, r: 8, delay: 300 });
    } else if (which === "comm" || which === "capacity") {
      p.caption({ key: "op-cap-off", at: [u1, roofV + (v1 - roofV) * 0.5], text: which === "comm" ? "time spent in links" : "does not fit: OOM", tone: "stop", fs: 12, anchor: "end", sig: "off" + which });
    } else if (which) {
      const end = step === 6 ? [pts.memory[0] + (ridgeU - u0) * 0.3, pts.memory[1] - (v1 - roofV) * 0.3] : pts[which];
      p.travel({ path: [isoPt(u0, v1), isoPt(...end)], tone: which === "memory" ? "kv" : "active", label: "", keep: true, r: 8 });
    }
  }

  L["optimization-playbook"] = {
    id: "optimization-playbook",
    title: "Choose an optimization: the trade-off map",
    goal: "Classify the bottleneck first, then pick the technique that fits your goal (latency, throughput or cost), knowing what each one gains and what it costs.",
    viewBox: "-480 -260 1100 650",
    compactViewBox: "-280 -440 560 740",
    legend: [["Current class", "#a84028"], ["Pick for this goal", "#2e7556"], ["Memory roof / data", "#356283"], ["Other option", "#8c7a6a"]],
    toggles: [{ id: "goal", label: "Goal", options: [["latency", "Latency"], ["throughput", "Throughput"], ["cost", "Cost"]] }],
    steps: [
      {
        name: "Measure", tag: "Diagnose",
        title: "Measure first: classify the bottleneck",
        copy: (c) => "Before changing anything, take a timeline (nsys or rocprof-sys) to see where wall time goes, then a roofline (ncu or rocprof-compute) of the top kernels to see whether each is memory- or compute-bound. Every fix below helps exactly one class and costs something, so a wrong diagnosis buys the cost without the gain. " + {
          latency: "For a latency goal, fix the metric first: p50 and p99 time to first token and time per output token at the target load.",
          throughput: "For a throughput goal, measure tokens or samples per second at full load, with the batch you will really run.",
          cost: "For a cost goal, measure work per dollar or per watt at the latency you must still meet.",
        }[c.goal],
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[0].why[c.goal]],
      },
      {
        name: "Idle / host", tag: "GPU waiting on CPU",
        title: "GPU idle between kernels: remove host overhead",
        copy: "If the timeline shows gaps between short kernels, the GPU is waiting on the CPU. CUDA and HIP graphs record a sequence of kernels once and replay it with one launch; PyTorch's documentation names greatly reduced CPU overhead as the main benefit, at the price of static shapes and control flow. Asynchronous loading (DataLoader workers, pinned memory, prefetching) hides input preparation, and a bigger batch amortizes each launch but uses memory and adds per-request latency.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[1].why[c.goal]],
      },
      {
        name: "Memory-bound", tag: "Roofline slope",
        title: "Memory-bound: move fewer bytes per useful FLOP",
        copy: "When HBM throughput is near peak but the matrix cores idle, every option reduces bytes moved per useful FLOP. Kernel fusion keeps intermediates on chip; FlashAttention does this for attention by tiling to cut reads and writes between HBM and on-chip SRAM, with exact results. Lower-precision weights and KV cache (FP8, FP4) halve or quarter the bytes, and batching lets one weight read serve many tokens, at the cost of per-request latency and KV memory.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[2].why[c.goal]],
      },
      {
        name: "Compute-bound", tag: "Roofline flat",
        title: "Compute-bound: make each FLOP cheaper",
        copy: "When the tensor or matrix pipes are near peak, only cheaper math or better kernels help. FP8 and FP4 matrix math raise the roof: MI355X lists 2.5 PFLOPs of dense BF16 and 10.1 PFLOPs of MXFP4. Shapes aligned to the hardware tiles (NVIDIA's guide asks for FP16 dimensions in multiples of 8) avoid half-empty tiles, and tuned GEMM libraries (hipBLASLt, cuBLASLt) pick the best kernel for each shape. The costs are accuracy risk for low precision and engineering time for tuning.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[3].why[c.goal]],
      },
      {
        name: "Comm-bound", tag: "Links",
        title: "Communication-bound: hide or shorten the traffic",
        copy: "When NCCL or RCCL kernels dominate the step, overlap first: DDP groups gradients into buckets and starts each all-reduce while backward continues, so only the last bucket is exposed; larger buckets use bandwidth better but start later. Keep tensor parallelism inside one NVLink or Infinity Fabric domain, because its per-layer traffic would crawl over 50–100 GB/s NICs. Topology-aware placement puts ranks that talk most under the same switch.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[4].why[c.goal]],
      },
      {
        name: "Capacity", tag: "Out of memory",
        title: "Capacity: make it fit, and pay somewhere else",
        copy: "Out-of-memory is its own bottleneck, and every fix trades memory for something. ZeRO-3 / FSDP shards weights, gradients and optimizer state across N GPUs (16 bytes per parameter becomes 16/N) for extra all-gathers; activation recompute keeps few activations and costs about one extra forward pass; CPU offload frees HBM but moves data over PCIe. For serving, PagedAttention cuts KV-cache waste to near zero and an FP8 KV cache halves its bytes versus BF16, if quality holds.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[5].why[c.goal]],
      },
      {
        name: "Accuracy guard", tag: "Quality gate",
        title: "No quantization ships without a quality gate",
        copy: "Lower precision is the cheapest speedup and the riskiest. Run a fixed golden set (task benchmarks plus the customer's own prompts) on the BF16 baseline and on the quantized model, and ship only if the difference stays inside an agreed threshold. If it fails, keep sensitive layers in higher precision (for example the output head or layers with large outliers), or recalibrate the scales with representative data.",
        note: (c) => ["Pick for " + c.goal + " (judgement)", OP[6].why[c.goal]],
      },
      {
        name: "Recap", tag: "Decision table",
        title: (c) => `The decision table for ${c.goal}`,
        copy: (c) => {
          const r = RECAP[c.goal];
          return `Classify first, then choose by goal. For ${c.goal}: ${r[0]} when the GPU waits on the host, ${r[1]} when memory-bound, ${r[2]} when compute-bound, ${r[3]} when communication-bound, and ${r[4]} when memory runs out. Every precision change passes the same quality gate, and every change is measured with the same benchmark it was meant to improve.`;
        },
        note: ["Teaching judgement", "Picks per goal are rules of thumb for a typical LLM job, not the only right answer. Switch the goal to see how the trade-off moves."],
      },
    ],
    status: (c) => `${OP_STEPS[c.step]} · goal: ${c.goal}`,
    draw(p, c) {
      const F = opLayout(p);
      drawRoofline(p, c, F);
      const recap = c.step === 7;
      const o = OP[c.step];
      const classTop = (i) => [F.X0 + 80 * i + 60, F.Y0 + 80 * i + 20, 16];
      const pick = recap ? -1 : o.pick[c.goal];
      // Wires first, so blocks sit on top of them. Recap picks sit on the same screen row as their class.
      const pickAt = (i) => ({ x: F.X0 + 80 * i + 160, y: F.Y0 + 80 * i - 160 });
      const cardAt = (j) => ({ x: F.X1 + 120 * j, y: F.Y1 + 120 * j });
      if (recap) {
        RECAP[c.goal].forEach((_, i) => { const q = pickAt(i); p.wire({ key: "op-pw" + i, path: [classTop(i), [q.x + 60, q.y + 20, 30]], state: "flow", sig: "pw" + c.goal }); });
      } else {
        o.cards.forEach((card, j) => {
          const q = cardAt(j), chosen = j === pick;
          const from = c.step === 0 ? [F.X0 + 60, F.Y0 - 10, 16] : classTop(o.active[0]);
          const path = [from, [q.x + 60, q.y + 20, chosen ? 56 : 30]];
          p.wire({ key: "op-cw" + j, path, state: chosen ? "flow" : "soft", sig: "cw" + c.step + j + chosen });
          if (chosen) p.flow({ path, tone: "pass", count: 3, period: 1800 });
        });
      }
      CLASSES.forEach(([id, label], i) => {
        const hot = recap || (o && o.active.includes(i));
        const tone = recap ? "active" : c.step === 0 ? "work" : hot ? "active" : "base";
        p.block({ key: "op-cls-" + id, x: F.X0 + 80 * i, y: F.Y0 + 80 * i, z: 0, w: 120, d: 40, h: 16, tone, dim: !hot && c.step !== 0, top: label, fs: 12, sig: id + tone + hot, icon: CLASS_ICON[id], link: i + 2 });
      });
      const sheet = OP_CARD[c.step](c);
      p.card({ key: "op-card", title: sheet[0], rows: sheet[1], corner: "br", at: p.compact ? (p.narrow ? [200, 270] : [500, 330]) : undefined, sig: "card" + c.step + c.goal });
      const gz = OP_GAUGE[c.step];
      // Wider screens: the meter sits under the class column (a leader from a class would cross the
      // labels below it); phones keep it next to the class.
      const gAt = () => (p.narrow ? { at: classTop(o.active[o.active.length - 1]), dx: -110, dy: 90, anchor: "end" } : { at: [-286, 344], dx: 0, dy: 0, anchor: "middle" });
      if (gz) p.gauge({ key: "op-g", ...gAt(), value: gz[2], text: gz[1], label: gz[0], tone: gz[3] || "stop", sig: "g" + c.step });
      if (recap) {
        RECAP[c.goal].forEach((name, i) => {
          const q = pickAt(i);
          p.block({ key: "op-pick" + i, x: q.x, y: q.y, z: 0, w: 120, d: 40, h: 30, tone: "pass", top: name, fs: 12, sig: c.goal + name });
        });
        const q = pickAt(0);
        p.pill({ key: "op-p0", at: [q.x + 120, q.y + 20, 30], dx: p.narrow ? 0 : 70, dy: p.narrow ? -90 : -60, anchor: p.narrow ? "middle" : "start", text: ["Goal: " + c.goal, "one pick per class"], tone: "pass", fs: 12, sig: "rp" + c.goal });
        return;
      }
      o.cards.forEach((card, j) => {
        const chosen = j === pick;
        const { x, y } = cardAt(j);
        const h = chosen ? 56 : 30;
        p.block({ key: "op-card" + j, x, y, z: 0, w: 120, d: 40, h, tone: chosen ? "pass" : "base", label: card.label, fs: 12, sig: c.step + card.short + chosen });
        p.pill({ key: "op-cp" + j, at: [x + 120, y + 20, h], dx: 60, dy: -10, anchor: "start", text: [card.gain, card.cost], tone: chosen ? "pass" : "dark", fs: 12, sig: c.step + "cp" + j + chosen });
      });
    },
    readouts(c) {
      if (c.step === 7) {
        const r = RECAP[c.goal];
        return [
          ["Bottleneck", "All five classes"],
          ["Pick", "One per class · " + c.goal],
          ["Idle / host → memory", r[0] + " · " + r[1]],
          ["Compute → comm", r[2] + " · " + r[3]],
          ["Capacity", r[4]],
          ["Always", "Quality gate + same benchmark", "pass"],
        ];
      }
      const o = OP[c.step];
      const k = o.pick[c.goal];
      const card = o.cards[k];
      return [
        ["Bottleneck", o.cls],
        ["Pick", card.short + " · " + c.goal, "pass"],
        ["Gain", card.gain.replace(/^\+ /, "")],
        ["Cost", card.cost.replace(/^− /, ""), "stop"],
        ["Confirm with", card.ev, "log"],
        ["Other options", o.cards.filter((_, j) => j !== k).map((x) => x.short).join(" · ")],
      ];
    },
    quiz: [
      {
        q: "A roofline shows the hot kernel on the sloped part, far left of the ridge. Which change is likely to help?",
        options: ["Move fewer bytes: fuse kernels, lower-precision weights, or batch more", "Tune the GEMM for higher peak FLOP/s", "Add more nodes"],
        answer: 0,
        why: "Left of the ridge the kernel is memory-bound: only fewer bytes per useful FLOP (or more reuse per byte) raises its speed.",
      },
      {
        q: "Activation recompute fixes an out-of-memory error. What does it cost?",
        options: ["About one extra forward pass of compute", "Lower accuracy", "More PCIe traffic"],
        answer: 0,
        why: "Discarded activations are recomputed during backward; Chen et al. describe the cost as roughly one extra forward pass per mini-batch.",
      },
    ],
    sources: [SRC.nsys, SRC.rocprofSys, SRC.ncu, SRC.rocprofCompute, SRC.cudaGraphs, SRC.hipGraph, SRC.dataloader, SRC.flash, SRC.vllmKv, SRC.mmGuide, SRC.hipblaslt, SRC.cublas, SRC.mi355x, SRC.ddp, SRC.nvlink, SRC.zero, SRC.fsdp, SRC.ckpt, SRC.chen, SRC.paged],
  };

  /* ---------------------------------------------- Coach data and pseudocode traces */
  Object.assign(window.SystemsAnatomyMeta, {
    "product-names": {
      minutes: 8, level: "Beginner",
      metrics: ["Product", "Segment"],
      learn: [["Which product line a name belongs to", 0], ["How the letter or digits encode the architecture", 1], ["What suffixes like SXM, NVL, X and A mean", 2], ["How superchips, APUs and racks are named", 4], ["Which ID the compiler really sees", 6]],
      ideas: [
        "The first words name the market: data-center accelerator, workstation or gaming card, or CPU.",
        "One letter or digit encodes the architecture generation; the rest separates models within it.",
        "Suffixes change form factor, power, cooling or CPU content, not the chip generation.",
        "Capacity and memory type come from the spec label: count stacks × stack size.",
        "A G prefix or an A suffix means a CPU is built in, sharing memory or a fast link with the GPU.",
        "System names (NVL72, Helios) count the GPUs in one scale-up domain.",
        "Compilers target compute capability or a gfx ID, never the marketing name.",
        "Line, architecture, variant, memory, CPU, system, compiler target: seven slots decode any name.",
      ],
    },
    "bottlenecks": {
      minutes: 9, level: "Intermediate",
      metrics: ["Stage", "Limit", "Bites (judgement)"],
      learn: [["The eight stages on a GPU job's data path", 0], ["Why decode is limited by HBM bandwidth", 3], ["How the ridge point separates memory- from compute-bound", 4], ["Why scale-out is slower than scale-up", 6], ["Which tool reveals each stage", 8]],
      ideas: [
        "Storage feeds samples and absorbs checkpoints; a synchronous checkpoint stalls every rank.",
        "The host CPU launches every kernel; short kernels leave gaps the GPU cannot fill.",
        "PCIe is tens of times slower than HBM, so it hurts only when data keeps crossing it.",
        "Decode rereads all weights per token: time per token ≈ bytes ÷ HBM bandwidth.",
        "Above the ridge point the matrix cores limit the job; below it, memory does.",
        "Scale-up links carry per-layer tensor-parallel traffic; keep that traffic on them.",
        "Per direction a NIC carries 1/9 to 1/18 of NVLink: put data and pipeline parallelism across nodes.",
        "Power and thermal limits lower clocks; sustained training hits them first.",
        "The slowest stage sets the pace, and which one it is depends on the workload.",
      ],
    },
    "optimization-playbook": {
      minutes: 9, level: "Advanced",
      metrics: ["Bottleneck", "Pick"],
      learn: [["Why you classify the bottleneck before optimizing", 0], ["Fixes for host-bound and memory-bound kernels", 2], ["Fixes for compute- and communication-bound jobs", 4], ["What each memory-saving technique costs", 5], ["Why quantization needs a quality gate", 6]],
      ideas: [
        "A timeline plus a roofline classify the bottleneck; a fix for the wrong class buys only its cost.",
        "Host gaps shrink with graphs, async loading or bigger batches, each with its own cost.",
        "Memory-bound kernels speed up only when they move fewer bytes per useful FLOP.",
        "Compute-bound kernels need cheaper math (FP8/FP4) or better kernels for each shape.",
        "Communication is hidden by overlap and shortened by keeping tensor parallelism on fast links.",
        "Every capacity fix trades memory for compute, communication, PCIe traffic or accuracy.",
        "Quantization ships only after a golden-set comparison against the BF16 baseline.",
        "One pick per class, chosen by goal, and always measured with the same benchmark.",
      ],
    },
  });

  const PN_TRACE = {
    nvidia: ["line = 'Tensor Core GPU'      # data center", "arch = {'A': 'Ampere', 'H': 'Hopper', 'B': 'Blackwell'}['H']", "form = 'SXM'   # vs NVL = PCIe card", "mem = '80GB HBM3'  # 5 stacks × 16 GB", "superchip = Grace + 2 * Blackwell   # 'G' prefix", "domain = 72   # NVL72: GPUs per NVLink domain", "nvcc -arch=sm_90 kernel.cu   # H100 = CC 9.0", "decode('GB300 NVL72') -> Grace, Blackwell Ultra, 72 GPUs, CC 10.3"],
    amd: ["line = 'Instinct'   # CDNA, data center", "gen = {'MI300': 'CDNA 3', 'MI350': 'CDNA 4'}['MI300']", "kind = 'GPU' if suffix == 'X' else 'APU'", "mem = '192GB HBM3'  # 8 stacks × 24 GB", "apu = 24 * zen4_cores + 6 * xcd   # MI300A", "rack = 'Helios'   # 72 x MI455X", "hipcc --offload-arch=gfx942 kernel.hip", "decode('MI355X') -> Instinct, CDNA 4, liquid 1400 W, gfx950"],
    intel: ["line = 'Gaudi'   # AI accelerator", "gen = 3   # Gaudi 3: 2 dies, 8 MME, 64 TPC", "xeon6 = 'P-cores' or 'E-cores'", "mem = '128GB HBM2e'  # 8 chips, 3.7 TB/s", "host = 2 * 'Xeon Platinum 8570'   # DGX B200", "net = 24 * '200GbE RDMA'   # on chip", "device = torch.device('hpu')", "decode('Gaudi 3') -> accelerator, gen 3, 128 GB HBM2e, hpu"],
  };
  const BN_TRACE = [
    "iostat -x 1   # %util near 100 while GPUs idle?",
    "nsys profile -t cuda,nvtx python run.py   # or rocprof-sys",
    "nvidia-smi topo -m   # or: amd-smi topology",
    (c) => c.workload === "decode" ? "tok_per_s_max = hbm_bw / bytes_per_step" : "ncu --section MemoryWorkloadAnalysis   # or rocprof-compute",
    "ridge = peak_flops / hbm_bw   # ≈ 245 FLOP/B on MI300X",
    "all_reduce_perf -b 8 -e 8G -g 8   # nccl-tests / rccl-tests",
    "srun -N 2 all_reduce_perf -b 8 -e 8G -g 1   # across nodes",
    "nvidia-smi -q -d PERFORMANCE   # or: amd-smi metric",
    (c) => `bottleneck = max(stages, key=bite['${c.workload}'])`,
  ];
  const OP_TRACE = [
    (c) => ({ latency: "trace(one_request)  # TTFT, time per token", throughput: "roofline(top_kernels(trace(full_load)))", cost: "metric = tokens / (gpu_hours * price)" }[c.goal]),
    (c) => ({ latency: "g = torch.cuda.CUDAGraph(); g.replay()", throughput: "batch_size *= 2   # amortize launches", cost: "DataLoader(ds, num_workers=8, pin_memory=True)" }[c.goal]),
    (c) => ({ latency: "out = flash_attention(q, k, v)   # fused, exact", throughput: "max_num_seqs = 256   # continuous batching", cost: "model = quantize(model, 'fp8')   # then gate" }[c.goal]),
    (c) => ({ latency: "TunableOp / hipBLASLt tuning per GEMM shape", throughput: "with fp8_autocast(): loss = model(x)", cost: "with fp8_autocast(): loss = model(x)" }[c.goal]),
    (c) => ({ latency: "tp_size = gpus_per_node   # TP on NVLink / xGMI", throughput: "DDP(model, bucket_cap_mb=25)   # overlap", cost: "sbatch --switches=1 train.sh   # same leaf" }[c.goal]),
    (c) => ({ latency: "kv_cache_dtype = 'fp8'   # paged KV", throughput: "model = FSDP(model)   # 16 B/param -> 16/N", cost: "checkpoint(block, x)   # recompute in backward" }[c.goal]),
    (c) => ({ latency: "assert gate(golden, bf16, quant) and p99 <= slo", throughput: "calibrate(model, samples)   # rescale, then gate", cost: "keep_bf16(['lm_head'])   # then gate" }[c.goal]),
    (c) => `plan = {cls: pick[cls]['${c.goal}'] for cls in classes}`,
  ];
  Object.assign(lessonTraces, {
    "product-names": PN_STEPS.map((_, i) => (c) => PN_TRACE[c.vendor][i]),
    "bottlenecks": BN_TRACE,
    "optimization-playbook": OP_TRACE,
  });
})();
