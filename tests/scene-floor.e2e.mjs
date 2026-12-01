// Checks the rendered floor against physical features of the artwork, including a live resize.
// Run with node tests/scene-floor.e2e.mjs [site-url], optionally with COURSE_BROWSER=webkit.
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {chromium, webkit} from "playwright";
import {serve} from "./serve.mjs";

const server = process.argv[2] ? null : await serve(fileURLToPath(new URL("..", import.meta.url)));
const base = process.argv[2] || `http://127.0.0.1:${server.address().port}/`;
const browser = await (process.env.COURSE_BROWSER === "webkit" ? webkit : chromium).launch();

// Rounded feet have a vertically symmetric footprint. In the baked axonometric artwork
// their bottom-face center is half the extrusion height below the silhouette's center.
function contacts(svg, {foot, block}) {
  const floor = svg.querySelector(".scene-floor path");
  if (!floor) throw new Error("No floor drawn");
  const coordinates = (path) => [...path.getAttribute("d").matchAll(/[ML](-?[\d.]+)[ ,]+(-?[\d.]+)/g)]
    .map((m) => new DOMPoint(Number(m[1]), Number(m[2])));
  const edges = (points) => points.map((p, i) => [p, points[(i + 1) % points.length]]);
  let support, axes;
  if (foot !== undefined) {
    const outline = svg.querySelectorAll(".iso-solid .iso-fill")[foot];
    const bounds = outline.getBBox();
    const verticals = edges(coordinates(outline)).filter(([a, b]) => Math.abs(b.x - a.x) < 0.02);
    const height = Math.max(...verticals.map(([a, b]) => Math.abs(b.y - a.y)));
    support = new DOMPoint(bounds.x + bounds.width / 2, bounds.y + (bounds.height + height) / 2);
    const rim = edges(coordinates(svg.querySelector(".iso-halo"))).map(([a, b]) => ({
      dx: b.x - a.x, dy: b.y - a.y, length: Math.hypot(b.x - a.x, b.y - a.y),
    })).sort((a, b) => b.length - a.length);
    axes = [-1, 1].map((sign) => rim.find(({dx, dy}) => Math.sign(dx * dy) === sign));
  } else {
    const solid = svg.querySelector(`[data-key="${block}"]`);
    if (!solid) throw new Error(`Missing ground block ${block}`);
    const left = solid.querySelector(".sa-left").points, right = solid.querySelector(".sa-right").points;
    support = left.getItem(2);
    axes = [left.getItem(3), right.getItem(2)].map((p) => ({dx: p.x - support.x, dy: p.y - support.y}));
  }
  const view = svg.closest(".canvas").getBoundingClientRect();
  const screen = svg.getScreenCTM();
  const sample = (x, y) => {
    const p = svg.createSVGPoint();
    p.x = x;
    p.y = y;
    const painted = p.matrixTransform(screen);
    if (painted.x < view.left || painted.x > view.right || painted.y < view.top || painted.y > view.bottom) return null;
    return floor.isPointInStroke(p);
  };
  const origin = sample(support.x, support.y);
  const axesMatch = axes.map(({dx, dy}) => {
    const length = Math.hypot(dx, dy);
    const offsets = [-83, -66, -47, -31, -16, 16, 31, 47, 66, 83];
    const visible = offsets.map((offset) => sample(support.x + offset * dx / length, support.y + offset * dy / length))
      .filter((onStroke) => onStroke !== null);
    return visible.length >= 3 && visible.every(Boolean);
  });
  return {origin, axesMatch};
}

// A snapped station carries its incoming and outgoing connection endpoints with it.
function attachedWires(svg) {
  const center = (station) => {
    const block = svg.querySelector(`[data-key="${station}"]`);
    const a = block.querySelector(".sa-left").points.getItem(3);
    const b = block.querySelector(".sa-right").points.getItem(2);
    return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  };
  const links = [["w-sign", "signin", "browser"], ["w-pol", "policy", "api"], ["w1", "browser", "api"], ["w2", "api", "store"]];
  return links.filter(([key, source, target]) => {
    const wire = svg.querySelector(`[data-key="${key}"]`);
    const ends = [wire.getPointAtLength(0), wire.getPointAtLength(wire.getTotalLength())];
    return [source, target].some((station, i) => {
      const [x, y] = center(station);
      return Math.hypot(x - ends[i].x, y - ends[i].y) > 0.2;
    });
  }).map(([key]) => key);
}

const blocks = (...keys) => keys.map((block) => ({block}));
const examples = [
  ["cpu", [1, 2], [{foot: 3}]],
  ["context-switch", [2], [{foot: 3}]],
  ["openbot", [3], [{foot: 8}]],
  ["stack", [1, 4], blocks("dev")],
  ["memory-precision", [1, 2], blocks("vram", "hbm", "compute")],
  ["memory-precision", [3, 4], blocks("mul", "acc")],
  ["memory-precision", [5], blocks("board")],
  ["prefill-decode", [1, 4], blocks("model")],
  ["gpu-links", [1, 4], blocks("board0", "board1")],
  ["trust-boundaries", [2], blocks("browser", "signin", "api", "store")],
  ["access-control", [1, 2, 3], blocks("signin", "policy", "browser", "api", "store")],
  ["data-protection", [2], blocks("browser", "edge", "service", "storage", "keys")],
  ["incident-response", [3], blocks("api", "logs", "rule", "owner", "contain", "verify", "improve")],
  ["rag-isolation", [4], blocks("asker", "check", "context", "answer", "doc-L-1", "doc-L-2", "doc-L-3", "doc-H-1", "doc-H-2", "doc-H-3")],
];
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: "reduce"});
  let count = 0;
  const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
  for (const [id, steps, fixtures] of examples) {
    await page.goto(base + "#/" + id + "/1");
    const svg = page.locator(`#${id} .visual-cell svg`).first();
    for (const index of steps) {
      await page.locator(`#${id} .steps button`).nth(index - 1).click();
      for (const width of [1440, 390, 667]) {
        await page.setViewportSize({width, height: width === 667 ? 375 : 900});
        await settle();
        for (const fixture of fixtures) {
          const hit = await svg.evaluate(contacts, fixture);
          assert.deepEqual(hit, {origin: true, axesMatch: [true, true]}, `${id}/${index} at ${width}px (${fixture.block || "foot"}): check the contact point and both ground axes`);
          count++;
        }
        if (id === "access-control") {
          assert.deepEqual(await svg.evaluate(attachedWires), [], `${id}/${index} at ${width}px: disconnected wire`);
        }
      }
    }
  }
  await page.goto(base + "#/products/1");
  const chart = page.locator("#capacity-art svg");
  await chart.waitFor({state: "visible"});
  assert.equal(await chart.locator(".scene-floor").count(), 0, "The 2D capacity chart should have no projected floor");
  console.log(`PASS · ${count} floor contacts after resizing, and the 2D chart`);
} finally {
  await browser.close();
  server?.close();
}
