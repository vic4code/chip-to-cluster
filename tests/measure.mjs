// Shared in-page measurements for the readability checks (run with page.evaluate).
// Returns the smallest rendered label in a lesson's diagram, and any overlapping markers.
export function measureLesson(id) {
  const cell = document.querySelector(`#${id} .visual-cell`);
  if (!cell) return null;
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    for (let n = el; n && n !== cell; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    }
    return true;
  };
  const rendered = (t) => {
    const m = (t.tagName === "tspan" ? t.parentNode : t).getScreenCTM();
    return parseFloat(getComputedStyle(t).fontSize) * Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
  };
  let min = Infinity, minText = "";
  for (const t of cell.querySelectorAll("svg text, svg tspan")) {
    if (t.children.length || !t.textContent.trim() || !shown(t)) continue;
    if (t.closest("g[aria-hidden]")) continue; // in-flight packet labels are checked separately
    const px = rendered(t);
    if (px < min) { min = px; minText = t.textContent.trim().slice(0, 40); }
  }
  // Markers: numbered circles must not cover each other or a visible label.
  const markers = [...cell.querySelectorAll("svg .sa-marker")].filter((g) => shown(g) && !g.closest("g[aria-hidden]")).map((g) => {
    const c = g.querySelector("circle").getBoundingClientRect();
    return { n: g.querySelector("text").textContent, x: c.x + c.width / 2, y: c.y + c.height / 2, r: c.width / 2, box: c, g };
  });
  const overlaps = [];
  for (let i = 0; i < markers.length; i += 1) for (let j = i + 1; j < markers.length; j += 1) {
    const a = markers[i], b = markers[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < a.r + b.r - 0.5) overlaps.push(`markers ${a.n}&${b.n} (${Math.round((a.r + b.r - d) / Math.min(a.r, b.r) * 50)}%)`);
  }
  // A marker covers a label when a text line passes through the inner part of its circle
  // (lines measured as their real, possibly slanted, shape).
  const S = window.SystemsAnatomyScenes;
  for (const svgEl of cell.querySelectorAll("svg")) {
    const lines = [];
    for (const t of svgEl.querySelectorAll("text")) {
      if (t.closest(".sa-marker") || t.closest("g[aria-hidden]") || !t.textContent.trim() || !shown(t)) continue;
      const before = lines.length;
      lines.push(...S.lineQuads({ querySelectorAll: () => [t] }, () => false).map((q) => [q, t.textContent.trim().slice(0, 24)]));
      if (lines.length === before) continue;
    }
    for (const m of markers) {
      if (!svgEl.contains(m.g)) continue;
      for (const [q, text] of lines) if (S.quadDistance(m.x, m.y, q) < m.r * 0.55) { overlaps.push(`marker ${m.n} covers "${text}"`); break; }
    }
  }
  // Anything painted over a marker's number (a wire, a leader, a later shape or an HTML badge).
  for (const m of markers) {
    const hit = document.elementFromPoint(m.x, m.y);
    // Only things inside the lesson's diagram count (the page's sticky bar can pass over while scrolling).
    if (hit && cell.contains(hit) && !m.g.contains(hit) && !hit.closest("g[aria-hidden]")) overlaps.push(`marker ${m.n} painted over by ${hit.tagName.toLowerCase()}${hit.className?.baseVal ? "." + hit.className.baseVal.split(" ")[0] : hit.className ? "." + String(hit.className).split(" ")[0] : ""}`);
  }
  // A packet resting on a marker hides its number.
  // Continuous-traffic packets (.sa-flow) never rest, so only resting packets are checked.
  for (const dot of cell.querySelectorAll("svg g[aria-hidden] .sa-packet:not(.sa-flow)")) {
    const c = dot.getBoundingClientRect();
    if (!c.width || Number(getComputedStyle(dot.parentNode).opacity) === 0) continue;
    const x = c.x + c.width / 2, y = c.y + c.height / 2, r = c.width / 2;
    for (const m of markers) if (Math.hypot(m.x - x, m.y - y) < (m.r + r) * 0.8) overlaps.push(`packet covers marker ${m.n}`);
  }
  // Labels cut off by the canvas (the nearest box that clips its contents).
  const clipped = [];
  for (const svgEl of cell.querySelectorAll("svg")) {
    let clip = svgEl.parentElement;
    while (clip && clip !== cell && getComputedStyle(clip).overflow === "visible") clip = clip.parentElement;
    const frame = (clip ?? cell).getBoundingClientRect();
    for (const t of svgEl.querySelectorAll("text")) {
      if (t.closest("g[aria-hidden]") || !t.textContent.trim() || !shown(t)) continue;
      const r = t.getBoundingClientRect();
      const out = Math.max(frame.left - r.left, r.right - frame.right, frame.top - r.top, r.bottom - frame.bottom);
      if (out > 2) clipped.push(`"${t.textContent.trim().slice(0, 24)}" cut off by ${Math.round(out)} px`);
    }
  }
  // Block labels must stay on their own face (a label spilling over the edge runs into the next object).
  const spills = [];
  for (const t of cell.querySelectorAll(".sa-block > .sa-face-text:not(.on-top)")) {
    if (!shown(t)) continue;
    const face = t.parentNode.querySelector(".sa-left").getBoundingClientRect();
    const r = t.getBoundingClientRect();
    const out = Math.max(face.left - r.left, r.right - face.right, face.top - r.top, r.bottom - face.bottom);
    if (out > 3) spills.push(`"${t.textContent.trim().slice(0, 24)}" spills ${Math.round(out)} px`);
  }
  // Labels running into other labels (scene-engine drawings; the hand-drawn lessons 07, 08 and 10 overlap some labels on purpose).
  const collisions = [];
  for (const svgEl of cell.querySelectorAll("svg.sa-svg")) {
    const items = [];
    for (const t of svgEl.querySelectorAll("text")) {
      if (t.closest(".sa-marker") || t.closest("g[aria-hidden]") || !t.textContent.trim() || !shown(t)) continue;
      for (const q of S.lineQuads({ querySelectorAll: () => [t] }, () => false)) items.push({ q: S.shrinkQuad(q), t });
    }
    for (let i = 0; i < items.length; i += 1) for (let j = i + 1; j < items.length; j += 1) {
      const a = items[i], b = items[j];
      if (a.t === b.t) continue;
      if (S.quadPoints(a.q).some((p) => S.quadDistance(p.x, p.y, b.q) === 0) || S.quadPoints(b.q).some((p) => S.quadDistance(p.x, p.y, a.q) === 0))
        collisions.push(`"${a.t.textContent.trim().slice(0, 20)}" runs into "${b.t.textContent.trim().slice(0, 20)}"`);
    }
  }
  return { min: Math.round(min * 100) / 100, minText, markers: markers.length, overlaps: [...overlaps, ...new Set(collisions)], spills: [...spills, ...clipped] };
}
