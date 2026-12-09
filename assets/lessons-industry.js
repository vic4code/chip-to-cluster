/* Industry, benchmarks and customers: who builds what (Intel, AMD, NVIDIA), how to read public
   scoreboards, and how NVIDIA and AMD answer real customer problems.
   Towers, boards and racks are self-drawn schematics (positions are not to scale). Every product
   fact and number comes from the linked official pages (checked 2026-12-06). Bar heights are
   "illustrative shape" unless a board says "to scale". */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;
  const P = S.P;

  const SRC = {
    tpuIntro: ["Google Cloud · Introduction to Cloud TPU", "https://docs.cloud.google.com/tpu/docs/intro-to-tpu"],
    // Relationships and deals
    amdIntel2009: ["AMD · AMD and Intel settlement and cross-license (2009)", "https://ir.amd.com/news-events/press-releases/detail/321/amd-and-intel-announce-settlement-of-all-antitrust-and-ip-disputes"],
    amd10k: ["AMD · FY2025 Form 10-K (cross-license, TSMC, EPYC)", "https://ir.amd.com/financial-information/sec-filings/content/0000002488-26-000018/amd-20251227.htm"],
    ati: ["AMD · Completes acquisition of ATI (2006)", "https://ir.amd.com/financial-information/sec-filings/content/0001193125-06-217735/dex991.htm"],
    xilinx: ["AMD · Completes acquisition of Xilinx (2022)", "https://ir.amd.com/news-events/press-releases/detail/1047/amd-completes-acquisition-of-xilinx"],
    pensandoDeal: ["AMD · Acquisition of Pensando (2022)", "https://ir.amd.com/news-events/press-releases/detail/1071/amd-expands-data-center-solutions-capabilities-with-acquisition-of-pensando"],
    silo: ["AMD · Completes acquisition of Silo AI (2024)", "https://ir.amd.com/news-events/press-releases/detail/1210/amd-completes-acquisition-of-silo-ai-to-accelerate-development-and-deployment-of-ai-models-on-amd-hardware"],
    zt: ["AMD · Completes acquisition of ZT Systems (2025)", "https://newsroom.amd.com/news/amd-completes-acquisition-of-zt-systems/"],
    sanmina: ["AMD · ZT manufacturing business divested to Sanmina (2025)", "https://ir.amd.com/news-events/press-releases/detail/1263/amd-completes-divestiture-of-zt-systems-data-center-infrastructuremanufacturing-business-to-sanmina"],
    mellanox: ["NVIDIA · Completes acquisition of Mellanox (2020)", "https://nvidianews.nvidia.com/news/nvidia-completes-acquisition-of-mellanox-creating-major-force-driving-next-gen-data-centers"],
    armEnd: ["NVIDIA · Arm acquisition terminated (2022)", "https://nvidianews.nvidia.com/news/nvidia-and-softbank-group-announce-termination-of-nvidias-acquisition-of-arm-limited"],
    nvIntel: ["NVIDIA · NVIDIA and Intel to develop AI infrastructure and PC products (2025)", "https://nvidianews.nvidia.com/news/nvidia-and-intel-to-develop-ai-infrastructure-and-personal-computing-products"],
    intel8k: ["Intel · Form 8-K: $5.0B share sale to NVIDIA completed (Dec 2025)", "https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000204/intc-20251226.htm"],
    habana: ["Intel · Acquires Habana Labs (2019)", "https://www.intc.com/news-events/press-releases/detail/30/intel-acquires-artificial-intelligence-chipmaker-habana-labs"],
    intelFoundry: ["Intel · Intel Foundry launch, 14A roadmap (2024)", "https://www.intc.com/news-events/press-releases/detail/1675/intel-launches-worlds-first-systems-foundry-designed-for"],
    usGov: ["Intel · US government $8.9B investment (2025)", "https://www.intc.com/news-events/press-releases/detail/1748/intel-and-trump-administration-reach-historic-agreement-to"],
    softbank: ["SoftBank · $2B investment in Intel (2025)", "https://group.softbank/en/news/press/20250819"],
    intel10k: ["Intel · FY2024 Form 10-K (Falcon Shores, Jaguar Shores)", "https://www.intc.com/filings-reports/all-sec-filings/content/0000050863-25-000009/intc-20241228.htm"],
    xeon6: ["Intel · Xeon 6 (Sierra Forest, Granite Rapids) at Computex 2024", "https://www.intc.com/news-events/press-releases/detail/1697/intel-accelerates-ai-everywhere-at-computex-2024-redefines"],
    xeonHost: ["Intel · Gaudi 3 and Xeon 6 launch (host CPU share claim)", "https://www.intc.com/news-events/press-releases/detail/1713/intel-unveils-next-generation-ai-solutions-with-the-launch"],
    crescent: ["Intel · GPU D-series (formerly Crescent Island) at OCP 2026", "https://www.intc.com/news-events/press-releases/detail/1783/intel-accelerates-open-infrastructure-for-the-agentic-ai-era"],
    gaudi: ["Intel Gaudi · Gaudi architecture (docs.habana.ai)", "https://docs.habana.ai/en/latest/Gaudi_Overview/Gaudi_Architecture.html"],
    e830: ["Intel · Ethernet E830 and AI networking (2025)", "https://www.intc.com/news-events/press-releases/detail/1728/intel-unveils-leadership-ai-and-networking-solutions-with"],
    // Products
    blackwell: ["NVIDIA · Blackwell architecture (TSMC 4NP)", "https://www.nvidia.com/en-us/data-center/technologies/blackwell-architecture/"],
    grace: ["NVIDIA · Grace CPU", "https://www.nvidia.com/en-us/data-center/grace-cpu/"],
    vera: ["NVIDIA · Vera CPU", "https://www.nvidia.com/en-us/data-center/vera-cpu/"],
    dgxH100: ["NVIDIA · DGX H100 user guide (2× Xeon 8480C)", "https://docs.nvidia.com/dgx/dgxh100-user-guide/introduction-to-dgxh100.html"],
    dgxB200: ["NVIDIA · DGX B200 (2× Xeon Platinum 8570)", "https://www.nvidia.com/en-us/data-center/dgx-b200/"],
    mi355x: ["AMD · Instinct MI355X", "https://www.amd.com/en/products/accelerators/instinct/mi350/mi355x.html"],
    mi300x: ["AMD · Instinct MI300X", "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"],
    epyc: ["AMD · EPYC 9005 series", "https://www.amd.com/en/products/processors/server/epyc/9005-series.html"],
    ib: ["NVIDIA · InfiniBand (Quantum-X800)", "https://www.nvidia.com/en-us/networking/products/infiniband/"],
    spectrumx: ["NVIDIA · Spectrum-X Ethernet", "https://www.nvidia.com/en-us/networking/spectrumx/"],
    bluefield: ["NVIDIA · BlueField DPU", "https://www.nvidia.com/en-us/networking/products/data-processing-unit/"],
    pensando: ["AMD · Pensando networking (Pollara 400, Salina)", "https://www.amd.com/en/products/network-interface-cards/pensando.html"],
    pollara: ["AMD · Pollara 400 (first UEC-ready NIC) and Salina DPU announcement", "https://ir.amd.com/news-events/press-releases/detail/1220/amd-delivers-leadership-ai-performance-with-amd-instinct"],
    vulcano: ["AMD · AI networking built for scale (Vulcano 800 AI NIC)", "https://www.amd.com/en/blogs/2026/ai-networking-built-for-scale.html"],
    ualink: ["UALink Consortium · UALink 2.0 specification press release (2026)", "https://ualinkconsortium.org/wp-content/uploads/2026/04/UALink-2.0-Specification-PR_FINAL.pdf"],
    fusion: ["NVIDIA · NVLink Fusion", "https://www.nvidia.com/en-us/data-center/nvlink-fusion/"],
    uec: ["Ultra Ethernet Consortium", "https://ultraethernet.org/"],
    cudax: ["NVIDIA · CUDA-X GPU-accelerated libraries", "https://developer.nvidia.com/gpu-accelerated-libraries"],
    rocm: ["AMD · ROCm", "https://www.amd.com/en/products/software/rocm.html"],
    hipify: ["AMD · HIPIFY documentation", "https://rocm.docs.amd.com/projects/HIPIFY/en/latest/"],
    torchHip: ["PyTorch · HIP (ROCm) semantics", "https://docs.pytorch.org/docs/stable/notes/hip.html"],
    // Benchmarks
    trainRules: ["MLCommons · MLPerf Training rules", "https://raw.githubusercontent.com/mlcommons/training_policies/master/training_rules.adoc"],
    inferRules: ["MLCommons · MLPerf Inference rules", "https://raw.githubusercontent.com/mlcommons/inference_policies/master/inference_rules.adoc"],
    train61: ["MLCommons · MLPerf Training v6.1 results (Nov 2026)", "https://mlcommons.org/2026/11/mlperf-training-v6-1-results/"],
    infer61: ["MLCommons · MLPerf Inference v6.1 results (Sep 2026)", "https://mlcommons.org/2026/09/mlperf-inference-v6-1-results/"],
    trainBench: ["MLCommons · MLPerf Training benchmarks (dataset + quality target)", "https://mlcommons.org/benchmarks/training/"],
    imax: ["SemiAnalysis · InferenceMAX launch article (now InferenceX)", "https://newsletter.semianalysis.com/p/inferencemax-open-source-inference"],
    ix: ["SemiAnalysis · InferenceX repository", "https://github.com/SemiAnalysisAI/InferenceX"],
    linpack: ["TOP500 · The LINPACK benchmark (HPL)", "https://top500.org/project/linpack/"],
    top500: ["TOP500 · November 2026 list", "https://top500.org/lists/top500/2026/11/"],
    highs: ["TOP500 · November 2026 highlights (HPL-MxP)", "https://top500.org/lists/top500/2026/11/highs/"],
    green500: ["TOP500 · Green500 November 2026", "https://top500.org/lists/green500/2026/11/"],
    hpcgList: ["TOP500 · HPCG November 2026", "https://top500.org/lists/hpcg/2026/11/"],
    hpcg: ["HPCG benchmark", "https://www.hpcg-benchmark.org/"],
    mxp: ["HPL-MxP benchmark", "https://hpl-mxp.org/"],
    spec: ["SPEC · CPU 2017 overview", "https://www.spec.org/cpu2017/Docs/overview.html"],
    specPower: ["SPEC · SPECpower_ssj2008", "https://www.spec.org/power_ssj2008/"],
    stream: ["STREAM · reference (sustainable memory bandwidth)", "https://www.cs.virginia.edu/stream/ref.html"],
    aaMethod: ["Artificial Analysis · Methodology", "https://artificialanalysis.ai/methodology"],
    aaHw: ["Artificial Analysis · Hardware benchmarks", "https://artificialanalysis.ai/benchmarks/hardware"],
    arena: ["Arena (formerly LMArena) · About", "https://lmarena.ai/about"],
    // Customer solutions
    nim: ["NVIDIA · NIM microservices", "https://www.nvidia.com/en-us/ai-data-science/products/nim-microservices/"],
    dynamo: ["NVIDIA · Dynamo", "https://www.nvidia.com/en-us/ai/dynamo/"],
    trtllm: ["NVIDIA · TensorRT-LLM", "https://developer.nvidia.com/tensorrt-llm"],
    nvfp4: ["NVIDIA · Introducing NVFP4", "https://developer.nvidia.com/blog/introducing-nvfp4-for-efficient-and-accurate-low-precision-inference/"],
    nemo: ["NVIDIA · NeMo", "https://www.nvidia.com/en-us/ai-data-science/products/nemo/"],
    bcm: ["NVIDIA · Base Command Manager", "https://www.nvidia.com/en-us/data-center/base-command-manager/"],
    runai: ["NVIDIA · Run:ai", "https://www.nvidia.com/en-us/software/run-ai/"],
    runaiOss: ["NVIDIA · Run:ai is now open source (Oct 2026)", "https://developer.nvidia.com/blog/nvidia-runai-is-now-open-source-as-part-of-nvidia-dsx-ai-factory-platform/"],
    mission: ["NVIDIA · Mission Control", "https://www.nvidia.com/en-us/data-center/mission-control/"],
    dcgm: ["NVIDIA · DCGM", "https://developer.nvidia.com/dcgm"],
    mig: ["NVIDIA · Multi-Instance GPU (MIG)", "https://www.nvidia.com/en-us/technologies/multi-instance-gpu/"],
    nvOperator: ["NVIDIA · GPU Operator", "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/index.html"],
    superpod: ["NVIDIA · DGX SuperPOD reference architecture (GB200)", "https://docs.nvidia.com/dgx-superpod/reference-architecture-scalable-infrastructure-gb200/latest/index.html"],
    eai: ["AMD · Enterprise AI Suite (AIMs, Resource Manager)", "https://www.amd.com/en/developer/resources/enterprise-ai-suite.html"],
    eaiDocs: ["AMD · Enterprise AI Suite documentation", "https://enterprise-ai.docs.amd.com/en/latest/"],
    arm: ["AMD · Resource Manager (ROCm blog)", "https://rocm.blogs.amd.com/software-tools-optimization/amd-resource-manager/README.html"],
    quark: ["AMD · Quark quantization", "https://quark.docs.amd.com/latest/"],
    aiter: ["AMD · AITER (GitHub)", "https://github.com/ROCm/aiter"],
    primus: ["AMD · Primus training framework (GitHub)", "https://github.com/AMD-AGI/Primus"],
    amdOperator: ["AMD · GPU Operator", "https://instinct.docs.amd.com/projects/gpu-operator/en/latest/"],
    partition: ["AMD · MI300X GPU partitioning (CPX, NPS)", "https://instinct.docs.amd.com/projects/amdgpu-docs/en/latest/gpu-partitioning/mi300x/overview.html"],
    sriov: ["AMD · MxGPU virtualization with SR-IOV", "https://instinct.docs.amd.com/projects/virt-drv/en/latest/"],
    devCloud: ["AMD · Developer Cloud", "https://www.amd.com/en/developer/resources/cloud-access/amd-developer-cloud.html"],
    rvs: ["AMD · ROCm Validation Suite", "https://rocm.docs.amd.com/projects/ROCmValidationSuite/en/latest/"],
    dme: ["AMD · Device Metrics Exporter", "https://instinct.docs.amd.com/projects/device-metrics-exporter/en/latest/"],
    helios: ["AMD · Helios rack-scale platform", "https://www.amd.com/en/products/rackscale-solutions/helios.html"],
    heliosLaunch: ["AMD · Helios launch blog (Jul 2026)", "https://www.amd.com/en/blogs/2026/amd-launches-helios-the-highest-performing-rackscale-ai-infrastructure-solution.html"],
    vllm: ["vLLM documentation", "https://docs.vllm.ai/en/latest/"],
    sglang: ["SGLang documentation", "https://docs.sglang.io/"],
  };

  // A callout placed toward a fixed screen spot (target = [u, v] in drawing units).
  function pillTo(p, key, at, target, text, tone, sig) {
    const [u, v] = P(...at);
    p.pill({ key, at, dx: target[0] - u, dy: target[1] - v, anchor: "middle", text, tone, fs: 12.5, sig });
  }
  // A column of labelled bars in screen space (timelines, checklists).
  function rows(p, key, x, y, w, list, tone) {
    const pitch = Math.max(28, p.min * 1.6);
    list.forEach((text, i) => p.rect({ key: key + i, x, y: y + i * pitch, w, h: 22, tone, text, fs: 12.5, sig: key + tone + text }));
    return y + list.length * pitch;
  }

  /* ===================================================== A · Vendor map */
  const VM = {
    intel: { name: "Intel", cpu: ["Xeon 6"], gpu: ["Gaudi 3"], net: ["Ethernet E830"], sw: ["Gaudi software"] },
    amd: { name: "AMD", cpu: ["EPYC 9005"], gpu: ["Instinct MI355X"], net: ["Pensando NICs"], sw: ["ROCm · HIP"] },
    nvidia: { name: "NVIDIA", cpu: ["Grace · Vera"], gpu: ["Blackwell GPUs"], net: ["IB · Spectrum-X"], sw: ["CUDA · CUDA-X"] },
  };
  const VM_SHORT = { "nvidia.gpu": ["Blackwell"], "amd.net": ["Pensando"] };
  const VM_ORDER = ["intel", "amd", "nvidia"];
  const VM_LAYERS = ["cpu", "gpu", "net", "sw"];
  const VM_NAMES = ["CPUs", "GPUs", "Networking", "Foundry", "Deals", "Standards", "Software", "Recap"];

  // Floor matrix: vendor columns along x, layer rows along y (Software at the back, Foundry in front).
  const VM_ROW = { sw: 0, net: 1, gpu: 2, cpu: 3, fab: 4 };
  const VM_ROW_NAME = ["Software", "Network", "GPU", "CPU", "Foundry"];
  function vmGeo(p) {
    const w = 160, d = 40, h = 28;
    const X = (v) => [0, 200, 400][VM_ORDER.indexOf(v)];
    const Y = (l) => VM_ROW[l] * 80;
    // Centre of a tile top (key "vendor.layer"; "vendor.roof" is the name tile behind the matrix).
    const top = (key) => {
      const [v, l] = key.split(".");
      return [X(v) + w / 2, l === "roof" ? -60 : Y(l) + d / 2, l === "roof" ? 30 : h];
    };
    return { w, d, h, X, Y, top };
  }

  // Which tiles light up, and which links appear, for a step and view.
  function vmState(c) {
    const coop = c.view === "coop";
    const s = { shelf: {}, slab: { intel: "base", tsmc: "base" }, roof: {}, links: [], ualink: null, fusion: null, uec: null, torch: null };
    const layer = (l, tone) => VM_ORDER.forEach((v) => { s.shelf[v + "." + l] = tone; });
    const on = (keys, tone) => keys.forEach((k) => { s.shelf[k] = tone; });
    switch (c.step) {
      case 0: if (coop) { on(["intel.cpu", "amd.cpu", "nvidia.gpu"], "pass"); s.links.push(["intel.cpu", "amd.cpu", 200], ["nvidia.gpu", "intel.cpu", 270]); } else layer("cpu", "active"); break;
      case 1: if (coop) { on(["nvidia.gpu", "intel.cpu"], "pass"); s.links.push(["nvidia.gpu", "intel.cpu", 270]); } else layer("gpu", "active"); break;
      case 2: if (coop) { layer("net", "pass"); s.uec = "pass"; } else layer("net", "active"); break;
      case 3: if (coop) { s.slab.tsmc = "pass"; on(["amd.gpu", "nvidia.gpu"], "pass"); } else { s.slab.intel = "active"; s.slab.tsmc = "active"; } break;
      case 4: if (coop) { s.roof.intel = "pass"; s.roof.nvidia = "pass"; s.links.push(["nvidia.roof", "intel.roof", 90]); } else on(["amd.gpu", "amd.net", "amd.sw", "intel.gpu", "nvidia.net", "nvidia.cpu"], "active"); break;
      case 5: if (coop) { s.ualink = "pass"; s.fusion = "pass"; on(["intel.cpu"], "pass"); s.links.push(["nvidia.gpu", "intel.cpu", 270]); } else { s.ualink = "active"; s.fusion = "active"; } break;
      case 6: if (coop) { on(["amd.sw", "nvidia.sw"], "pass"); s.torch = "pass"; } else layer("sw", "active"); break;
      default:
        if (coop) { VM_LAYERS.forEach((l) => layer(l, "pass")); s.slab.tsmc = "pass"; s.uec = "pass"; s.torch = "pass"; s.links.push(["intel.cpu", "amd.cpu", 200], ["nvidia.gpu", "intel.cpu", 270]); }
        else { VM_LAYERS.forEach((l) => layer(l, "active")); s.slab.intel = "active"; s.slab.tsmc = "active"; s.ualink = "active"; s.fusion = "active"; }
    }
    return s;
  }

  const VM_LINK_TEXT = {
    0: { "intel.cpu>amd.cpu": ["2009 x86", "cross-license"], "nvidia.gpu>intel.cpu": ["DGX H100 / B200", "use Xeon host CPUs"] },
    1: { "nvidia.gpu>intel.cpu": ["Intel x86 SoCs", "+ NVIDIA RTX chiplets"] },
    4: { "nvidia.roof>intel.roof": ["NVIDIA $5B in Intel", "closed Dec 2025"] },
    5: { "nvidia.gpu>intel.cpu": ["custom x86 CPUs", "with NVLink"] },
  };
  const VM_DEALS = {
    compete: ["2006 AMD + ATI $5.4B", "2019 Intel + Habana $2B", "2020 NVIDIA + Mellanox $7B", "2022 NVIDIA–Arm called off", "2022 AMD + Xilinx (stock)", "2022 AMD + Pensando $1.9B", "2024 AMD + Silo AI $665M", "2025 AMD + ZT Systems"],
    coop: ["2009 Intel–AMD x86 license", "2025 US gov $8.9B in Intel", "2025 SoftBank $2B in Intel", "2025 ZT plants → Sanmina", "2025 NVIDIA $5B in Intel", "2025 x86 SoCs + NVIDIA RTX"],
  };
  const VM_RECAP = {
    compete: ["CPU: Xeon vs EPYC vs Arm", "GPU: NVIDIA, AMD, Intel", "Network: IB vs Ethernet", "Fabs: TSMC vs Intel", "Deals: buy missing layers", "Links: NVLink vs UALink", "Software: CUDA vs ROCm"],
    coop: ["CPU: x86 cross-license", "GPU: RTX chiplets in Intel", "Network: Ethernet and UEC", "Fabs: AMD + NVIDIA on TSMC", "Deals: stakes in Intel", "Links: UALink board", "Software: PyTorch on both"],
  };

  // Worksheets (top-right card) per step: verified facts and simple sums of verified numbers.
  const VM_CARD = {
    compete: [
      ["Server CPUs", [["Intel Xeon 6", "E-core + P-core"], ["AMD EPYC 9005", "up to 192 cores"], ["NVIDIA Grace", "72 Arm V2 cores"], ["NVIDIA Vera", "Arm-compatible"]]],
      ["Accelerators", [["NVIDIA", "Blackwell B200/B300"], ["AMD MI355X", "288 GB HBM3E"], ["Intel Gaudi 3", "128 GB HBM2e"], ["Intel next", "Jaguar Shores"]]],
      ["Scale-out networks", [["Mellanox 2020", "$7B → IB, Spectrum-X"], ["Pensando 2022", "$1.9B → Pollara"], ["Pollara 400", "400 Gbps, UEC-ready"], ["Intel E830", "up to 200GbE"]]],
      ["Who makes the dies", [["Blackwell", "TSMC 4NP"], ["MI355X", "TSMC 3nm | 6nm"], ["MI300X", "TSMC 5nm | 6nm"], ["Intel", "own fabs, 14A next"]]],
      ["AMD deals with a price", [["ATI 2006", "$5.4B"], ["Pensando 2022", "$1.9B"], ["Silo AI 2024", "$0.665B"], ["Sum", "≈ $8.0B", true]]],
      ["Scale-up fabrics", [["NVLink Fusion", "NVIDIA, semi-custom"], ["UALink 2.0", "ratified Apr 2026"], ["UALink board", "AMD, Intel + 10"], ["AMD Helios", "uses UALink"]]],
      ["Software stacks", [["NVIDIA", "CUDA + CUDA-X"], ["AMD", "ROCm + HIP"], ["CUDA → HIP", "HIPIFY", true], ["Intel Gaudi", "own stack"]]],
      null,
    ],
    coop: [
      ["Shared x86, shared hosts", [["2009 settlement", "Intel paid $1.25B"], ["Cross-license", "in AMD 10-K"], ["DGX H100 host", "2× Xeon 8480C", true], ["DGX B200 host", "2× Xeon 8570", true]]],
      ["NVIDIA + Intel, Sep 2025", [["PC chips", "x86 + RTX chiplet", true], ["Data center", "custom x86 + NVLink"], ["Stake", "$5B at $23.28"]]],
      ["Common Ethernet", [["NVIDIA", "Spectrum-X"], ["AMD", "Pollara 400"], ["Intel", "E830"], ["Open spec", "Ultra Ethernet", true]]],
      ["One foundry, two rivals", [["Blackwell", "TSMC 4NP", true], ["MI355X", "TSMC 3nm | 6nm", true], ["MI300X", "TSMC 5nm | 6nm"], ["AMD 10-K", "TSMC for HPC wafers"]]],
      ["Money into Intel, 2025", [["US government", "$8.9B"], ["SoftBank", "$2.0B"], ["NVIDIA (closed Dec)", "$5.0B"], ["Total", "$15.9B", true]]],
      ["Cooperation on specs", [["UALink board", "AMD + Intel + 10", true], ["UEC", "open Ethernet"], ["NVLink Fusion", "partner chips"], ["Intel for NVIDIA", "x86 with NVLink"]]],
      ["One framework", [["PyTorch on ROCm", "reuses torch.cuda", true], ["Code changes", "few, if any"], ["HIP", "AMD and NVIDIA"]]],
      null,
    ],
  };

  const VM_ROWS = [
    {
      intel: "Xeon 6: E-core Sierra Forest, P-core Granite Rapids; host CPU in DGX H100 (2× Xeon 8480C) and DGX B200 (2× Xeon Platinum 8570)",
      amd: "5th Gen EPYC 9005 (Turin), up to 192 Zen 5 / Zen 5c cores; x86 under the 2009 cross-license",
      nvidia: "Grace: 72 Arm Neoverse V2 cores (144 in the Superchip) · Vera: Arm-compatible Olympus cores",
    },
    {
      intel: "Gaudi 3 (128 GB HBM2e, from Habana); Crescent Island announced; Jaguar Shores next",
      amd: "Instinct MI300X, MI355X (288 GB HBM3E); MI400 series for Helios",
      nvidia: "Hopper, Blackwell (B200, B300), Vera Rubin",
    },
    {
      intel: "Ethernet E830, up to 200GbE",
      amd: "Pensando: Pollara 400 (UEC-ready, 400 Gbps), Salina DPU, Vulcano 800 AI NIC",
      nvidia: "Mellanox line: Quantum-X800 InfiniBand, Spectrum-X Ethernet, BlueField DPU",
    },
    {
      intel: "Own fabs; Intel Foundry (2024) serves outside customers, 14A on the roadmap",
      amd: "TSMC: MI355X on 3nm | 6nm, MI300X on 5nm | 6nm",
      nvidia: "TSMC: Blackwell on custom 4NP",
    },
    {
      intel: "Bought Habana (~$2B, 2019); 2025 stakes: US gov $8.9B, SoftBank $2B, NVIDIA $5B",
      amd: "ATI 2006, Xilinx + Pensando 2022, Silo AI 2024, ZT Systems 2025 (factories to Sanmina)",
      nvidia: "Mellanox 2020 ($7B); Arm deal ended 2022; 214.8M Intel shares at $23.28",
    },
    {
      intel: "UALink Consortium board member",
      amd: "UALink board member; Helios uses UALink; Pollara is UEC-ready",
      nvidia: "NVLink Fusion: NVLink for semi-custom partner chips",
    },
    {
      intel: "Intel Gaudi software stack",
      amd: "ROCm + HIP; HIPIFY translates CUDA to HIP; PyTorch reuses torch.cuda",
      nvidia: "CUDA + CUDA-X libraries and tools",
    },
    {
      intel: "Xeon · Gaudi · E830 · Intel Foundry",
      amd: "EPYC · Instinct · Pensando · ROCm (on TSMC)",
      nvidia: "Grace / Vera · Blackwell · IB / Spectrum-X · CUDA (on TSMC)",
    },
  ];
  const VM_FOCUS = {
    compete: ["x86 rivals + Arm entrant", "Three accelerator lines", "InfiniBand vs Ethernet", "Intel Foundry vs TSMC", "Buying missing layers", "UALink vs NVLink Fusion", "CUDA vs ROCm", "Every layer contested"],
    coop: ["Cross-license · Xeon in DGX", "RTX chiplets in Intel SoCs", "Shared Ethernet · UEC", "AMD + NVIDIA both on TSMC", "Stakes in Intel", "Open specs · NVLink Fusion", "PyTorch runs on both", "Fabs, specs, deals shared"],
  };
  const VM_KEY = {
    compete: [
      "Intel claimed in 2024 that 73% of GPU-accelerated servers use Xeon as host CPU (vendor claim)",
      "Intel 10-K: Falcon Shores became an internal test chip; Jaguar Shores is next",
      "Mellanox ($7B) and Pensando (~$1.9B) bought each company its network",
      "Intel Foundry competes with TSMC for outside customers",
      "NVIDIA dropped Arm in 2022 because of regulatory challenges",
      "UALink 2.0 specification set ratified April 2026",
      "HIPIFY lowers the cost of leaving CUDA",
      "Compete on products in every layer",
    ],
    coop: [
      "2009 settlement: Intel paid AMD $1.25B and both signed a patent cross-license",
      "Intel will build x86 SoCs with NVIDIA RTX GPU chiplets (Sep 2025)",
      "Pollara 400: industry's first UEC-ready NIC",
      "AMD 10-K names TSMC for its HPC wafers",
      "Intel sold 214,776,632 shares to NVIDIA for $5.0B on 26 Dec 2025",
      "Intel will build custom data-center CPUs with NVLink for NVIDIA",
      "PyTorch for ROCm needs very few code changes, if any",
      "Cooperate on licences, fabs, standards and frameworks",
    ],
  };

  L["vendor-map"] = {
    id: "vendor-map",
    title: "Intel, AMD and NVIDIA: who builds what",
    goal: "Map CPUs, GPUs, networking, foundry, deals, standards and software for the three companies, and see where they compete and where they depend on each other.",
    viewBox: "-540 -190 1160 660",
    compactViewBox: "-330 -170 900 660",
    legend: [["Contested layer", "#a84028"], ["Shared / cooperating", "#2e7556"], ["Cooperation link", "#356283"], ["Company", "#3a3439"]],
    toggles: [{ id: "view", label: "View", options: [["compete", "Compete"], ["coop", "Cooperate"]] }],
    steps: [
      {
        name: "CPUs",
        tag: "Layer 1 · CPU",
        title: (c) => c.view === "coop" ? "Rivals share a licence, and NVIDIA's DGX servers use Intel Xeon" : "Xeon and EPYC fight for x86 sockets; NVIDIA brings Arm",
        copy: (c) => c.view === "coop"
          ? "The same rivals depend on each other. The 2009 settlement ended all disputes between AMD and Intel: Intel paid AMD $1.25 billion and both signed a patent cross-license, which AMD's FY2025 10-K still lists. And NVIDIA's own DGX servers use Intel Xeon as the host CPU: DGX H100 has 2× Xeon 8480C and DGX B200 has 2× Xeon Platinum 8570."
          : "Intel and AMD are the two x86 server-CPU makers: Intel controls the x86 instruction set, and AMD builds x86 chips under the patent cross-license signed in 2009. In practice that means Xeon 6 against 5th Gen EPYC (up to 192 cores) in server deals. NVIDIA does not make x86; its Grace (72 Arm Neoverse V2 cores per chip, 144 in the two-chip Grace CPU Superchip) and Vera (Arm-compatible Olympus cores) CPUs sit next to its GPUs in superchips such as GB200.",
        note: ["Why the CPU matters in AI", "In a GPU server the host CPU feeds data, runs the framework's Python and handles I/O, so the CPU choice (Xeon, EPYC or Grace) is part of every AI system design."],
      },
      {
        name: "GPUs",
        tag: "Layer 2 · Accelerator",
        title: (c) => c.view === "coop" ? "NVIDIA GPU chiplets are heading into Intel x86 chips" : "Three accelerator lines compete for AI budgets",
        copy: (c) => c.view === "coop"
          ? "In September 2025 NVIDIA and Intel agreed that Intel will build x86 system-on-chips that integrate NVIDIA RTX GPU chiplets for PCs, plus custom data-center x86 CPUs for NVIDIA's platforms. A GPU rival and a CPU rival become suppliers to each other: Intel gets NVIDIA graphics, NVIDIA gets x86 CPUs that connect over NVLink."
          : "NVIDIA sells data-center GPUs from Hopper to Blackwell (B200, B300) and next Vera Rubin. AMD answers with Instinct: MI300X, then MI355X with 288 GB of HBM3E, and the MI400 series for its Helios rack. Intel sells Gaudi 3 (128 GB HBM2e), which grew out of its 2019 Habana purchase, has announced the Crescent Island inference GPU, and says Jaguar Shores will follow after Falcon Shores became an internal test chip.",
        note: ["Naming detail", "Intel's FY2024 10-K calls Jaguar Shores its \"first generally programmable GPU AI accelerator\", so Gaudi is best described as an AI accelerator rather than a GPU. Cloud providers also design their own chips, such as Google's TPU, which Google offers through Google Cloud; the TPU lesson covers it."],
      },
      {
        name: "Networking",
        tag: "Layer 3 · Network",
        title: (c) => c.view === "coop" ? "Ethernet is the common ground" : "Each vendor bought or built its own network",
        copy: (c) => c.view === "coop"
          ? "Spectrum-X, Pollara and E830 all speak Ethernet, and the Ultra Ethernet Consortium (UEC) is defining an open, interoperable Ethernet communication stack for AI and HPC at scale. AMD markets Pollara 400 as the industry's first UEC-ready NIC. On Ethernet a customer can combine switches and NICs from different vendors; InfiniBand, by contrast, comes from NVIDIA's Mellanox line."
          : "NVIDIA's $7 billion Mellanox purchase (2020) became Quantum InfiniBand switches (Quantum-X800 for giant AI clusters), Spectrum-X Ethernet and BlueField DPUs. AMD's ~$1.9 billion Pensando purchase (2022) became the Pollara 400 AI NIC (400 Gbps, UEC-ready), the Salina DPU and the Vulcano 800 AI NIC for Helios. Intel ships Ethernet E830 adapters with up to 200GbE.",
        note: ["Scale-up vs scale-out", "NVLink, Infinity Fabric and UALink connect GPUs inside a node or rack (scale-up). InfiniBand and Ethernet NICs connect nodes to each other (scale-out)."],
      },
      {
        name: "Foundry",
        tag: "Layer 0 · Manufacturing",
        title: (c) => c.view === "coop" ? "AMD and NVIDIA build on the same foundry" : "Intel Foundry wants the wafers TSMC builds",
        copy: (c) => c.view === "coop"
          ? "On the supply side the two GPU rivals sit on the same base: TSMC makes Blackwell (custom 4NP process), MI355X (3nm | 6nm) and MI300X (5nm | 6nm), and AMD's 10-K names TSMC for its HPC wafers. TSMC capacity therefore shapes how many GPUs either vendor can ship. Two numbers in a spec such as \"3nm | 6nm\" mean the package mixes chiplets built on two process nodes."
          : "NVIDIA and AMD design chips but do not run fabs: Blackwell is made on a custom TSMC 4NP process, MI355X on TSMC 3nm and 6nm, MI300X on TSMC 5nm and 6nm. Intel runs its own fabs and in February 2024 launched Intel Foundry to build chips for outside customers too, adding Intel 14A to its roadmap. That puts Intel in direct competition with TSMC for the wafers of other chip designers.",
        note: ["Customer angle", "Foundry, packaging and memory supply limit how many accelerators ship. Customers often ask an FAE about lead times and allocation, not only speed."],
      },
      {
        name: "Deals",
        tag: "Timeline",
        title: (c) => c.view === "coop" ? "Money now flows between rivals" : "Each company bought the layer it was missing",
        copy: (c) => c.view === "coop"
          ? "In August 2025 the US government agreed to invest $8.9 billion in Intel stock and SoftBank $2 billion. NVIDIA agreed to invest $5 billion in Intel at $23.28 per share, completed on 26 December 2025, alongside the joint x86 RTX SoCs and custom x86 CPUs with NVLink. AMD sold ZT Systems' U.S. data-center manufacturing business to Sanmina in October 2025, so a partner builds the hardware."
          : "AMD bought ATI (about $5.4B, 2006) for GPUs, then Xilinx (all-stock, 2022) for adaptive chips, Pensando (about $1.9B, 2022) for networking, Silo AI (about $665M, 2024) for AI model expertise and ZT Systems (2025) for rack-scale design. Intel bought Habana Labs (about $2B, 2019), the origin of Gaudi. NVIDIA bought Mellanox ($7B, 2020) but terminated its Arm purchase in 2022 because of significant regulatory challenges.",
        note: ["Interview angle", "Name the deal and the layer it filled: ATI → GPUs, Pensando → NICs and DPUs, ZT Systems → racks (Helios), Silo AI → model expertise."],
      },
      {
        name: "Standards",
        tag: "Open specs",
        title: (c) => c.view === "coop" ? "Open specs let rivals interoperate" : "UALink and NVLink Fusion compete to wire GPUs together",
        copy: (c) => c.view === "coop"
          ? "Standards are where competitors cooperate on purpose. AMD and Intel sit on the same UALink board, the Ultra Ethernet Consortium writes one open Ethernet stack for AI and HPC, and NVLink Fusion opens NVLink to semi-custom chips, including the custom x86 CPUs with NVLink that Intel will build for NVIDIA."
          : "Scale-up links decide how many GPUs act like one large machine. NVIDIA's NVLink is its own fabric; NVLink Fusion offers it for semi-custom partner chips. The UALink Consortium, whose board includes AMD, Intel, Apple, AWS, Google, Meta, Microsoft and others, ratified its UALink 2.0 specification set in April 2026, and AMD's Helios rack lists UALink.",
        note: ["Interview angle", "Customers ask about lock-in: open specs (UALink, UEC Ethernet) against a proprietary fabric with a long track record (NVLink). Separate what ships today from what is on a roadmap."],
      },
      {
        name: "Software",
        tag: "Layer 4 · Software",
        title: (c) => c.view === "coop" ? "Frameworks hide most of the difference" : "CUDA's head start vs ROCm's open stack",
        copy: (c) => c.view === "coop"
          ? "Most AI teams write PyTorch, not raw CUDA. PyTorch for ROCm intentionally reuses the torch.cuda interfaces, so very few code changes are needed, if any; HIP itself is meant for code that must stay portable between AMD and NVIDIA. That shared framework layer is why a proof of concept can start with the customer's own scripts."
          : "NVIDIA's strongest asset is CUDA plus CUDA-X, a large collection of GPU-accelerated libraries, tools and technologies. AMD's answer is ROCm, its open software stack for AI and HPC on AMD GPUs, with HIP as a CUDA-like C++ dialect; HIPIFY automatically translates CUDA source into portable HIP C++. Intel's Gaudi has its own software stack.",
        note: ["Interview angle", "Separate the layers: framework code (PyTorch) usually ports as is; custom CUDA kernels need HIPIFY and tuning; vendor libraries are swapped underneath (cuBLAS → hipBLAS)."],
      },
      {
        name: "Recap",
        tag: "Summary",
        title: (c) => c.view === "coop" ? "The same three companies also depend on each other" : "Every layer has at least two contenders",
        copy: (c) => c.view === "coop"
          ? "x86 rests on a 2009 cross-license; DGX servers use Xeon hosts; AMD and NVIDIA share TSMC; NVIDIA owns part of Intel and will co-design chips with it; and open specs (UALink, UEC) plus PyTorch let customers mix vendors. Switch to Compete to see the same map as a battlefield."
          : "CPUs: Xeon vs EPYC, with NVIDIA's Arm Grace and Vera. GPUs: NVIDIA vs Instinct vs Gaudi. Networks: InfiniBand and Spectrum-X vs Pensando vs E830. Fabs: TSMC vs Intel Foundry. Scale-up: NVLink vs UALink. Software: CUDA vs ROCm. Switch to Cooperate to see where they rely on each other.",
        note: ["One-line takeaway", "They compete on products in every layer and cooperate on licences, fabs, standards and frameworks."],
      },
    ],
    status: (c) => (c.view === "coop" ? "Cooperate" : "Compete") + " · " + VM_NAMES[c.step],
    draw(p, c) {
      const G = vmGeo(p);
      const s = vmState(c);
      const view = c.view === "coop" ? "coop" : "compete";
      // Cooperation links: high arcs between the tiles involved, drawn first so tiles and labels stay on top.
      for (const [a, b, hgt] of s.links) {
        const A = G.top(a), B = G.top(b);
        const lift = Math.max(A[2], B[2]) + hgt;
        const path = [A, [A[0], A[1], lift], [B[0], B[1], lift], B];
        p.wire({ key: "vm-link-" + a + b, path, state: "kv", width: "wide", sig: "l" + c.step + a + b });
        p.flow({ path, tone: "kv", count: 3, period: 2400 });
        const text = VM_LINK_TEXT[c.step]?.[a + ">" + b];
        if (text) pillTo(p, "vm-lp-" + a + b, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, lift], a === "intel.cpu" ? [-330, -100] : [60, -160], text, "pass", "lp" + c.step + a + b);
      }
      // Company tiles behind the matrix (click: jump to Deals).
      for (const v of VM_ORDER) {
        const roof = s.roof[v] || "ink";
        p.block({ key: "vm-roof-" + v, x: G.X(v), y: -80, z: 0, w: G.w, d: 40, h: 30, tone: roof, label: [VM[v].name], fs: 13, sig: "roof" + v + roof, link: 5 });
      }
      // One row per layer, back (software) to front (foundry); each tile opens its layer's step.
      const ICON = { sw: "gear", net: "net", gpu: "matrix", cpu: "chip" };
      const STEP = { cpu: 1, gpu: 2, net: 3, sw: 7 };
      // Hardware rows are drawn as the parts they stand for; software stays a plain tile. Phones keep
      // plain tiles: at that size the parts are too small to show the contested/shared colour.
      const KIND = p.compact ? {} : { cpu: "chip", gpu: "gpu-card", net: "switch" };
      const fab = (o) => (p.compact ? p.block(o) : p.sprite({ ...o, kind: "datahall", labelAt: "face" }));
      for (const l of ["sw", "net", "gpu", "cpu"]) {
        for (const v of VM_ORDER) {
          const tone = s.shelf[v + "." + l] || "base";
          const label = (p.compact && VM_SHORT[v + "." + l]) || VM[v][l];
          const o = { key: "vm-" + v + "-" + l, x: G.X(v), y: G.Y(l), z: 0, w: G.w, d: G.d, h: G.h, tone, label, fs: 13, sig: v + l + tone, icon: ICON[l], link: STEP[l] };
          if (KIND[l]) p.sprite({ ...o, kind: KIND[l], labelAt: "face" });
          else p.block(o);
        }
      }
      fab({ key: "vm-fab-intel", x: G.X("intel"), y: G.Y("fab"), z: 0, w: G.w, d: G.d, h: G.h, tone: s.slab.intel, label: ["Intel Foundry"], fs: 13, sig: "fi" + s.slab.intel, icon: "disk", link: 4 });
      fab({ key: "vm-fab-tsmc", x: G.X("amd"), y: G.Y("fab"), z: 0, w: G.X("nvidia") + G.w - G.X("amd"), d: G.d, h: G.h, tone: s.slab.tsmc, label: [p.compact ? "TSMC" : "TSMC · makes AMD and NVIDIA dies"], fs: 13, sig: "ft" + s.slab.tsmc, icon: "disk", link: 4 });
      // Row names at the right end of each row.
      if (!p.compact) VM_ROW_NAME.forEach((name, r) => p.caption({ key: "vm-rn" + r, at: [G.X("nvidia") + G.w + 24, r * 80 + 20, 0], text: name, tone: "strong", fs: 13, anchor: "start" }));
      // Shared standards and frameworks sit on the company tiles: UALink, NVLink Fusion, PyTorch.
      const slab = (key, from, to, tone, label, short) => p.block({ key, x: G.X(from) + 8, y: -76, z: 30, w: G.X(to) + G.w - G.X(from) - 16, d: 32, h: 24, tone, label: [p.compact ? short : label], fs: 12.5, sig: key + tone, link: 6 });
      if (s.torch) slab("vm-torch", "amd", "nvidia", s.torch, "PyTorch · torch.cuda on CUDA and ROCm", "PyTorch");
      if (s.ualink) slab("vm-ualink", "intel", "amd", s.ualink, "UALink · AMD, Intel + others", "UALink");
      if (s.fusion) slab("vm-fusion", "nvidia", "nvidia", s.fusion, "NVLink Fusion", "NVLink F.");
      // Live meter: Intel's own host-CPU claim (a vendor claim, labelled as such).
      if (c.step === 0 && view === "compete") p.gauge({ key: "vm-g", at: G.top("intel.cpu"), dx: -330 - P(...G.top("intel.cpu"))[0], dy: -90 - P(...G.top("intel.cpu"))[1], value: 73, text: "73%", label: "Xeon hosts (Intel claim)", tone: "kv", sig: "g73" });
      // Timeline (Deals) or one line per layer (Recap): upper left on wide screens, below on phones.
      const tl = c.step === 4 ? VM_DEALS[view] : c.step === 7 ? VM_RECAP[view] : null;
      if (tl) {
        const x0 = p.narrow ? -300 : -520, w = p.narrow ? 760 : 330;
        const y0 = p.narrow ? 510 : -150;
        p.caption({ key: "vm-tl-h", at: [x0, y0 - 14], text: c.step === 7 ? "One line per layer" : view === "coop" ? "Cross-company deals" : "Acquisitions", tone: "strong", fs: 13, anchor: "start", sig: "h" + c.step + view });
        rows(p, "vm-tl", x0, y0, w, tl, view === "coop" ? "pass" : "active");
      }
      // Worksheet with the step's facts and arithmetic (top right).
      const card = VM_CARD[view][c.step];
      if (card) p.card({ key: "vm-card", title: card[0], rows: card[1], corner: "tr", sig: "card" + c.step + view });
      else p.pill({ key: "vm-p", at: [G.X("nvidia") + G.w, G.Y("sw") + G.d / 2, G.h], dx: 0, dy: -150, text: view === "coop" ? ["Rivals share fabs,", "specs and deals"] : ["Every layer is", "contested"], tone: view === "coop" ? "pass" : "active", fs: 12.5, sig: "p" + c.step + view });
    },
    readouts(c) {
      const view = c.view === "coop" ? "coop" : "compete";
      const r = VM_ROWS[c.step];
      return [
        ["Layer", VM_NAMES[c.step]],
        ["Focus", VM_FOCUS[view][c.step], view === "coop" ? "pass" : "log"],
        ["Intel", r.intel],
        ["AMD", r.amd],
        ["NVIDIA", r.nvidia],
        ["Key fact", VM_KEY[view][c.step]],
      ];
    },
    quiz: [
      {
        q: "Which statement about NVIDIA DGX servers is correct?",
        options: ["DGX H100 and DGX B200 use Intel Xeon host CPUs.", "DGX B200 uses AMD EPYC host CPUs.", "DGX servers have no host CPU."],
        answer: 0,
        why: "DGX H100 has 2× Xeon 8480C and DGX B200 has 2× Xeon Platinum 8570: a GPU rival buys CPUs from Intel.",
      },
      {
        q: "Why can AMD build x86 CPUs that compete with Intel Xeon?",
        options: ["It holds a patent cross-license with Intel, signed in the 2009 settlement.", "x86 is an open standard run by the UALink Consortium.", "It bought the x86 rights from NVIDIA."],
        answer: 0,
        why: "Intel controls the x86 instruction set; AMD's 10-K still lists the November 2009 patent cross-license agreement with Intel.",
      },
    ],
    sources: [SRC.tpuIntro, SRC.amdIntel2009, SRC.amd10k, SRC.xeon6, SRC.xeonHost, SRC.epyc, SRC.grace, SRC.vera, SRC.dgxH100, SRC.dgxB200, SRC.blackwell, SRC.mi355x, SRC.mi300x, SRC.gaudi, SRC.intel10k, SRC.crescent, SRC.ib, SRC.spectrumx, SRC.pollara, SRC.pensando, SRC.vulcano, SRC.e830, SRC.intelFoundry, SRC.ati, SRC.habana, SRC.mellanox, SRC.armEnd, SRC.xilinx, SRC.pensandoDeal, SRC.silo, SRC.zt, SRC.sanmina, SRC.usGov, SRC.softbank, SRC.nvIntel, SRC.intel8k, SRC.ualink, SRC.fusion, SRC.uec, SRC.helios, SRC.cudax, SRC.rocm, SRC.hipify, SRC.torchHip],
  };

  /* ===================================================== B · Benchmarks */
  // Bars: [label, height 0..1, tone]. Heights are "illustrative shape" unless scale says "to scale".
  const BM = [
    {
      name: "MLPerf Training v6.1", tile: ["MLPerf", "Training"], short: "Training",
      metric: "time-to-train (minutes)", who: "MLCommons · 24 orgs incl. AMD, NVIDIA",
      fact: "v6.1 (16 Nov 2026): 24 submitting organizations, including AMD and NVIDIA; Intel not listed",
      measure: { axis: "time-to-train · lower is better", scale: "illustrative shape", bars: [["512 GPUs", 0.15, "active"], ["64 GPUs", 1, "kv"]] },
      fair: { axis: "GPU-minutes = GPUs × minutes", scale: "illustrative shape", bars: [["512 GPUs", 1, "active"], ["64 GPUs", 0.83, "pass"]] },
      pill: ["MLPerf Training v6.1", "24 orgs · Nov 2026"],
      reads: "Wall-clock minutes from init to the quality target; mean of runs minus best and worst",
      check: "Closed division, same benchmark and round; normalize by GPU count",
    },
    {
      name: "MLPerf Inference v6.1", tile: ["MLPerf", "Inference"], short: "Inference",
      metric: "throughput per scenario", who: "MLCommons · record 30 orgs incl. AMD, Intel",
      fact: "v6.1 (16 Sep 2026): record 30 participating organizations, including AMD and Intel",
      measure: { axis: "throughput · higher is better", scale: "illustrative shape", bars: [["Offline", 1, "active"], ["Server", 0.7, "kv"], ["Interactive", 0.42, "kv"]] },
      fair: { axis: "throughput per accelerator", scale: "illustrative shape", bars: [["X ÷ 8 GPUs", 0.83, "kv"], ["Y ÷ 4 GPUs", 1, "pass"]] },
      pill: ["Llama2-70B Interactive:", "TTFT 450 ms · TPOT 40 ms"],
      reads: "Offline: all queries at once · Server: Poisson arrivals within latency limits · Interactive: tighter limits",
      check: "Same scenario, accuracy target (99% / 99.9%) and division; divide by accelerators",
    },
    {
      name: "SemiAnalysis InferenceX", tile: ["InferenceX"], short: "InferenceX",
      metric: "tok/s/GPU vs tok/s/user", who: "SemiAnalysis · open source, nightly",
      fact: "Formerly InferenceMAX; Nov 2026 runs on B200, B300, GB200 and MI355X",
      measure: { axis: "throughput per GPU →", scale: "illustrative shape", bars: [["low", 1, "kv"], ["medium", 0.72, "kv"], ["high", 0.45, "active"], ["max", 0.2, "kv"]] },
      fair: { axis: "read at your SLA (tok/s/user)", scale: "illustrative shape", bars: [["low", 1, "ghost"], ["medium", 0.72, "ghost"], ["high", 0.45, "pass"], ["max", 0.2, "ghost"]] },
      pill: ["InferenceX nightly runs", "B200 · B300 · GB200 · MI355X"],
      reads: "A curve: throughput per GPU against interactivity, plus cost per million tokens and tokens per provisioned MW",
      check: "Pick the interactivity your product needs; check run date and software versions",
    },
    {
      name: "TOP500 · Nov 2026", tile: ["TOP500", "family"], short: "TOP500",
      metric: "FLOP/s (HPL, HPCG, MxP)", who: "TOP500 · 68th list",
      fact: "#1 LineShine 2.198 EF/s (CPU-only) · #2 El Capitan 1.809 EF/s (MI300A) · HPL-MxP #1 El Capitan 16.7 EF/s",
      measure: { axis: "El Capitan · EF/s", scale: "to scale · TOP500 Nov 2026", bars: [["HPL", 1.809 / 16.7, "active"], ["HPL-MxP", 1, "pass"], ["HPCG", 0.01741 / 16.7, "kv"]] },
      fair: { axis: "HPL · EF/s", scale: "to scale · TOP500 Nov 2026", bars: [["LineShine", 1, "kv"], ["El Capitan", 1.809 / 2.198, "active"]] },
      pill: ["Green500 #1: KAIROS", "GH200 · 73.28 GF/W"],
      reads: "HPL: dense FP64 linear solve · HPCG: complement to HPL · HPL-MxP: mixed precision · Green500: GF/W",
      check: "Match the list to the workload: FP64, sparse, mixed precision or energy",
    },
    {
      name: "SPEC CPU 2017 · STREAM", tile: ["SPEC ·", "STREAM"], short: "SPEC",
      metric: "SPEC ratio · MB/s", who: "SPEC · STREAM (Univ. of Virginia)",
      fact: "SPECspeed is time-based, SPECrate is throughput; STREAM reports sustainable MB/s",
      measure: { axis: "STREAM · MB/s", scale: "illustrative shape", bars: [["Copy", 0.95, "kv"], ["Scale", 0.93, "kv"], ["Add", 1, "kv"], ["Triad", 1, "active"]] },
      fair: { axis: "compare like with like", scale: "illustrative shape", bars: [["rate base", 0.9, "pass"], ["rate peak", 1, "ghost"], ["speed base", 0.5, "pass"], ["speed peak", 0.56, "ghost"]] },
      pill: ["SPECpower_ssj2008:", "power and performance"],
      reads: "SPEC CPU 2017: compute-intensive · SPECpower: power + performance · STREAM: Copy, Scale, Add, Triad",
      check: "Rate vs rate, base vs base, per socket or per system; ask for STREAM too",
    },
    {
      name: "Artificial Analysis · Arena", tile: ["AA ·", "Arena"], short: "AA · Arena",
      metric: "system tok/s vs model score", who: "Artificial Analysis · Arena",
      fact: "AA: models, API endpoints and systems · Arena: measures model performance, not hardware",
      measure: { axis: "two different questions", scale: "illustrative shape", bars: [["system tok/s", 0.85, "kv"], ["model score", 0.6, "active"]] },
      fair: { axis: "same model, two GPUs", scale: "illustrative shape", bars: [["score on A", 0.6, "active"], ["score on B", 0.6, "active"], ["tok/s on A", 0.9, "kv"], ["tok/s on B", 0.55, "kv"]] },
      pill: ["Arena ranks models,", "not hardware"],
      reads: "AA hardware: system inference performance across hardware and software · Arena: model quality",
      check: "Pick the model on a model board, the hardware on a hardware board",
    },
    {
      name: "Any scoreboard", tile: ["Fair", "reading"], short: "Fair reading",
      metric: "goodput at the SLA", who: "You, before you quote it",
      fact: "Vendors publish their best results; context decides whether two numbers compare",
      measure: { axis: "headline number", scale: "illustrative shape", bars: [["A raw", 1, "active"], ["B raw", 0.7, "kv"]] },
      fair: { axis: "per GPU and per watt", scale: "illustrative shape", bars: [["A /GPU/W", 0.75, "kv"], ["B /GPU/W", 0.9, "pass"]] },
      pill: ["same model · precision", "software · division"],
      reads: "Model, precision, software version, scenario, latency limit, system size, power, division, date, submitter",
      check: "Normalize per GPU and per watt; count only throughput that meets the SLA",
    },
    {
      name: "All six boards", tile: null, short: "Recap",
      metric: "metric + context", who: "MLCommons · SemiAnalysis · TOP500 · SPEC · AA",
      fact: "LineShine #1 HPL · El Capitan #1 HPL-MxP · Training 24 orgs · Inference 30 orgs",
      measure: null, fair: null,
      pill: ["metric · scenario ·", "normalize · submitter"],
      reads: "Each board answers a different question",
      check: "Same model, precision, software; per GPU / per watt; at the SLA; check the submitter",
    },
  ];
  // Worksheets per board and lens. Rows marked "illustrative" in the title use teaching numbers.
  const BM_CARD = [
    {
      measure: ["MLPerf Training v6.1", [["Submitters", "24 orgs, Nov 2026"], ["Includes", "AMD, NVIDIA"], ["Result", "minutes to target", true], ["Averaging", "drop high + low"]]],
      fair: ["GPU-minutes (illustrative)", [["512 GPUs × 12 min", "6,144"], ["64 GPUs × 80 min", "5,120", true], ["Faster", "512-GPU system"], ["Less GPU time", "64-GPU system"]]],
    },
    {
      measure: ["MLPerf Inference v6.1", [["Submitters", "30 orgs, Sep 2026"], ["Includes", "AMD, Intel"], ["Llama2-70B TTFT", "450 ms"], ["TPOT 40 ms", "≈ 25 tok/s/user", true]]],
      fair: ["Per accelerator (illustrative)", [["X: 100 ÷ 8 GPUs", "12.5"], ["Y: 60 ÷ 4 GPUs", "15.0", true], ["Headline winner", "X"], ["Per-GPU winner", "Y"]]],
    },
    {
      measure: ["InferenceX (SemiAnalysis)", [["Runs", "nightly, open source"], ["Nov 2026", "B200 B300 GB200 MI355X"], ["Y axis", "tok/s per GPU"], ["X axis", "tok/s per user", true]]],
      fair: ["Cost per 1M tokens", [["Formula", "$/GPU-h ÷ tok/h × 1M", true], ["Read at", "your tok/s/user SLA"], ["Also", "tokens per MW"]]],
    },
    {
      measure: ["El Capitan, Nov 2026", [["HPL", "1.809 EF/s"], ["HPL-MxP", "16.7 EF/s (#1)"], ["HPCG", "17.41 PF/s"], ["HPCG ÷ HPL", "≈ 0.96%", true], ["MxP ÷ HPL", "≈ 9.2×"]]],
      fair: ["#1 depends on the list", [["HPL", "LineShine 2.198 EF/s"], ["HPL-MxP", "El Capitan 16.7 EF/s"], ["HPCG", "LineShine 22.00 PF/s"], ["Green500", "KAIROS 73.28 GF/W"], ["HPL ratio", "2.198 ÷ 1.809 ≈ 1.22×", true]]],
    },
    {
      measure: ["STREAM kernels", [["Copy a = b", "16 B / iter"], ["Scale a = q·b", "16 B / iter"], ["Add a = b + c", "24 B / iter"], ["Triad a = b + q·c", "24 B / iter", true]]],
      fair: ["SPEC CPU 2017 metrics", [["SPECspeed", "time-based"], ["SPECrate", "throughput"], ["Compare", "base with base", true], ["SPECpower_ssj2008", "power + perf"]]],
    },
    {
      measure: ["Two kinds of board", [["Artificial Analysis", "models, APIs, systems"], ["AA hardware", "system inference", true], ["Arena", "model performance"]]],
      fair: ["Same model, two GPUs", [["Answer quality", "same on A and B"], ["Speed and cost", "differ", true], ["Pick the model", "model board"], ["Pick the GPU", "hardware board"]]],
    },
    {
      measure: ["Context row", [["Model, dataset", "same?"], ["Precision", "FP8 or FP4?"], ["Software", "version, date"], ["Scenario, SLA", "same?"], ["Submitter", "who?", true]]],
      fair: ["Normalize (illustrative)", [["A raw", "100"], ["B raw", "70"], ["A per GPU per W", "75"], ["B per GPU per W", "90", true]]],
    },
    {
      measure: ["Before you quote", [["Metric", "what is counted"], ["Scenario", "latency limits"], ["Normalize", "per GPU / W / $"], ["Submitter", "who and when", true]]],
      fair: ["Before you quote", [["Same", "model, precision, SW"], ["Division", "Closed"], ["Normalize", "per GPU / W / $"], ["Count", "goodput at SLA", true]]],
    },
  ];
  const BM_STEPS = BM.slice(0, 6);
  const BM_CHECKS = ["Metric", "Scenario", "Normalize", "Submitter"];

  function bmGeo(p) {
    const tiles = BM_STEPS.map((t, i) => (p.narrow
      ? { x: (i % 3) * 160, y: 320 + Math.floor(i / 3) * 80, w: 160, d: 80 }
      : { x: -160, y: i * 80 - 40, w: 120, d: 40 }));
    return { tiles };
  }

  L["benchmarks"] = {
    id: "benchmarks",
    title: "Read the scoreboards: benchmarks and leaderboards",
    goal: "Learn what MLPerf, InferenceX, the TOP500 family, SPEC/STREAM and model leaderboards measure, and how to compare their numbers fairly.",
    viewBox: "-560 -230 1160 620",
    compactViewBox: "-420 -230 860 700",
    legend: [["Current board", "#a84028"], ["Fair comparison", "#2e7556"], ["Other systems / bars", "#356283"]],
    toggles: [{ id: "lens", label: "Lens", options: [["measure", "What it measures"], ["fair", "How to read it fairly"]] }],
    steps: [
      {
        name: "MLPerf Training",
        tag: "MLCommons",
        title: (c) => c.lens === "fair" ? "Bigger systems win time-to-train; normalize before comparing chips" : "MLPerf Training times how long it takes to reach a quality target",
        copy: (c) => c.lens === "fair"
          ? "A 512-GPU system will usually beat a 64-GPU system on minutes, which says more about the system size than the chip. Multiply GPUs × minutes to compare work per GPU, compare only Closed-division results on the same benchmark and round, and check who submitted: vendors and partners choose which systems to enter. Intel is not on the v6.1 Training list, so a missing name is not a bad score."
          : "MLCommons defines each Training benchmark by a dataset and a quality target, for example a log-perplexity for an LLM. A run trains from initialization until the target is reached and the result is wall-clock time, so lower is better. The Closed division fixes the model, preprocessing and training method so hardware and software stacks compete like for like; the Open division allows changes. Round v6.1 (16 Nov 2026) had 24 submitting organizations, including AMD and NVIDIA.",
        note: (c) => c.lens === "fair"
          ? ["Illustrative numbers", "512 GPUs × 12 min = 6,144 GPU-minutes; 64 GPUs × 80 min = 5,120 GPU-minutes. The slower system finished the job with less total GPU time."]
          : ["Interview detail", "A benchmark result is the mean of several runs with the highest and lowest dropped, so time-to-train includes convergence, not just step speed. Bars here are an illustrative shape."],
      },
      {
        name: "MLPerf Inference",
        tag: "MLCommons",
        title: (c) => c.lens === "fair" ? "Compare the same scenario, accuracy target and division, per accelerator" : "MLPerf Inference measures throughput under four traffic patterns",
        copy: (c) => c.lens === "fair"
          ? "Offline numbers are always at least as high as Server or Interactive numbers, so never compare across scenarios. Check the accuracy target (99% or 99.9% of the reference), the division (Closed, Network or Open) and the software version, then divide system throughput by the number of accelerators. A system with more GPUs can win on total throughput and still lose per GPU."
          : "Offline sends all samples at once and measures pure throughput. Server sends queries with Poisson-distributed arrivals and counts only throughput that meets a latency bound; for LLMs the bound is time-to-first-token (TTFT) and time-per-output-token (TPOT), and the Interactive category tightens it, for example 450 ms / 40 ms for Llama2-70B. SingleStream and MultiStream measure latency, mainly for edge systems. Round v6.1 (16 Sep 2026) drew a record 30 organizations, including AMD and Intel.",
        note: (c) => c.lens === "fair"
          ? ["Illustrative numbers", "System X: 8 GPUs, 100 units/s → 12.5 per GPU. System Y: 4 GPUs, 60 units/s → 15 per GPU. X wins the headline, Y wins per GPU."]
          : ["Formula", "A 40 ms TPOT means about 1000 ÷ 40 = 25 output tokens per second for each user. Bars are an illustrative shape."],
      },
      {
        name: "InferenceX",
        tag: "SemiAnalysis",
        title: (c) => c.lens === "fair" ? "Read the curve at your own latency target" : "InferenceX re-runs open inference benchmarks every night",
        copy: (c) => c.lens === "fair"
          ? "Batching more users raises throughput per GPU but lowers each user's speed, so every GPU's curve slopes down. Pick the interactivity your product needs, read each GPU's throughput at that point and convert it to cost per million tokens. The code and configurations are open, so you can rerun a point yourself; because results change nightly, quote the run date and software versions."
          : "SemiAnalysis launched it in October 2025 as InferenceMAX; it is now InferenceX, an open-source platform that runs its benchmark suite every night on hundreds of chips, with November 2026 runs on B200, B300, GB200 and MI355X. Instead of one number it draws a curve: throughput per GPU against interactivity (tokens per second per user). It also reports performance per dollar, cost per million tokens and tokens per provisioned megawatt.",
        note: ["Illustrative shape", "Bars show the typical throughput-vs-interactivity trade-off, not measured InferenceX results."],
      },
      {
        name: "TOP500 & co.",
        tag: "HPC lists",
        title: (c) => c.lens === "fair" ? "#1 on one list is not #1 on every list" : "TOP500 ranks supercomputers by HPL; sister lists measure other things",
        copy: (c) => c.lens === "fair"
          ? "Rankings depend on the yardstick. LineShine leads HPL (2.198 vs 1.809 EF/s, drawn to scale) and HPCG (22.00 vs 17.41 PF/s), yet El Capitan leads HPL-MxP, and the Green500 is led by a third system. Ask which list matches the customer's code: dense FP64 (HPL), sparse memory-bound solvers (HPCG), AI-style mixed precision (HPL-MxP) or energy efficiency (Green500)."
          : "HPL solves a dense system of linear equations in full 64-bit floating point and is the TOP500 yardstick. On the November 2026 list LineShine (CPU-only, 304-core LX2 processors) is #1 at 2.198 EF/s and El Capitan (AMD Instinct MI300A) is #2 at 1.809 EF/s. HPCG complements HPL with different access patterns (El Capitan 17.41 PF/s), HPL-MxP allows mixed precision like AI (El Capitan #1 at 16.7 EF/s), and the Green500 #1 is KAIROS (NVIDIA GH200) at 73.28 GF/W.",
        note: (c) => c.lens === "fair"
          ? ["Drawn to scale", "LineShine 2.198 EF/s vs El Capitan 1.809 EF/s on HPL (November 2026 TOP500)."]
          : ["Drawn to scale", "El Capitan's HPCG result is about 1% of its HPL result; its HPL-MxP result is about 9× HPL."],
      },
      {
        name: "CPU & memory",
        tag: "SPEC · STREAM",
        title: (c) => c.lens === "fair" ? "Compare rate with rate, base with base, per socket or per watt" : "SPEC CPU, SPECpower and STREAM measure the CPU side",
        copy: (c) => c.lens === "fair"
          ? "SPECrate rewards many cores working in parallel and SPECspeed rewards finishing one task fast, so use the one that fits the workload. Peak allows extra tuning per benchmark while base is stricter, so compare base with base. Check compilers, settings and whether a result is per socket or per system; memory-bound HPC codes follow STREAM bandwidth more closely than compute scores, so ask for both."
          : "SPEC CPU 2017 focuses on compute-intensive performance: SPECspeed is a time-based metric and SPECrate a throughput metric, each reported as base and peak. SPECpower_ssj2008 was the first industry-standard benchmark to evaluate power and performance of servers together. STREAM measures sustainable memory bandwidth in MB/s with four simple kernels: Copy, Scale, Add and Triad (a = b + q·c).",
        note: ["Illustrative shape", "Bar heights show the kind of chart each benchmark produces, not real results."],
      },
      {
        name: "Model vs HW",
        tag: "Leaderboards",
        title: (c) => c.lens === "fair" ? "A model leaderboard win is not a hardware result" : "Artificial Analysis benchmarks systems; Arena ranks models",
        copy: (c) => c.lens === "fair"
          ? "The same model at the same precision should score about the same on any GPU that runs it correctly, so its Arena rank does not change with the hardware; speed and cost do. Use model leaderboards to choose the model, then hardware benchmarks (Artificial Analysis hardware, InferenceX, MLPerf) to choose where to run it."
          : "Artificial Analysis benchmarks intelligence, quality, performance and price of AI models, API endpoints and systems; its hardware page reports independent system inference performance across hardware and inference software. LMArena, now called Arena, measures model performance, so its leaderboard is about answer quality, not about the GPU that served it.",
        note: ["Illustrative shape", "The two kinds of bar use different units; they are drawn side by side only to show that they answer different questions."],
      },
      {
        name: "Fair reading",
        tag: "Checklist",
        title: (c) => c.lens === "fair" ? "Normalize, constrain, then compare" : "Every headline hides a context row",
        copy: (c) => c.lens === "fair"
          ? "Use the same model, precision and software version, prefer the Closed division, then normalize per GPU and per watt (or per dollar) and count only goodput: throughput that meets the latency SLA. A ranking that survives these steps is worth showing a customer; one that does not is marketing."
          : "Before quoting any number, write down its context: model and dataset, precision (FP8, FP4…), software version, scenario and latency limit, system size, power, division, date and submitter. Vendors publish their best results, which is normal, so the context tells you whether two numbers can be compared at all.",
        note: ["Illustrative numbers", "Raw: A 100, B 70. Per GPU and per watt: A 75, B 90. The order flips once you normalize."],
      },
      {
        name: "Recap",
        tag: "Summary",
        title: (c) => c.lens === "fair" ? "Read every board the same way" : "Six boards, six questions",
        copy: (c) => c.lens === "fair"
          ? "Check the metric, scenario and precision; compare like with like; normalize per GPU, watt or dollar; respect the latency SLA; and look at who submitted and when. Then prove the claim on the customer's own workload."
          : "MLPerf Training: how fast to a quality target. MLPerf Inference: throughput under latency rules. InferenceX: the throughput-vs-interactivity curve and its cost. TOP500 family: FP64, sparse, mixed precision and energy. SPEC and STREAM: CPU and memory. Artificial Analysis vs Arena: systems vs models.",
        note: ["One-line takeaway", "A number without its metric, scenario, normalization and submitter is not a comparison."],
      },
    ],
    status: (c) => (c.lens === "fair" ? "Read fairly · " : "Measures · ") + BM[c.step].short,
    draw(p, c) {
      const G = bmGeo(p);
      const b = BM[c.step];
      const lens = c.lens === "fair" ? "fair" : "measure";
      // Scoreboard index: one tile per benchmark; click a tile to open its board.
      const ICON = ["matrix", "cloud", "gauge", "rack", "chip", "user"];
      G.tiles.forEach((t, i) => {
        const tone = c.step === 7 ? "pass" : c.step === 6 ? "kv" : i === c.step ? "active" : "base";
        const label = p.compact ? [BM_STEPS[i].short] : BM_STEPS[i].tile;
        p.block({ key: "bm-tile" + i, x: t.x, y: t.y, z: 0, w: t.w, d: t.d, h: 24, tone, label, fs: 12, sig: "t" + i + tone, icon: ICON[i], link: i + 1 });
      });
      // The current board.
      p.block({ key: "bm-board", x: 0, y: 0, z: 0, w: 480, d: 200, h: 16, tone: "base", label: [b.name], fs: 12.5, sig: "board" + c.step });
      const chart = b[lens];
      if (chart) {
        p.block({ key: "bm-axis", x: 18, y: 18, z: 16, w: 4, d: 4, h: 160, tone: "ink", sig: "axis" });
        p.caption({ key: "bm-metric", at: [20, 20, 214], text: chart.axis, tone: "strong", fs: 13, anchor: "end", sig: "m" + c.step + lens });
        p.caption({ key: "bm-scale", at: p.compact ? [34, 20, 168] : [20, 20, 192], text: chart.scale, tone: chart.scale.startsWith("to scale") ? "pass" : "strong", fs: 12.5, anchor: p.compact ? "start" : "end", sig: "s" + c.step + lens });
        chart.bars.forEach(([label, frac, tone], i) => {
          const x = 100 + i * 95; // four bars still end inside the 480-wide board
          p.block({ key: "bm-bar" + i, x, y: 60, z: 16, w: 64, d: 64, h: Math.max(3, frac * 100), tone, sig: "bar" + c.step + lens + i });
        });
        // Bar names after every bar, so no bar hides the name of the one behind it.
        // Drawn as callouts in front of each bar's foot so a tall bar never covers its own name.
        chart.bars.forEach(([label], i) => p.pill({ key: "bm-bl" + i, at: [100 + i * 95 + 32, 124, 16], dx: -46, dy: 58, text: label, tone: "light", fs: 12.5, sig: "bl" + c.step + lens + i }));
        // Results keep arriving from the selected benchmark onto its board.
        const t = G.tiles[c.step];
        if (t) {
          const path = p.narrow ? [[t.x + t.w / 2, t.y, 24], [t.x + t.w / 2, 200, 16], [240, 160, 16]] : [[t.x + t.w, t.y + t.d / 2, 24], [10, t.y + t.d / 2, 16], [10, 190, 16]];
          p.wire({ key: "bm-feed", path, state: "flow", sig: "feed" + c.step });
          p.flow({ path, tone: "active", count: 3, period: 2000 });
        }
        // TOP500: a meter for how small HPCG is next to HPL (verified numbers).
        if (c.step === 3 && lens === "measure") p.gauge({ key: "bm-g", at: [100 + 2 * 95 + 32, 92, 19], dx: 120, dy: 60, value: 0.96, max: 100, text: "≈ 1% of HPL", label: "HPCG", tone: "kv", sig: "hpcg" });
      } else {
        // Recap: the four checks every board needs.
        BM_CHECKS.forEach((text, i) => p.block({ key: "bm-chk" + i, x: 20 + i * 115, y: 70, z: 16, w: 100, d: 70, h: 30, tone: lens === "fair" ? "pass" : "kv", label: [text], fs: 12, sig: "chk" + i + lens }));
      }
      // Worksheet: the verified facts and the arithmetic for this board (top right).
      const card = BM_CARD[c.step][lens];
      p.card({ key: "bm-card", title: card[0], rows: card[1], corner: "tr", sig: "card" + c.step + lens });
    },
    readouts(c) {
      const b = BM[c.step];
      const fair = c.lens === "fair";
      return [
        ["Benchmark", b.name],
        ["Metric", b.metric],
        ["Run by", b.who],
        ["Verified fact", b.fact, "log"],
        [fair ? "Fair check" : "What it reads", fair ? b.check : b.reads, fair ? "pass" : undefined],
        ["Chart", b[fair ? "fair" : "measure"]?.scale ?? "checklist"],
      ];
    },
    quiz: [
      {
        q: "Two MLPerf Inference results for the same model: one in the Offline scenario, one in Server. What can you conclude about the hardware?",
        options: ["Nothing yet: the scenarios measure different things (no latency limit vs a latency bound).", "The Offline system is faster.", "The Server system is broken."],
        answer: 0,
        why: "Offline sends everything at once; Server adds Poisson arrivals and latency limits. Compare only the same scenario, division and accuracy target.",
      },
      {
        q: "Which statement matches the November 2026 HPC lists?",
        options: ["LineShine is #1 on HPL; El Capitan (MI300A) is #1 on HPL-MxP.", "El Capitan is #1 on every list.", "The Green500 #1 is El Capitan."],
        answer: 0,
        why: "LineShine leads HPL (2.198 EF/s) and HPCG; El Capitan leads HPL-MxP (16.7 EF/s); KAIROS (GH200) leads the Green500 at 73.28 GF/W.",
      },
    ],
    sources: [SRC.trainRules, SRC.trainBench, SRC.train61, SRC.inferRules, SRC.infer61, SRC.imax, SRC.ix, SRC.linpack, SRC.top500, SRC.highs, SRC.hpcgList, SRC.green500, SRC.hpcg, SRC.mxp, SRC.spec, SRC.specPower, SRC.stream, SRC.aaMethod, SRC.aaHw, SRC.arena],
  };

  /* ===================================================== C · Customer problems */
  const CP = [
    {
      name: "Porting", layer: "Code & port",
      symptom: "Large CUDA code base", cause: "Custom CUDA kernels and CUDA-only libraries; the team fears a rewrite",
      prove: "Build passes, tests and accuracy match, tokens/s vs baseline on their model (POC)",
      nvidia: { sol: "Stay on CUDA · CUDA-X", shelf: "CUDA · CUDA-X", detail: "CUDA-X libraries and tools; no port needed, so profile and tune instead",
        title: "The code already runs on CUDA, so the job is to keep it fast",
        copy: "A customer has years of CUDA code. On NVIDIA nothing needs porting: the code keeps using CUDA and the CUDA-X libraries, and the FAE's job is to profile it and point to newer libraries or GPUs. The worry the customer raises is the opposite one: being locked in to one vendor." },
      amd: { sol: "HIPIFY → HIP on ROCm", shelf: "HIPIFY · ROCm", detail: "HIPIFY translates CUDA to portable HIP C++; PyTorch for ROCm reuses torch.cuda; trial on AMD Developer Cloud",
        title: "Port the CUDA parts to HIP, then prove parity with a POC",
        copy: "Framework code usually moves first: PyTorch for ROCm reuses the torch.cuda interfaces, so few or no code changes are needed. Custom kernels go through HIPIFY, which automatically translates CUDA source into portable HIP C++. The FAE then runs a proof of concept on the customer's own model, for example on AMD Developer Cloud MI300X instances, and compares accuracy and speed." },
      note: ["FAE move", "Agree on the success metric before the POC starts: accuracy parity plus tokens per second or time per training step on the customer's real model."],
    },
    {
      name: "Fit & capacity", layer: "Memory fit",
      symptom: "Model + KV cache won't fit", cause: "Weights plus KV cache for long contexts and many users exceed HBM per GPU",
      prove: "Largest context × batch that fits; accuracy change after quantization",
      nvidia: { sol: "TensorRT-LLM + NVFP4, Dynamo", shelf: "NVFP4 · Dynamo", detail: "TensorRT-LLM optimizes LLM inference; NVFP4 is Blackwell's 4-bit format; Dynamo caches data on cheaper storage tiers",
        title: "Shrink the weights and spill the KV cache",
        copy: "Memory need = weights + KV cache, and the KV cache grows with context length and the number of users. NVIDIA's path is to shrink and spill: TensorRT-LLM with NVFP4, a 4-bit floating-point format introduced with Blackwell, cuts weight memory, and Dynamo extends GPU memory by caching data on cost-effective storage tiers. The FAE must also show the accuracy cost of 4-bit weights." },
      amd: { sol: "288 GB MI355X + Quark", shelf: "288 GB · Quark", detail: "MI355X: 288 GB HBM3E, 8 TB/s, MXFP4 and MXFP6 support; Quark quantizes models",
        title: "Start with capacity, then quantize if needed",
        copy: "Memory need = weights + KV cache, and the KV cache grows with context length and the number of users. AMD's path starts with capacity: MI355X carries 288 GB of HBM3E per GPU, so a model fits on fewer GPUs, and Quark quantizes the model (MI355X supports MXFP4 and MXFP6) when more room is needed. Fewer GPUs per model also means less traffic between GPUs." },
      note: ["Formula", "KV cache bytes ≈ 2 × layers × KV heads × head dimension × bytes per value × tokens in flight."],
    },
    {
      name: "Idle GPUs", layer: "Scheduling",
      symptom: "Expensive GPUs sit idle", cause: "Static allocation: teams hold whole GPUs or nodes they do not use; no quotas or sharing",
      prove: "GPU utilization and queue wait time, before vs after, over weeks",
      nvidia: { sol: "Run:ai scheduling", shelf: "Run:ai", detail: "Run:ai pools GPUs and schedules jobs by policy; open-sourced in Oct 2026; DCGM shows real usage",
        title: "Pool the GPUs and schedule by policy",
        copy: "Dashboards show GPUs allocated but idle. NVIDIA's answer is Run:ai, which pools the cluster's GPUs and schedules jobs by policy; NVIDIA released the full Run:ai platform as open source in October 2026. Profile a few jobs too: low utilization inside a job (data loading, small batches) is a different problem from idle allocations." },
      amd: { sol: "AMD Resource Manager", shelf: "Resource Mgr", detail: "Workload scheduling, guaranteed quotas, dynamic allocation of unused resources; Device Metrics Exporter shows usage",
        title: "Give teams quotas and lend out unused GPUs",
        copy: "Dashboards show GPUs allocated but idle. AMD's Enterprise AI Suite includes AMD Resource Manager: intelligent workload scheduling, guaranteed quotas per team and dynamic allocation of unused resources. Profile a few jobs too: low utilization inside a job (data loading, small batches) is a different problem from idle allocations." },
      note: ["FAE move", "Separate 'allocated but idle' (a scheduling problem) from 'busy but slow' (a kernel or input-pipeline problem) before proposing a tool."],
    },
    {
      name: "Inference cost", layer: "Serving",
      symptom: "Cost per token too high", cause: "Serving stack not tuned: weak batching, slow kernels, prefill and decode competing for the same GPUs",
      prove: "Cost per million tokens at the TTFT / TPOT SLA (goodput)",
      nvidia: { sol: "NIM + Dynamo + TensorRT-LLM", shelf: "NIM · Dynamo", detail: "NIM: prebuilt optimized inference microservices; Dynamo disaggregates prefill and decode; TensorRT-LLM kernels",
        title: "Prebuilt microservices plus disaggregated serving",
        copy: "Finance asks for a lower cost per million tokens while the product team insists on fast responses. NVIDIA packages the answer as NIM microservices (prebuilt and optimized), TensorRT-LLM for LLM kernels and Dynamo, which disaggregates the prefill and decode phases so each runs on GPUs suited to it." },
      amd: { sol: "AIMs + AITER on vLLM/SGLang", shelf: "AIMs · AITER", detail: "AIMs: prebuilt containers with model, engine and tuned configs; AITER: default LLM kernel backend; vLLM / SGLang",
        title: "Prebuilt inference containers on open serving engines",
        copy: "Finance asks for a lower cost per million tokens while the product team insists on fast responses. AMD packages the answer as AMD Inference Microservices (AIMs) in the Enterprise AI Suite: prebuilt containers that bundle model, engine and tuned configuration, running vLLM or SGLang on AITER, the default kernel backend for LLM inference on AMD GPUs." },
      note: ["Formula", "Cost per 1M tokens = GPU cost per hour ÷ tokens per hour that meet the SLA × 1,000,000."],
    },
    {
      name: "Training scale", layer: "Training",
      symptom: "Training slows as it scales", cause: "Parallelism settings, communication and rack design limit scaling efficiency",
      prove: "Tokens/s per GPU and scaling efficiency from 8 to N GPUs",
      nvidia: { sol: "NeMo + DGX SuperPOD", shelf: "NeMo · SuperPOD", detail: "NeMo: data curation, customization, evaluation; DGX SuperPOD reference architecture for GB200",
        title: "A framework plus a proven blueprint",
        copy: "Adding GPUs no longer adds speed. NVIDIA pairs software with a blueprint: NeMo for data curation, model customization and evaluation, and the DGX SuperPOD reference architecture, which specifies the compute, network and storage design for GB200 systems so the customer does not have to invent it." },
      amd: { sol: "Primus + Helios rack", shelf: "Primus · Helios", detail: "Primus: large-scale training on AMD GPUs; Helios: 72 MI455X / MI450X, EPYC Venice, Vulcano NICs, UALink",
        title: "An open training framework on an open rack",
        copy: "Adding GPUs no longer adds speed. AMD pairs Primus, a training framework for large-scale foundation-model training on AMD GPUs, with the Helios rack-scale platform: 72 Instinct MI455X or MI450X GPUs, EPYC 'Venice' CPUs, Vulcano AI NICs and UALink, built on the Open Rack Wide standard and launched in July 2026." },
      note: ["Formula", "Scaling efficiency = throughput on N GPUs ÷ (N × throughput on 1 GPU). Keep the model and global batch the same when you report it."],
    },
    {
      name: "Failures", layer: "Health & ops",
      symptom: "Jobs crash on GPU faults", cause: "At scale hardware faults are routine; no health checks or automatic recovery",
      prove: "Goodput (useful training time ÷ wall time) and time to recover",
      nvidia: { sol: "DCGM + Mission Control", shelf: "Mission Control", detail: "DCGM: active health monitoring and diagnostics; Mission Control: monitoring and autonomous recovery, incl. power and cooling",
        title: "Diagnose every node, recover automatically",
        copy: "Large jobs stop whenever one GPU or node fails. NVIDIA's tools: DCGM for active health monitoring and comprehensive diagnostics on every node, and Mission Control for cluster-wide monitoring and autonomous recovery, including power and cooling." },
      amd: { sol: "RVS + Metrics Exporter", shelf: "RVS · Metrics", detail: "ROCm Validation Suite stress tests and diagnostics; Device Metrics Exporter to Prometheus / Grafana; GPU Operator health checks",
        title: "Stress-test, watch metrics, and flag bad GPUs in Kubernetes",
        copy: "Large jobs stop whenever one GPU or node fails. AMD's tools: the ROCm Validation Suite (RVS) to stress test, detect and troubleshoot node problems, the Device Metrics Exporter to feed Prometheus and Grafana, and the AMD GPU Operator's health checks and test runner to flag unhealthy GPUs in Kubernetes." },
      note: ["FAE move", "Pair the tool with a process: preflight test, drain bad nodes, checkpoint, restart automatically. Measure goodput before and after."],
    },
    {
      name: "Network", layer: "Network",
      symptom: "All-reduce slows at scale", cause: "Congestion and tail latency on the scale-out fabric",
      prove: "nccl-tests / rccl-tests busbw and all-reduce time at full scale",
      nvidia: { sol: "Spectrum-X · InfiniBand", shelf: "Spectrum-X · IB", detail: "Quantum-X800 InfiniBand or Spectrum-X Ethernet; BlueField DPUs for secure, accelerated infrastructure",
        title: "Sell the whole fabric: switches, NICs and DPUs",
        copy: "Collective operations slow down as the job grows, and one congested link delays every GPU. NVIDIA sells the whole fabric: Quantum-X800 InfiniBand switches for giant AI clusters or Spectrum-X Ethernet built for AI clouds, with BlueField DPUs for secure, accelerated infrastructure." },
      amd: { sol: "Pollara 400 · Vulcano", shelf: "Pollara 400", detail: "Pollara 400: first UEC-ready AI NIC, up to 400 Gbps; Vulcano 800 AI NIC: up to 2.4 Tbps scale-out per GPU in Helios",
        title: "Programmable NICs on an open Ethernet fabric",
        copy: "Collective operations slow down as the job grows, and one congested link delays every GPU. AMD works from the NIC side of an open Ethernet fabric: Pollara 400 is the industry's first UEC-ready AI NIC at up to 400 Gbps, and the Vulcano 800 AI NIC gives Helios up to 2.4 Tbps of scale-out bandwidth per GPU." },
      note: ["FAE move", "Measure busbw with nccl-tests or rccl-tests on 2 nodes, a rack and the full job; a drop at one size points to topology or congestion, not the GPU."],
    },
    {
      name: "Sharing & K8s", layer: "K8s sharing",
      symptom: "Teams fight over GPUs", cause: "Whole-GPU allocation wastes capacity on small jobs; tenants need isolation",
      prove: "Per-tenant throughput and isolation; partition utilization",
      nvidia: { sol: "MIG + GPU Operator + BCM", shelf: "MIG · Operator", detail: "MIG: isolated GPU instances; NVIDIA GPU Operator automates drivers and device plugin; Base Command Manager runs clusters",
        title: "Split GPUs with MIG and automate Kubernetes",
        copy: "Several teams share one cluster, and small jobs waste whole GPUs. NVIDIA splits a GPU with MIG, which increases utilization while giving more users access; the GPU Operator automates drivers, the device plugin and other GPU software on Kubernetes nodes; and Base Command Manager manages the AI and HPC cluster." },
      amd: { sol: "CPX/NPS + SR-IOV + Operator", shelf: "CPX · SR-IOV", detail: "CPX exposes each XCD as a logical GPU; NPS partitions memory; MxGPU with SR-IOV for VMs; AMD GPU Operator",
        title: "Partition by XCD, virtualize with SR-IOV, manage in Kubernetes",
        copy: "Several teams share one cluster, and small jobs waste whole GPUs. On MI300-series GPUs, CPX mode exposes each XCD as an individual logical GPU and NPS modes partition memory; MxGPU with SR-IOV shares GPUs between virtual machines; and the AMD GPU Operator deploys and manages Instinct GPUs in Kubernetes." },
      note: ["Interview detail", "MI300X has 8 XCDs, so CPX mode presents up to 8 logical GPUs per device."],
    },
    {
      name: "Recap", layer: "Playbook",
      symptom: "Eight problems, one loop", cause: "Every problem maps to one layer of the vendor stack",
      prove: "Numbers on the customer's own workload",
      nvidia: { sol: "Layer by layer: CUDA → BCM", shelf: "Playbook", detail: "CUDA-X · TensorRT-LLM · Run:ai · NIM · NeMo · Mission Control · Spectrum-X · MIG",
        title: "The FAE playbook: listen, reproduce, measure, propose, prove", copy: "" },
      amd: { sol: "Layer by layer: HIP → Operator", shelf: "Playbook", detail: "HIPIFY · MI355X + Quark · Resource Manager · AIMs · Primus · RVS · Pollara · CPX",
        title: "The FAE playbook: listen, reproduce, measure, propose, prove", copy: "" },
      note: ["One-line takeaway", "The vendor toggle changes the products, not the playbook."],
    },
  ];
  // Meters on the problem: [label, value 0..100, text]. Teaching numbers, marked illustrative in the card.
  const CP_METER = [null, ["HBM need", 100, "> 100%"], ["GPUs busy", 25, "2 of 8"], ["Within SLA (illus.)", 70, "70%"], ["Scaling", 70, "70%"], ["Goodput", 82, "82%"], ["busbw / link", 56, "56%"], null, null];
  const CP_KEY = [
    (v) => (v === "amd" ? "HIPIFY + parity test" : "0 lines to port"),
    () => "140 GB + 33 GB KV (illus.)",
    () => "2 of 8 GPUs busy (illus.)",
    () => "$0.83 → $0.33 / 1M (illus.)",
    () => "70% scaling eff. (illus.)",
    () => "82% goodput (illus.)",
    () => "busbw 56% of link (illus.)",
    (v) => (v === "amd" ? "8 logical GPUs (CPX)" : "up to 7 MIG instances per GPU"),
    () => "5-step loop",
  ];
  // Worksheets: what the FAE writes down for each case. "(illus.)" marks teaching numbers.
  const CP_CARD = [
    (v) => ["POC scorecard", v === "amd"
      ? [["Python code", "torch.cuda as is"], ["CUDA kernels", "HIPIFY → HIP", true], ["Accuracy", "= baseline?"], ["Speed", "tok/s vs target"]]
      : [["Code changes", "none (CUDA)", true], ["Accuracy", "= baseline"], ["Speed", "tok/s vs target"], ["Next", "profile + tune"]]],
    (v) => ["Memory budget (illus.)", [["70B FP16 weights", "140 GB"], ["70B 4-bit weights", "≈ 35 GB"], ["KV per token", "≈ 0.33 MB"], ["KV, 100k tokens", "≈ 33 GB", "stop"],
      v === "amd" ? ["MI355X HBM3E", "288 GB", true] : ["Fix", "NVFP4 + KV offload", true]]],
    (v) => ["Utilization (illus.)", [["GPUs allocated", "8"], ["GPUs busy", "2 → 25%", "stop"], ["Fix", v === "amd" ? "quotas + lending" : "Run:ai pooling", true], ["Prove", "weekly busy %"]]],
    () => ["Cost per 1M tokens (illus.)", [["GPU-hour", "$3.00"], ["1,000 tok/s", "$0.83", "stop"], ["2,500 tok/s", "$0.33", true], ["Rule", "$/h ÷ tok/h × 1M"]]],
    () => ["Scaling (illus.)", [["8 GPUs", "100k tok/s"], ["64 GPUs", "560k tok/s"], ["Efficiency", "560 ÷ 800 = 70%", "stop"], ["Goal", "≥ 90%", true]]],
    (v) => ["Goodput (illus.)", [["Wall time", "100 h"], ["Lost to failures", "18 h", "stop"], ["Goodput", "82 ÷ 100 = 82%"], ["Fix", v === "amd" ? "RVS + metrics" : "DCGM + Mission Ctl", true]]],
    (v) => ["busbw check (illus.)", [["NIC", "400 Gb/s ≈ 50 GB/s"], ["busbw measured", "28 GB/s"], ["Ratio", "28 ÷ 50 = 56%", "stop"], ["Fix", v === "amd" ? "Pollara 400 (UEC)" : "Spectrum-X / IB", true]]],
    (v) => ["Sharing", v === "amd"
      ? [["MI300X CPX", "8 XCDs → 8 GPUs", true], ["Memory", "NPS modes"], ["VMs", "SR-IOV MxGPU"], ["Kubernetes", "AMD GPU Operator"]]
      : [["Split", "MIG instances", true], ["Kubernetes", "GPU Operator"], ["Cluster", "Base Command Mgr"], ["Prove", "per-tenant tok/s"]]],
    () => ["FAE playbook", [["1 Listen", "business pain"], ["2 Reproduce", "small setup"], ["3 Measure", "right tool"], ["4 Propose", "matching layer"], ["5 Prove", "with numbers", true]]],
  ];

  function cpGeo(p) {
    if (p.narrow) return { stack: [0, 0], site: { x: 280, y: 280, w: 240, d: 200 }, users: { x: 120, y: 320, w: 120, d: 80 }, gpu: { w: 44, d: 56, dx: 54, dy: 76, x0: 16, y0: 16 }, sw: { y: 166, d: 26 } };
    return { stack: [360, 0], site: { x: 0, y: 200, w: 280, d: 240 }, users: { x: 0, y: 80, w: 120, d: 80 }, gpu: { w: 50, d: 60, dx: 62, dy: 84, x0: 20, y0: 24 }, sw: { y: 192, d: 30 } };
  }
  // Which customer element shows the problem in each step.
  const CP_PROBLEM = ["users", "gpu0", "gpu5", "users", "gpu5", "gpu3", "switch", "users", null];

  L["customer-problems"] = {
    id: "customer-problems",
    title: "Real customer problems, NVIDIA and AMD answers",
    goal: "Walk through eight problems an AI field application engineer meets, see which NVIDIA or AMD product answers each, and how to prove it with numbers.",
    viewBox: "-430 -210 1010 640",
    compactViewBox: "-330 -480 740 1180",
    legend: [["Customer problem", "#9f2b26"], ["Matching solution layer", "#2e7556"], ["Running GPU", "#a84028"], ["Tenant B / waiting", "#356283"]],
    toggles: [{ id: "vendor", label: "Vendor", options: [["nvidia", "NVIDIA"], ["amd", "AMD"]] }],
    steps: CP.map((d, i) => ({
      name: d.name,
      tag: i === 8 ? "Summary" : "Problem " + (i + 1),
      title: (c) => d[c.vendor === "amd" ? "amd" : "nvidia"].title,
      copy: (c) => i === 8
        ? "Every case followed the same loop. Listen for the business pain (cost, time, risk), reproduce it on a small setup, measure it with the tool that matches the layer, propose the " + (c.vendor === "amd" ? "AMD" : "NVIDIA") + " product for that layer, and prove it with numbers on the customer's own workload. The diagram now lights the whole stack: each shelf answered one problem."
        : d[c.vendor === "amd" ? "amd" : "nvidia"].copy,
      note: d.note,
    })),
    status: (c) => (c.vendor === "amd" ? "AMD" : "NVIDIA") + " · " + CP[c.step].name,
    draw(p, c) {
      const G = cpGeo(p);
      const v = c.vendor === "amd" ? "amd" : "nvidia";
      const recap = c.step === 8;
      const [sx, sy] = G.stack;
      const pitch = p.compact ? 50 : 34;
      const shelfH = p.compact ? 36 : 28;
      const shelfZ = (i) => 28 + i * pitch;
      // Vendor solution stack (right on wide screens, top on phones). Click a shelf to open its problem.
      const SW = p.narrow ? 280 : 240;
      p.block({ key: "cp-base", x: sx, y: sy, z: 0, w: SW, d: 160, h: 20, tone: "base", sig: "base" });
      CP.slice(0, 8).forEach((d, i) => {
        const lit = recap || i === c.step;
        const tone = lit ? "pass" : "base";
        p.block({ key: "cp-shelf" + i, x: sx + 10, y: sy + 10, z: shelfZ(i), w: SW - 20, d: 140, h: shelfH, tone, label: [lit ? d[v].shelf : d.layer], fs: 12.5, sig: "sh" + i + tone + (lit ? v : ""), link: i + 1 });
      });
      p.block({ key: "cp-roof", x: sx, y: sy, z: shelfZ(8), w: SW, d: 160, h: 26, tone: "ink", label: [v === "amd" ? "AMD stack" : "NVIDIA stack"], fs: 13, sig: "roof" + v, icon: "rack" });
      // Customer site: GPUs, leaf switch, and the people who use it.
      const st = G.site, g = G.gpu;
      p.block({ key: "cp-site", x: st.x, y: st.y, z: 0, w: st.w, d: st.d, h: 16, tone: recap ? "pass" : "base", label: ["Customer cluster"], fs: 12.5, sig: "site" + recap });
      const gpuTone = (i) => {
        if (recap) return "pass";
        switch (c.step) {
          case 0: return "base";
          case 1: return i === 0 ? "stop" : "active";
          case 2: return i < 2 ? "active" : "ghost";
          case 4: return i < 4 ? "active" : "kv";
          case 5: return i === 3 ? "stop" : "active";
          case 7: return i < 4 ? "active" : "kv";
          default: return "active";
        }
      };
      const gpuPos = (i) => [st.x + g.x0 + (i % 4) * g.dx, st.y + g.y0 + Math.floor(i / 4) * g.dy];
      for (let i = 0; i < 8; i += 1) {
        const [x, y] = gpuPos(i);
        const tone = gpuTone(i);
        const top = c.step === 1 && i === 0 ? "OOM" : c.step === 5 && i === 3 ? "fail" : undefined;
        // GPUs are drawn as chips; the state shows load at a glance (failed or out of memory runs hot).
        const state = tone === "active" ? "busy" : tone === "stop" ? "hot" : tone === "ghost" ? "off" : tone === "kv" ? "idle" : undefined;
        p.sprite({ key: "cp-gpu" + i, kind: "chip", x, y, z: 16, w: g.w, d: g.d, h: 24, tone, state, top, fs: 11, sig: "g" + i + tone + (top || "") });
      }
      const swTone = recap ? "pass" : c.step === 6 ? "stop" : "base";
      p.sprite({ key: "cp-switch", kind: "switch", x: st.x + g.x0, y: st.y + G.sw.y, z: 16, w: st.w - 2 * g.x0, d: G.sw.d, h: 12, tone: swTone, state: swTone === "stop" ? "hot" : undefined, top: p.compact ? undefined : "leaf switch", fs: 11, sig: "sw" + swTone });
      const u = G.users;
      const usersTone = recap ? "pass" : CP_PROBLEM[c.step] === "users" ? "stop" : "base";
      // The users are two people on the floor; the front one carries the group's name.
      const personTone = recap ? "pass" : usersTone === "stop" ? "stop" : "kv";
      p.sprite({ key: "cp-person1", kind: "person", x: u.x + 40, y: u.y - 40, tone: personTone, sig: "pp1" + personTone });
      p.sprite({ key: "cp-users", kind: "person", x: u.x, y: u.y, tone: personTone, label: [c.step === 7 ? "Teams A + B" : c.step === 0 ? "Devs · CUDA" : "Users"], fs: 12, sig: "u" + usersTone + c.step });
      // Requests keep flowing from users to the cluster.
      // Requests leave the users block from its right face (the label stays clear) and keep flowing.
      const u1 = [u.x + u.w, u.y + u.d / 2, 15];
      const reqPath = st.x >= u.x + u.w ? [u1, [st.x + 10, u1[1], 16]] : [u1, [u.x + u.w + 70, u1[1], 15], [u.x + u.w + 70, st.y + 10, 16]];
      p.wire({ key: "cp-req", path: reqPath, state: c.step === 3 ? "stop" : "kv", sig: "req" + (c.step === 3) });
      p.flow({ path: reqPath, tone: c.step === 3 ? "stop" : "kv", count: 2, period: 2200 });
      // Problem → matching shelf: a live link, and a meter on the problem.
      const prob = CP_PROBLEM[c.step];
      if (prob) {
        let at;
        if (prob === "users") at = [u.x + u.w, u.y + u.d / 2, 20];
        else if (prob === "switch") at = [st.x + st.w - g.x0, st.y + G.sw.y + G.sw.d / 2, 22];
        else { const [x, y] = gpuPos(Number(prob.slice(3))); at = [x + g.w, y + g.d / 2, 30]; }
        const end = [sx + 14, sy + 150, shelfZ(c.step) + shelfH / 2];
        const path = [at, [at[0], at[1], at[2] + 30], end];
        p.wire({ key: "cp-fix", path, state: "flow", sig: "fix" + c.step });
        p.flow({ path, tone: "pass", count: 3, period: 1800 });
        const m = CP_METER[c.step];
        if (m) {
          const [au, av] = P(...at);
          const target = p.narrow ? [0, 640] : [60, 400];
          p.gauge({ key: "cp-g", at, dx: target[0] - au, dy: target[1] - av, value: m[1], text: m[2], label: m[0], tone: "stop", sig: "g" + c.step });
        }
      }
      // Worksheet: the step's arithmetic (top left on wide screens).
      const card = CP_CARD[c.step](v);
      p.card({ key: "cp-card", title: card[0], rows: card[1], corner: "tl", sig: "card" + c.step + v });
    },
    readouts(c) {
      const d = CP[c.step];
      const v = c.vendor === "amd" ? "amd" : "nvidia";
      const s = d[v];
      return [
        ["Symptom", d.symptom, c.step === 8 ? undefined : "stop"],
        ["Solution", s.sol, "pass"],
        ["Key number", CP_KEY[c.step](v), "log"],
        ["Root cause", d.cause],
        ["How to prove it", d.prove],
        ["Stack detail", s.detail],
      ];
    },
    quiz: [
      {
        q: "A customer's PyTorch training scripts must move from NVIDIA to AMD GPUs. What usually changes first?",
        options: ["Very little Python: PyTorch for ROCm reuses torch.cuda; custom CUDA kernels go through HIPIFY.", "Every line must be rewritten in HIP by hand.", "The model must be retrained from scratch."],
        answer: 0,
        why: "PyTorch for HIP intentionally reuses the torch.cuda interfaces; HIPIFY translates custom CUDA source into HIP C++.",
      },
      {
        q: "Which number best proves an inference-cost solution to a customer?",
        options: ["Cost per million tokens at the agreed TTFT / TPOT SLA, on their model", "Peak FP4 TFLOPS from the data sheet", "The number of GPUs in one rack"],
        answer: 0,
        why: "Goodput at the SLA, turned into cost per token on the customer's own workload, is what the business pays for.",
      },
    ],
    sources: [SRC.cudax, SRC.hipify, SRC.torchHip, SRC.devCloud, SRC.trtllm, SRC.nvfp4, SRC.dynamo, SRC.mi355x, SRC.quark, SRC.runai, SRC.runaiOss, SRC.eai, SRC.arm, SRC.nim, SRC.eaiDocs, SRC.aiter, SRC.vllm, SRC.sglang, SRC.nemo, SRC.superpod, SRC.primus, SRC.helios, SRC.heliosLaunch, SRC.dcgm, SRC.mission, SRC.rvs, SRC.dme, SRC.amdOperator, SRC.ib, SRC.spectrumx, SRC.bluefield, SRC.pollara, SRC.vulcano, SRC.mig, SRC.nvOperator, SRC.bcm, SRC.partition, SRC.sriov],
  };

  /* ----------------------------------------------- coach data and pseudocode traces */
  Object.assign(window.SystemsAnatomyMeta, {
    "vendor-map": {
      minutes: 8, level: "Intermediate",
      metrics: ["Layer", "Focus"],
      learn: [["Who builds CPUs, GPUs and network chips", 0], ["Where the three companies compete layer by layer", 1], ["Why AMD and NVIDIA share a foundry", 3], ["Which deals built each company's stack", 4], ["How standards and software decide lock-in", 5]],
      ideas: [
        "x86 servers are an Intel-AMD duopoly under a 2009 cross-license; NVIDIA adds Arm CPUs and buys Xeon hosts for DGX.",
        "NVIDIA, AMD Instinct and Intel Gaudi compete for AI budgets, while NVIDIA and Intel now co-design x86 chips.",
        "Mellanox and Pensando gave NVIDIA and AMD their own networks; Ethernet and UEC are the shared ground.",
        "AMD and NVIDIA both build on TSMC; Intel Foundry competes with TSMC for outside customers.",
        "Acquisitions filled missing layers; in 2025 rivals and governments took stakes in Intel.",
        "UALink and NVLink Fusion compete for scale-up; open specs are where rivals cooperate on purpose.",
        "CUDA is NVIDIA's moat; ROCm, HIP and HIPIFY plus PyTorch's torch.cuda reuse lower the cost of switching.",
        "Compete on products in every layer, cooperate on licences, fabs, standards and frameworks.",
      ],
    },
    "benchmarks": {
      minutes: 9, level: "Intermediate",
      metrics: ["Benchmark", "Metric"],
      learn: [["What MLPerf Training and Inference measure", 0], ["How InferenceX plots throughput against interactivity", 2], ["What HPL, HPCG, HPL-MxP and Green500 rank", 3], ["Why model leaderboards are not hardware results", 5], ["A checklist for reading any scoreboard fairly", 6]],
      ideas: [
        "MLPerf Training reports wall-clock time to a quality target; normalize by GPU count before judging a chip.",
        "MLPerf Inference scenarios differ: Offline, Server/Interactive with TTFT and TPOT limits, SingleStream, MultiStream.",
        "InferenceX is a curve, not a number: read throughput per GPU at the interactivity you need.",
        "LineShine leads HPL and HPCG, El Capitan leads HPL-MxP, KAIROS leads the Green500.",
        "SPECspeed is time, SPECrate is throughput, STREAM is sustainable memory bandwidth.",
        "Artificial Analysis hardware benchmarks measure systems; Arena measures models.",
        "Same model, precision and software; per GPU and per watt; goodput at the SLA; check the submitter.",
        "Every board answers one question; quote its metric and context with the number.",
      ],
    },
    "customer-problems": {
      minutes: 10, level: "Intermediate",
      metrics: ["Symptom", "Solution", "Key number"],
      learn: [["How to answer a CUDA porting question", 0], ["How capacity and quantization solve memory fit", 1], ["Which tools fix utilization and inference cost", 2], ["How training scale, failures and networks are handled", 4], ["The FAE playbook: listen, reproduce, measure, propose, prove", 8]],
      ideas: [
        "NVIDIA keeps CUDA code as is; AMD ports with HIPIFY and PyTorch's torch.cuda reuse, proven in a POC.",
        "Memory = weights + KV cache: NVFP4 and Dynamo offload on NVIDIA, 288 GB MI355X and Quark on AMD.",
        "Idle allocations are a scheduling problem: Run:ai or AMD Resource Manager, measured over weeks.",
        "Quote cost per million tokens at the SLA: NIM, Dynamo, TensorRT-LLM vs AIMs, AITER, vLLM and SGLang.",
        "Scaling efficiency needs a framework and a blueprint: NeMo + SuperPOD or Primus + Helios.",
        "Failures are routine at scale: DCGM and Mission Control or RVS, metrics exporter and GPU Operator checks.",
        "Prove network fixes with busbw: Spectrum-X / InfiniBand or Pollara 400 / Vulcano.",
        "Share GPUs safely: MIG and GPU Operator, or CPX/NPS partitions, SR-IOV and the AMD GPU Operator.",
        "Listen, reproduce, measure, propose, prove: the products change, the loop does not.",
      ],
    },
  });

  const coop = (c) => c.view === "coop";
  const fair = (c) => c.lens === "fair";
  const amd = (c) => c.vendor === "amd";
  Object.assign(lessonTraces, {
    "vendor-map": [
      (c) => coop(c) ? 'dgx_h100.host_cpu = "2x Xeon 8480C"  # x86 cross-license since 2009' : 'cpu = {"Intel": "Xeon 6", "AMD": "EPYC 9005", "NVIDIA": "Grace/Vera (Arm)"}',
      (c) => coop(c) ? "intel_soc = x86_cores + nvidia_rtx_chiplet  # 2025 deal" : 'gpu = {"NVIDIA": "B200", "AMD": "MI355X", "Intel": "Gaudi 3"}',
      (c) => coop(c) ? "fabric = ethernet(uec_ready=True)  # Spectrum-X, Pollara 400, E830" : 'scale_out = {"NVIDIA": "InfiniBand|Spectrum-X", "AMD": "Pollara|Vulcano", "Intel": "E830"}',
      (c) => coop(c) ? 'tsmc.build(["Blackwell@4NP", "MI355X@3nm|6nm", "MI300X@5nm|6nm"])' : 'foundry.compete("Intel 14A", "TSMC")',
      (c) => coop(c) ? "intel.raise(us_gov=8.9e9, softbank=2e9, nvidia=5e9)" : 'acquire("AMD", ["ATI", "Xilinx", "Pensando", "Silo AI", "ZT Systems"])',
      (c) => coop(c) ? 'join(["UALink", "UEC"]); nvlink_fusion.attach(intel_custom_x86)' : 'scale_up = "UALink" if open_spec else "NVLink Fusion"',
      (c) => coop(c) ? "torch.cuda.is_available()  # True on ROCm builds too" : "hipify-perl kernel.cu > kernel.hip.cpp  # CUDA -> HIP",
      (c) => coop(c) ? 'cooperate(["x86 license", "TSMC", "UALink", "UEC", "PyTorch"])' : 'compete(["CPU", "GPU", "network", "foundry", "scale-up", "software"])',
    ],
    "benchmarks": [
      (c) => fair(c) ? "gpu_minutes = n_gpus * minutes  # 512*12 vs 64*80 (illustrative)" : 'mlperf.train(division="closed")  # wall-clock minutes to quality target',
      (c) => fair(c) ? "per_gpu = throughput / n_accelerators  # same scenario only" : 'mlperf.run(scenario="Interactive", ttft_ms=450, tpot_ms=40)  # Llama2-70B',
      (c) => fair(c) ? "point = curve.at(tok_s_user >= sla); cost = usd_per_hour / tokens_per_hour * 1e6" : 'inferencex.sweep(gpus=["B200", "B300", "GB200", "MI355X"])',
      (c) => fair(c) ? "rank_by(workload)  # HPL | HPCG | HPL-MxP | Green500" : 'hpl.solve(A, b, precision="fp64")  # El Capitan 1.809 EF/s',
      (c) => fair(c) ? 'compare(metric="SPECrate", tuning="base", per="socket")' : "runcpu --config=my.cfg intrate  # stream triad: a = b + q*c",
      (c) => fair(c) ? "pick_model(arena); pick_hardware(aa_hardware, inferencex, mlperf)" : "aa.hardware(system, model)  # vs arena.rank(model)",
      (c) => fair(c) ? "goodput = throughput[latency <= sla] / n_gpus / watts" : "context = {model, precision, sw_version, scenario, sla, n_gpus, watts, submitter}",
      "read(board) = metric + scenario + normalization + submitter",
    ],
    "customer-problems": [
      (c) => amd(c) ? "hipify-perl app.cu > app.hip.cpp && hipcc app.hip.cpp -o app" : "nsys profile python train.py  # stays on CUDA: tune, don't port",
      (c) => amd(c) ? 'quark.quantize(model, scheme="mxfp4")  # on a 288 GB MI355X' : 'trtllm.build(model, quant="nvfp4"); dynamo.offload_kv(tier="storage")',
      (c) => amd(c) ? 'resource_manager.quota(team="a", gpus=8); lend_unused()' : 'runai.submit(job, project="team-a", gpus=1)  # pooled GPUs',
      (c) => amd(c) ? 'aim.deploy(model, engine="vllm")  # AITER kernels' : "nim.deploy(model); dynamo.disaggregate(prefill, decode)",
      (c) => amd(c) ? "primus.train(config, nodes=N)  # Helios: 72 GPUs per rack" : "nemo.train(recipe, nodes=N)  # DGX SuperPOD RA",
      (c) => amd(c) ? "rvs -c gst_single.conf || drain(node)" : "dcgmi diag -r 3 || drain(node)",
      (c) => amd(c) ? "all_reduce_perf -b 8 -e 8G -g 8  # rccl-tests over Pollara 400" : "all_reduce_perf -b 8 -e 8G -g 8  # nccl-tests over Spectrum-X / IB",
      (c) => amd(c) ? "amd-smi set --compute-partition CPX  # one logical GPU per XCD" : "nvidia-smi mig -cgi <profile> -C  # isolated GPU instances",
      "listen(); reproduce(); measure(); propose(); prove(numbers)",
    ],
  });
})();
