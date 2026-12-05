/* Systems Anatomy · scene engine for interactive lessons.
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
  // Single-column phone layout (index.html uses the same 680 px breakpoint).
  const phoneQuery = matchMedia("(max-width: 680px)");
  // Minimum label size. Face labels are drawn through an isometric matrix whose area scale is
  // 0.866, so 13.5 px of font size renders at about 12.6 px on phones, and 12.4 px at about 11.5 px
  // on wider screens, where the drawing is larger and labels stay in place.
  const LABEL_PX = 13.5;
  const DESK_PX = 12.4;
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

  /* Painter: drawing helpers bound to one render pass. */
  class Painter {
    constructor(group, scene) {
      this.g = group;
      this.scene = scene;
      this.fs = scene.compact ? 1.32 : 1;
      this.travels = [];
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

    block({ key, x, y, z = 0, w, d, h, tone = "base", dim = false, label, top, fs = 16, sig, parent }) {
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
    area({ key, u1, v1, u2, v2, tone, label, sig }) {
      if (this.rot) {
        const [a, b] = this.mapUV(u1, v1), [c2, d2] = this.mapUV(u2, v2);
        [u1, v1, u2, v2] = [Math.min(a, c2), Math.min(b, d2), Math.max(a, c2), Math.max(b, d2)];
      }
      const g = this.group(key, sig ?? [tone, label].join("|"));
      const c = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].map(([u, v]) => P(...iso(u, v)));
      svg("polygon", { class: "sa-zone", "data-tone": tone, points: points(c) }, g);
      if (label && this.asMarker(key && key + "-label")) this.marker({ key: key + "-label", xy: [u1 + 12 + this.min, v2 - 10 - this.min * 0.4], lines: [label], tone: "light", leader: false });
      else if (label) this.tag(this.phoneSize(svg("text", { class: "sa-zone-label", x: round(u1 + 12), y: round(v2 - 10), "font-size": this.sz(14) }, g), 14, 15), key && key + "-label").textContent = label;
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
      svg("rect", { x: round(cx - width / 2), y: round(cy - height / 2), width: round(width), height: round(height), rx: round(size * 0.45) }, g);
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
  }

  class Scene {
    constructor(host, viewBox, title) {
      this.host = host;
      this.svgEl = svg("svg", { class: "sa-svg", viewBox, role: "img", "aria-label": title });
      // Each lesson has its own paint server so a hidden lesson cannot mask the active face.
      const hatchId = "sa-hatch-" + uid;
      const defs = svg("defs", {}, this.svgEl);
      const hatch = svg("pattern", { id: hatchId, width: 9, height: 9, patternUnits: "userSpaceOnUse", patternTransform: "rotate(30)" }, defs);
      svg("rect", { width: 9, height: 9, fill: "#c3523e" }, hatch);
      svg("path", { d: "M0 0V9", stroke: "#fff2df", "stroke-width": 3 }, hatch);
      this.svgEl.style.setProperty("--active-face", "url(#" + hatchId + ")");
      this.layer = svg("g", {}, this.svgEl);
      this.motionLayer = svg("g", { class: "sa-motion", "aria-hidden": "true" }, this.svgEl);
      host.append(this.svgEl);
      this.prev = new Map();
      this.frames = new Set();
      this.compact = false;
    }
    cancel() {
      for (const frame of this.frames) cancelAnimationFrame(frame);
      this.frames.clear();
      this.motionLayer.replaceChildren();
    }
    render(draw, animate) {
      this.cancel();
      const group = svg("g");
      const painter = new Painter(group, this);
      draw(painter);
      this.floorOrigin = painter.footprint?.corner;
      // Numbered markers go on top of everything drawn after them (wires, leaders, later blocks).
      group.append(...group.querySelectorAll(".sa-marker"));
      this.layer.replaceWith(group);
      this.layer = group;
      const next = new Map();
      const highlight = animate && !motion.matches && this.prev.size > 0;
      group.querySelectorAll("[data-key]").forEach((node) => {
        next.set(node.dataset.key, node.dataset.sig);
        if (highlight && this.prev.get(node.dataset.key) !== node.dataset.sig) node.classList.add("sa-changed");
      });
      this.before = this.prev;
      this.prev = next;
      this.callouts = painter.callouts;
      this.restingPackets = [];
      for (const travel of painter.travels) this.run(travel, animate && !motion.matches);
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
        else if (!keep) dot.remove();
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
     so it serves both the scene engine and the hand-drawn scenes in lessons 01–04. Each marker keeps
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
    const copy = html("p");
    const notice = html("div", "sa-notice");
    const noticeLabel = html("strong");
    const noticeText = html("span");
    notice.append(noticeLabel, noticeText);
    const toggleBox = html("div", "sa-toggles");
    panel.append(tag, title, copy, notice, toggleBox);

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
      item.options.forEach((option, index) => {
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
      copy.textContent = resolve(current.copy, c);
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
      scene.asMarker = new Set();
      const previous = scene.prev;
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
      scene.drawnScale = sceneScale();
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

    // Label ids (data-lk) of labels whose text runs into an earlier label's text.
    function collidingLabels() {
      const labels = [...scene.layer.querySelectorAll("text[data-lk]")];
      if (labels.length < 2) return [];
      // Measure resting positions, not where a step's entry animation currently has them.
      scene.svgEl.classList.add("sa-measuring");
      const shapes = labels.map((t) => ({ id: t.dataset.lk, quads: lineQuads({ querySelectorAll: () => [t] }, () => false).map(shrinkQuad) }));
      scene.svgEl.classList.remove("sa-measuring");
      const hit = (a, b) => a.some((qa) => b.some((qb) => quadPoints(qa).some((p) => quadDistance(p.x, p.y, qb) === 0) || quadPoints(qb).some((p) => quadDistance(p.x, p.y, qa) === 0)));
      const out = new Set(), kept = [];
      for (const shape of shapes) {
        if (!shape.quads.length) continue;
        if (kept.some((k) => k.id !== shape.id && hit(k.quads, shape.quads))) out.add(shape.id);
        else kept.push(shape);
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

    replay.addEventListener("click", () => {
      setPaused(false);
      if (scene.before) scene.prev = scene.before;
      render(true);
    });

    // Layout modes from the drawing's own width: a narrow drawing uses the portrait layout, and any
    // single-column phone layout (or a narrow drawing) uses numbered markers.
    const modes = () => {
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
      if (narrow !== scene.narrow || compact !== scene.compact || !scene.drawnScale || Math.abs(scale - scene.drawnScale) > scene.drawnScale * 0.01) {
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

  window.SystemsAnatomyScenes = { setPaused, isPaused: () => clock.paused, mount, declutter, stackMarkers, lineQuads, quadDistance, shrinkQuad, quadPoints, P, iso, place, lessons: {} };
})();
