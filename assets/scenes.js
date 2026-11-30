/* Systems Anatomy · scene engine for interactive lessons.
   Draws original isometric SVG scenes at runtime. Each lesson is data:
   steps, optional toggles, a draw function, live readouts, a self-test and sources.
   Classic script (no modules) so index.html also works from file://. */
(() => {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const COS = 0.8660254;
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
  const phoneQuery = matchMedia("(max-width: 600px)");
  // Minimum label size on phones. Face labels are drawn through an isometric matrix whose
  // area scale is 0.866, so 13.5 px of font size renders at about 12.6 px.
  const LABEL_PX = 13.5;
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
      this.compact = scene.compact;
      this.rot = scene.compact && scene.rotate;
      // On phones every label is drawn at least this many view-box units tall (about 12 px on screen).
      this.min = scene.compact ? scene.minUnits || 0 : 0;
      this.callouts = [];
    }
    sz(fs) { return this.compact ? Math.max(fs * this.fs, this.min) : fs; }
    /* Some label classes have a CSS font size for desktop; on phones an inline size wins. */
    phoneSize(node, fs) { if (this.compact) node.style.fontSize = this.sz(fs) + "px"; return node; }
    /* Phones: wrap a label into lines that fit a given width at a given size. */
    wrap(lines, size, width) {
      if (!this.compact) return lines;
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
    keyed(node, key, sig) {
      if (key) { node.dataset.key = key; node.dataset.sig = sig ?? ""; }
      return node;
    }
    group(key, sig) { return this.keyed(svg("g", {}, this.g), key, sig); }
    at(x, y, z = 0) { return P(x, y, z); }

    block({ key, x, y, z = 0, w, d, h, tone = "base", dim = false, label, top, fs = 16, sig, parent }) {
      [x, y] = this.mapBox(x, y, w, d);
      const g = this.keyed(svg("g", { class: "sa-block", "data-tone": tone, "data-dim": dim ? "true" : null }, parent ?? this.g), key, sig ?? [tone, dim, label, top, h].join("|"));
      const A = P(x, y, z + h), B = P(x + w, y, z + h), C = P(x + w, y + d, z + h), D = P(x, y + d, z + h);
      const Bb = P(x + w, y, z), Cb = P(x + w, y + d, z), Db = P(x, y + d, z);
      svg("polygon", { class: "sa-face sa-left", points: points([D, C, Cb, Db]) }, g);
      svg("polygon", { class: "sa-face sa-right", points: points([C, B, Bb, Cb]) }, g);
      svg("polygon", { class: "sa-face sa-top", points: points([A, B, C, D]) }, g);
      const size = this.sz(fs);
      if (label && (this.compact || h >= size * 0.9)) {
        const [cx, cy] = P(x + w / 2, y + d, z + h / 2);
        const lines = this.wrap(Array.isArray(label) ? label : [label], size, w + d * 0.4);
        const t = svg("text", { class: "sa-face-text", transform: `matrix(${COS},0.5,0,1,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": size }, g);
        lines.forEach((line, index) => {
          svg("tspan", { x: 0, y: round((index - (lines.length - 1) / 2) * size * 1.15 + size * 0.36) }, t).textContent = line;
        });
      }
      if (top) {
        const [cx, cy] = P(x + w / 2, y + d / 2, z + h);
        const t = svg("text", { class: "sa-face-text on-top", transform: `matrix(${COS},0.5,${-COS},0.5,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": this.compact ? size : size * 0.9 }, g);
        t.setAttribute("y", round(size * 0.32));
        t.textContent = top;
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
      if (label) this.phoneSize(svg("text", { class: "sa-zone-label", x: round(u1 + 12), y: round(v2 - 10), "font-size": this.sz(14) }, g), 14).textContent = label;
      return g;
    }

    zone({ key, x, y, w, d, z = 0, tone, label, sig }) {
      [x, y] = this.mapBox(x, y, w, d);
      const g = this.group(key, sig ?? [tone, label].join("|"));
      svg("polygon", { class: "sa-zone", "data-tone": tone, points: points([P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)]) }, g);
      if (label) {
        const [lx, ly] = P(x + 10, y + d - 12, z);
        const t = this.phoneSize(svg("text", { class: "sa-zone-label", transform: `matrix(${COS},0.5,${-COS},0.5,${round(lx)},${round(ly)})`, "font-size": this.sz(15) }, g), 15);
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
      if (this.compact) return this.marker({ key, at, dx, dy, lines, tone, sig, leader });
      const size = fs * this.fs;
      const width = Math.max(...lines.map((l) => l.length)) * size * 0.61 + size * 1.4;
      const height = lines.length * size * 1.25 + size * 0.75;
      const [ax, ay] = this.mapAt(at);
      let cx = ax + dx;
      if (anchor === "start") cx += width / 2;
      if (anchor === "end") cx -= width / 2;
      const cy = ay + dy;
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
      const t = svg("text", { "font-size": size }, g);
      lines.forEach((line, index) => {
        svg("tspan", { x: round(cx), y: round(cy + (index - (lines.length - 1) / 2) * size * 1.25) }, t).textContent = line;
      });
      return g;
    }

    /* Phones: a numbered marker in the scene; its text goes to the list under the diagram. */
    marker({ key, at, dx = 0, dy = 0, lines, tone = "dark", sig, leader = true }) {
      const n = this.callouts.length + 1;
      this.callouts.push({ n, text: lines.join(" · "), tone });
      const [ax, ay] = this.mapAt(at);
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
      if (this.compact && text.length > 18) return this.marker({ key, at, lines: [text], tone: tone === "stop" ? "stop" : tone === "kv" ? "kv" : tone === "pass" ? "pass" : "light", sig, leader: false });
      const [x, y] = this.mapAt(at);
      const t = this.keyed(svg("text", { class: "sa-caption", "data-tone": tone, x: round(x), y: round(y), "font-size": this.sz(fs), "text-anchor": anchor }, this.g), key, sig ?? [tone, text].join("|"));
      this.phoneSize(t, fs);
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
      if (this.compact && text) h = Math.max(h, this.min * 1.4);
      svg("rect", { x: round(x), y: round(y), width: round(Math.max(w, 1)), height: round(h), rx: 4 }, g);
      if (text) {
        const t = svg("text", { x: round(x + 8 * this.fs), y: round(y + h / 2), "font-size": this.sz(fs) }, g);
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
      this.layer = svg("g", {}, this.svgEl);
      this.motionLayer = svg("g", { "aria-hidden": "true" }, this.svgEl);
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
      for (const travel of painter.travels) this.run(travel, animate && !motion.matches);
    }
    run({ path, tone, label, delay, duration, keep, r }, animate) {
      const route = svg("path", { d: path.map((p, i) => (i ? "L" : "M") + P(...p).map(round).join(" ")).join(""), fill: "none", stroke: "none" }, this.motionLayer);
      const dot = svg("g", {}, this.motionLayer);
      svg("circle", { class: "sa-packet", "data-tone": tone, r }, dot);
      if (label) {
        const t = svg("text", { class: "sa-packet-label", "font-size": 11 }, dot);
        if (this.compact) t.style.fontSize = Math.max(14, this.minUnits || 0) + "px";
        t.textContent = label;
      }
      if (label && this.compact) dot.querySelector("circle").setAttribute("r", Math.max(r, (this.minUnits || 0) * 1.1));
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
      const start = performance.now() + delay;
      const tick = (now) => {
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

  let uid = 0;
  function mount(def) {
    uid += 1;
    const section = html("section");
    section.id = def.id;
    section.dataset.lesson = def.id;

    const sceneHost = html("div", "sa-canvas");
    const scene = new Scene(sceneHost, resolve(def.viewBox, { step: 0 }), def.title);
    scene.rotate = Boolean(def.compactRotate);
    const status = html("div", "scene-state");
    const replay = html("button", "sa-replay", "↻ Replay step");
    replay.type = "button";
    replay.setAttribute("aria-label", "Replay this step's animation");
    sceneHost.append(replay, status);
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
      if (scene.compact && def.compactViewBox) box = def.compactViewBox;
      else if (scene.compact && def.compactRotate) {
        const [u0, v0, w, h] = String(resolve(def.viewBox, c)).split(/\s+/).map(Number);
        box = [v0 * ROT.u - 30, u0 * ROT.v - 20, h * ROT.u + 60, w * ROT.v + 40].map(Math.round).join(" ");
      }
      box = String(resolve(box, c));
      scene.svgEl.setAttribute("viewBox", box);
      if (scene.compact) sceneHost.classList.add("sa-compact");
      else sceneHost.classList.remove("sa-compact");
      // View-box units per screen pixel, read from the drawing's real transform when it is on screen
      // (this also covers any height limit); estimated from the window when the lesson is hidden.
      const minFor = (viewBox) => {
        const ctm = sceneHost.clientWidth ? scene.svgEl.getScreenCTM() : null;
        const scale = ctm && ctm.a > 0 ? Math.hypot(ctm.a, ctm.b) : Math.max(240, window.innerWidth - 44) / Number(viewBox.split(/\s+/)[2]);
        return LABEL_PX / scale;
      };
      scene.drawnWidth = sceneHost.clientWidth;
      scene.minUnits = scene.compact ? minFor(box) : 0;
      scene.render((painter) => def.draw(painter, c), animate);
      if (scene.compact) {
        // Fit the drawing; if the view box had to grow, redraw once with larger labels, then fit again.
        const grown = fitCompact(box);
        if (grown && minFor(grown) > scene.minUnits * 1.04) {
          scene.minUnits = minFor(grown);
          scene.render((painter) => def.draw(painter, c), animate);
          fitCompact(box);
        }
      }
      calloutList.replaceChildren(...(scene.compact ? scene.callouts : []).map(({ n, text, tone }) => {
        const li = html("li");
        li.dataset.tone = tone;
        li.append(html("b", null, String(n)), html("span", null, text));
        return li;
      }));
      calloutList.hidden = !scene.compact || !scene.callouts.length;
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

    // On phones, grow the view box so no callout is clipped (never shrink below the base box).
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
      step = Math.max(0, Math.min(def.steps.length - 1, index));
      stepButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === step)));
      render(animate);
    }

    replay.addEventListener("click", () => {
      if (scene.before) scene.prev = scene.before;
      render(true);
    });

    if ("ResizeObserver" in window) {
      // Every render records the width it drew at (scene.drawnWidth). A compact scene is redrawn
      // whenever its width differs from that, so label sizes always match the current scale.
      // Height-only changes are ignored.
      new ResizeObserver(([entry]) => {
        const width = Math.round(entry.contentRect.width);
        if (!width) return;
        const compact = width < 560;
        if (compact !== scene.compact || (compact && width !== Math.round(scene.drawnWidth || 0))) {
          scene.compact = compact;
          render(false);
        }
      }).observe(sceneHost);
    }

    scene.compact = phoneQuery.matches;
    select(0, false);
    return {
      id: def.id, title: def.title, goal: def.goal,
      scene: sceneHost, steps: stepsEl, panel, section,
      extras: [readoutCard, ...quizCards, sourcesCard],
      select, values, render,
    };
  }

  window.SystemsAnatomyScenes = { mount, P, iso, place, lessons: {} };
})();
