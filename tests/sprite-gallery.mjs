// Dev tool: renders every sprite kind (default look, each state, several tones, with labels) and a
// small sample lesson scene, then saves screenshots at 1440 and 390 px wide.
// Run with node tests/sprite-gallery.mjs [output-dir]   (default /tmp/hpc-team/shots/sprites)
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serve } from "./serve.mjs";

const out = process.argv[2] || "/tmp/hpc-team/shots/sprites";
await mkdir(out, { recursive: true });
const server = await serve(fileURLToPath(new URL("..", import.meta.url)));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const errors = [];

// Gallery pages, each drawn by one step of a throwaway lesson mounted full width.
async function gallery(page, width) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ width, height: width > 600 ? 2600 : 1800 }); // tall, so the whole drawing is on screen
  await page.goto(base + "#/home");
  await page.waitForFunction(() => window.SystemsAnatomyScenes);
  const counts = await page.evaluate((narrowShot) => {
    const S = window.SystemsAnatomyScenes;
    const kinds = Object.keys(S.SPRITES);
    const snap = (n) => Math.round(n / 40) * 40;
    // Put an object at screen position (u, v) on the 40-unit floor grid.
    const at = (u, v, kind, w, d) => {
      const [x, y] = S.iso(u, v);
      return { x: snap(x - w / 2), y: snap(y - d / 2) };
    };
    const pages = [
      {
        // Every kind with its name pill, plus a face label (labelAt: "face") and custom pill icons.
        name: "kinds", box: "-200 -340 2000 1700",
        items: [...kinds.map((kind) => ({ kind, label: kind })),
          { kind: "server", label: "face", labelAt: "face" },
          { kind: "router", label: "Carrier", labelIcon: "net" },
          { kind: "power", label: "Substation 7", labelIcon: "bolt" }]
          .map((it, i) => ({ ...it, col: i % 6, row: Math.floor(i / 6) })),
        cell: [320, 300],
      },
      {
        name: "states", box: "-200 -340 1700 2500",
        items: ["server", "rack", "gpu-card", "gpu-board", "laptop", "desktop", "cooling", "storage", "chip", "person"]
          .flatMap((kind, row) => [undefined, "busy", "idle", "hot", "off"].map((state, col) => ({ kind, state, col, row, label: col ? state : kind }))),
        cell: [300, 240],
      },
      {
        name: "tones", box: "-200 -300 2300 1560",
        items: ["rack", "server", "router", "person", "database", "datahall", "power"]
          .flatMap((kind, row) => ["base", "active", "kv", "pass", "work", "stop", "ink"].map((tone, col) => ({ kind, tone, col, row, label: col ? tone : kind }))),
        cell: [300, 215],
      },
    ];
    const host = document.createElement("main");
    host.id = "gallery";
    host.style.cssText = "position:fixed;inset:0;z-index:9999;background:#f6f1e8;overflow:auto;padding:12px";
    document.body.append(host);
    const steps = pages.map((p) => ({ name: p.name, tag: "Gallery", title: p.name, copy: p.name }));
    const def = {
      id: "sprite-gallery", title: "Sprite gallery", goal: "",
      viewBox: (c) => pages[c.step].box,
      steps, toggles: [],
      draw(p, c) {
        const page = pages[c.step];
        page.items.forEach((it, i) => {
          const spec = S.SPRITES[it.kind];
          const pos = at(it.col * page.cell[0] + it.row * 40, it.row * page.cell[1], it.kind, spec.w, spec.d);
          p.sprite({ key: "s" + i, kind: it.kind, state: it.state, tone: it.tone, label: it.label, labelAt: it.labelAt, labelIcon: it.labelIcon, fs: 14, ...pos });
        });
      },
      readouts: () => [["Kinds", String(kinds.length)]],
      quiz: [], sources: [],
    };
    const parts = S.mount(def);
    host.append(parts.scene);
    const svgEl = parts.scene.querySelector("svg");
    svgEl.style.maxHeight = "none";
    window.__gallery = parts;
    return { kinds: kinds.length, nodes: svgEl.querySelectorAll(".sa-sprite *").length / pages[0].items.length };
  }, width < 600);
  for (let i = 0; i < 3; i += 1) {
    await page.evaluate((n) => window.__gallery.select(n, false), i);
    await page.waitForTimeout(250);
    const name = ["kinds", "states", "tones"][i];
    const shot = page.locator("#gallery svg.sa-svg");
    await shot.screenshot({ path: `${out}/gallery-${name}-${width}.png` });
    // Close-ups (2x pixels) of the four quadrants on wide screens, to judge the detail.
    if (width > 600) {
      const box = await shot.boundingBox();
      for (let q = 0; q < 4; q += 1) {
        const clip = { x: box.x + (q % 2) * box.width / 2, y: box.y + Math.floor(q / 2) * box.height / 2, width: box.width / 2, height: box.height / 2 };
        await page.screenshot({ path: `${out}/zoom-${name}-${q + 1}.png`, clip, fullPage: true });
      }
    }
  }
  await page.setViewportSize(viewport);
  return counts;
}

