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
      const size = fs * this.fs;
      if (label && h >= size * 0.9) {
        const [cx, cy] = P(x + w / 2, y + d, z + h / 2);
        const lines = Array.isArray(label) ? label : [label];
        const t = svg("text", { class: "sa-face-text", transform: `matrix(${COS},0.5,0,1,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": size }, g);
        lines.forEach((line, index) => {
          svg("tspan", { x: 0, y: round((index - (lines.length - 1) / 2) * size * 1.15 + size * 0.36) }, t).textContent = line;
        });
      }
      if (top) {
        const [cx, cy] = P(x + w / 2, y + d / 2, z + h);
        const t = svg("text", { class: "sa-face-text on-top", transform: `matrix(${COS},0.5,${-COS},0.5,${round(cx)},${round(cy)})`, "text-anchor": "middle", "font-size": size * 0.9 }, g);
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
      if (label) svg("text", { class: "sa-zone-label", x: round(u1 + 12), y: round(v2 - 10), "font-size": 14 * this.fs }, g).textContent = label;
      return g;
    }

    zone({ key, x, y, w, d, z = 0, tone, label, sig }) {
      [x, y] = this.mapBox(x, y, w, d);
      const g = this.group(key, sig ?? [tone, label].join("|"));
      svg("polygon", { class: "sa-zone", "data-tone": tone, points: points([P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)]) }, g);
      if (label) {
        const [lx, ly] = P(x + 10, y + d - 12, z);
        const t = svg("text", { class: "sa-zone-label", transform: `matrix(${COS},0.5,${-COS},0.5,${round(lx)},${round(ly)})`, "font-size": 15 * this.fs }, g);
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

    caption({ key, at, text, tone, fs = 15, anchor = "middle", sig }) {
      const [x, y] = this.mapAt(at);
      const t = this.keyed(svg("text", { class: "sa-caption", "data-tone": tone, x: round(x), y: round(y), "font-size": fs * this.fs, "text-anchor": anchor }, this.g), key, sig ?? [tone, text].join("|"));
      t.textContent = text;
      return t;
    }

    lock({ key, at, tone, sig }) {
      const [x, y] = this.mapAt(at);
      const s = this.fs;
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
      svg("rect", { x: round(x), y: round(y), width: round(Math.max(w, 1)), height: round(h), rx: 4 }, g);
      if (text) {
        const t = svg("text", { x: round(x + 8 * this.fs), y: round(y + h / 2), "font-size": fs * this.fs }, g);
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
      for (const travel of painter.travels) this.run(travel, animate && !motion.matches);
    }
    run({ path, tone, label, delay, duration, keep, r }, animate) {
      const route = svg("path", { d: path.map((p, i) => (i ? "L" : "M") + P(...p).map(round).join(" ")).join(""), fill: "none", stroke: "none" }, this.motionLayer);
      const dot = svg("g", {}, this.motionLayer);
      svg("circle", { class: "sa-packet", "data-tone": tone, r }, dot);
      if (label) svg("text", { class: "sa-packet-label", "font-size": 11 * (this.compact ? 1.3 : 1) }, dot).textContent = label;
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
        box = [v0 * ROT.u - 90, u0 * ROT.v - 20, h * ROT.u + 180, w * ROT.v + 40].map(Math.round).join(" ");
      }
      scene.svgEl.setAttribute("viewBox", resolve(box, c));
      scene.render((painter) => def.draw(painter, c), animate);
      if (scene.compact) fitCompact(String(resolve(box, c)));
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
      try { bb = scene.layer.getBBox(); } catch { return; }
      if (!bb || !bb.width) return;
      const [u, v, w, h] = base.split(/\s+/).map(Number);
      const x1 = Math.min(u, bb.x - 8), y1 = Math.min(v, bb.y - 8);
      const x2 = Math.max(u + w, bb.x + bb.width + 8), y2 = Math.max(v + h, bb.y + bb.height + 8);
      scene.svgEl.setAttribute("viewBox", [x1, y1, x2 - x1, y2 - y1].map(Math.round).join(" "));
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
      new ResizeObserver(([entry]) => {
        const compact = entry.contentRect.width > 0 && entry.contentRect.width < 560;
        if (compact !== scene.compact) {
          scene.compact = compact;
          render(false);
        }
      }).observe(sceneHost);
    }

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
