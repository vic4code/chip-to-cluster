/* AI hardware and the serving path in 2026: DGX Spark, the 2026 accelerator map, and Rust in the serving path.
   STUB: replaced by the builder who owns this file. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;
  L["dgx-spark"] = {
    id: "dgx-spark",
    title: "DGX Spark: a data center on your desk",
    goal: "Size models for 128 GB of unified memory, estimate decode speed from 273 GB/s, and see when to link several units.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "desktop", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  L["ai-hardware-2026"] = {
    id: "ai-hardware-2026",
    title: "AI hardware in 2026: racks, HBM4 and inference chips",
    goal: "Compare Vera Rubin, MI455X, TPU and Trainium by memory, bandwidth and scale-up domain, and see why the rack is the new computer.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "rack", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  L["rust-serving"] = {
    id: "rust-serving",
    title: "Rust in the serving path: routers, tokenizers and frontends",
    goal: "See which parts of a serving stack moved to Rust, why, and how Python and Rust talk to each other.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "router", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  Object.assign(window.SystemsAnatomyMeta, {
    "dgx-spark": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
    "ai-hardware-2026": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
    "rust-serving": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
  });
  Object.assign(lessonTraces, {
    "dgx-spark": ["draft()", "recap()"],
    "ai-hardware-2026": ["draft()", "recap()"],
    "rust-serving": ["draft()", "recap()"],
  });
})();