// A lesson-like scene inside the real course page (stub lesson dgx-spark with its draw replaced).
async function lessonScene(page, width) {
  await page.goto(base + "?scene#/home"); // a new document, so the gallery overlay is gone
  await page.waitForFunction(() => window.SystemsAnatomyScenes);
  await page.evaluate(() => {
    const L = window.SystemsAnatomyScenes.lessons["dgx-spark"];
    L.viewBox = "-460 -280 920 520";
    L.compactViewBox = "-260 -300 520 620";
    L.draw = (p, c) => {
      const N = p.narrow;
      p.sprite({ key: "you", kind: "person", x: N ? -240 : -400, y: N ? -160 : -40, label: "You", tone: "work" });
      p.person({ key: "small", x: N ? -150 : -330, y: N ? 140 : 140, tone: "kv" });
      p.sprite({ key: "lap", kind: "laptop", x: N ? -160 : -320, y: N ? -200 : -40, label: "Laptop", state: c.step ? "busy" : undefined });
      p.sprite({ key: "gw", kind: "router", x: N ? -40 : -160, y: N ? -160 : -80, label: "Gateway", labelIcon: "net" });
      p.sprite({ key: "spark", kind: "desktop", x: N ? 80 : 40, y: N ? -40 : -80, label: "Spark", state: "busy" });
      p.sprite({ key: "rack", kind: "rack", x: N ? 160 : 200, y: N ? -280 : -240, label: "Rack", state: c.step ? "hot" : "busy", tone: c.step ? "active" : undefined });
      p.sprite({ key: "db", kind: "database", x: N ? -160 : 0, y: N ? 40 : 120, label: "KV store" });
      p.sprite({ key: "eng", kind: "engineer", x: N ? 120 : 280, y: N ? 120 : 40, label: "Ops" });
      p.wire({ key: "w1", path: N ? [[-120, -180, 10], [0, -120, 10], [120, 0, 10]] : [[-240, -20, 10], [-120, -40, 10], [80, -40, 10]], state: "flow" });
    };
  });
  await page.evaluate(() => { location.hash = "#/dgx-spark"; });
  await page.waitForSelector("#dgx-spark svg.sa-svg .sa-sprite");
  await page.waitForTimeout(500);
  await page.locator("#dgx-spark .sa-canvas").first().screenshot({ path: `${out}/lesson-${width}.png` });
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width > 600 ? 2 : 1 });
  page.on("pageerror", (e) => errors.push(`${width}: ${e.message}`));
  const counts = await gallery(page, width);
  await lessonScene(page, width);
  console.log(`${width}px: ${counts.kinds} kinds, about ${Math.round(counts.nodes)} nodes per sprite`);
  await page.close();
}
await browser.close();
server.close();
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log("Saved to " + out);
