/* A ground plane in the drawing's own coordinates. u and v are the two
   projected sides of one floor tile, origin is a point touching the floor. */
(() => {
  const ns = "http://www.w3.org/2000/svg";
  const floors = new WeakMap();
  let nextId = 0;

  function element(name, attributes) {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }

  // Each whole-number coordinate is one grid line. Intersect it with the
  // four edges of the floor to bound the painted path.
  function lineFamily(corners, origin, along, across) {
    const cross = (x, y) => along[0] * y - along[1] * x;
    const spacing = cross(...across);
    const offsets = corners.map(([x, y]) => cross(x - origin[0], y - origin[1]) / spacing);
    const first = Math.ceil(Math.min(...offsets));
    const last = Math.floor(Math.max(...offsets));
    const lines = [];
    for (let n = first; n <= last; n++) {
      const ends = [];
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        if ((offsets[i] < n) === (offsets[j] < n)) continue;
        const fraction = (n - offsets[i]) / (offsets[j] - offsets[i]);
        const [x, y] = corners[i].map((a, k) => a + fraction * (corners[j][k] - a));
        ends.push(x.toFixed(2) + " " + y.toFixed(2));
      }
      if (ends.length === 2) lines.push("M" + ends.join("L"));
    }
    return lines.join("");
  }

  function install(svg, {origin, u, v}) {
    let floor = floors.get(svg);
    if (!floor) {
      const id = "scene-floor-fade-" + ++nextId;
      const group = element("g", {class: "scene-floor", "aria-hidden": "true", "pointer-events": "none"});
      const defs = element("defs", {});
      const fade = element("radialGradient", {id});
      for (const [offset, opacity] of [["0%", 0.95], ["57%", 0.8], ["100%", 0]]) {
        fade.append(element("stop", {offset, "stop-color": "#cfc4b3", "stop-opacity": opacity}));
      }
      defs.append(fade);
      const path = element("path", {fill: "none", stroke: "url(#" + id + ")", "stroke-width": 1, "vector-effect": "non-scaling-stroke"});
      group.append(defs, path);
      svg.prepend(group);
      floor = {path};
      floors.set(svg, floor);
    }
    const {x, y, width, height} = svg.viewBox.baseVal;
    const coordinates = [x, y, width, height, ...origin, ...u, ...v].join(" ");
    if (floor.coordinates === coordinates) return;
    // Leave visible ground around the outer feet. The card clips the faded
    // margin, while labels and animation bounds still use the artwork layer.
    const left = x - width * 0.12, right = x + width * 1.12;
    const top = y - height * 0.2, bottom = y + height * 1.2;
    const corners = [[left, top], [right, top], [right, bottom], [left, bottom]];
    floor.path.setAttribute("d", lineFamily(corners, origin, u, v) + lineFamily(corners, origin, v, u));
    floor.coordinates = coordinates;
  }

  window.SystemsAnatomyFloor = {install};
})();
