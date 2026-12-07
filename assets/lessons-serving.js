/* LLM serving in 2026: inside a serving engine, disaggregated serving at rack scale, speculative decoding.
   STUB: replaced by the builder who owns this file. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;
  L["serving-engines"] = {
    id: "serving-engines",
    title: "Inside a serving engine: vLLM, SGLang, TensorRT-LLM",
    goal: "Follow one request through a modern serving engine and see how batching, paged KV and prefix caching keep the GPU busy.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "server", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  L["disaggregated-serving"] = {
    id: "disaggregated-serving",
    title: "Serving at rack scale: P/D split, wide EP and KV tiers",
    goal: "See how prefill and decode pools, expert parallelism and a tiered KV cache serve one model across a 72-GPU rack.",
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
  L["speculative-decoding"] = {
    id: "speculative-decoding",
    title: "Speculative decoding: guess cheaply, verify in one pass",
    goal: "Learn how drafters such as EAGLE-3, MTP and suffix decoding let one weight read produce several tokens.",
    viewBox: "-300 -200 600 400",
    compactViewBox: "-200 -200 400 400",
    legend: [["Object", "#356283"]],
    toggles: [],
    steps: [
      { name: "Start", tag: "Setup", title: "This lesson is being built.", copy: "This lesson is under construction." },
      { name: "Recap", tag: "Recap", title: "Recap.", copy: "Recap of the lesson." },
    ],
    status: (c) => "Draft · step " + (c.step + 1),
    draw(p, c) { p.sprite({ key: "obj", kind: "chip", x: -40, y: -40, label: c.step ? "Recap" : "Draft", sig: "s" + c.step }); },
    readouts: (c) => [["Status", "Draft"], ["Step", String(c.step + 1)]],
    quiz: [],
    sources: [],
  };
  Object.assign(window.SystemsAnatomyMeta, {
    "serving-engines": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
    "disaggregated-serving": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
    "speculative-decoding": { minutes: 10, level: "Intermediate", metrics: ["Status", "Step"], learn: [["Draft", 0]], ideas: ["Draft.", "Recap."] },
  });
  Object.assign(lessonTraces, {
    "serving-engines": ["draft()", "recap()"],
    "disaggregated-serving": ["draft()", "recap()"],
    "speculative-decoding": ["draft()", "recap()"],
  });
})();
