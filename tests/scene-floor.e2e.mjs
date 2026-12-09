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

const blocks = (...keys) => keys.map((block) => ({block}));
const examples = [
  ["openbot", [3], [{foot: 8}]],
  ["stack", [1, 4], blocks("dev")],
  ["memory-precision", [1, 2], blocks("vram", "hbm", "compute")],
  ["memory-precision", [3, 4], blocks("mul", "acc")],
  ["memory-precision", [5], blocks("board")],
  ["prefill-decode", [1, 4], blocks("model")],
  ["gpu-links", [1, 4], blocks("board0", "board1")],
  ["ai-software-stack", [1, 5], blocks("dev")],
  ["model-parallelism", [1, 2, 5], blocks("node0", "node1")],
  ["training-optimization", [1, 2, 4], blocks("node0", "node1")],
  ["inference-optimization", [1, 4, 5], blocks("router", "prefill", "decode")],
  ["gpu-packages", [1, 2], blocks("left-sub", "right-sub")],
  ["gpu-packages", [3], blocks("left-board", "right-board")],
  ["gpu-packages", [4], blocks("left-floor", "right-floor")],
  ["slurm-cluster", [1, 5], blocks("nodeA", "nodeB", "nodeC", "leaf")],
  ["dgx-spark", [1, 2, 8], blocks("desk", "you")],
  ["ai-hardware-2026", [1], blocks("rack-gb300")],
  ["ai-hardware-2026", [5], blocks("sw", "bd0")],
  ["rust-serving", [1, 2, 3, 4, 5], blocks("fe", "gpu0")],
  ["serving-engines", [1, 6, 9], blocks("gpu", "user")],
  ["serving-engines", [4, 8], blocks("sched", "queue", "front")],
  ["disaggregated-serving", [1], blocks("mixed", "router")],
  ["disaggregated-serving", [2, 4, 8], blocks("pre", "dec", "router")],
  ["disaggregated-serving", [5, 7], blocks("pool", "sw", "chip0", "chip3")],
  ["disaggregated-serving", [6], blocks("tier0", "tier2", "tier4")],
  ["speculative-decoding", [1, 4, 8], blocks("target", "strip", "hbm")],
  ["speculative-decoding", [2, 7], blocks("drafter")],
  ["inference-runtimes", [4, 6, 9], blocks("tool", "backend", "lib", "device")],
  ["tpu", [1, 5, 6, 9], blocks("engine", "math", "lib", "chip")],
  ["cluster-optimization", [1, 2], blocks("n0", "n1", "rail0")],
  ["machine", [1], blocks("lap-base")],
  ["machine", [5, 8, 9], blocks("board")],
  ["machine", [6, 7], blocks("board", "cloud")],
  ["cpu-core", [1, 7], blocks("core", "ram")],
  ["cpu-core", [2], blocks("pkg")],
  ["cpu-core", [3], blocks("die", "iod")],
  ["cpu-core", [4, 5, 6], blocks("plate")],
  ["cpu-core", [8], blocks("cpu", "gpu")],
  ["cpu-core", [9], blocks("r-pkg", "r-core")],
  ["gpu-cores", [1], blocks("cpu-die", "gpu-die")],
  ["gpu-sm", [1, 2, 3, 4, 5, 6, 7, 9], blocks("sm")],
  ["gpu-sm", [8], blocks("unvidia", "uamd")],
  ["pipeline-bubbles", [1, 5, 7, 9], blocks("gpu0", "gpu3", "data0")],
  ["kv-cache", [1, 5, 10], blocks("gpu")],
  ["kv-cache", [10, 11], blocks("sched")],
  ["kv-cache", [8], blocks("dram", "ssd")],
  ["kv-cache", [9], blocks("dec")],
  ["quantization", [1], blocks("hbm-base", "math")],
  ["quantization", [6], blocks("ckpt", "ptq", "gate")],
  ["quantization", [7], blocks("chip-old", "chip-new")],
  ["quantization", [10], blocks("rc-base")],
  ["gpu-cores", [2, 3], blocks("die")],
  ["gpu-cores", [4, 5, 6, 7, 8], blocks("sm")],
  ["gpu-memory", [1, 6, 7, 8], blocks("m-sm", "m-hbm")],
  ["vendor-map", [1, 5], blocks("vm-intel-cpu", "vm-fab-tsmc")],
  ["benchmarks", [1, 4], blocks("bm-board", "bm-tile0")],
  ["customer-problems", [1, 9], blocks("cp-site", "cp-base")],
  ["product-names", [2, 4], blocks("pn-board")],
  ["bottlenecks", [1, 4], blocks("bn-gpu", "bn-storage")],
  ["optimization-playbook", [2, 3], blocks("op-cls-idle")],
  ["datacenter", [1], blocks("spine", "power", "cooling")],
  ["datacenter", [4], blocks("rk-base")],
  ["datacenter", [7], blocks("board")],
  ["datacenter", [9], blocks("sm")],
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
