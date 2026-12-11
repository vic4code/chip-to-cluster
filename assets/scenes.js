/* High Performance Computing · scene engine for interactive lessons.
   Draws original isometric SVG scenes at runtime. Each lesson is data:
   steps, optional toggles, a draw function, live readouts, a self-test and sources.
   Classic script (no modules) so index.html also works from file://. */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const COS = 0.8660254;
  const FLOOR_TILE = 40;
  const P = (x, y, z = 0) => [(x - y) * COS, (x + y) * 0.5 - z];
  const round = (value) => Math.round(value * 10) / 10;
  const points = (list) => list.map(([x, y]) => round(x) + "," + round(y)).join(" ");
  /* Screen-aligned placement: iso(u, v) gives ground x, y whose projection is screen (u, v). */
  const iso = (u, v) => [u / (2 * COS) + v, -u / (2 * COS) + v];
  const place = (u, v, w, d, h, extra = {}) => {
    const [cx, cy] = iso(u, v);
    return { x: cx - w / 2, y: cy - d / 2, w, d, h, ...extra };
  };
  const ROT = { u: 0.95, v: 0.8 };
  /* Glyphs for block tops, drawn on a 24-unit grid centred on 0 (stroked, no fill). */
  const ICONS = {
    chip: "M-7 -7H7V7H-7Z M-3 -3H3V3H-3Z M-4 -7V-10 M0 -7V-10 M4 -7V-10 M-4 7V10 M0 7V10 M4 7V10 M-7 -4H-10 M-7 0H-10 M-7 4H-10 M7 -4H10 M7 0H10 M7 4H10",
    memory: "M-9 -5H9V5H-9Z M-6 -2V2 M-2 -2V2 M2 -2V2 M6 -2V2 M-7 5V8 M-3 5V8 M1 5V8 M5 5V8",
    server: "M-9 -8H9V-2H-9Z M-9 2H9V8H-9Z M-6 -5H-4 M-6 5H-4 M2 -5H6 M2 5H6",
    db: "M-8 -6A8 3 0 0 0 8 -6A8 3 0 0 0 -8 -6V6A8 3 0 0 0 8 6V-6 M-8 0A8 3 0 0 0 8 0",
    bolt: "M2 -10L-6 2H0L-2 10L6 -2H0Z",
    fan: "M0 -9A9 9 0 1 1 0 9A9 9 0 1 1 0 -9 M0 0L0 -6 M0 0L5 3 M0 0L-5 3",
    net: "M0 -9V-3 M0 3V9 M-9 0H-3 M3 0H9 M-3 -3H3V3H-3Z M-9 -9L-5 -5 M9 9L5 5 M9 -9L5 -5 M-9 9L-5 5",
    switch: "M-10 -4H10V4H-10Z M-7 0H-5 M-3 0H-1 M1 0H3 M5 0H7",
    drop: "M0 -10C4 -4 7 -1 7 3A7 7 0 0 1 -7 3C-7 -1 -4 -4 0 -10Z",
    gauge: "M-9 4A9 9 0 0 1 9 4 M0 4L5 -3",
    user: "M0 -8A3.5 3.5 0 1 1 0 -1A3.5 3.5 0 1 1 0 -8 M-7 9C-7 3 -4 1 0 1C4 1 7 3 7 9",
    gear: "M0 -4A4 4 0 1 1 0 4A4 4 0 1 1 0 -4 M0 -10V-6 M0 6V10 M-10 0H-6 M6 0H10 M-7 -7L-4 -4 M7 7L4 4 M7 -7L4 -4 M-7 7L-4 4",
    rack: "M-7 -10H7V10H-7Z M-7 -5H7 M-7 0H7 M-7 5H7 M-4 -7.5H-2 M-4 -2.5H-2 M-4 2.5H-2 M-4 7.5H-2",
    cloud: "M-8 5H7A4 4 0 0 0 6 -3A6 6 0 0 0 -5 -3A4 4 0 0 0 -8 5Z",
    disk: "M-9 -6H9V6H-9Z M3 0A2 2 0 1 1 3 0.1 M-6 3H-1",
    lane: "M-9 -6H-5V6H-9Z M-2 -6H2V6H-2Z M5 -6H9V6H5Z",
    matrix: "M-8 -8H8V8H-8Z M-8 -3H8 M-8 3H8 M-3 -8V8 M3 -8V8",
  };
  /* Illustrated objects ("sprites"): the shared contract every lesson codes against.
     Each kind has a default floor footprint (w × d, multiples of the 40-unit floor tile) and
     height h. A sprite always draws a base block on that footprint (faces .sa-left/.sa-right/
     .sa-top, so floor checks and labels work like block()), then the illustration on top. */
  const SPRITES = {
    person: { w: 40, d: 40, h: 104, icon: "user" },
    engineer: { w: 40, d: 40, h: 104, icon: "user" },
    phone: { w: 40, d: 40, h: 44, icon: "user" },
    laptop: { w: 80, d: 40, h: 40, icon: "user" },
    desktop: { w: 80, d: 80, h: 36, icon: "chip" },
    workstation: { w: 80, d: 120, h: 120, icon: "server" },
    chip: { w: 80, d: 80, h: 18, icon: "chip" },
    hbm: { w: 40, d: 40, h: 40, icon: "memory" },
    dimm: { w: 80, d: 40, h: 36, icon: "memory" },
    nvme: { w: 40, d: 40, h: 14, icon: "disk" },
    "gpu-card": { w: 120, d: 40, h: 24, icon: "chip" },
    mainboard: { w: 600, d: 440, h: 12, icon: "chip" },
    socket: { w: 120, d: 120, h: 4, icon: "chip" },
    u2: { w: 40, d: 80, h: 12, icon: "disk" },
    nic: { w: 120, d: 60, h: 18, icon: "switch" },
    "gpu-board": { w: 160, d: 120, h: 30, icon: "matrix" },
    server: { w: 80, d: 80, h: 40, icon: "server" },
    rack: { w: 80, d: 80, h: 160, icon: "rack" },
    switch: { w: 120, d: 40, h: 20, icon: "switch" },
    router: { w: 80, d: 80, h: 40, icon: "net" },
    storage: { w: 80, d: 80, h: 100, icon: "disk" },
    database: { w: 80, d: 80, h: 60, icon: "db" },
    cloud: { w: 120, d: 80, h: 40, icon: "cloud" },
    datahall: { w: 240, d: 160, h: 80, icon: "rack" },
    cooling: { w: 80, d: 80, h: 80, icon: "fan" },
    power: { w: 80, d: 80, h: 80, icon: "bolt" },
  };
  // Single-column phone layout (index.html uses the same 680 px breakpoint).
  const phoneQuery = matchMedia("(max-width: 680px)");
  // Minimum label size. Face labels are drawn through an isometric matrix whose area scale is
  // 0.866, so 13.5 px of font size renders at about 12.6 px on phones, and 14.2 px at about 13.2 px
  // on wider screens, where the drawing is larger and labels stay in place.
  const LABEL_PX = 13.5;
  const DESK_PX = 14.2;
  // Below this drawing width the lesson switches to its portrait layout (rotated or compactViewBox).
  const NARROW = 560;
  // Scene clock: stops while the learner pauses the animation (Space or the Pause button).
  const clock = { paused: false, since: 0, hidden: 0 };
  const sceneNow = () => performance.now() - clock.hidden - (clock.paused ? performance.now() - clock.since : 0);
  function setPaused(paused) {
    if (paused === clock.paused) return;
    if (paused) clock.since = performance.now();
    else clock.hidden += performance.now() - clock.since;
    clock.paused = paused;
    document.documentElement.classList.toggle("sa-paused", paused);
    document.querySelectorAll(".sa-pause").forEach((button) => {
      button.setAttribute("aria-pressed", String(paused));
      button.textContent = paused ? "▶ Resume" : "❚❚ Pause";
    });
  }
  const resolve = (value, ctx) => (typeof value === "function" ? value(ctx) : value);

  function svg(tag, attrs = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value);
    if (parent) parent.append(node);
    return node;
  }
  function html(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /* ---------- Sprite artwork ----------
     Each kind is drawn from a few shaded solids, cylinders and flat detail paths inside its
     footprint volume (local coordinates: u along x, v along y, t up). Faces use linear gradients
     that the scene creates once per colour (Scene.paint), so twenty sprites share a handful of
     paint servers. Details are merged into single paths to keep the node count low. */
  const INK = "#24201d";
  const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const hexOf = (rgb) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { const A = rgbOf(a), B = rgbOf(b); return hexOf(A.map((v, i) => v + (B[i] - v) * t)); };
  const greyOf = (c) => { const [r, g, b] = rgbOf(c); const l = 0.3 * r + 0.59 * g + 0.11 * b; return hexOf([l, l, l]); };
  /* Palettes are [top, left, right] face colours. The tone palettes match block() in scenes.css;
     the material palettes give each kind its natural look when no tone (or "base") is set. */
  const PAL = {
    base: ["#fffaf2", "#efe3d3", "#dfcdb8"],
    active: ["#f6c7b1", "#b87865", "#86554a"],
    ink: ["#5a5258", "#3a3439", "#2b262a"],
    weights: ["#e9bcaa", "#b06b55", "#8e5244"],
    kv: ["#c3d1dd", "#6c869c", "#466175"],
    work: ["#eadab8", "#c1a36a", "#977f52"],
    pass: ["#cee1d6", "#6e9882", "#43725d"],
    stop: ["#ecc7c4", "#b55e5a", "#844240"],
    ghost: ["#fbf7f0", "#f2ebe0", "#e7ddcf"],
    glass: ["#ffffff", "#eef3f6", "#dce6ec"],
    navy: ["#676b7f", "#474a5a", "#323542"],
    steel: ["#f3f2f7", "#d6d5e1", "#b5b3c7"],
    silver: ["#e6e6ee", "#bfbfcf", "#9c9cb2"],
    gold: ["#ede0bf", "#ceb787", "#a78f60"],
    pcb: ["#81b492", "#527d62", "#40674f"],
    die: ["#7e7d96", "#5b5a72", "#48475d"],
    concrete: ["#ece8e0", "#f1ede5", "#d6d0c4"],
    sage: ["#c1d8bb", "#8eb08a", "#6c8f6a"],
    sky: ["#ffffff", "#e6f0f8", "#c8dbea"],
    coolant: ["#e3ebf2", "#bccbd8", "#95a8ba"],
    charcoal: ["#4b4d5c", "#33353f", "#25262e"],
    board: ["#e1e7d9", "#afc2a9", "#95a991"],
  };
  const LED = { on: "#58e08c", warn: "#ffb547", hot: "#ff5f45", dim: "#5d6273", dark: "#3e3e44" };
  const SKIN = "#f1c7a1", HAIR = "#3b2a26", TROUSERS = "#3b4060";
  const SQ2 = Math.SQRT1_2;

  /* The drawing context handed to each kind: projection, shaded solids and detail paths. */
  function artContext(scene, root, box, main, accent, state) {
    const { x, y, z, w, d, h } = box;
    const fx = state === "off" ? (c) => mix(greyOf(c), "#ebe8e4", 0.35)
      : state === "hot" ? (c) => mix(c, "#f2774a", 0.26) : (c) => c;
    const a = { w, d, h, main, accent, state, g: root, at: box.at ?? [0, 0] };
    a.p = (u, v, t) => P(x + u, y + v, z + t);
    a.fx = fx;
    a.fill = (c, dir = "v") => scene.paint(fx(c), dir);
    a.flat = (c) => fx(c);
    a.xy = (q) => a.p(...q).map(round).join(" ");
    a.pd = (polys, close = true) => polys.map((poly) => "M" + poly.map(a.xy).join("L") + (close ? "Z" : "")).join("");
    a.poly = (pts, fill, cls = "sa-ink") => svg("polygon", { class: cls, points: points(pts.map((q) => a.p(...q))), fill }, root);
    a.path = (d, attrs = {}) => svg("path", { d, ...attrs }, root);
    a.shape = (polys, fill, cls = "sa-ink", close = true) => polys.length ? a.path(a.pd(polys, close), { class: cls, fill }) : null;
    a.lines = (segs, cls = "sa-dt", attrs = {}) => segs.length ? a.path(a.pd(segs, false), { class: cls, fill: "none", ...attrs }) : null;
    // Rectangles on the three visible planes, in absolute local coordinates.
    a.rL = (u0, t0, u1, t1, v = d) => [[u0, v, t0], [u1, v, t0], [u1, v, t1], [u0, v, t1]];
    a.rR = (v0, t0, v1, t1, u = w) => [[u, v0, t0], [u, v1, t0], [u, v1, t1], [u, v0, t1]];
    a.rT = (u0, v0, u1, v1, t = h) => [[u0, v0, t], [u1, v0, t], [u1, v1, t], [u0, v1, t]];
    // A shaded cuboid: front-left face (y = v + bd), front-right face (x = u + bw), top.
    a.box = (u, v, t, bw, bd, bh, pal = main, faces = "lrt") => {
      const A = [u, v, t + bh], B = [u + bw, v, t + bh], C = [u + bw, v + bd, t + bh], D = [u, v + bd, t + bh];
      const Bb = [u + bw, v, t], Cb = [u + bw, v + bd, t], Db = [u, v + bd, t];
      if (faces.includes("l")) a.poly([D, C, Cb, Db], a.fill(pal[1]));
      if (faces.includes("r")) a.poly([C, B, Bb, Cb], a.fill(pal[2]));
      if (faces.includes("t")) a.poly([A, B, C, D], a.fill(pal[0], "t"));
    };
    // A horizontal circle is an axis-aligned ellipse on screen.
    a.ell = (u, v, t, r, fill, cls = "sa-ink") => {
      const [cx, cy] = a.p(u, v, t);
      return svg("ellipse", { class: cls, cx: round(cx), cy: round(cy), rx: round(r * 2 * COS * SQ2), ry: round(r * SQ2), fill }, root);
    };
    a.ellD = (u, v, t, r) => {
      const [cx, cy] = a.p(u, v, t), rx = round(r * 2 * COS * SQ2), ry = round(r * SQ2);
      return `M${round(cx - rx)} ${round(cy)}A${rx} ${ry} 0 1 0 ${round(cx + rx)} ${round(cy)}A${rx} ${ry} 0 1 0 ${round(cx - rx)} ${round(cy)}Z`;
    };
    // The front half of a horizontal circle (a band around a cylinder).
    a.arcD = (u, v, t, r) => {
      const [cx, cy] = a.p(u, v, t), rx = round(r * 2 * COS * SQ2), ry = round(r * SQ2);
      return `M${round(cx - rx)} ${round(cy)}A${rx} ${ry} 0 0 0 ${round(cx + rx)} ${round(cy)}`;
    };
    // A vertical cylinder: side with a horizontal gradient, then the top disc.
    a.cyl = (u, v, t, r, ht, pal = main, topFill) => {
      const [cx, cy] = a.p(u, v, t + ht), rx = round(r * 2 * COS * SQ2), ry = round(r * SQ2);
      const by = cy + ht;
      a.path(`M${round(cx - rx)} ${round(cy)}V${round(by)}A${rx} ${ry} 0 0 0 ${round(cx + rx)} ${round(by)}V${round(cy)}Z`, { class: "sa-ink", fill: a.fill(pal[1], "h") });
      return a.ell(u, v, t + ht, r, topFill ?? a.fill(pal[0], "t"));
    };
    // Status lights. Colour and how many are lit follow the state.
    a.leds = (list, size = 3.2) => {
      const on = [], alt = [], dim = [];
      list.forEach((q, i) => {
        if (state === "off") dim.push(q);
        else if (state === "busy") (i % 5 === 3 ? alt : on).push(q);
        else if (state === "idle") (i % 4 === 0 ? on : dim).push(q);
        else if (state === "hot") (i % 2 ? alt : on).push(q);
        else (i % 3 === 2 ? dim : on).push(q);
      });
      const dot = (pts) => pts.map((q) => "M" + a.xy(q) + "h0.01").join("");
      const onC = state === "hot" ? LED.hot : LED.on, altC = state === "hot" ? LED.warn : LED.warn;
      if (state === "busy" && on.length) a.path(dot(on), { class: "sa-led sa-led-glow", stroke: onC, "stroke-width": size * 2.6 });
      if (on.length) a.path(dot(on), { class: "sa-led", stroke: onC, "stroke-width": size });
      if (alt.length) a.path(dot(alt), { class: "sa-led", stroke: altC, "stroke-width": size });
      if (dim.length) a.path(dot(dim), { class: "sa-led", stroke: state === "off" ? LED.dark : LED.dim, "stroke-width": size });
    };
    return a;
  }

  /* A standing figure in screen space: feet at (0, 0), about 56 units tall before scaling. */
  function figure(parent, fx, shirt, { hat = false, vest = false } = {}) {
    const ink = { class: "sa-ink" };
    svg("path", { ...ink, fill: fx(TROUSERS), d: "M-6.5 -21H-0.8V-1.5Q-0.8 0 -2.3 0H-5Q-6.5 0 -6.5 -1.5Z M0.8 -21H6.5V-1.5Q6.5 0 5 0H2.3Q0.8 0 0.8 -1.5Z" }, parent);
    svg("path", { ...ink, fill: fx(shirt), d: "M-12.6 -24.5L-10.4 -36.6Q-9.6 -40.5 -5.6 -40.5H5.6Q9.6 -40.5 10.4 -36.6L12.6 -24.5L9.4 -23.6L8.4 -30V-19.5H-8.4V-30L-9.4 -23.6Z" }, parent);
    if (vest) svg("path", { class: "sa-dt-light", fill: "none", stroke: fx("#f4f06a"), "stroke-width": 2.2, d: "M-8.2 -27.5H8.2 M-4.6 -40V-20 M4.6 -40V-20" }, parent);
    svg("path", { ...ink, fill: fx(SKIN), d: "M-13.4 -23.6a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z M9 -23.6a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0Z" }, parent);
    svg("circle", { ...ink, fill: fx(SKIN), cx: 0, cy: -47.5, r: 7.4 }, parent);
    if (hat) svg("path", { ...ink, fill: fx("#f2b33d"), d: "M-7.6 -49.5Q-7.6 -57.8 0 -57.8Q7.6 -57.8 7.6 -49.5H10V-47.6H-10V-49.5Z" }, parent);
    else svg("path", { ...ink, fill: fx(HAIR), d: "M-7.5 -46.5Q-8.8 -55.6 -1 -55.6Q8.6 -55.8 7.5 -46.5Q6.4 -50.4 1.2 -50.6Q-4.2 -50.4 -7.5 -46.5Z" }, parent);
    svg("path", { class: "sa-eyes", stroke: INK, "stroke-width": 1.9, "stroke-linecap": "round", d: "M-2.7 -46.6h0.01 M2.7 -46.6h0.01" }, parent);
  }

  /* Outer outline for illustrated art: a copy of its inked solids, stroked twice as wide in dark
     ink, drawn behind the art. The art covers the inner half, so only the outer silhouette reads
     heavy and the edges inside the object stay thin. */
  function silhouette(root, after = null) {
    const parts = [...root.querySelectorAll(".sa-ink")];
    if (!parts.length) return;
    const back = svg("g", { class: "sa-sil", "aria-hidden": "true" });
    for (const part of parts) {
      const copy = part.cloneNode(false);
      copy.removeAttribute("class");
      // A part inside a nested group (the person figure) keeps that group's transform.
      let transform = part.getAttribute("transform") || "";
      for (let node = part.parentNode; node && node !== root; node = node.parentNode) {
        const own = node.getAttribute?.("transform");
        if (own) transform = own + " " + transform;
      }
      if (transform.trim()) {
        copy.setAttribute("transform", transform.trim());
        copy.setAttribute("class", "sa-sil-fine"); // small figures: a lighter outline
      }
      back.append(copy);
    }
    if (after) after.after(back);
    else root.prepend(back);
  }

  /* Heat marks above an object (state "hot"). */
  function heatMarks(a, top) {
    const [hx, hy] = top;
    let d = "";
    for (const i of [-1, 0, 1]) {
      const sx = hx + i * 10, sy = hy - 6 - (i === 0 ? 4 : 0);
      d += `M${round(sx)} ${round(sy)}c3.5 -3 -3.5 -5 0 -8.5c3.5 -3 -3.5 -5 0 -8.5`;
    }
    a.path(d, { class: "sa-heat", fill: "none" });
  }

  /* Per-kind artwork. nat: natural palette when no tone is set; acc: natural accent colour;
     lab: where the front-face label sits, as a fraction of the height (clamped to the face). */
  const ART = {
    person: { nat: "kv", lab: 0.12, lv: 0.6, draw: (a) => drawPerson(a, {}) },
    engineer: { nat: "work", lab: 0.12, lv: 0.6, draw: (a) => drawPerson(a, { hat: true, vest: true }) },
    server: {
      nat: "navy", lab: 0.5,
      // The front panel (drive bays, lights) faces right, so the label on the left side never hides it.
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, h);
        const units = Math.max(1, Math.round(h / 20)), uh = h / units;
        const seams = [], bays = [], leds = [];
        const nb = Math.max(2, Math.round(d * 0.62 / 12)), bw = d * 0.62 / nb;
        for (let i = 0; i < units; i += 1) {
          const t0 = i * uh;
          if (i) seams.push([[w, d - 1.5, t0], [w, 1.5, t0]]);
          for (let j = 0; j < nb; j += 1) bays.push(a.rR(d - 4 - j * bw - 0.9, t0 + uh * 0.22, d - 4 - (j + 1) * bw + 0.9, t0 + uh * 0.78));
          leds.push([w, d * 0.22, t0 + uh / 2], [w, d * 0.13, t0 + uh / 2]);
        }
        a.shape(bays, a.flat(mix(a.main[2], "#000000", 0.42)), "sa-ink-thin");
        a.lines(seams);
        const vents = [];
        for (let k = 0; k < 5; k += 1) vents.push([[6 + k * 3.2, d * 0.2, h], [6 + k * 3.2, d * 0.8, h]]);
        for (let k = 0; k < 4; k += 1) vents.push([[w * 0.12 + k * 4, d, h * 0.28], [w * 0.12 + k * 4, d, h * 0.72]]);
        a.lines(vents, "sa-dt-soft");
        a.leds(leds);
      },
    },
    rack: {
      nat: "navy", lab: 0.5,
      // Door with server units on the right face; side panel with vents on the left (label) face.
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, h);
        a.poly(a.rR(d - 4, 5, 4, h - 4), a.fill(mix(a.main[2], "#000000", 0.25)), "sa-ink-thin");
        const n = Math.max(3, Math.floor((h - 12) / 15)), uh = (h - 12) / n;
        const slots = [], bays = [], leds = [];
        for (let i = 0; i < n; i += 1) {
          const t0 = 7 + i * uh;
          slots.push(a.rR(d - 7, t0 + 1, 7, t0 + uh - 1));
          bays.push(a.rR(d - 10, t0 + uh * 0.3, d * 0.42, t0 + uh * 0.7));
          leds.push([w, d * 0.3, t0 + uh / 2], [w, d * 0.22, t0 + uh / 2], [w, d * 0.14, t0 + uh / 2]);
        }
        a.shape(slots, a.flat(mix(a.main[2], "#ffffff", 0.12)), "sa-ink-thin");
        a.shape(bays, a.flat(mix(a.main[2], "#000000", 0.5)), "sa-dt");
        const side = [[[5, d, 6], [5, d, h - 6]], [[w - 5, d, 6], [w - 5, d, h - 6]]];
        for (let k = 0; k < 6; k += 1) side.push([[w * 0.3, d, h - 12 - k * 4], [w * 0.7, d, h - 12 - k * 4]], [[w * 0.3, d, 10 + k * 4], [w * 0.7, d, 10 + k * 4]]);
        a.lines(side, "sa-dt-soft");
        a.poly(a.rT(8, d * 0.25, 20, d * 0.75), a.flat(mix(a.main[0], "#000000", 0.3)), "sa-ink-thin");
        a.leds(leds, 2.8);
      },
    },
    storage: {
      nat: "steel", lab: 0.55,
      // A storage array: a grid of drive bays with lights on the right face.
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, h);
        a.poly(a.rR(d - 4, 4, 4, h - 10), a.fill(mix(a.main[2], "#000000", 0.18)), "sa-ink-thin");
        const rows = Math.max(2, Math.floor((h - 18) / 11)), rh = (h - 18) / rows, cols = 2, cw = (d - 12) / cols;
        const bays = [], grips = [], leds = [];
        for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
          const v1 = d - 6 - c * cw, t0 = 7 + r * rh;
          bays.push(a.rR(v1 - 1, t0 + 1, v1 - cw + 1, t0 + rh - 1));
          grips.push([[w, v1 - cw * 0.25, t0 + rh / 2], [w, v1 - cw * 0.7, t0 + rh / 2]]);
          leds.push([w, v1 - cw * 0.85, t0 + rh / 2]);
        }
        a.shape(bays, a.flat(mix(a.main[1], "#ffffff", 0.25)), "sa-ink-thin");
        a.lines(grips, "sa-dt");
        a.poly(a.rR(d * 0.6, h - 7, d * 0.4, h - 4.5), a.flat(a.accent), "sa-ink-thin");
        const side = [];
        for (let k = 0; k < 4; k += 1) side.push([[w * 0.2, d, h - 10 - k * 4], [w * 0.8, d, h - 10 - k * 4]]);
        a.lines(side, "sa-dt-soft");
        a.leds(leds, 2.6);
      },
    },
    "gpu-board": {
      nat: "steel", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        const pcbH = Math.min(5, h * 0.2);
        a.box(0, 0, 0, w, d, pcbH, PAL.pcb);
        const cols = Math.max(1, Math.round((w - 16) / 36)), rows = 2;
        const cw = (w - 16) / cols, rd = (d - 26) / rows;
        const mods = [];
        for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) mods.push([8 + i * cw + 2.5, 8 + j * (rd + 10) + 1.5, cw - 5, rd - 3]);
        // NVLink switch chips in the aisle between the two rows.
        const aisle = 8 + rd + 1;
        const chips = [];
        for (let i = 0; i < cols; i += 1) chips.push(a.rT(8 + i * cw + cw * 0.28, aisle + 1, 8 + i * cw + cw * 0.72, aisle + 7, pcbH));
        a.shape(chips, a.flat(PAL.charcoal[0]), "sa-ink-thin");
        const fins = [];
        mods.sort((m, n) => m[0] + m[1] - n[0] - n[1]).forEach(([u, v, mw, md]) => {
          a.box(u, v, pcbH, mw, md, h - pcbH - 1);
          const nf = Math.max(3, Math.floor(mw / 4));
          for (let k = 1; k < nf; k += 1) fins.push([[u + k * mw / nf, v + 2, h - 1], [u + k * mw / nf, v + md - 2, h - 1]]);
        });
        a.lines(fins, "sa-dt-soft");
        const gold = [];
        for (let s = w * 0.3; s < w * 0.7; s += 3) gold.push([[s, d, 0.8], [s, d, pcbH - 0.8]]);
        a.lines(gold, "sa-gold");
        const leds = [];
        for (let i = 0; i < 4; i += 1) leds.push([w - 6, d - 8 - i * 6, pcbH]);
        a.leds(leds, 2.6);
      },
    },
    chip: {
      nat: "die", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        const m = Math.min(6, w * 0.08), sub = Math.min(9, h * 0.5), lift = sub * 0.6;
        a.box(m, m, lift, w - 2 * m, d - 2 * m, sub - lift, PAL.pcb);
        a.poly(a.rT(m + 4, m + 4, w - m - 4, d - m - 4, sub), a.fill(mix(PAL.pcb[0], "#ffffff", 0.12), "t"), "sa-ink-thin");
        const n = Math.max(3, Math.round((w - 2 * m) / 10));
        const pins = [];
        for (let i = 0; i < n; i += 1) {
          const s = m + (i + 0.5) * (w - 2 * m) / n;
          pins.push([[s, d - m, lift + 1], [s, d - m * 0.35, lift + 1], [s, d - m * 0.35, 0]]);
        }
        const nr = Math.max(3, Math.round((d - 2 * m) / 10));
        for (let i = 0; i < nr; i += 1) {
          const s = m + (i + 0.5) * (d - 2 * m) / nr;
          pins.push([[w - m, s, lift + 1], [w - m * 0.35, s, lift + 1], [w - m * 0.35, s, 0]]);
        }
        const pd = a.pd(pins, false);
        a.path(pd, { class: "sa-pin-ink", fill: "none" });
        a.path(pd, { class: "sa-pin", fill: "none", stroke: a.flat("#f2c14e") });
        const dw = w * 0.5, dd = d * 0.5;
        a.box((w - dw) / 2, (d - dd) / 2, sub, dw, dd, h - sub);
        a.lines([[[(w - dw) / 2 + 3, (d - dd) / 2 + dd * 0.55, h], [(w - dw) / 2 + 3, (d - dd) / 2 + 3, h], [(w - dw) / 2 + dw * 0.45, (d - dd) / 2 + 3, h]]], "sa-shine");
        if (a.state === "busy") {
          const tr = [];
          for (let i = 1; i < 4; i += 1) {
            tr.push([[(w - dw) / 2 + dw * i / 4, (d + dd) / 2, sub], [(w - dw) / 2 + dw * i / 4, d - m - 2, sub]]);
            tr.push([[(w + dw) / 2, (d - dd) / 2 + dd * i / 4, sub], [w - m - 2, (d - dd) / 2 + dd * i / 4, sub]]);
          }
          a.lines(tr, "sa-trace");
        }
      },
    },
    desktop: {
      nat: "gold", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        const foot = Math.min(3, h * 0.1), m = Math.min(5, w * 0.06);
        a.box(m + 2, m + 2, 0, w - 2 * m - 4, d - 2 * m - 4, foot, PAL.charcoal);
        a.box(m, m, foot, w - 2 * m, d - 2 * m, h - foot);
        const grilleL = [], grilleR = [];
        const sx = 5, cols = Math.max(4, Math.floor((w - 2 * m - 14) / sx)), rows = Math.max(2, Math.floor((h - foot - 10) / 4.6));
        for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
          const t = foot + 5 + r * 4.6 + 2;
          grilleL.push([m + 7 + c * sx + (r % 2) * 2.5, d - m, t]);
          if (c < Math.floor((d - 2 * m - 14) / sx)) grilleR.push([w - m, d - m - 7 - c * sx - (r % 2) * 2.5, t]);
        }
        const dots = (pts) => pts.map((q) => "M" + a.xy(q) + "h0.01").join("");
        const hole = a.flat(mix(a.main[2], "#000000", 0.5));
        a.path(dots(grilleL), { class: "sa-grille", stroke: hole });
        a.path(dots(grilleR), { class: "sa-grille", stroke: hole });
        a.poly(a.rT(m + 6, m + 6, w - m - 6, d - m - 6), a.fill(mix(a.main[0], "#ffffff", 0.22), "t"), "sa-ink-thin");
        a.lines([[[w * 0.42, d * 0.5, h], [w * 0.58, d * 0.5, h]]], "sa-dt");
        a.leds([[w - m - 5, d - m, h - 4]], 2.6);
      },
    },
    router: {
      nat: "base", lab: 0.5,
      at: (w, d) => { const R = Math.min(w, d) / 2 * 0.98; return [w / 2 - 0.224 * R, d / 2 + 0.836 * R]; },
      draw(a) {
        const { w, d, h } = a;
        // A hexagonal token: pointed left and right on screen, three side faces towards the viewer.
        const cu = w / 2, cv = d / 2, R = Math.min(w, d) / 2 * 0.98;
        const V = [15, 75, 135, 195, 255, 315].map((deg) => [cu + R * Math.cos(deg * Math.PI / 180), cv + R * Math.sin(deg * Math.PI / 180)]);
        const side = (i, j, col) => a.poly([[...V[i], h], [...V[j], h], [...V[j], 0], [...V[i], 0]], a.fill(col));
        side(5, 0, a.main[2]);
        side(0, 1, mix(a.main[1], a.main[2], 0.45));
        side(1, 2, a.main[1]);
        a.poly(V.map((q) => [...q, h]), a.fill(a.main[0], "t"));
        a.poly(V.map((q) => [cu + (q[0] - cu) * 0.78, cv + (q[1] - cv) * 0.78, h]), "none", "sa-dt-soft");
        // A gateway glyph on the top: a hub with four spokes and end nodes.
        const r = R * 0.42, segs = [], ends = [];
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          segs.push([[cu + du * r * 0.32, cv + dv * r * 0.32, h], [cu + du * r, cv + dv * r, h]]);
          ends.push(a.ellD(cu + du * r * 1.15, cv + dv * r * 1.15, h, R * 0.07));
        }
        a.lines(segs, "sa-glyph");
        a.path(a.ellD(cu, cv, h, r * 0.34) + ends.join(""), { class: "sa-ink-thin", fill: a.flat(a.accent) });
        const leds = [];
        for (let i = 0; i < 3; i += 1) {
          const f = 0.35 + i * 0.15;
          leds.push([V[0][0] + (V[1][0] - V[0][0]) * f, V[0][1] + (V[1][1] - V[0][1]) * f, h * 0.35]);
        }
        a.leds(leds, 3);
      },
    },
    datahall: {
      nat: "concrete", lab: 0.42,
      draw(a) {
        const { w, d, h } = a;
        const hb = Math.max(h * 0.6, h - 16);
        const walls = a.main;
        a.box(0, 0, 0, w, d, hb, walls);
        // Parapet lip around the roof.
        a.poly([[0, 0, hb], [w, 0, hb], [w, d, hb], [0, d, hb], [0, 0, hb], [3, 3, hb], [3, d - 3, hb], [w - 3, d - 3, hb], [w - 3, 3, hb], [3, 3, hb]], a.flat(mix(walls[0], "#ffffff", 0.3)), "sa-ink-thin");
        const acc = a.accent;
        a.shape([a.rL(0, hb - 11, w, hb - 6), a.rR(0, hb - 11, d, hb - 6)], a.flat(acc), "sa-ink-thin");
        // Loading door and a person door on the long front wall.
        const door = a.rL(w * 0.64, 0, w * 0.84, hb * 0.48);
        a.poly(door, a.fill(mix(walls[2], "#000000", 0.12)), "sa-ink-thin");
        const slats = [];
        for (let t = 4; t < hb * 0.48; t += 4) slats.push([[w * 0.64, d, t], [w * 0.84, d, t]]);
        a.poly(a.rL(w * 0.88, 0, w * 0.94, hb * 0.36), a.fill(mix(acc, "#000000", 0.1)), "sa-ink-thin");
        // Cooling fins along the side wall.
        a.poly(a.rR(8, 6, d - 8, hb - 16), a.fill(mix(walls[2], "#000000", 0.1)), "sa-ink-thin");
        const fins = [];
        for (let s = 12; s < d - 8; s += 5) fins.push([[w, s, 7], [w, s, hb - 17]]);
        a.lines([...slats, ...fins], "sa-dt-soft");
        // Louvred air intakes along the front wall.
        const louvres = [], vanes = [];
        for (let s = w * 0.05; s + 18 < w * 0.6; s += 26) {
          louvres.push(a.rL(s, hb * 0.38, s + 18, hb * 0.62));
          for (let k = 1; k < 4; k += 1) vanes.push([[s + 1.5, d, hb * (0.38 + k * 0.06)], [s + 16.5, d, hb * (0.38 + k * 0.06)]]);
        }
        a.shape(louvres, a.flat(mix(walls[1], "#000000", 0.16)), "sa-ink-thin");
        a.lines(vanes, "sa-dt");
        // Rooftop chiller units with fans.
        const n = Math.max(2, Math.round(w / 80)), uw = Math.min(40, w / n - 16), ud = Math.min(34, d * 0.32), uh = Math.min(11, h - hb);
        const fans = [], blades = [];
        for (let i = 0; i < n; i += 1) {
          const u = w * (i + 0.5) / n - uw / 2, v = d * 0.42 - ud / 2;
          a.box(u, v, hb, uw, ud, uh, PAL.steel);
          const r = Math.min(uw, ud) * 0.36;
          fans.push(a.ellD(u + uw / 2, v + ud / 2, hb + uh, r));
          blades.push([[u + uw / 2 - r * 0.8, v + ud / 2, hb + uh], [u + uw / 2 + r * 0.8, v + ud / 2, hb + uh]], [[u + uw / 2, v + ud / 2 - r * 0.8, hb + uh], [u + uw / 2, v + ud / 2 + r * 0.8, hb + uh]]);
        }
        a.path(fans.join(""), { class: "sa-ink-thin", fill: a.flat("#4a4f63") });
        a.lines(blades, "sa-blade");
        const leds = [];
        for (let i = 0; i < 3; i += 1) leds.push([w * 0.88 + i * 3.4, d, hb * 0.42]);
        a.leds(leds, 2.4);
      },
    },
    phone: {
      nat: "charcoal", lab: 0.2, lv: 0.7,
      draw(a) {
        const { w, d, h } = a;
        a.box(w * 0.15, d * 0.36, 0, w * 0.7, d * 0.38, 3, PAL.steel);
        const u0 = w * 0.22, u1 = w * 0.78, v1 = d * 0.58, um = (u0 + u1) / 2, pw = u1 - u0;
        a.box(u0, v1 - 3.5, 3, pw, 3.5, h - 4);
        a.poly(a.rL(u0 + 1.8, 6, u1 - 1.8, h - 4, v1), a.fill(screenTone(a)), "sa-ink-thin");
        if (a.state !== "off") {
          a.shape([a.rL(u0 + 3.6, h * 0.66, u0 + pw * 0.66, h * 0.75, v1), a.rL(u0 + pw * 0.36, h * 0.5, u1 - 3.6, h * 0.59, v1), a.rL(u0 + 3.6, h * 0.34, u0 + pw * 0.58, h * 0.43, v1)], a.flat("#f4f8fc"), "sa-ink-thin");
        }
        a.lines([[[um - 3, v1, h - 2.6], [um + 3, v1, h - 2.6]]]);
        if (a.state === "busy") signalArcs(a, a.p(um, v1, h + 3));
      },
    },
    laptop: {
      nat: "silver", lab: 0.2,
      draw(a) {
        const { w, d, h } = a;
        const hv = d * 0.3, bd = d - hv - 2, bt = 3.5;
        a.box(2, hv, 0, w - 4, bd, bt);
        a.poly(a.rT(8, hv + 3, w - 8, hv + bd * 0.58, bt), a.flat(mix(a.main[0], "#000000", 0.55)), "sa-ink-thin");
        const keys = [];
        for (let k = 1; k < 3; k += 1) keys.push([[8, hv + 3 + k * (bd * 0.58 - 3) / 3, bt], [w - 8, hv + 3 + k * (bd * 0.58 - 3) / 3, bt]]);
        for (let s = 8 + 6; s < w - 8; s += 6) keys.push([[s, hv + 3, bt], [s, hv + bd * 0.58, bt]]);
        a.lines(keys, "sa-blade");
        a.poly(a.rT(w / 2 - 10, hv + bd * 0.66, w / 2 + 10, hv + bd - 3, bt), a.flat(mix(a.main[0], "#ffffff", 0.3)), "sa-ink-thin");
        a.box(2, hv - 3, 2, w - 4, 3, h - 2);
        a.poly(a.rL(6, 6, w - 6, h - 3, hv), a.fill(screenTone(a)), "sa-ink-thin");
        screenContent(a, 6, 6, w - 6, h - 3, hv);
      },
    },
    workstation: {
      nat: "navy", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, h);
        a.poly(a.rL(6, 10, w - 6, h - 16), a.fill(mix(a.main[1], "#000000", 0.3)), "sa-ink-thin");
        const mesh = [];
        for (let t = 14; t < h - 16; t += 5) mesh.push([[8, d, t], [w - 8, d, t]]);
        a.lines(mesh, "sa-dt-soft");
        // Side window: CPU cooler, GPU and memory behind glass.
        a.poly(a.rR(d - 10, 12, 10, h - 12), a.fill("#33405e"), "sa-ink-thin");
        a.poly(a.rR(d - 18, h * 0.38, 22, h * 0.38 + 9), a.fill(PAL.charcoal[1]), "sa-ink-thin");
        a.poly(a.rR(d - 18, h * 0.38 - 2.5, 22, h * 0.38, w), a.flat(PAL.pcb[1]), "sa-ink-thin");
        const fan = (v0, t0, r) => "M" + Array.from({ length: 18 }, (_, k) => a.xy([w, v0 + r * Math.cos(k * Math.PI / 9), t0 + r * Math.sin(k * Math.PI / 9)])).join("L") + "Z";
        a.path(fan(d * 0.52, h * 0.7, 12), { class: "sa-ink-thin", fill: a.flat(PAL.silver[2]) });
        a.path(fan(d * 0.52, h * 0.7, 4), { class: "sa-ink-thin", fill: a.flat(PAL.charcoal[1]) });
        const ram = [];
        for (let k = 0; k < 3; k += 1) ram.push([[w, d * 0.5 - 18 - k * 3, h * 0.6], [w, d * 0.5 - 18 - k * 3, h * 0.6 + 24]]);
        a.lines(ram, "sa-glow", { stroke: a.flat(a.accent) });
        a.lines([[[w, d - 20, h * 0.38 + 4.5], [w, 24, h * 0.38 + 4.5]]], "sa-glow", { stroke: a.flat(a.accent) });
        a.lines([[[w, d - 12, h - 14], [w, d - 30, h - 30]]], "sa-shine");
        const vents = [];
        for (let k = 0; k < 5; k += 1) vents.push([[w * 0.2, d * 0.2 + k * 4, h], [w * 0.8, d * 0.2 + k * 4, h]]);
        a.lines(vents, "sa-dt-soft");
        a.leds([[w / 2, d, h - 7]], 3.4);
      },
    },
    hbm: {
      nat: "silver", lab: 0.55,
      draw(a) {
        const { w, d, h } = a;
        const m = Math.min(4, w * 0.1), b = Math.min(5, h * 0.15);
        a.box(0, 0, 0, w, d, b, PAL.charcoal);
        a.box(m, m, b, w - 2 * m, d - 2 * m, h - b);
        const n = Math.max(4, Math.round((h - b) / 4.5)), lh = (h - b) / n;
        const bands = [], seams = [];
        for (let k = 0; k < n; k += 1) {
          const t0 = b + k * lh, t1 = t0 + lh;
          if (k % 2) bands.push(a.rL(m, t0, w - m, t1, d - m), a.rR(d - m, t0, m, t1, w - m));
          if (k) seams.push([[m, d - m, t0], [w - m, d - m, t0], [w - m, m, t0]]);
        }
        a.shape(bands, a.flat(mix(a.main[2], "#000000", 0.12)), "sa-none");
        a.lines(seams, "sa-dt-soft");
        if (a.state === "busy") {
          const tsv = [];
          for (let k = 1; k < 4; k += 1) tsv.push([[m + (w - 2 * m) * k / 4, d - m, b + 1], [m + (w - 2 * m) * k / 4, d - m, h - 1]]);
          a.lines(tsv, "sa-trace");
        }
        a.path(a.ellD(m + 4, m + 4, h, 1.4), { class: "sa-ink-thin", fill: a.flat(INK) });
      },
    },
    dimm: {
      nat: "pcb", lab: 0.55, lv: 0.6,
      draw(a) {
        const { w, d, h } = a;
        if (h <= 10 && d >= 30) {
          // A laptop SO-DIMM: the module lies flat, its gold edge pushed into a slot along the
          // back, held down by two spring clips.
          const pt = 2.5, lift = Math.max(1, h - pt - 2.5), top = lift + pt;
          a.box(0, 0, 0, w, 9, h, PAL.charcoal);
          a.box(5, 7, lift, w - 10, d - 11, pt);
          const gold = [];
          for (let s = 9; s < w - 8; s += 2.6) gold.push([[s, 9.6, top], [s, 12.4, top]]);
          a.lines(gold, "sa-gold");
          const n = Math.max(2, Math.round((w - 20) / 36)), cw = (w - 24) / n;
          for (let i = 0; i < n; i += 1) a.box(12 + i * cw + 3, 17, top, cw - 6, d - 27, 2.2, PAL.charcoal);
          a.poly(a.rT(12 + 3 + 3, 20, 12 + cw - 6, d - 13, top + 2.2), a.flat("#f4efe6"), "sa-ink-thin");
          a.box(0, 10, 0, 4.5, d * 0.5, h, PAL.silver);
          a.box(w - 4.5, 10, 0, 4.5, d * 0.5, h, PAL.silver);
          a.leds([[w - 9, d - 6, top]], 2.2);
          return;
        }
        // An upright DIMM in its slot, with a locking latch at each end.
        const lh = Math.min(h * 0.5, 16), v0 = d * 0.36, sd = d * 0.28;
        a.box(0, v0, 0, w, sd, 5, PAL.charcoal);
        a.box(0, v0 - 0.6, 0, 3.6, sd + 1.2, lh, PAL.steel);
        const v1 = d / 2 + 1.5;
        a.box(4, d / 2 - 1.5, 5, w - 8, 3, h - 5);
        const n = Math.max(2, Math.round((w - 10) / 17)), cw = (w - 14) / n;
        const chips = [];
        for (let i = 0; i < n; i += 1) chips.push(a.rL(7 + i * cw + 1.5, h * 0.4, 7 + (i + 1) * cw - 1.5, h * 0.8, v1));
        a.shape(chips, a.fill(PAL.charcoal[1]), "sa-ink-thin");
        const gold = [];
        for (let s = 7; s < w - 7; s += 2.4) gold.push([[s, v1, 5.6], [s, v1, 9]]);
        a.lines(gold, "sa-gold");
        a.box(w - 3.6, v0 - 0.6, 0, 3.6, sd + 1.2, lh, PAL.steel);
        a.leds([[w - 8, v1, h - 4]], 2.2);
      },
    },
    nvme: {
      nat: "pcb", lab: 0.5,
      // An M.2 2230 stick: controller, NAND package with a label, gold contacts at the right end.
      draw(a) {
        const { w, d, h } = a;
        const v0 = d * 0.2, sd = d * 0.6, pt = Math.min(3, h * 0.25), ct = Math.min(3.5, h - pt);
        a.box(1, v0, 0, w - 2, sd, pt);
        a.box(4, v0 + sd * 0.2, pt, w * 0.22, sd * 0.6, ct * 0.8, PAL.charcoal);
        a.box(w * 0.34, v0 + sd * 0.1, pt, w * 0.46, sd * 0.8, ct, PAL.charcoal);
        a.poly(a.rT(w * 0.38, v0 + sd * 0.22, w * 0.76, v0 + sd * 0.78, pt + ct), a.flat("#f4efe6"), "sa-ink-thin");
        a.lines([[[w * 0.42, v0 + sd * 0.4, pt + ct], [w * 0.72, v0 + sd * 0.4, pt + ct]], [[w * 0.42, v0 + sd * 0.6, pt + ct], [w * 0.64, v0 + sd * 0.6, pt + ct]]], "sa-dt");
        const gold = [];
        for (let v = v0 + 2; v < v0 + sd - 1; v += 2.2) gold.push([[w - 5, v, pt], [w - 1.6, v, pt]]);
        a.lines(gold, "sa-gold");
        // Pushed into its M.2 slot at the contact end, held by one screw at the other.
        a.box(w - 6, v0 - 2, 0, 6, sd + 4, pt + 3.5, PAL.charcoal);
        a.ell(3.4, v0 + sd / 2, pt, 2.7, a.fill(PAL.silver[0], "t"), "sa-ink-thin");
        a.lines([[[2, v0 + sd / 2, pt], [4.8, v0 + sd / 2, pt]], [[3.4, v0 + sd / 2 - 1.4, pt], [3.4, v0 + sd / 2 + 1.4, pt]]], "sa-dt");
        a.leds([[w * 0.15, v0 + sd * 0.85, pt]], 2.2);
      },
    },
    mainboard: {
      nat: "board", shadow: false,
      // A bare circuit board: layered edge, copper keep-out line, trace bundles, mounting holes.
      // Traces follow the scene's own coordinates (a.at), so they stay put when the board grows.
      draw(a) {
        const { w, d, h } = a, [ox, oy] = a.at, e = 7;
        a.box(0, 0, 0, w, d, h);
        a.lines([[[0, d, h * 0.5], [w, d, h * 0.5], [w, 0, h * 0.5]]], "sa-dt-soft");
        if (w < 60 || d < 60) return;
        a.lines([[[e, e, h], [w - e, e, h], [w - e, d - e, h], [e, d - e, h], [e, e, h]]], "sa-pcb-line");
        const tr = [];
        for (let gx = Math.ceil((ox + e + 8) / 120) * 120 - 30; gx < ox + w - e - 26; gx += 120) {
          if (gx - ox < e + 6) continue;
          for (let k = 0; k < 3; k += 1) {
            const u = gx - ox + k * 5, v0 = e + 5, v1 = d - e - 5, jog = Math.min(d * 0.5, Math.max(v0 + 10, Math.ceil((oy + d * 0.45) / 40) * 40 - oy)) + k * 5;
            if (jog + 12 < v1) tr.push([[u, v0, h], [u, jog, h], [u + 12, jog + 12, h], [u + 12, v1, h]]);
            else tr.push([[u, v0, h], [u, v1, h]]);
          }
        }
        for (let gy = Math.ceil((oy + e + 8) / 160) * 160 - 20; gy < oy + d - e - 12; gy += 160) {
          if (gy - oy < e + 6) continue;
          for (let k = 0; k < 2; k += 1) tr.push([[e + 5, gy - oy + k * 5, h], [w - e - 5, gy - oy + k * 5, h]]);
        }
        a.lines(tr, "sa-pcb-trace");
        const holes = w >= 200 && d >= 200 ? [[16, 16], [w - 16, 16], [w - 16, d - 16], [16, d - 16]] : [[14, 14], [w - 14, d - 14]];
        for (const [u, v] of holes) {
          a.ell(u, v, h, 5.2, a.fill(PAL.silver[0], "t"), "sa-ink-thin");
          a.ell(u, v, h, 2.3, a.flat("#3a3c48"), "sa-none");
        }
      },
    },
    socket: {
      nat: "charcoal",
      // A CPU socket: a raised frame around the chip, a contact bed inside, a locking lever.
      draw(a) {
        const { w, d, h } = a, f = 7;
        a.box(0, 0, 0, w, f, h);
        a.poly(a.rT(f, f, w - f, d - f, 1), a.flat(mix(PAL.charcoal[0], "#ffffff", 0.3)), "sa-ink-thin");
        a.box(0, f, 0, f, d - 2 * f, h);
        a.box(w - f, f, 0, f, d - 2 * f, h);
        a.box(0, d - f, 0, w, f, h);
        a.box(w - f + 2, f + 5, h, 2.6, d - 2 * f - 14, 1.8, PAL.silver);
        a.box(w - f + 0.6, d - f - 9, h, 5.4, 4, 2.6, PAL.silver);
        for (const [u, v] of [[3.5, 3.5], [w - 3.5, 3.5], [3.5, d - 3.5], [w - 3.5, d - 3.5]]) a.ell(u, v, h, 1.7, a.flat(PAL.silver[0]), "sa-ink-thin");
      },
    },
    u2: {
      nat: "silver", lab: 0.5,
      // A 2.5-inch U.2 drive: metal case, a label, a status light on the front.
      draw(a) {
        const { w, d, h } = a;
        a.box(1, 1, 0, w - 2, d - 2, h);
        a.lines([[[1, d - 1, h * 0.35], [w - 1, d - 1, h * 0.35], [w - 1, 1, h * 0.35]]], "sa-dt-soft");
        a.poly(a.rT(5, d * 0.22, w - 5, d * 0.68, h), a.flat("#f4efe6"), "sa-ink-thin");
        a.lines([[[9, d * 0.34, h], [w - 9, d * 0.34, h]], [[9, d * 0.46, h], [w - 13, d * 0.46, h]], [[9, d * 0.58, h], [w - 17, d * 0.58, h]]], "sa-dt");
        for (const [u, v] of [[4.5, 5], [w - 4.5, 5], [4.5, d - 5], [w - 4.5, d - 5]]) a.ell(u, v, h, 1.3, a.flat("#8a8aa0"), "sa-none");
        a.leds([[w * 0.3, d - 1, h * 0.6]], 2.2);
      },
    },
    nic: {
      nat: "pcb", lab: 0.5, at: (w, d) => [w * 0.72, d - 2],
      // A network card: a metal port cage at the cable end, the controller under a heatsink,
      // gold contacts on the edge that plugs into the board.
      draw(a) {
        const { w, d, h } = a, pt = 3;
        a.box(0, 2, 0, w, d - 4, pt);
        const gold = [];
        for (let v = d * 0.2; v < d * 0.5; v += 2.5) gold.push([[w - 6, v, pt], [w - 1.5, v, pt]]);
        a.lines(gold, "sa-gold");
        const cu = 6, cw = w * 0.36, cv = d * 0.42;
        a.box(cu, cv, pt, cw, d - 2 - cv, h - pt, PAL.silver);
        a.shape([a.rL(cu + 3, pt + 3, cu + cw * 0.46, h - 3, d - 2), a.rL(cu + cw * 0.54, pt + 3, cu + cw - 3, h - 3, d - 2)], a.flat("#262836"), "sa-ink-thin");
        const hu = w * 0.48, hw = w * 0.47, hv = d * 0.3;
        a.box(hu, hv, pt, hw, d - 2 - hv, h - pt, PAL.charcoal);
        const fins = [];
        for (let u = hu + 5; u < hu + hw - 2; u += 5) fins.push([[u, hv + 2, h], [u, d - 4, h]]);
        a.lines(fins, "sa-dt-soft", { stroke: "#c9c9d6" });
        a.leds([[cu + cw + 5, d - 6, pt], [cu + cw + 10, d - 6, pt]], 2.2);
      },
    },
    "gpu-card": {
      nat: "charcoal", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        a.box(2, 2, 0, w - 4, d - 4, 2.5, PAL.pcb);
        const gold = [];
        for (let s = w * 0.3; s < w * 0.72; s += 2.6) gold.push([[s, d - 2, 0.4], [s, d - 2, 2.1]]);
        a.lines(gold, "sa-gold");
        a.box(0, 0.5, 0, 2.5, d - 1, h, PAL.silver);
        const su = 5, sv = 3, sw = w - 8, sd = d - 7;
        a.box(su, sv, 2.5, sw, sd, h - 2.5);
        a.poly(a.rL(su, h * 0.55, su + sw, h * 0.7, sv + sd), a.flat(a.accent), "sa-ink-thin");
        const n = Math.max(1, Math.round((w - 14) / 40)), r = Math.min(sw / n * 0.42, sd * 0.44);
        const rings = [], hubs = [], blades = [];
        for (let i = 0; i < n; i += 1) {
          const cu = su + sw * (i + 0.5) / n, cv = sv + sd / 2;
          rings.push(a.ellD(cu, cv, h, r));
          hubs.push(a.ellD(cu, cv, h, r * 0.26));
          for (let k = 0; k < 5; k += 1) {
            const ang = k * 2 * Math.PI / 5 + 0.3;
            blades.push([[cu + Math.cos(ang) * r * 0.3, cv + Math.sin(ang) * r * 0.3, h], [cu + Math.cos(ang + 0.5) * r * 0.88, cv + Math.sin(ang + 0.5) * r * 0.88, h]]);
          }
        }
        a.path(rings.join(""), { class: "sa-ink-thin", fill: a.flat("#262836") });
        a.lines(blades, "sa-blade");
        a.path(hubs.join(""), { class: "sa-ink-thin", fill: a.flat(a.main[0]) });
        if (a.state === "busy") a.path(rings.join(""), { class: "sa-spin", fill: "none", stroke: LED.on });
        a.leds([[w - 3, d * 0.62, h * 0.5], [w - 3, d * 0.48, h * 0.5]], 2.4);
      },
    },
    switch: {
      nat: "navy", lab: 0.5,
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, h);
        const rows = h >= 16 ? 2 : 1, ports = [];
        for (let r = 0; r < rows; r += 1) {
          const t0 = rows === 2 ? (r ? h * 0.54 : h * 0.18) : h * 0.3, t1 = t0 + (rows === 2 ? h * 0.28 : h * 0.4);
          for (let s = 6; s + 5 < w - 24; s += 6.5) ports.push(a.rL(s, t0, s + 5, t1));
        }
        ports.push(a.rL(w - 21, h * 0.25, w - 13, h * 0.75), a.rL(w - 11, h * 0.25, w - 3, h * 0.75));
        a.shape(ports, a.flat(mix(a.main[1], "#000000", 0.5)), "sa-ink-thin");
        const vents = [];
        for (let k = 0; k < 4; k += 1) vents.push([[w * 0.55 + k * 3.5, d * 0.2, h], [w * 0.55 + k * 3.5, d * 0.8, h]]);
        a.lines(vents, "sa-dt-soft");
        const leds = [];
        for (let i = 0; i < 4; i += 1) leds.push([w, d * 0.8 - i * d * 0.15, h * 0.5]);
        a.leds(leds, 2.4);
      },
    },
    database: {
      nat: "kv", lab: 0.4, lv: 0.82,
      draw(a) {
        const { w, d, h } = a;
        const cu = w / 2, cv = d / 2, r = Math.min(w, d) / 2 * 0.92;
        a.cyl(cu, cv, 0, r, h);
        a.path(a.arcD(cu, cv, h / 3, r) + a.arcD(cu, cv, h * 2 / 3, r), { class: "sa-ink-thin", fill: "none" });
        a.ell(cu, cv, h, r * 0.6, "none", "sa-dt-soft");
        const leds = [];
        for (const t of [h / 6, h / 2, h * 5 / 6]) for (const ang of [0.95, 1.15]) leds.push([cu + Math.cos(ang) * r, cv + Math.sin(ang) * r, t]);
        a.leds(leds, 3);
      },
    },
    cloud: {
      nat: "sky", lab: 0.42, lv: 0.6, pin: 0.25,
      draw(a) {
        const { w, d, h } = a;
        const [cx, cy] = a.p(w / 2, d / 2, h * 0.5);
        const W = (w + d) * COS * 0.8, H = W * 0.48, x0 = cx - W / 2, yb = cy + H * 0.42;
        const pts = [[0.1, 0], [0.03, 0.42], [0.3, 0.8], [0.67, 0.98], [0.95, 0.5], [0.88, 0]].map(([fx, fy]) => [x0 + W * fx, yb - H * fy]);
        let dd = `M${round(pts[0][0])} ${round(pts[0][1])}`;
        for (let i = 1; i < pts.length; i += 1) {
          const r = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) * 0.56;
          dd += `A${round(r)} ${round(r)} 0 0 1 ${round(pts[i][0])} ${round(pts[i][1])}`;
        }
        dd += `Q${round(cx)} ${round(yb + H * 0.1)} ${round(pts[0][0])} ${round(pts[0][1])}Z`;
        a.path(dd, { class: "sa-ink", fill: a.fill(mix(a.main[0], a.main[1], 0.35)) });
        a.path(`M${round(x0 + W * 0.12)} ${round(yb - H * 0.02)}Q${round(cx)} ${round(yb + H * 0.07)} ${round(x0 + W * 0.86)} ${round(yb - H * 0.02)}L${round(x0 + W * 0.9)} ${round(yb - H * 0.2)}Q${round(cx)} ${round(yb - H * 0.08)} ${round(x0 + W * 0.08)} ${round(yb - H * 0.2)}Z`, { class: "sa-shade", fill: a.flat(a.main[2]) });
        a.path(`M${round(x0 + W * 0.36)} ${round(yb - H * 0.68)}A${round(H * 0.3)} ${round(H * 0.3)} 0 0 1 ${round(x0 + W * 0.56)} ${round(yb - H * 0.8)}`, { class: "sa-shine", fill: "none" });
      },
    },
    cooling: {
      nat: "coolant", lab: 0.36,
      draw(a) {
        const { w, d, h } = a;
        const hb = h * 0.62, m = 4;
        a.box(m, m, 0, w - 2 * m, d - 2 * m, hb);
        a.shape([a.rL(m + 4, 4, w - m - 4, hb - 6, d - m), a.rR(d - m - 4, 4, m + 4, hb - 6, w - m)], a.flat(mix(a.main[1], "#000000", 0.14)), "sa-ink-thin");
        const slats = [];
        for (let t = 8; t < hb - 6; t += 4.5) slats.push([[m + 4, d - m, t], [w - m - 4, d - m, t]], [[w - m, d - m - 4, t], [w - m, m + 4, t]]);
        a.lines(slats, "sa-dt");
        const r = Math.min(w, d) * 0.3, sh = (h - hb) * 0.72;
        a.cyl(w / 2, d / 2, hb, r, sh, PAL.steel, a.flat("#2c2f3d"));
        const bl = [];
        for (let k = 0; k < 4; k += 1) {
          const ang = k * Math.PI / 2 + 0.4;
          bl.push([[w / 2, d / 2, hb + sh], [w / 2 + Math.cos(ang) * r * 0.85, d / 2 + Math.sin(ang) * r * 0.85, hb + sh]]);
        }
        a.lines(bl, "sa-blade");
        a.path(a.ellD(w / 2, d / 2, hb + sh, r * 0.18), { class: "sa-ink-thin", fill: a.flat(PAL.steel[1]) });
        if (a.state === "busy") steam(a, a.p(w / 2, d / 2, hb + sh), r);
      },
    },
    power: {
      nat: "sage", lab: 0.3, lv: 0.8,
      draw(a) {
        const { w, d, h } = a;
        a.box(0, 0, 0, w, d, 4, PAL.concrete);
        const tu = w * 0.13, tv = d * 0.18, tw = w * 0.72, td = d * 0.62, th = h * 0.5;
        a.box(tu, tv, 4, tw, td, th - 4);
        const fins = [];
        for (let v = tv + 3; v < tv + td - 2; v += 3.6) if (Math.abs(v - (tv + td / 2)) > 7) fins.push([[tu + tw, v, 8], [tu + tw, v, th - 4]]);
        for (let s = tu + 3; s < tu + tw - 2; s += 3.6) fins.push([[s, tv + td, 8], [s, tv + td, th - 4]]);
        a.lines(fins, "sa-dt");
        // Warning sign on the side.
        const sv = tv + td / 2, st = th * 0.5;
        a.poly([[tu + tw, sv + 5, st - 4], [tu + tw, sv - 5, st - 4], [tu + tw, sv, st + 5]], a.flat("#f2c14e"), "sa-ink-thin");
        a.lines([[[tu + tw, sv + 0.8, st + 2.4], [tu + tw, sv - 0.8, st - 0.4], [tu + tw, sv + 0.8, st - 0.4], [tu + tw, sv - 0.8, st - 3]]], "sa-dt");
        // Three bushings (insulators) with conductors.
        const ridges = [], wires = [];
        for (let i = 0; i < 3; i += 1) {
          const bu = tu + tw * (0.25 + i * 0.25), bv = tv + td * 0.45, bh = Math.max(6, Math.min(26, h - th - 6));
          a.cyl(bu, bv, th, 2.8, bh, PAL.base);
          for (let k = 1; k < 4; k += 1) ridges.push([[bu - 3, bv + 3, th + bh * k / 4], [bu + 3, bv - 3, th + bh * k / 4]]);
          wires.push(a.ellD(bu, bv, th + bh, 4.2));
        }
        a.lines(ridges, "sa-dt-soft");
        a.path(wires.join(""), { class: "sa-ink-thin", fill: a.flat(PAL.silver[1]) });
      },
    },
  };
  /* Screen colour for laptops and phones (dark when off, brighter when busy). */
  function screenTone(a) {
    return a.state === "off" ? "#2a2c36" : a.state === "busy" ? "#3f7fc4" : a.state === "idle" ? "#3a4a66" : "#35609a";
  }
  /* What a laptop screen shows: code lines, a live chart when busy, almost nothing when idle. */
  function screenContent(a, u0, t0, u1, t1, v) {
    if (a.state === "off") return;
    const W = u1 - u0, H = t1 - t0;
    if (a.state === "busy") {
      const bars = [];
      [0.35, 0.6, 0.45, 0.8, 0.7].forEach((f, i) => bars.push(a.rL(u0 + W * (0.1 + i * 0.16), t0 + H * 0.12, u0 + W * (0.2 + i * 0.16), t0 + H * (0.12 + f * 0.72), v)));
      a.shape(bars, a.flat(LED.on), "sa-ink-thin");
      return;
    }
    const lines = [];
    const n = a.state === "idle" ? 1 : 4;
    for (let k = 0; k < n; k += 1) lines.push([[u0 + W * (0.1 + (k % 2) * 0.08), v, t1 - H * (0.2 + k * 0.18)], [u0 + W * (0.5 + ((k * 37) % 30) / 100), v, t1 - H * (0.2 + k * 0.18)]]);
    a.lines(lines, "sa-code");
  }
  /* Wireless arcs above a phone (busy). */
  function signalArcs(a, [x, y]) {
    let dd = "";
    for (const r of [5, 9]) dd += `M${round(x - r)} ${round(y - r * 0.2)}A${r} ${r} 0 0 1 ${round(x + r)} ${round(y - r * 0.2)}`;
    a.path(dd, { class: "sa-glow", fill: "none", stroke: LED.on });
  }
  /* A vapour plume above a cooling tower (busy). */
  function steam(a, [x, y], r) {
    const k = r / 24;
    const c = (cx, cy, rr) => `M${round(cx - rr)} ${round(cy)}a${round(rr)} ${round(rr)} 0 1 0 ${round(2 * rr)} 0a${round(rr)} ${round(rr)} 0 1 0 ${round(-2 * rr)} 0Z`;
    a.path(c(x - 6 * k, y - 14 * k, 9 * k) + c(x + 7 * k, y - 22 * k, 11 * k) + c(x - 2 * k, y - 34 * k, 8 * k), { class: "sa-steam" });
  }
  function drawPerson(a, opts) {
    const { w, d } = a;
    const r = Math.min(w, d) / 2 * 1.12, thick = 6;
    const disc = [mix(a.main[0], a.main[1], 0.35), a.main[1], a.main[2]];
    a.cyl(w / 2, d / 2, 0, r, thick, disc);
    const [bx, by] = a.p(w / 2, d / 2, thick);
    const k = Math.min(a.h - thick - 1, 100) / 58;
    const f = svg("g", { transform: `translate(${round(bx)},${round(by + 1)}) scale(${round(k * 112) / 100},${round(k * 100) / 100})` }, a.g);
    figure(f, a.fx, a.main[1], opts);
  }

  /* Painter: drawing helpers bound to one render pass. */
  class Painter {
    constructor(group, scene) {
      this.g = group;
      this.scene = scene;
      this.fs = scene.compact ? 1.32 : 1;
      this.travels = [];
      this.flows = [];
      this.liveWires = [];
      // compact: labels become numbered markers (phones and other single-column layouts).
      // narrow: the drawing itself uses its portrait layout. Lessons lay out by p.narrow.
      this.compact = scene.compact;
      this.narrow = scene.narrow;
      this.rot = scene.narrow && scene.rotate;
      // Every label is drawn at least this many view-box units tall (read from the real screen scale).
      this.min = scene.minUnits || 0;
      this.box = scene.box;
      this.callouts = [];
    }
    sz(fs) { return Math.max(fs * this.fs, this.min); }
    /* A label that collided with another label in an earlier layout pass is drawn as a marker. */
    asMarker(id) { return Boolean(id && this.scene.asMarker?.has(id)); }
    /* Tag a label with the id the collision pass uses to turn it into a marker. */
    tag(node, id) { if (id) node.dataset.lk = id; return node; }
    /* Some label classes have a CSS font size; an inline size wins when the label must grow. */
    phoneSize(node, fs, css = fs) {
      const size = this.compact ? this.sz(fs) : Math.max(css, this.min);
      if (this.compact || size > css) node.style.fontSize = size + "px";
      return node;
    }
    /* Wrap a label into lines that fit a given width at a given size (phones, or any enlarged label). */
    wrap(lines, size, width, force = false) {
      if (!this.compact && !force) return lines;
      const max = Math.max(4, Math.floor(width / (size * 0.6)));
      const out = [];
      for (const line of lines) {
        let cur = "";
        for (const word of line.split(" ")) {
          if (cur && (cur + " " + word).length > max) { out.push(cur); cur = word; }
          else cur = cur ? cur + " " + word : word;
        }
        if (cur) out.push(cur);
      }
      return out;
    }
    /* Phone layout for horizontal flows: rotate placement 90° so the flow runs top to bottom.
       Objects keep their isometric look; only their positions move. */
    mapUV(u, v) { return this.rot ? [v * ROT.u, u * ROT.v] : [u, v]; }
    map3(point) {
      if (!this.rot) return point;
      const [x, y, z = 0] = point;
      const [u, v] = P(x, y, 0);
      return [...iso(...this.mapUV(u, v)), z];
    }
    mapAt(at) { return at.length === 3 ? P(...this.map3(at)) : this.mapUV(...at); }
    mapBox(x, y, w, d) {
      if (!this.rot) return [x, y];
      const [cx, cy] = this.map3([x + w / 2, y + d / 2, 0]);
      return [cx - w / 2, cy - d / 2];
    }
    // Snap a free-standing station after choosing its desktop or portrait
    // position. Return lesson coordinates so every wire and label uses it too.
    snapStation(box) {
      const [x, y] = this.mapBox(box.x, box.y, box.w, box.d);
      const tile = this.scene.floorTile;
      const offset = (corner) => Math.round(corner / tile) * tile - corner;
      let dx = offset(x + box.w), dy = offset(y + box.d);
      if (this.rot) {
        const [u, v] = P(dx, dy);
        [dx, dy] = iso(v / ROT.v, u / ROT.u);
      }
      return { ...box, x: box.x + dx, y: box.y + dy };
    }
    keyed(node, key, sig) {
      if (key) { node.dataset.key = key; node.dataset.sig = sig ?? ""; }
      return node;
    }
    group(key, sig) { return this.keyed(svg("g", {}, this.g), key, sig); }
    at(x, y, z = 0) { return P(x, y, z); }

    block({ key, x, y, z = 0, w, d, h, tone = "base", dim = false, label, top, fs = 16, sig, parent, icon, link }) {
      [x, y] = this.mapBox(x, y, w, d);
      const g = this.keyed(svg("g", { class: "sa-block", "data-tone": tone, "data-dim": dim ? "true" : null }, parent ?? this.g), key, sig ?? [tone, dim, label, top, h].join("|"));
      // Fit an enlarged label to its own front face: wrap to the face width, and if the lines are
      // taller than the face, draw the block taller (up to 2.3×) instead of spilling over.
      const size = this.sz(fs);
      const faceW = w * 0.92;
      let lines = null;
      if (label && (this.compact || h >= fs * 0.9)) {
        const raw = Array.isArray(label) ? label : [label];
        // Allow up to 15% condensing before a line wraps, so two-line labels stay on two lines.
        lines = this.compact || size > fs * 1.05 ? this.wrap(raw, size, faceW * 1.15, true) : raw;
        const need = lines.length * size * 1.15 + size * 0.4;
        const longest = Math.max(...lines.map((line) => line.length)) * size * 0.6;
        if (this.asMarker(key && key + "-name") || ((this.compact || size > fs) && (need > h * 2.3 || longest > faceW * 1.28))) {
          // Still too big for this face: number it and list the text under the diagram.
          const [mx, my] = P(x + w / 2, y + d, z + h / 2);
          this.marker({ key: key && key + "-name", xy: [mx, my], lines: raw, tone: "light", leader: false });
          lines = null;
        } else if (this.compact || size > fs) h = Math.max(h, Math.min(h * 2.3, need));
      }
      const A = P(x, y, z + h), B = P(x + w, y, z + h), C = P(x + w, y + d, z + h), D = P(x, y + d, z + h);
      const Bb = P(x + w, y, z), Cb = P(x + w, y + d, z), Db = P(x, y + d, z);
      // Register the ground lattice to the front corner of the largest supporting
      // footprint. An elevated shelf or moving token cannot shift the floor.
      const area = w * d;
      if (z === 0 && (!this.footprint || area > this.footprint.area
        || (area === this.footprint.area && Cb[1] > this.footprint.corner[1]))) {
        this.footprint = { area, corner: Cb };
      }
      svg("polygon", { class: "sa-face sa-left", points: points([D, C, Cb, Db]) }, g);
      svg("polygon", { class: "sa-face sa-right", points: points([C, B, Bb, Cb]) }, g);
      svg("polygon", { class: "sa-face sa-top", points: points([A, B, C, D]) }, g);
      // The solid's outer silhouette, drawn heavier than the edges between its faces (lighter on
      // small tiles, so a grid of them does not turn into a dark mesh).
      svg("polygon", { class: Math.min(w, d) < 30 ? "sa-outline sa-outline-sm" : "sa-outline", points: points([A, B, Bb, Cb, Db, D]) }, g);
      if (lines) {
        const [cx, cy] = P(x + w / 2, y + d, z + h / 2);
        const t = this.tag(svg("text", { class: "sa-face-text", transform: `matrix(${COS},0.5,0,1,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": size }, g), key && key + "-name");
        lines.forEach((line, index) => {
          const span = svg("tspan", { x: 0, y: round((index - (lines.length - 1) / 2) * size * 1.15 + size * 0.36) }, t);
          span.textContent = line;
          // A single word wider than the face: condense it slightly rather than run off the edge.
          const wide = line.length * size * 0.6;
          if ((this.compact || size > fs) && wide > faceW) { span.setAttribute("textLength", round(Math.max(faceW, wide * 0.78))); span.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
        });
      }
      if (icon && ICONS[icon] && !(top && Math.min(w, d) < 80)) {
        // A small glyph on the top face so the object reads as what it is (chip, memory, server...).
        // With a top label as well, the glyph moves toward the back corner.
        const [ix, iy] = P(x + w * (top ? 0.24 : 0.5), y + d * (top ? 0.24 : 0.5), z + h);
        const k = Math.min(w, d) / 24 * (top ? 0.34 : 0.52);
        svg("path", { class: "sa-icon", d: ICONS[icon], transform: `matrix(${round(COS * k * 100) / 100},${round(0.5 * k * 100) / 100},${round(-COS * k * 100) / 100},${round(0.5 * k * 100) / 100},${round(ix)},${round(iy)})` }, g);
      }
      if (link !== undefined && this.scene.onLink && !this.scene.linkIsHere?.(link)) {
        // Click (or Enter) on the object to jump to the step that zooms into it.
        const name = label ?? top ? [].concat(label ?? top).join(" ") : null;
        const target = this.scene.linkName?.(link);
        g.classList.add("sa-link");
        g.setAttribute("role", "button");
        g.setAttribute("tabindex", "0");
        g.setAttribute("aria-label", name ? "Zoom into " + name + (target ? ": " + target : "") : target ? "Go to " + target : "Zoom in");
        const go = (event) => {
          event.preventDefault();
          event.stopPropagation();
          const keyboard = event.type === "keydown";
          this.scene.onLink(link);
          // The drawing is redrawn: keep keyboard focus on the same object, else the first object
          // that zooms further, else the drawing itself.
          if (keyboard) requestAnimationFrame(() => {
            const root = this.scene.svgEl;
            const next = root.querySelector(`[data-key="${CSS.escape(key)}"].sa-link`) ?? root.querySelector(".sa-link");
            if (next) return next.focus();
            root.setAttribute("tabindex", "-1");
            root.focus();
          });
        };
        g.addEventListener("click", go);
        g.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") go(event); });
      }
      if (top) {
        const [cx, cy] = P(x + w / 2, y + d / 2, z + h);
        const ts = this.compact ? size : Math.max(fs * 0.9, this.min);
        // The top label runs along the face's width: condense it a little if needed, and if it
        // still would not fit, number it and list it under the diagram.
        const wide = top.length * ts * 0.6, room = w * 0.95;
        const grown = this.compact || ts > fs * 0.9;
        if (this.asMarker(key && key + "-top") || (grown && (wide > room / 0.78 || ts * 1.05 > d))) {
          this.marker({ key: key && key + "-top", xy: [cx, cy], lines: [top], tone: "light", leader: false });
        } else {
          const t = this.tag(svg("text", { class: "sa-face-text on-top", transform: `matrix(${COS},0.5,${-COS},0.5,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": ts }, g), key && key + "-top");
          t.setAttribute("y", round(ts * 0.32));
          t.textContent = top;
          if (grown && wide > room) { t.setAttribute("textLength", round(room)); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
        }
      }
      return g;
    }

    /* A flat area on the ground given in screen coordinates (u = across, v = down). */
    area({ key, u1, v1, u2, v2, tone, label, sig, labelEnd = false }) {
      if (this.rot) {
        const [a, b] = this.mapUV(u1, v1), [c2, d2] = this.mapUV(u2, v2);
        [u1, v1, u2, v2] = [Math.min(a, c2), Math.min(b, d2), Math.max(a, c2), Math.max(b, d2)];
      }
      const g = this.group(key, sig ?? [tone, label].join("|"));
      const c = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].map(([u, v]) => P(...iso(u, v)));
      svg("polygon", { class: "sa-zone", "data-tone": tone, points: points(c) }, g);
      if (label && this.asMarker(key && key + "-label")) this.marker({ key: key + "-label", xy: [u1 + 12 + this.min, v2 - 10 - this.min * 0.4], lines: [label], tone: "light", leader: false });
      else if (label) {
        // labelEnd: the name sits in the bottom-right corner instead (when the left one is crowded).
        const t = this.tag(this.phoneSize(svg("text", { class: "sa-zone-label", x: round(labelEnd ? u2 - 12 : u1 + 12), y: round(v2 - 10), "font-size": this.sz(14), "text-anchor": labelEnd ? "end" : null }, g), 14, 15), key && key + "-label");
        t.textContent = label;
      }
      return g;
    }

    zone({ key, x, y, w, d, z = 0, tone, label, sig }) {
      [x, y] = this.mapBox(x, y, w, d);
      const g = this.group(key, sig ?? [tone, label].join("|"));
      svg("polygon", { class: "sa-zone", "data-tone": tone, points: points([P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)]) }, g);
      if (label && this.asMarker(key && key + "-label")) {
        this.marker({ key: key + "-label", xy: P(x + 10 + this.min, y + d - 12, z), lines: [label], tone: "light", leader: false });
      } else if (label) {
        const [lx, ly] = P(x + 10, y + d - 12, z);
        const t = this.tag(this.phoneSize(svg("text", { class: "sa-zone-label", transform: `matrix(${COS},0.5,${-COS},0.5,${round(lx)},${round(ly)})`, "font-size": this.sz(15) }, g), 15, 15), key && key + "-label");
        t.textContent = label;
      }
      return g;
    }

    line(from, to, { key, cls = "sa-boundary", sig } = {}) {
      const [x1, y1] = P(...this.map3(from)), [x2, y2] = P(...this.map3(to));
      return this.keyed(svg("path", { class: cls, d: `M${round(x1)} ${round(y1)}L${round(x2)} ${round(y2)}` }, this.g), key, sig);
    }

    wire({ key, path, state = "idle", width, sig }) {
      const d = path.map((p, i) => (i ? "L" : "M") + P(...this.map3(p)).map(round).join(" ")).join("");
      // Live wires (flow / kv) get ambient packets when the step defines no traffic of its own.
      if (state === "flow" || state === "kv") this.liveWires.push({ path: path.map((point) => this.map3(point)), tone: state === "kv" ? "kv" : undefined });
      return this.keyed(svg("path", { class: "sa-wire", d, "data-state": state, "data-width": width }, this.g), key, sig ?? state + (width || ""));
    }

    pill({ key, at, dx = 0, dy = -60, text, tone = "dark", fs = 15, sig, leader = true, anchor = "middle", rot }) {
      if (this.rot && rot) ({ dx = dx, dy = dy, anchor = anchor } = rot);
      const lines = Array.isArray(text) ? text : [text];
      if (this.compact || this.scene.asMarker?.has(key)) return this.marker({ key, at, dx, dy, lines, tone, sig, leader });
      const size = Math.max(fs * this.fs, this.min);
      const width = Math.max(...lines.map((l) => l.length)) * size * 0.61 + size * 1.4;
      const height = lines.length * size * 1.25 + size * 0.75;
      const [ax, ay] = this.mapAt(at);
      let cx = ax + dx;
      if (anchor === "start") cx += width / 2;
      if (anchor === "end") cx -= width / 2;
      let cy = ay + dy;
      // Keep the callout inside the drawing: the canvas clips anything past the lesson's view box.
      if (this.box) {
        const [bx, by, bw, bh] = this.box;
        cx = Math.max(bx + width / 2 + 4, Math.min(bx + bw - width / 2 - 4, cx));
        cy = Math.max(by + height / 2 + 4, Math.min(by + bh - height / 2 - 4, cy));
      }
      const g = this.group(key, sig ?? [tone, ...lines].join("|"));
      g.setAttribute("class", "sa-pill");
      g.dataset.tone = tone;
      if (leader && (dx || dy)) {
        const ex = Math.max(cx - width / 2, Math.min(cx + width / 2, ax));
        const ey = Math.max(cy - height / 2, Math.min(cy + height / 2, ay));
        svg("path", { class: "sa-leader", "data-tone": tone === "active" ? "active" : null, d: `M${round(ax)} ${round(ay)}L${round(ex)} ${round(ey)}` }, g);
        svg("circle", { class: "sa-dot", cx: round(ax), cy: round(ay), r: 3.2 }, g);
      }
      svg("rect", { x: round(cx - width / 2), y: round(cy - height / 2), width: round(width), height: round(height), rx: round(tone === "light" ? Math.min(height / 2, size * 0.95) : size * 0.45) }, g);
      const t = this.tag(svg("text", { "font-size": size }, g), key);
      lines.forEach((line, index) => {
        svg("tspan", { x: round(cx), y: round(cy + (index - (lines.length - 1) / 2) * size * 1.25) }, t).textContent = line;
      });
      return g;
    }

    /* Phones: a numbered marker in the scene; its text goes to the list under the diagram. */
    marker({ key, at, xy, dx = 0, dy = 0, lines, tone = "dark", sig, leader = true }) {
      const n = this.callouts.length + 1;
      this.callouts.push({ n, text: lines.join(" · "), tone });
      const [ax, ay] = xy ?? this.mapAt(at);
      const r = this.min * 0.82;
      const len = Math.hypot(dx, dy);
      const far = leader && len > 0;
      const mx = far ? ax + dx / len * r * 2.6 : ax;
      const my = far ? ay + dy / len * r * 2.6 : ay;
      const g = this.group(key, sig ?? [tone, ...lines].join("|"));
      g.setAttribute("class", "sa-marker");
      g.dataset.tone = tone;
      if (far) svg("path", { class: "sa-leader", d: `M${round(ax)} ${round(ay)}L${round(mx)} ${round(my)}` }, g);
      svg("circle", { cx: round(mx), cy: round(my), r: round(r) }, g);
      svg("text", { x: round(mx), y: round(my), "font-size": round(this.min) }, g).textContent = String(n);
      return g;
    }

    caption({ key, at, text, tone, fs = 15, anchor = "middle", sig }) {
      if ((this.compact && text.length > 18) || this.asMarker(key)) return this.marker({ key, at, lines: [text], tone: tone === "stop" ? "stop" : tone === "kv" ? "kv" : tone === "pass" ? "pass" : "light", sig, leader: false });
      let [x, y] = this.mapAt(at);
      const markerTone = tone === "stop" ? "stop" : tone === "kv" ? "kv" : tone === "pass" ? "pass" : "light";
      if (this.box) {
        // The canvas clips anything past the lesson's view box: keep the caption inside it.
        const [bx, , bw] = this.box;
        const size = Math.max(15, this.min), width = text.length * size * 0.62;
        if (width > bw - 16) return this.marker({ key, at, lines: [text], tone: markerTone, sig, leader: false });
        const left = anchor === "start" ? x : anchor === "end" ? x - width : x - width / 2;
        x += Math.max(bx + 8 - left, 0) - Math.max(left + width - (bx + bw - 8), 0);
      }
      const t = this.keyed(svg("text", { class: "sa-caption", "data-tone": tone, x: round(x), y: round(y), "font-size": this.sz(fs), "text-anchor": anchor }, this.g), key, sig ?? [tone, text].join("|"));
      this.tag(this.phoneSize(t, fs, 15), key);
      t.textContent = text;
      return t;
    }

    lock({ key, at, tone, sig }) {
      const [x, y] = this.mapAt(at);
      const s = this.compact ? Math.max(this.fs, this.min / 12) : 1;
      const g = this.group(key, sig ?? "lock" + (tone || ""));
      g.setAttribute("class", "sa-lock");
      g.setAttribute("transform", `translate(${round(x)},${round(y)}) scale(${s})`);
      svg("path", { d: "M-6 -2V-8a6 6 0 0 1 12 0V-2" }, g);
      svg("rect", { x: -9, y: -3, width: 18, height: 14, rx: 3 }, g);
      return g;
    }

    span({ key, from, to, tone, text, dy = 0, sig }) {
      const [x1, y1] = this.mapAt(from);
      const [x2, y2] = this.mapAt(to);
      const g = this.group(key, sig ?? [tone, text].join("|"));
      svg("path", { class: "sa-span", "data-tone": tone, d: `M${round(x1)} ${round(y1 + dy - 8)}V${round(y1 + dy)}L${round(x2)} ${round(y2 + dy)}V${round(y2 + dy - 8)}` }, g);
      return g;
    }

    rect({ key, x, y, w, h, tone = "base", text, fs = 13, sig }) {
      const g = this.group(key, sig ?? [tone, text, round(w)].join("|"));
      g.setAttribute("class", "sa-bar");
      g.dataset.tone = tone;
      // Text that does not fit inside its bar (enlarged in a small drawing) becomes a numbered marker.
      const pad = Math.max(8 * this.fs, this.sz(fs) * 0.5);
      const numbered = text && (this.asMarker(key && key + "-text") || text.length * this.sz(fs) * 0.6 + pad * 1.5 > Math.max(w, 1));
      if (text && !numbered && (this.compact || this.sz(fs) > fs)) h = Math.max(h, this.sz(fs) * 1.4);
      svg("rect", { x: round(x), y: round(y), width: round(Math.max(w, 1)), height: round(h), rx: 4 }, g);
      if (numbered) {
        this.marker({ key: key + "-text", xy: [x + Math.min(Math.max(w, 1) / 2, this.min * 1.2), y + h / 2], lines: [text], tone: tone === "kv" ? "kv" : tone === "active" ? "active" : "light", leader: false });
      } else if (text) {
        const t = this.tag(svg("text", { x: round(x + pad), y: round(y + h / 2), "font-size": this.sz(fs) }, g), key && key + "-text");
        t.textContent = text;
      }
      return g;
    }

    travel({ path, tone, label, delay = 0, duration = 1100, keep = true, r = 11 }) {
      this.travels.push({ path: path.map((point) => this.map3(point)), tone, label, delay, duration, keep, r });
    }

    /* Continuous traffic: small packets that keep moving along a path while the step is shown
       (requests, tokens, gradients). count packets are spaced evenly; period is one trip in ms.
       Nothing is drawn with reduced motion: the wire's own dashes still show the direction. */
    flow({ path, tone, count = 3, period = 1800, r = 5.5 }) {
      this.flows.push({ path: path.map((point) => this.map3(point)), tone, count, period, r });
    }

    /* A live meter attached to an object: a small light panel with a bar and a value, such as
       "SM busy ▮▮▮▯ 92%". tone "auto" colours the bar by load (green, amber, red). */
    gauge({ key, at, dx = 0, dy = -50, value, max = 100, text, label, tone = "auto", fs = 13, sig, anchor = "middle" }) {
      const shown = text ?? Math.round(value / max * 100) + "%";
      const words = label ? [label + " " + shown] : [shown];
      if (this.compact || this.scene.asMarker?.has(key)) return this.marker({ key, at, dx, dy, lines: words, tone: "light", sig: sig ?? [value, shown, label].join("|") });
      const size = Math.max(fs * this.fs, this.min);
      const track = size * 4.2;
      const textW = words[0].length * size * 0.61;
      const width = size * 0.9 + track + size * 0.7 + textW + size * 0.8;
      const height = size * 2;
      const [ax, ay] = this.mapAt(at);
      let cx = ax + dx;
      if (anchor === "start") cx += width / 2;
      if (anchor === "end") cx -= width / 2;
      let cy = ay + dy;
      if (this.box) {
        const [bx, by, bw, bh] = this.box;
        cx = Math.max(bx + width / 2 + 4, Math.min(bx + bw - width / 2 - 4, cx));
        cy = Math.max(by + height / 2 + 4, Math.min(by + bh - height / 2 - 4, cy));
      }
      const frac = Math.max(0, Math.min(1, value / max));
      const level = tone !== "auto" ? tone : frac >= 0.85 ? "stop" : frac >= 0.6 ? "work" : "pass";
      const g = this.group(key, sig ?? [value, shown, label, level].join("|"));
      g.setAttribute("class", "sa-pill sa-gauge");
      g.dataset.level = level; // not data-tone: the dark pill tones must not paint the meter
      if (dx || dy) {
        const ex = Math.max(cx - width / 2, Math.min(cx + width / 2, ax));
        const ey = Math.max(cy - height / 2, Math.min(cy + height / 2, ay));
        svg("path", { class: "sa-leader", d: `M${round(ax)} ${round(ay)}L${round(ex)} ${round(ey)}` }, g);
        svg("circle", { class: "sa-dot", cx: round(ax), cy: round(ay), r: 3.2 }, g);
      }
      const left = cx - width / 2;
      svg("rect", { class: "sa-gauge-box", x: round(left), y: round(cy - height / 2), width: round(width), height: round(height), rx: round(height / 2) }, g);
      const tx = left + size * 0.9;
      svg("rect", { class: "sa-gauge-track", x: round(tx), y: round(cy - size * 0.32), width: round(track), height: round(size * 0.64), rx: round(size * 0.32) }, g);
      svg("rect", { class: "sa-gauge-fill", "data-tone": level, x: round(tx), y: round(cy - size * 0.32), width: round(Math.max(size * 0.64, track * frac)), height: round(size * 0.64), rx: round(size * 0.32) }, g);
      const t = this.tag(svg("text", { "font-size": size, x: round(tx + track + size * 0.7), y: round(cy) }, g), key);
      t.textContent = words[0];
      return g;
    }

    /* A floating worksheet in a corner of the drawing: a title and rows of label / value, with the
       row that matters highlighted, e.g. the arithmetic behind the step. Phones list it under the
       diagram as a numbered note. corner: "tl", "tr", "bl" or "br". */
    card({ key, title, rows, corner = "tr", at, fs = 12.5, sig, width: minWidth = 0 }) {
      const flat = rows.map(([a, b]) => (b === undefined || b === "" ? a : /^[≈=<>~≥≤→×÷+]/.test(String(b)) ? a + " " + b : a + " = " + b));
      const sigText = sig ?? [title, ...flat].join("|");
      const anchorAt = at ?? null;
      if (this.compact || this.scene.asMarker?.has(key) || !this.box) {
        const [bx, by, bw, bh] = this.box ?? this.scene.frame ?? [0, 0, 0, 0];
        const xy = anchorAt ? this.mapAt(anchorAt) : [corner.includes("r") ? bx + bw - 40 : bx + 40, corner.includes("b") ? by + bh - 40 : by + 40];
        return this.marker({ key, xy, lines: [title + ":", ...flat], tone: "light", sig: sigText, leader: false });
      }
      const size = Math.max(fs * this.fs, this.min);
      const lineH = size * 1.55;
      const labelW = Math.max(...rows.map(([a]) => a.length)) * size * 0.6;
      const valueW = Math.max(0, ...rows.map(([, b]) => String(b ?? "").length)) * size * 0.6;
      const width = Math.max(minWidth, title.length * size * 0.66 + size * 2, labelW + valueW + size * 3);
      const height = size * 1.4 + lineH * (rows.length + 1) + size * 0.3;
      const [bx, by, bw, bh] = this.box;
      let x = corner.includes("r") ? bx + bw - width - 10 : bx + 10;
      let y = corner.includes("b") ? by + bh - height - 10 : by + 10;
      if (anchorAt) { [x, y] = this.mapAt(anchorAt); x = Math.max(bx + 6, Math.min(bx + bw - width - 6, x)); y = Math.max(by + 6, Math.min(by + bh - height - 6, y)); }
      const g = this.group(key, sigText);
      g.setAttribute("class", "sa-pill sa-card");
      svg("rect", { class: "sa-card-box", x: round(x), y: round(y), width: round(width), height: round(height), rx: 10 }, g);
      const head = this.tag(svg("text", { class: "sa-card-title", x: round(x + size), y: round(y + size * 1.5), "font-size": size * 0.92 }, g), key);
      head.textContent = title.toUpperCase();
      svg("path", { class: "sa-card-rule", d: `M${round(x + size)} ${round(y + size * 2.3)}H${round(x + width - size)}` }, g);
      rows.forEach(([a, b, hi], i) => {
        const ry = y + size * 2.3 + lineH * (i + 0.85);
        if (hi) svg("rect", { class: "sa-card-hi", "data-tone": hi === true ? "pass" : hi, x: round(x + size * 0.5), y: round(ry - lineH * 0.48), width: round(width - size), height: round(lineH * 0.96), rx: 4 }, g);
        const l = this.tag(svg("text", { class: "sa-card-label", "data-hi": hi ? "true" : null, x: round(x + size), y: round(ry), "font-size": size }, g), key);
        l.textContent = a;
        if (b !== undefined && b !== "") {
          const v = this.tag(svg("text", { class: "sa-card-value", "data-hi": hi ? "true" : null, x: round(x + width - size), y: round(ry), "font-size": size }, g), key);
          v.textContent = String(b);
        }
      });
      return g;
    }

    /* An illustrated object: sprite({ key, kind, x, y, z, w, d, h, tone, dim, label, top, fs,
       sig, parent, link, state }). Same options and behaviour as block() (labels, link, dim,
       change highlight via sig); kind picks the artwork, state is an optional artwork variant
       (e.g. "busy", "idle", "hot", "off"). Footprint and height default to SPRITES[kind]. */
    sprite(opts) {
      const kind = SPRITES[opts.kind] ? opts.kind : "server";
      const spec = SPRITES[kind], art = ART[kind] ?? ART.server;
      const { kind: _kind, state, labelAt, labelIcon, ...rest } = opts;
      const w = opts.w ?? spec.w, d = opts.d ?? spec.d, h0 = opts.h ?? spec.h, z = opts.z ?? 0;
      const sig = opts.sig ?? ["sprite", opts.kind, state, opts.tone, opts.dim, opts.label, opts.top, h0, labelAt].join("|");
      // By default the name goes in an upright pill under the object's front corner; labelAt: "face"
      // keeps the block-style label on the front face.
      const pill = opts.label !== undefined && opts.label !== null && opts.label !== "" && labelAt !== "face";
      if (pill) delete rest.label;
      // The base solid comes from block(): exact footprint, labels, link, dim and the change
      // highlight. Its faces stay invisible (CSS) and act as the hit area; the artwork goes
      // between those faces and the labels.
      const g = this.block({ ...rest, w, d, h: h0, icon: opts.icon, sig });
      g.classList.add("sa-sprite");
      g.dataset.kind = opts.kind;
      if (state) g.dataset.state = state;
      const left = g.querySelector(":scope > .sa-left");
      const corners = left.getAttribute("points").split(" ").map((pair) => pair.split(",").map(Number));
      const h = Math.max(h0, corners[3][1] - corners[0][1]); // block() may grow the height for a label
      const [x, y] = this.mapBox(opts.x, opts.y, w, d);
      const tone = opts.tone && opts.tone !== "base" && PAL[opts.tone] ? opts.tone : null;
      const main = PAL[tone ?? art.nat];
      const accent = tone ? PAL[tone][1] : art.acc ?? PAL.kv[1];
      // Soft ground shadow under the object.
      const [sx, sy] = P(x + w / 2, y + d / 2, z);
      const shadow = svg("ellipse", { class: "sa-shadow", cx: round(sx + 2), cy: round(sy + 5.4), rx: round((w + d) * COS / 2 * 1.06), ry: round((w + d) / 4 * 1.06), fill: `url(#${this.scene.gid}-shadow)` });
      if (art.shadow !== false) g.prepend(shadow);
      const root = svg("g", { class: "sa-art" });
      g.querySelector(":scope > .sa-top").after(root);
      const a = artContext(this.scene, root, { x, y, z, w, d, h, at: [opts.x, opts.y] }, main, accent, state);
      art.draw(a);
      if (!["ghost", "glass"].includes(opts.tone)) silhouette(root);
      if (state === "hot") heatMarks(a, P(x, y, z + h));
      if (pill) {
        const name = [].concat(opts.label).join(" ");
        if (g.getAttribute("role") === "button") {
          const target = this.scene.linkName?.(opts.link);
          g.setAttribute("aria-label", "Zoom into " + name + (target ? ": " + target : ""));
        }
        this.namePill({ key: opts.key, kind, lines: [].concat(opts.label).map(String), icon: labelIcon ?? spec.icon, x, y, z, w, d, fs: opts.fs ?? 16, sig, dim: opts.dim });
      }
      // Name plates behind the labels so they read on any artwork.
      const label = g.querySelector(":scope > .sa-face-text:not(.on-top)");
      if (label) {
        const size = Number(label.getAttribute("font-size"));
        const spans = [...label.children];
        const longest = Math.max(...spans.map((s) => Number(s.getAttribute("textLength")) || s.textContent.length * size * 0.6));
        const pw = Math.min(w * 0.98, longest + size * 0.9), ph = Math.min(h * 0.98, spans.length * size * 1.15 + size * 0.42);
        // The plate sits on the front plane by default; round or hexagonal kinds move it onto the
        // object (art.at gives its centre [u, v]). It is clamped so the label stays inside the base
        // solid's front face, which the label checks measure.
        let [lu, lv] = art.at ? art.at(w, d) : [w / 2, d * (art.lv ?? 1)];
        let lo = pw / 2 + lv - d + 0.5, hi = w - pw / 2 + lv - d - 0.5;
        if (lo > hi) { lv = d; lo = hi = w / 2; }
        lu = Math.max(lo, Math.min(hi, lu));
        const tMin = Math.max(ph / 2 + 0.5, ph / 2 + (lu + pw / 2 + lv - w - d) / 2 + 0.5);
        const tMax = Math.min(h - ph / 2 - 0.5, h - ph / 2 + (lu - pw / 2 + lv - d) / 2 - 0.5);
        const t = Math.max(tMin, Math.min(tMax, h * (art.lab ?? 0.5)));
        const [cx, cy] = P(x + lu, y + lv, z + t);
        const transform = `matrix(${COS},0.5,0,1,${round(cx)},${round(cy)})`;
        label.setAttribute("transform", transform);
        label.before(svg("rect", { class: "sa-plate", transform, x: round(-pw / 2), y: round(-ph / 2), width: round(pw), height: round(ph), rx: round(Math.min(size * 0.45, ph / 2)) }));
      }
      const topLabel = g.querySelector(":scope > .sa-face-text.on-top");
      if (topLabel) {
        const ts = Number(topLabel.getAttribute("font-size"));
        const pw = Math.min(w * 0.98, (Number(topLabel.getAttribute("textLength")) || topLabel.textContent.length * ts * 0.6) + ts * 0.9);
        const ph = Math.min(d * 0.9, ts * 1.35);
        topLabel.before(svg("rect", { class: "sa-plate", transform: topLabel.getAttribute("transform"), x: round(-pw / 2), y: round(-ph / 2), width: round(pw), height: round(ph), rx: round(ph / 2) }));
      }
      return g;
    }

    /* A sprite's name: an upright rounded pill with a small icon, centred just under the object's
       front corner on the floor. It is drawn on top of the scene (Scene.render lifts it), keyed
       key + "-label" so it highlights with its object. Too wide for its object, or running into
       another label (key + "-name"), it becomes a numbered marker listed under the diagram. */
    namePill({ key, kind, lines, icon, x, y, z, w, d, fs, sig, dim }) {
      const id = key && key + "-name";
      // Anchor: the front corner on the floor, or part way back to the centre for art that
      // floats above its footprint (art.pin, e.g. the cloud).
      const pin = ART[kind]?.pin ?? 1;
      const [fx, fy] = P(x + w / 2 + w / 2 * pin, y + d / 2 + d / 2 * pin, z);
      const size = this.sz(Math.min(fs, 14));
      const glyph = ICONS[icon] ? size * 1.1 : 0;
      const pad = size * 0.62, gap = glyph ? size * 0.32 : 0;
      const textW = Math.max(...lines.map((line) => line.length)) * size * 0.61;
      const pw = pad * 2 + glyph + gap + textW, ph = lines.length * size * 1.2 + size * 0.66;
      const cy0 = fy + size * 0.3 + ph / 2 + 2;
      let cx = fx, cy = cy0;
      if (this.box) {
        const [bx, by, bw, bh] = this.box;
        cx = Math.max(bx + pw / 2 + 4, Math.min(bx + bw - pw / 2 - 4, cx));
        cy = Math.max(by + ph / 2 + 4, Math.min(by + bh - ph / 2 - 4, cy));
      }
      const tooSmall = pw > (w + d) * COS * 2.6 + 24 || Math.abs(cx - fx) > pw * 0.45 || Math.abs(cy - cy0) > ph * 0.5;
      if (this.asMarker(id) || tooSmall) return this.marker({ key: id, xy: [fx, fy - 4], lines, tone: "light", leader: false });
      const g = this.keyed(svg("g", { class: "sa-namepill", "data-dim": dim ? "true" : null }, this.g), key && key + "-label", sig);
      const left = cx - pw / 2;
      svg("rect", { x: round(left), y: round(cy - ph / 2), width: round(pw), height: round(ph), rx: round(Math.min(ph / 2, size * 0.95)) }, g);
      if (glyph) {
        const k = round(glyph / 22 * 100) / 100;
        svg("path", { class: "sa-namepill-icon", d: ICONS[icon], transform: `translate(${round(left + pad + glyph / 2)},${round(cy)}) scale(${k})` }, g);
      }
      const t = this.tag(svg("text", { class: "sa-namepill-text", "font-size": round(size) }, g), id);
      lines.forEach((line, i) => {
        svg("tspan", { x: round(left + pad + glyph + gap), y: round(cy + (i - (lines.length - 1) / 2) * size * 1.2) }, t).textContent = line;
      });
      return g;
    }

    /* A small person standing on the floor (users of a service, an operator): a figure on a
       round coloured base, drawn with the same art as the person sprite. */
    person({ key, x, y, tone = "kv", sig }) {
      [x, y] = this.mapBox(x, y, 0, 0);
      const [px, py] = P(x, y, 0);
      const g = this.group(key, sig ?? "person" + tone);
      g.setAttribute("class", "sa-person");
      g.dataset.tone = tone;
      const pal = PAL[tone] ?? PAL.kv;
      const rx = 13, ry = 7.5, thick = 3.5;
      svg("ellipse", { class: "sa-shadow", cx: round(px + 1), cy: round(py + 4), rx: rx + 4, ry: ry + 2.5, fill: `url(#${this.scene.gid}-shadow)` }, g);
      svg("path", { class: "sa-ink", fill: pal[2], d: `M${round(px - rx)} ${round(py - thick)}V${round(py)}A${rx} ${ry} 0 0 0 ${round(px + rx)} ${round(py)}V${round(py - thick)}Z` }, g);
      svg("ellipse", { class: "sa-ink", cx: round(px), cy: round(py - thick), rx, ry, fill: mix(pal[0], pal[1], 0.35) }, g);
      const f = svg("g", { transform: `translate(${round(px)},${round(py - thick + 1)}) scale(0.8,0.72)` }, g);
      figure(f, (c) => c, pal[1]);
      silhouette(g, g.querySelector(":scope > .sa-shadow"));
      return g;
    }
  }

  class Scene {
    constructor(host, viewBox, title) {
      this.host = host;
      this.svgEl = svg("svg", { class: "sa-svg", viewBox, role: "group", "aria-label": title });
      // Each lesson has its own paint server so a hidden lesson cannot mask the active face.
      const hatchId = "sa-hatch-" + uid;
      const defs = svg("defs", {}, this.svgEl);
      const hatch = svg("pattern", { id: hatchId, width: 9, height: 9, patternUnits: "userSpaceOnUse", patternTransform: "rotate(30)" }, defs);
      svg("rect", { width: 9, height: 9, fill: "#a4655a" }, hatch);
      svg("path", { d: "M0 0V9", stroke: "#fff2df", "stroke-width": 3 }, hatch);
      this.svgEl.style.setProperty("--active-face", "url(#" + hatchId + ")");
      // Shared paint servers for sprite artwork: one soft shadow, and face gradients created on
      // first use (one per colour and direction), all unique to this scene.
      this.defs = defs;
      this.gid = "sa-s" + uid;
      this.paints = new Map();
      const shadow = svg("radialGradient", { id: this.gid + "-shadow" }, defs);
      for (const [offset, opacity] of [[0, 0.2], [0.55, 0.12], [1, 0]]) svg("stop", { offset, "stop-color": "#6b5236", "stop-opacity": opacity }, shadow);
      this.layer = svg("g", {}, this.svgEl);
      this.motionLayer = svg("g", { class: "sa-motion", "aria-hidden": "true" }, this.svgEl);
      host.append(this.svgEl);
      this.prev = new Map();
      this.frames = new Set();
      this.timers = new Set();
      this.compact = false;
    }
    /* A face fill: a linear gradient for this colour ("v" vertical, "t" diagonal for tops,
       "h" horizontal for cylinders), created once per scene and reused by every sprite. */
    paint(color, dir = "v") {
      const key = color + dir;
      let id = this.paints.get(key);
      if (!id) {
        id = this.gid + "-p" + this.paints.size;
        const across = dir === "h" || dir === "t", down = dir === "v" || dir === "t";
        const grad = svg("linearGradient", { id, x1: 0, y1: 0, x2: across ? 1 : 0, y2: down ? 1 : 0 }, this.defs);
        const stops = dir === "h" ? [[0, mix(color, "#ffffff", 0.24)], [0.45, color], [1, mix(color, "#000000", 0.16)]]
          : dir === "t" ? [[0, mix(color, "#ffffff", 0.26)], [1, color]]
          : [[0, mix(color, "#ffffff", 0.15)], [1, mix(color, "#000000", 0.1)]];
        for (const [offset, c] of stops) svg("stop", { offset, "stop-color": c }, grad);
        this.paints.set(key, id);
      }
      return `url(#${id})`;
    }
    cancel() {
      for (const frame of this.frames) cancelAnimationFrame(frame);
      this.frames.clear();
      for (const timer of this.timers) clearTimeout(timer);
      this.timers.clear();
      this.motionLayer.replaceChildren();
    }
    render(draw, animate) {
      this.cancel();
      const group = svg("g");
      const painter = new Painter(group, this);
      draw(painter);
      this.floorOrigin = painter.footprint?.corner;
      // Numbered markers go on top of everything drawn after them (wires, leaders, later blocks).
      group.append(...group.querySelectorAll(":scope > .sa-namepill")); // sprite names, under the markers
      group.append(...group.querySelectorAll(".sa-marker"));
      this.layer.replaceWith(group);
      this.layer = group;
      const next = new Map();
      const highlight = animate && !motion.matches && this.prev.size > 0;
      group.querySelectorAll("[data-key]").forEach((node) => {
        next.set(node.dataset.key, node.dataset.sig);
        if (!highlight || this.prev.get(node.dataset.key) === node.dataset.sig) return;
        // New items fade in; items that only changed stay put and get a short glow.
        node.classList.add("sa-changed");
        if (!this.prev.has(node.dataset.key)) node.classList.add("sa-new");
      });
      // Live wires keep their dash phase across steps instead of restarting.
      if (!motion.matches) this.svgEl.style.setProperty("--sa-flow-phase", -Math.round(sceneNow() % 900) + "ms");
      this.before = this.prev;
      this.prev = next;
      liftCrossedLabels(this.svgEl, group);
      this.callouts = painter.callouts;
      this.restingPackets = [];
      for (const travel of painter.travels) this.run(travel, animate && !motion.matches);
      if (!motion.matches) for (const f of painter.flows.length ? painter.flows : this.ambient(painter)) this.runFlow(f);
      // Meters slide from the value shown in the previous step instead of jumping.
      const shown = this.gaugeShown ?? (this.gaugeShown = new Map());
      const pending = this.gaugePending ?? (this.gaugePending = new Map());
      group.querySelectorAll(".sa-gauge[data-key]").forEach((node) => {
        const fill = node.querySelector(".sa-gauge-fill");
        if (!fill) return;
        const w = Number(fill.getAttribute("width"));
        const from = shown.get(node.dataset.key);
        pending.set(node.dataset.key, w);
        if (animate && !motion.matches && from && Math.abs(from - w) > 0.5 && fill.animate) {
          fill.animate([{ transform: `scaleX(${Math.min(4, from / w)})` }, { transform: "scaleX(1)" }], { duration: 700, easing: "cubic-bezier(.2,.7,.2,1)" });
        }
      });
      // Layout passes redraw synchronously; commit the values once the step has settled.
      if (!this.gaugeCommit) {
        this.gaugeCommit = true;
        queueMicrotask(() => { this.gaugeCommit = false; for (const [k, v] of pending) shown.set(k, v); pending.clear(); });
      }
    }
    /* Default motion: a step without explicit flows still shows traffic. Each one-shot packet
       path keeps looping softly after its first trip, and every live wire carries packets.
       At most 5 paths, so busy diagrams stay readable. */
    ambient(painter) {
      const seen = new Set();
      const out = [];
      const add = (path, tone, delay) => {
        const id = path.map((p) => p.map(round).join(",")).join(";");
        if (seen.has(id) || out.length >= 5 || path.length < 2) return;
        seen.add(id);
        let length = 0;
        for (let i = 1; i < path.length; i += 1) {
          const [ax, ay] = P(...path[i - 1]);
          const [bx, by] = P(...path[i]);
          length += Math.hypot(bx - ax, by - ay);
        }
        if (length < 60) return;
        out.push({ path, tone, delay, count: Math.max(2, Math.min(5, Math.round(length / 130))), period: Math.max(1500, Math.min(3600, length * 7)), r: 5 });
      };
      for (const t of painter.travels) add(t.path, t.tone, t.delay + t.duration + 250);
      for (const w of painter.liveWires) add(w.path, w.tone, 0);
      return out;
    }
    pop(x, y, tone) {
      if (motion.matches || !this.svgEl.checkVisibility?.()) return;
      const ring = svg("circle", { class: "sa-ring", "data-tone": tone, cx: round(x), cy: round(y), r: 7 }, this.motionLayer);
      const id = setTimeout(() => { ring.remove(); this.timers.delete(id); }, 520);
      this.timers.add(id);
    }
    runFlow({ path, tone, count, period, r, delay = 0 }) {
      const route = svg("path", { d: path.map((p, i) => (i ? "L" : "M") + P(...p).map(round).join(" ")).join(""), fill: "none", stroke: "none" }, this.motionLayer);
      let length = 0;
      try { length = route.getTotalLength(); } catch { length = 0; }
      if (!length) return;
      const dots = Array.from({ length: count }, () => svg("circle", { class: "sa-packet sa-flow", "data-tone": tone, r, style: "opacity:0" }, this.motionLayer));
      const end = route.getPointAtLength(length);
      const start = sceneNow() + delay;
      const last = dots.map(() => -1);
      const tick = () => {
        this.frames.delete(pending);
        const elapsed = sceneNow() - start;
        if (elapsed < 0) { schedule(); return; }
        const base = (elapsed / period) % 1;
        dots.forEach((dot, i) => {
          // Packets enter one by one on the first trip instead of all appearing at once.
          if (elapsed < (i / count) * period) { dot.style.opacity = "0"; return; }
          const t = (base - i / count + 1) % 1;
          const { x, y } = route.getPointAtLength(t * length);
          dot.setAttribute("cx", round(x));
          dot.setAttribute("cy", round(y));
          // Fade in at the start and out at the end of each trip so packets do not pop...
          dot.style.opacity = String(Math.min(1, t * 8, (1 - t) * 8));
          // ...and mark each arrival with a small ring, like a request landing.
          if (last[i] > 0.8 && t < 0.2) this.pop(end.x, end.y, tone);
          last[i] = t;
        });
        schedule();
      };
      // One pending frame per flow. While the lesson is hidden, poll slowly instead of animating.
      let pending = null;
      const schedule = () => {
        if (pending) { this.frames.delete(pending); this.timers.delete(pending); }
        if (this.svgEl.checkVisibility && !this.svgEl.checkVisibility()) {
          pending = setTimeout(schedule, 500);
          this.timers.add(pending);
        } else {
          pending = requestAnimationFrame(tick);
          this.frames.add(pending);
        }
      };
      schedule();
    }
    run({ path, tone, label, delay, duration, keep, r }, animate) {
      const route = svg("path", { d: path.map((p, i) => (i ? "L" : "M") + P(...p).map(round).join(" ")).join(""), fill: "none", stroke: "none" }, this.motionLayer);
      const dot = svg("g", {}, this.motionLayer);
      svg("circle", { class: "sa-packet", "data-tone": tone, r }, dot);
      // Packet labels: 13 units by CSS; grow to the minimum label size when the drawing is small.
      const labelSize = this.compact ? Math.max(14, this.minUnits || 0) : Math.max(13, this.minUnits || 0);
      if (label) {
        const t = svg("text", { class: "sa-packet-label", "font-size": 11 }, dot);
        if (labelSize > 13) t.style.fontSize = labelSize + "px";
        t.textContent = label;
      }
      if (label && labelSize > 13) dot.querySelector("circle").setAttribute("r", Math.max(r, labelSize * (0.3 * label.length + 0.3)));
      if (keep) { const [ex, ey] = P(...path[path.length - 1]); this.restingPackets.push({ x: ex, y: ey, r: Number(dot.querySelector("circle").getAttribute("r")) + 2 }); }
      let length = 0;
      try { length = route.getTotalLength(); } catch { length = 0; }
      const place = (progress) => {
        let x, y;
        if (length) ({ x, y } = route.getPointAtLength(progress * length));
        else [x, y] = P(...path[progress < 1 ? 0 : path.length - 1]);
        dot.setAttribute("transform", `translate(${round(x)},${round(y)})`);
      };
      if (!animate || !length) { if (keep) place(1); else dot.remove(); return; }
      place(0);
      dot.style.opacity = delay ? "0" : "1";
      const start = sceneNow() + delay;
      const tick = () => {
        const now = sceneNow();
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        if (now >= start) dot.style.opacity = "1";
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        place(eased);
        if (t < 1) { const id = requestAnimationFrame(tick); this.frames.add(id); }
        else {
          const [ex, ey] = P(...path[path.length - 1]);
          this.pop(ex, ey, tone);
          if (!keep) dot.remove();
        }
      };
      const id = requestAnimationFrame(tick);
      this.frames.add(id);
    }
  }

  /* Text lines as screen-space quads: slanted (isometric) labels keep their real shape instead of
     a large axis-aligned box. */
  function lineQuads(svgEl, skip) {
    const quads = [];
    for (const t of svgEl.querySelectorAll("text")) {
      if (skip(t) || !t.textContent.trim() || getComputedStyle(t).display === "none") continue;
      const ctm = t.getScreenCTM();
      if (!ctm) continue;
      for (const line of t.children.length ? [...t.children] : [t]) {
        let b;
        try { b = line.getBBox(); } catch { continue; }
        if (!b.width || !b.height) continue;
        quads.push([[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(ctm)));
      }
    }
    return quads;
  }
  /* A text line's quad shrunk to the ink (glyph boxes include generous line spacing). */
  function shrinkQuad(q) {
    const cx = q.reduce((a, p) => a + p.x, 0) / 4, cy = q.reduce((a, p) => a + p.y, 0) / 4;
    return q.map((p) => ({ x: cx + (p.x - cx) * 0.8, y: cy + (p.y - cy) * 0.6 }));
  }
  /* Corners, centre and edge midpoints of a quad: enough samples to detect two lines crossing. */
  function quadPoints(q) {
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return [...q, mid(q[0], q[2]), mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0])];
  }
  /* Separating-axis test for two convex polygons in screen space (a segment counts as a
     two-point polygon): true when they really overlap, by more than half a pixel, so a "+" cross
     of two thin boxes is caught while boxes that only meet at an edge are not. A segment counts
     as soon as it crosses into the polygon. */
  function polygonsOverlap(a, b) {
    // A segment has no width, so against a segment touching counts (text quads are already
    // shrunk to the ink); two boxes must overlap by more than half a pixel.
    const need = a.length < 3 || b.length < 3 ? -0.01 : 0.5;
    for (const poly of [a, b]) {
      for (let i = 0; i < (poly.length < 3 ? 1 : poly.length); i += 1) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const nx = q.y - p.y, ny = p.x - q.x, len = Math.hypot(nx, ny);
        if (!len) continue;
        let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
        for (const v of a) { const d = (v.x * nx + v.y * ny) / len; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
        for (const v of b) { const d = (v.x * nx + v.y * ny) / len; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
        if (Math.min(maxA, maxB) - Math.max(minA, minB) <= need) return false;
      }
    }
    return true;
  }
  /* Straight segments of the wires (and leaders) under root, in screen space. owner is the label
     id of the callout a leader belongs to. Markers and in-flight packets are left out. */
  function wireSegments(root, selector) {
    const out = [];
    for (const path of root.querySelectorAll(selector)) {
      if (path.closest(".sa-marker, .sa-marker-leaders, g[aria-hidden]") || getComputedStyle(path).display === "none") continue;
      const ctm = path.getScreenCTM();
      const nums = (path.getAttribute("d") || "").match(/-?[\d.]+/g)?.map(Number) ?? [];
      if (!ctm || nums.length < 4) continue;
      const owner = path.closest(".sa-pill")?.querySelector("text[data-lk]")?.dataset.lk ?? null;
      const pts = [];
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push(new DOMPoint(nums[i], nums[i + 1]).matrixTransform(ctm));
      for (let i = 1; i < pts.length; i += 1) out.push({ a: pts[i - 1], b: pts[i], el: path, owner, first: i === 1 });
    }
    return out;
  }
  /* A rect's box in screen space (as a quad, through its own transform). */
  function rectQuad(el, x, y, w, h) {
    const ctm = el.getScreenCTM();
    if (!ctm) return null;
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([px, py]) => new DOMPoint(px, py).matrixTransform(ctm));
  }
  /* Labels drawn on a block, a sprite or a zone that a later wire crosses: the label (on a name
     plate) moves into a small group drawn right after the last wire that crosses it, so the wire
     runs under the name instead of through it. Callouts, cards and sprite name pills are left
     alone (their own layout passes handle them). */
  function liftCrossedLabels(svgEl, group) {
    const labels = [...group.querySelectorAll("text[data-lk]")].filter((t) => !t.closest(".sa-pill, .sa-card, .sa-namepill, .sa-marker, .sa-lift, g[aria-hidden]"));
    if (!labels.length || !svgEl.getScreenCTM()) return;
    svgEl.classList.add("sa-measuring");
    try {
      // A callout's leader counts only where it ends on the label (it points at that object, so
      // the name goes on top and the leader stops at its plate); a leader that runs across some
      // other label is a layout problem the label pass reports.
      const segments = wireSegments(group, "path.sa-wire, path.sa-leader").filter((sg) => !sg.owner || sg.first);
      if (!segments.length) return;
      for (const t of labels) {
        const host = t.parentNode;
        let plate = t.previousElementSibling?.classList.contains("sa-plate") ? t.previousElementSibling : null;
        let quad, spec = null;
        if (plate) {
          const b = plate.getBBox();
          quad = rectQuad(plate, b.x, b.y, b.width, b.height);
        } else {
          let b;
          try { b = t.getBBox(); } catch { continue; }
          if (!b.width) continue;
          const size = Number(t.getAttribute("font-size")) || 12;
          const px = size * 0.45, py = size * 0.21;
          spec = { x: b.x - px, y: b.y - py, width: b.width + px * 2, height: b.height + py * 2, rx: Math.min(size * 0.45, (b.height + py * 2) / 2) };
          quad = rectQuad(t, spec.x, spec.y, spec.width, spec.height);
        }
        if (!quad) continue;
        let last = null;
        for (const sg of segments) {
          if (host.contains(sg.el) || !(host.compareDocumentPosition(sg.el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
          if (last && !(last.compareDocumentPosition(sg.el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
          if (sg.owner && quadDistance(sg.a.x, sg.a.y, quad) > 6) continue;
          if (polygonsOverlap(quad, [sg.a, sg.b])) last = sg.el;
        }
        if (!last) continue;
        let anchor = last;
        while (anchor.parentNode && anchor.parentNode !== group) anchor = anchor.parentNode;
        if (anchor.parentNode !== group) continue;
        const block = host.classList.contains("sa-block");
        const wrap = svg("g", { class: block ? "sa-block sa-lift" : "sa-lift", "data-dim": host.getAttribute("data-dim") });
        if (host.classList.contains("sa-changed")) wrap.classList.add("sa-changed");
        if (host.classList.contains("sa-new")) wrap.classList.add("sa-new");
        // The block's front face, invisible, so label checks can still find the face it belongs to.
        const face = block ? host.querySelector(".sa-left") : null;
        if (face) {
          const ghost = face.cloneNode(false);
          ghost.setAttribute("visibility", "hidden");
          wrap.append(ghost);
        }
        if (!plate) {
          plate = svg("rect", { class: "sa-plate", transform: t.getAttribute("transform") });
          for (const [k, v] of Object.entries(spec)) plate.setAttribute(k, Math.round(v * 10) / 10);
        }
        wrap.append(plate, t);
        anchor.after(wrap);
      }
    } finally {
      svgEl.classList.remove("sa-measuring");
    }
  }
  /* Distance from a point to a quad (0 when inside). */
  function quadDistance(x, y, q) {
    let inside = false, best = Infinity;
    for (let i = 0, j = 3; i < 4; j = i, i += 1) {
      const a = q[i], b = q[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
      const dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, y - a.y - t * dy));
    }
    return inside ? 0 : best;
  }

  /* Move numbered markers so none covers another marker or a visible label. Works in screen space,
     so it serves both the scene engine and the hand-drawn scenes (lessons 07, 08 and 10). Each marker keeps
     a leader line to the point it labels. */
  function declutter(svgEl, markers, packets = [], boxes = []) {
    if (!markers.length) return;
    const frame = svgEl.getBoundingClientRect();
    if (!frame.width) return;
    // Packets that stay on screen (final positions, in drawing units) block markers like labels do.
    const root = svgEl.getScreenCTM();
    const blockers = boxes.map((b) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, r: Math.hypot(b.width, b.height) / 2 }));
    if (root) blockers.push(...packets.map(({ x, y, r }) => { const p = new DOMPoint(x, y).matrixTransform(root); return { x: p.x, y: p.y, r: r * Math.hypot(root.a, root.b) }; }));
    // Measure where labels will rest, not where a step's entry animation currently has them.
    svgEl.classList.add("sa-measuring");
    const quads = lineQuads(svgEl, (t) => t.closest(".sa-marker") || t.closest("g[aria-hidden]"));
    svgEl.classList.remove("sa-measuring");
    const placed = [];
    for (const g of markers) {
      const circle = g.querySelector("circle"), label = g.querySelector("text");
      const parent = g.parentNode;
      const ctm = parent.getScreenCTM();
      if (!ctm) continue;
      const toScreen = (x, y) => new DOMPoint(x, y).matrixTransform(ctm);
      const toLocal = (x, y) => new DOMPoint(x, y).matrixTransform(ctm.inverse());
      const leader = g.querySelector(".sa-leader");
      const cx = Number(circle.getAttribute("cx")), cy = Number(circle.getAttribute("cy"));
      const here = toScreen(cx, cy);
      const r = circle.getBoundingClientRect().width / 2 + 2;
      let anchor = here;
      if (leader) { const m = leader.getAttribute("d").match(/-?[\d.]+/g).map(Number); anchor = toScreen(m[0], m[1]); }
      else if (g.dataset.ax) anchor = toScreen(Number(g.dataset.ax), Number(g.dataset.ay));
      const score = (x, y) => {
        let s = 0;
        if (x - r < frame.left || x + r > frame.right || y - r < frame.top || y + r > frame.bottom) s += 1e6;
        for (const q of quads) { const d = quadDistance(x, y, q); if (d < r) s += (r - d) * (r - d) + (d === 0 ? r * r : 0); }
        for (const p of [...placed, ...blockers]) { const d = Math.hypot(p.x - x, p.y - y); if (d < p.r + r) s += 4 * (p.r + r - d) * (p.r + r - d); }
        return s;
      };
      const base = Math.atan2(here.y - anchor.y, here.x - anchor.x);
      const start = Math.hypot(here.x - anchor.x, here.y - anchor.y) > 1 ? base : -Math.PI / 2;
      let best = { x: here.x, y: here.y, s: score(here.x, here.y) };
      if (best.s > 0) {
        search: for (const k of [2.2, 3, 4, 5.2, 6.6, 8.2]) {
          for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
            const a = start + step * Math.PI / 6;
            const x = anchor.x + Math.cos(a) * r * k, y = anchor.y + Math.sin(a) * r * k;
            const s = score(x, y);
            if (s < best.s) best = { x, y, s };
            if (s === 0) break search;
          }
        }
      }
      placed.push({ x: best.x, y: best.y, r });
      if (Math.abs(best.x - here.x) < 0.5 && Math.abs(best.y - here.y) < 0.5) continue;
      const to = toLocal(best.x, best.y), from = toLocal(anchor.x, anchor.y);
      circle.setAttribute("cx", round(to.x)); circle.setAttribute("cy", round(to.y));
      label.setAttribute("x", round(to.x)); label.setAttribute("y", round(to.y));
      let line = leader;
      if (!line) { line = svg("path", { class: "sa-leader" }); g.prepend(line); }
      line.setAttribute("d", `M${round(from.x)} ${round(from.y)}L${round(to.x)} ${round(to.y)}`);
    }
  }

  /* After placement: every marker leader goes into one layer under all marker circles, so no
     leader line crosses another marker's number. */
  function stackMarkers(parent) {
    const markers = [...parent.querySelectorAll(":scope > .sa-marker")];
    parent.querySelector(":scope > .sa-marker-leaders")?.remove();
    if (!markers.length) return;
    const layer = svg("g", { class: "sa-marker-leaders" });
    markers[0].before(layer);
    for (const m of markers) for (const leader of m.querySelectorAll(":scope > .sa-leader")) {
      const copy = leader.cloneNode();
      layer.append(copy);
      leader.style.display = "none";
    }
  }

  let uid = 0;
  function mount(def) {
    uid += 1;
    const section = html("section");
    section.id = def.id;
    section.dataset.lesson = def.id;

    const sceneHost = html("div", "sa-canvas");
    const scene = new Scene(sceneHost, resolve(def.viewBox, { step: 0 }), def.title);
    scene.rotate = Boolean(def.compactRotate);
    scene.floorTile = def.floorTile ?? FLOOR_TILE;
    const status = html("div", "scene-state");
    const replay = html("button", "sa-replay", "↻ Replay step");
    replay.type = "button";
    replay.setAttribute("aria-label", "Replay this step's animation");
    replay.title = "Replay (R)";
    const pause = html("button", "sa-pause", "❚❚ Pause");
    pause.type = "button";
    pause.title = "Pause or resume the animation (Space)";
    pause.setAttribute("aria-pressed", String(clock.paused));
    pause.addEventListener("click", () => setPaused(!clock.paused));
    const tools = html("div", "sa-scene-tools");
    tools.append(replay, pause);
    sceneHost.append(tools, status);
    if (def.legend) {
      const legend = html("div", "sa-legend");
      for (const [label, color] of def.legend) {
        const item = html("span");
        const swatch = html("i");
        swatch.style.setProperty("--c", color);
        item.append(swatch, label);
        legend.append(item);
      }
      sceneHost.append(legend);
    }
    // On phones the explanation panel sits below the step rail; repeat the step text next to the diagram.
    const calloutList = html("ol", "sa-callouts");
    calloutList.setAttribute("aria-label", "Labels in the diagram");
    calloutList.hidden = true;
    sceneHost.append(calloutList);
    const caption = html("div", "sa-step-caption");
    caption.setAttribute("aria-hidden", "true");
    const captionTitle = html("strong");
    const captionText = html("span");
    caption.append(captionTitle, captionText);
    sceneHost.append(caption);

    const stepsEl = html("div");
    stepsEl.setAttribute("aria-label", def.title + " steps");
    const stepButtons = def.steps.map((step, index) => {
      const button = html("button");
      button.type = "button";
      button.append(html("small", null, String(index + 1)), step.name);
      button.addEventListener("click", () => select(index, true));
      stepsEl.append(button);
      return button;
    });

    const panel = html("div");
    const tag = html("p", "sa-tag");
    const title = html("h2");
    // The step text leads with one sentence; the rest of the explanation opens with "More", so the
    // panel reads at a glance and Next stays in reach. While closed, the rest is visually hidden but
    // still read by screen readers.
    const copy = html("p", "sa-copy");
    const lead = html("span", "sa-lead");
    const rest = html("span", "sa-rest");
    rest.id = `sa-rest-${(Scene.restSeq = (Scene.restSeq || 0) + 1)}`;
    copy.append(lead, rest);
    const more = html("button", "sa-more");
    more.type = "button";
    more.setAttribute("aria-expanded", "false");
    more.setAttribute("aria-controls", rest.id);
    more.setAttribute("aria-label", "Show full explanation");
    more.addEventListener("click", () => {
      const open = more.getAttribute("aria-expanded") !== "true";
      more.setAttribute("aria-expanded", String(open));
      panel.classList.toggle("sa-open", open);
      more.textContent = open ? "Less" : "More";
      more.setAttribute("aria-label", open ? "Show less" : "Show full explanation");
    });
    more.textContent = "More";
    const notice = html("div", "sa-notice");
    const noticeLabel = html("strong");
    const noticeText = html("span");
    notice.append(noticeLabel, noticeText);
    const toggleBox = html("div", "sa-toggles");
    panel.append(tag, title, copy, more, notice, toggleBox);

    const values = {};
    const toggleRows = (def.toggles ?? []).map((toggle) => {
      values[toggle.id] = toggle.options[0][0];
      const row = html("div", "sa-toggle");
      const label = html("span", null, toggle.label);
      label.id = `sa-${uid}-${toggle.id}`;
      const group = html("div");
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", label.id);
      const buttons = toggle.options.map(([value, text]) => {
        const button = html("button", null, text);
        button.type = "button";
        button.dataset.value = value;
        button.addEventListener("click", () => {
          values[toggle.id] = value;
          render(true);
        });
        group.append(button);
        return button;
      });
      row.append(label, group);
      toggleBox.append(row);
      return { toggle, row, buttons };
    });

    const readoutCard = html("div", "card lesson-state");
    readoutCard.append(html("h2", null, def.readoutTitle ?? "Live state"));
    const rows = html("dl", "state-rows");
    rows.setAttribute("role", "status");
    rows.setAttribute("aria-live", "polite");
    readoutCard.append(rows);
    const lastValues = new Map();

    const quizCards = (def.quiz ?? []).map((item, qIndex) => {
      const card = html("div", "card sa-quiz");
      card.append(html("h2", null, qIndex ? "Check yourself · 2" : "Check yourself"));
      const field = html("fieldset");
      const legend = html("legend", null, item.q);
      field.append(legend);
      const name = `sa-quiz-${uid}-${qIndex}`;
      const out = html("output");
      out.setAttribute("aria-live", "polite");
      // Show the options in a fixed per-question order, so the right answer is not always the first one.
      const shift = [...item.q].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % 9973, 7) % item.options.length;
      const shown = item.options.map((option, index) => [option, index]);
      shown.push(...shown.splice(0, shift));
      shown.forEach(([option, index]) => {
        const label = html("label");
        const input = html("input");
        input.type = "radio";
        input.name = name;
        input.value = String(index);
        input.addEventListener("change", () => {
          const right = index === item.answer;
          out.dataset.result = right ? "right" : "wrong";
          out.textContent = (right ? "Correct. " : "Not quite. ") + item.why;
        });
        label.append(input, html("span", null, option));
        field.append(label);
      });
      card.append(field, out);
      return card;
    });

    const sourcesCard = html("div", "card sa-sources");
    sourcesCard.append(html("h2", null, "Primary sources"));
    const list = html("ul");
    for (const [label, href] of def.sources ?? []) {
      const li = html("li");
      const a = html("a", null, label);
      a.href = href;
      a.rel = "noopener";
      li.append(a);
      list.append(li);
    }
    sourcesCard.append(list);

    let step = 0;
    const ctx = () => ({ step, ...values });

    function render(animate) {
      const c = ctx();
      const current = def.steps[step];
      tag.textContent = resolve(current.tag, c) ?? def.tag ?? "Step";
      title.textContent = resolve(current.title, c);
      const full = resolve(current.copy, c) ?? "";
      const cut = full.search(/[.!?](?=\s+[A-Z(“"])/);
      const first = cut > 0 && full.length > 160 ? full.slice(0, cut + 1) : full;
      lead.textContent = first;
      rest.textContent = full.slice(first.length);
      more.hidden = !rest.textContent;
      captionTitle.textContent = `Step ${step + 1} · ${title.textContent}`;
      captionText.textContent = copy.textContent;
      const note = resolve(current.note, c);
      notice.hidden = !note;
      if (note) {
        noticeLabel.textContent = note[0];
        noticeText.textContent = note[1];
      }
      for (const { toggle, row, buttons } of toggleRows) {
        row.hidden = Boolean(toggle.steps) && !toggle.steps.includes(step);
        buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.value === values[toggle.id])));
      }
      let box = def.viewBox;
      if (scene.narrow && def.compactViewBox) box = def.compactViewBox;
      else if (scene.narrow && def.compactRotate) {
        const [u0, v0, w, h] = String(resolve(def.viewBox, c)).split(/\s+/).map(Number);
        box = [v0 * ROT.u - 30, u0 * ROT.v - 20, h * ROT.u + 60, w * ROT.v + 40].map(Math.round).join(" ");
      }
      box = String(resolve(box, c));
      scene.declaredBox = box;
      scene.svgEl.setAttribute("viewBox", box);
      if (scene.compact) sceneHost.classList.add("sa-compact");
      else sceneHost.classList.remove("sa-compact");
      // View-box units per screen pixel, read from the drawing's real transform when it is on screen
      // (this also covers any height limit); estimated from the window when the lesson is hidden.
      const target = scene.compact ? LABEL_PX : DESK_PX;
      const minFor = (viewBox) => {
        const scale = sceneScale() || Math.max(240, window.innerWidth * (scene.compact ? 1 : 0.5) - 44) / Number(viewBox.split(/\s+/)[2]);
        return target / scale;
      };
      scene.minUnits = minFor(box);
      scene.box = scene.compact ? null : box.split(/\s+/).map(Number);
      scene.frame = box.split(/\s+/).map(Number); // the lesson's own frame, also on phones (card markers)
      scene.asMarker = new Set();
      const previous = scene.prev;
      // Fast clicking: finish whatever the last step was still doing before measuring, so moves never
      // stack up and the reader is never made to wait.
      scene.svgEl.getAnimations?.({ subtree: true }).forEach((a) => { if (a.id === "sa-move" || a.id === "sa-exit" || a.animationName === "sa-enter") a.finish(); });
      const flip = animate && !motion.matches && previous.size > 0 ? snapshotKeys() : null;
      // Later layout passes compare against the previous step too, so change highlights survive.
      const redraw = () => { scene.prev = previous; scene.render((painter) => def.draw(painter, c), animate); };
      scene.render((painter) => def.draw(painter, c), animate);
      // Wider screens: a callout box that would cover another label becomes a numbered marker
      // (its text goes to the list under the diagram). Repeat until no callout covers a label.
      if (!scene.compact) {
        for (let pass = 0; pass < 3; pass += 1) {
          const covering = coveringPills();
          if (!covering.length) break;
          covering.forEach((k) => scene.asMarker.add(k));
          redraw();
        }
      }

      // Phones: fit the drawing; if the view box had to grow, redraw with larger labels and fit
      // again (taller blocks can grow it once more, so repeat until it settles). Wider screens keep
      // the lesson's own view box: growing it there would shrink the drawing and enlarge every
      // callout again, which never settles.
      if (scene.compact) {
        for (let pass = 0; pass < 4; pass += 1) {
          const grown = fitCompact(box);
          if (!grown || minFor(grown) <= scene.minUnits * 1.01) break;
          scene.minUnits = minFor(grown) * 1.02;
          redraw();
        }
        fitCompact(box);
      }
      // Any width, after the final scale is known: a label that runs into another label (enlarged
      // labels in a small drawing) becomes a numbered marker. The later label gives way; repeat
      // until no two labels collide.
      for (let pass = 0; pass < 5; pass += 1) {
        const colliding = collidingLabels();
        if (!colliding.length) break;
        colliding.forEach((k) => scene.asMarker.add(k));
        redraw();
        if (scene.compact) fitCompact(box);
      }
      // The grid shares the final viewBox. Label passes and packet animation
      // only redraw the subject, so they cannot shift or duplicate the floor.
      if (scene.floorOrigin) window.SystemsAnatomyFloor.install(scene.svgEl, {
        origin: scene.floorOrigin, u: P(scene.floorTile, 0), v: P(0, scene.floorTile),
      });
      declutter(scene.svgEl, [...scene.layer.querySelectorAll(".sa-marker")], scene.restingPackets);
      stackMarkers(scene.layer);
      if (flip) settleMotion(flip);
      scene.drawnScale = sceneScale();
      // Outer outlines (block faces, sprite shells) scale with the stage: about 2.2 px when the
      // drawing is 823 px wide (a 1440 px window), never thinner than 1.3 px or wider than 2.8 px.
      // Written in view-box units (--sa-ow) because these strokes are not non-scaling.
      const unitPx = scene.drawnScale || target / scene.minUnits;
      const drawnWidth = scene.svgEl.getBoundingClientRect().width || window.innerWidth * 0.57;
      const outlinePx = Math.max(1.3, Math.min(2.8, 2.2 * drawnWidth / 823));
      if (unitPx > 0) scene.svgEl.style.setProperty("--sa-ow", String(Math.round(outlinePx / unitPx * 100) / 100));
      calloutList.replaceChildren(...scene.callouts.map(({ n, text, tone }) => {
        const li = html("li");
        li.dataset.tone = tone;
        li.append(html("b", null, String(n)), html("span", null, text));
        return li;
      }));
      calloutList.hidden = !scene.callouts.length;
      status.textContent = resolve(def.status, c) ?? "";
      const pairs = def.readouts(c);
      rows.replaceChildren(...pairs.map(([label, value, tone]) => {
        const line = html("div");
        const dd = html("dd", tone ? "sa-" + tone : null, value);
        line.append(html("dt", null, label), dd);
        if (animate && lastValues.has(label) && lastValues.get(label) !== value && !motion.matches) line.classList.add("sa-flash");
        return line;
      }));
      lastValues.clear();
      for (const [label, value] of pairs) lastValues.set(label, value);
    }

    // Step-to-step motion: remember where every keyed item sat on screen before the redraw.
    function snapshotKeys() {
      if (!scene.svgEl.checkVisibility?.() || !scene.svgEl.getBoundingClientRect().width) return null;
      const old = new Map();
      const toScene = sceneMapper();
      if (!toScene) return null;
      scene.layer.querySelectorAll("[data-key]").forEach((node) => {
        const b = node.getBoundingClientRect();
        if (b.width || b.height) old.set(node.dataset.key, { node, ...toScene(b) });
      });
      return old;
    }
    // Positions are compared in diagram units, not screen pixels, so a diagram that only grows or
    // shrinks on screen (a phone layout settling) does not make every item slide.
    function sceneMapper() {
      const m = scene.svgEl.getScreenCTM?.();
      if (!m) return null;
      const inv = m.inverse();
      return (b) => {
        const c = new DOMPoint(b.left + b.width / 2, b.top + b.height / 2).matrixTransform(inv);
        return { x: c.x, y: c.y, w: b.width / m.a, h: b.height / m.d };
      };
    }
    // After the final layout pass: items that moved slide from their old spot, and items that left
    // fade out as copies in the motion layer (cleared on the next step). Nothing here changes the
    // drawn markup, so replay and change checks see the same diagram.
    // Order, so the eye can follow one thing at a time: leaving items fade and lift first, then
    // kept items slide, then new items rise in one after another with a small settle.
    const MOTION = { exit: 360, move: 620, moveAt: 200, enter: 520, enterGap: 340, stagger: 70, staggerMax: 6 };
    function settleMotion(old) {
      const rect = scene.svgEl.getBoundingClientRect();
      const vb = scene.svgEl.viewBox.baseVal;
      if (!rect.width || !rect.height || !vb?.width) return;
      const toScene = sceneMapper();
      if (!toScene) return;
      const ease = "cubic-bezier(.65,0,.35,1)"; // ease in and out, like a hand moving a block
      const seen = new Set();
      const leaving = [...old.keys()].some((key) => !scene.layer.querySelector(`[data-key="${CSS.escape(key)}"]`));
      const moveAt = leaving ? MOTION.moveAt : 0;
      const moved = new Set();
      const movingAncestor = (node) => {
        for (let up = node.parentElement?.closest("[data-key]"); up; up = up.parentElement?.closest("[data-key]")) if (moved.has(up)) return true;
        return false;
      };
      scene.layer.querySelectorAll("[data-key]").forEach((node) => {
        seen.add(node.dataset.key);
        const was = old.get(node.dataset.key);
        if (!was || node.hasAttribute("transform") || movingAncestor(node)) return;
        const raw = node.getBoundingClientRect();
        if (!raw.width) return;
        const b = toScene(raw);
        // A big change in size is a different shape, not a move: let it glow in place.
        if (Math.abs(b.w - was.w) > Math.max(24, was.w * 0.35) || Math.abs(b.h - was.h) > Math.max(24, was.h * 0.35)) return;
        const dx = was.x - b.x;
        const dy = was.y - b.y;
        if (Math.hypot(dx, dy) < 2 || Math.hypot(dx, dy) > 700) return;
        moved.add(node);
        node.animate?.([{ transform: `translate(${round(dx)}px,${round(dy)}px)` }, { transform: "translate(0px,0px)" }], { duration: MOTION.move, delay: moveAt, easing: ease, fill: "backwards", id: "sa-move" });
      });
      // New items wait for the slide to get going, then rise in one after another.
      const enterAt = moved.size ? moveAt + MOTION.enterGap : leaving ? MOTION.moveAt : 0;
      let order = 0;
      scene.layer.querySelectorAll(".sa-new").forEach((node) => {
        if (node.parentElement?.closest(".sa-new")) return;
        node.style.setProperty("--sa-delay", enterAt + Math.min(order, MOTION.staggerMax) * MOTION.stagger + "ms");
        order += 1;
      });
      let ghosts = 0;
      for (const [key, was] of old) {
        if (seen.has(key) || ghosts >= 40) continue;
        const up = was.node.parentElement?.closest("[data-key]");
        if (up && !seen.has(up.dataset.key)) continue; // its parent fades out as a whole
        const ghost = was.node.cloneNode(true);
        for (const n of [ghost, ...ghost.querySelectorAll("*")]) {
          n.removeAttribute("data-key"); n.removeAttribute("data-sig"); n.removeAttribute("data-lk"); n.removeAttribute("id");
          n.classList?.remove("sa-changed", "sa-new");
        }
        // Animate a wrapper: a CSS transform on the copy itself would replace its own transform attribute.
        const shell = document.createElementNS(NS, "g");
        shell.setAttribute("pointer-events", "none");
        shell.append(ghost);
        scene.motionLayer.prepend(shell);
        ghosts += 1;
        const fade = shell.animate?.([{ opacity: 1, transform: "translate(0px,0px)" }, { opacity: 0, transform: `translate(0px,${round(-10)}px)` }], { duration: MOTION.exit, easing: "cubic-bezier(.65,0,.35,1)", fill: "forwards", id: "sa-exit" });
        if (fade) fade.onfinish = () => shell.remove();
        else shell.remove();
      }
    }

    // Label ids (data-lk) that must give way: a label whose shape overlaps an earlier label, a
    // label crossed by a wire drawn over it, and a callout whose leader line crosses a label.
    function collidingLabels() {
      const labels = [...scene.layer.querySelectorAll("text[data-lk]")];
      if (!labels.length) return [];
      // Measure resting positions, not where a step's entry animation currently has them.
      scene.svgEl.classList.add("sa-measuring");
      // Callouts, meters and sprite name pills collide by their whole box; other labels by the ink
      // of each text line.
      const box = (r) => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map(([px, py]) => new DOMPoint(px, py));
      const shapes = labels.map((t) => {
        const host = t.closest(".sa-namepill, .sa-pill, .sa-card, .sa-lift, .sa-block");
        const plate = host && !host.classList.contains("sa-block") && !host.classList.contains("sa-card") ? host.querySelector(":scope > rect") : null;
        if (plate) return { id: t.dataset.lk, host, quads: [box(plate.getBoundingClientRect())] };
        // A sprite's face label sits on a name plate: the plate is the label's shape.
        const back = t.previousElementSibling;
        if (back?.classList.contains("sa-plate")) {
          const ctm = back.getScreenCTM(), b = back.getBBox();
          if (ctm) return { id: t.dataset.lk, host, quads: [[[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]].map(([px, py]) => new DOMPoint(px, py).matrixTransform(ctm))] };
        }
        return { id: t.dataset.lk, host, quads: lineQuads({ querySelectorAll: () => [t] }, () => false).map(shrinkQuad) };
      });
      // Wire and leader segments in screen space. A callout's own leader never counts against it.
      const segments = wireSegments(scene.layer, "path.sa-wire, path.sa-leader");
      scene.svgEl.classList.remove("sa-measuring");
      const out = new Set(), kept = [];
      for (const shape of shapes) {
        if (!shape.quads.length) continue;
        if (kept.some((k) => k.id !== shape.id && k.quads.some((qa) => shape.quads.some((qb) => polygonsOverlap(qa, qb))))) { out.add(shape.id); continue; }
        kept.push(shape);
      }
      for (const shape of shapes) {
        for (const sg of segments) {
          if (sg.owner === shape.id) continue;
          // A segment drawn before the label's own block, callout or plate is hidden under it.
          if (shape.host && shape.host.compareDocumentPosition(sg.el) & Node.DOCUMENT_POSITION_PRECEDING) continue;
          if (shape.quads.some((q) => polygonsOverlap(q, [sg.a, sg.b]))) out.add(sg.owner ?? shape.id);
        }
      }
      return [...out];
    }

    // Callout boxes (keys) whose rectangle covers a label line or an earlier callout.
    function coveringPills() {
      const pills = [...scene.layer.querySelectorAll(".sa-pill")];
      if (!pills.length) return [];
      scene.svgEl.classList.add("sa-measuring");
      const quads = lineQuads(scene.svgEl, (t) => t.closest(".sa-pill") || t.closest(".sa-marker") || t.closest("g[aria-hidden]"));
      const rects = pills.map((g) => g.querySelector("rect").getBoundingClientRect());
      scene.svgEl.classList.remove("sa-measuring");
      const out = [], kept = [];
      for (const [i, g] of pills.entries()) {
        const r = rects[i];
        const box = { left: r.left + 2, right: r.right - 2, top: r.top + 2, bottom: r.bottom - 2 };
        const inBox = (p) => p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom;
        const samples = [];
        for (let i = 0; i <= 4; i += 1) for (let j = 0; j <= 2; j += 1) samples.push([box.left + (box.right - box.left) * i / 4, box.top + (box.bottom - box.top) * j / 2]);
        const hitsText = quads.some((q) => q.some(inBox) || inBox(new DOMPoint((q[0].x + q[2].x) / 2, (q[0].y + q[2].y) / 2)) || samples.some(([x, y]) => quadDistance(x, y, q) === 0));
        const hitsPill = kept.some((k) => k.left < box.right && k.right > box.left && k.top < box.bottom && k.bottom > box.top);
        if (hitsText || hitsPill) out.push(g.dataset.key);
        else kept.push(box);
      }
      return out.filter(Boolean);
    }

    function sceneScale() {
      if (!sceneHost.clientWidth) return 0;
      const ctm = scene.svgEl.getScreenCTM();
      return ctm && ctm.a > 0 ? Math.hypot(ctm.a, ctm.b) : 0;
    }

    // Grow the view box so no label or callout is clipped (never shrink below the base box).
    function fitCompact(base) {
      let bb;
      try { bb = scene.layer.getBBox(); } catch { return null; }
      if (!bb || !bb.width) return null;
      const [u, v, w, h] = base.split(/\s+/).map(Number);
      const x1 = Math.min(u, bb.x - 8), y1 = Math.min(v, bb.y - 8);
      const x2 = Math.max(u + w, bb.x + bb.width + 8), y2 = Math.max(v + h, bb.y + bb.height + 8);
      const fitted = [x1, y1, x2 - x1, y2 - y1].map(Math.round).join(" ");
      scene.svgEl.setAttribute("viewBox", fitted);
      return fitted;
    }

    function select(index, animate) {
      setPaused(false); // a new step always plays; Pause only holds the current one
      step = Math.max(0, Math.min(def.steps.length - 1, index));
      stepButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === step)));
      render(animate);
    }
    // Clickable objects in the drawing (block link:) jump to a step, optionally setting toggles.
    // A link to the step already shown (with no toggle change) would do nothing: draw it plain.
    scene.linkIsHere = (target) => (typeof target === "number" ? target === step + 1 : !target.set && target.step === step + 1);
    scene.linkName = (target) => {
      const n = typeof target === "number" ? target : target.step;
      return n && def.steps[n - 1] ? `step ${n}, ${def.steps[n - 1].name}` : null;
    };
    scene.onLink = (target) => {
      if (typeof target === "number") return stepButtons[Math.max(0, Math.min(stepButtons.length - 1, target - 1))]?.click();
      Object.assign(values, target.set ?? {});
      if (target.step) stepButtons[Math.max(0, Math.min(stepButtons.length - 1, target.step - 1))]?.click();
      else render(true);
    };

    replay.addEventListener("click", () => {
      setPaused(false);
      if (scene.before) scene.prev = scene.before;
      render(true);
    });

    // Layout modes from the drawing's own width: a narrow drawing uses the portrait layout, and any
    // single-column phone layout (or a narrow drawing) uses numbered markers.
    const modes = () => {
      if (def.plain) return { narrow: false, compact: false }; // a decorative drawing keeps its own layout
      const width = sceneHost.clientWidth || window.innerWidth;
      return { narrow: width < NARROW, compact: width < NARROW || phoneQuery.matches };
    };
    // Every render records the screen scale it drew at (scene.drawnScale). Redraw whenever the mode
    // or the real scale changes (width, a height limit, or the layout around it), so labels always
    // match what is on screen.
    const refit = () => {
      if (!sceneHost.clientWidth) return;
      const { narrow, compact } = modes();
      const scale = sceneScale();
      // A decorative drawing picks its own view from the window width, and a sidebar collapse can
      // leave the drawing's width, and so the scale, unchanged: compare the view it asks for too.
      const reframed = def.plain && String(resolve(def.viewBox, ctx())) !== scene.declaredBox;
      if (reframed || narrow !== scene.narrow || compact !== scene.compact || !scene.drawnScale || Math.abs(scale - scene.drawnScale) > scene.drawnScale * 0.01) {
        scene.narrow = narrow;
        scene.compact = compact;
        render(false);
      }
    };
    if ("ResizeObserver" in window) {
      // Refitting can resize the observed SVG. Let this notification finish before
      // writing the layout, so WebKit can deliver the next size change normally.
      const watcher = new ResizeObserver(() => requestAnimationFrame(refit));
      watcher.observe(sceneHost);
      watcher.observe(scene.svgEl);
    }
    phoneQuery.addEventListener("change", refit);

    Object.assign(scene, modes());
    select(0, false);
    return {
      id: def.id, title: def.title, goal: def.goal,
      scene: sceneHost, steps: stepsEl, panel, section,
      extras: [readoutCard, ...quizCards, sourcesCard],
      select, values, render,
    };
  }

  window.SystemsAnatomyScenes = { setPaused, isPaused: () => clock.paused, mount, declutter, stackMarkers, lineQuads, quadDistance, shrinkQuad, quadPoints, P, iso, place, SPRITES, lessons: {} };
})();
