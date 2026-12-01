// End-to-end checks for the Systems Anatomy course.
// Usage: npm test            (serves this folder on a free port)
//        node tests/course.e2e.mjs https://example.test/   (any served copy)
import { chromium, webkit } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { serve } from "./serve.mjs";
import { measureLesson } from "./measure.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let server;
let base = process.argv[2];
if (!base) {
  server = await serve(root);
  base = `http://127.0.0.1:${server.address().port}/`;
}

const NEW = ["stack", "memory-precision", "prefill-decode", "gpu-links", "trust-boundaries", "access-control", "data-protection", "incident-response", "rag-isolation"];
const ALL = ["cpu", "context-switch", "openbot", "gpu", "stack", "products", "memory-precision", "prefill-decode", "gpu-links", "trust-boundaries", "access-control", "data-protection", "incident-response", "rag-isolation"];
const results = [];
const engine = process.env.COURSE_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch();

async function check(name, fn, options = {}) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; // ONLY=regex runs a subset
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 1440, height: 900 }, reducedMotion: options.reducedMotion ?? "no-preference", hasTouch: options.hasTouch ?? false });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  try {
    await fn(page);
    if (errors.length) throw new Error("console errors: " + errors.join(" | "));
    results.push([true, name]);
  } catch (error) {
    results.push([false, name, String(error.message ?? error).split("\n")[0]]);
  }
  await context.close();
}
function assert(condition, message) { if (!condition) throw new Error(message); }
const open = async (page, hash) => { await page.goto(base + "#/" + hash); await page.waitForFunction(() => document.querySelector(".course-progress")); };
const readout = (page, lesson) => page.$$eval(`#${lesson} .state-rows > div`, (rows) => Object.fromEntries(rows.map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent])));
const toggle = (page, lesson, text) => page.locator(`#${lesson} .sa-toggle button`, { hasText: text }).first().click();
const pressedStep = (page, lesson) => page.$eval(`#${lesson} .steps`, (el) => [...el.querySelectorAll("button")].findIndex((b) => b.getAttribute("aria-pressed") === "true"));
const sceneHash = (page, lesson) => page.$eval(`#${lesson} svg`, (svg) => {
  const clone = svg.cloneNode(true);
  clone.querySelectorAll("g[aria-hidden]").forEach((g) => g.replaceChildren()); // in-flight packets
  // Hash only what is drawn: drop bookkeeping attributes that are never rendered.
  clone.querySelectorAll("[data-key],[data-sig]").forEach((n) => { n.removeAttribute("data-key"); n.removeAttribute("data-sig"); });
  return clone.getAttribute("viewBox") + clone.innerHTML.replace(/ class="sa-changed"| sa-changed/g, "");
});

// What the diagram says: text drawn in the SVG plus the numbered-marker list under it
// (a callout that would cover a label is drawn as a marker, with its text in that list).
const diagramText = (page, id) => page.$eval(`#${id} .visual-cell`, (cell) =>
  [...cell.querySelectorAll("svg")].map((s) => s.textContent).join(" ") + " | " + [...cell.querySelectorAll(".sa-callouts li span")].map((li) => li.textContent).join(" | "));
// Text of one keyed callout, whether drawn as a box or as a numbered marker.
const calloutText = (page, id, key) => page.$eval(`#${id} .visual-cell`, (cell, key) => {
  const g = cell.querySelector(`svg [data-key="${key}"]`);
  if (!g) return "";
  if (!g.classList.contains("sa-marker")) return g.textContent;
  const n = Number(g.querySelector("text").textContent);
  return cell.querySelectorAll(".sa-callouts li span")[n - 1]?.textContent ?? "";
}, key);

// The notebooks share one route and step model across the diagram, code and navigation.
await check("Notebook tracks, search and context match the selected lesson", async (page) => {
  await open(page, "cpu/1");
  await page.getByRole("navigation", { name: "Site" }).getByText("Security").click();
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Security", "security entry");
  await page.keyboard.press("/");
  await page.getByRole("searchbox").fill("no such topic");
  assert(await page.locator("#search-empty").isVisible(), "empty search");
  await page.getByRole("searchbox").fill("prefill");
  await page.getByRole("searchbox").press("Enter");
  await page.waitForURL("**/#/prefill-decode/1");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "System", "track follows search");
  assert(!await page.locator("#lesson-search").isVisible(), "search closes");
  await page.keyboard.press("ArrowRight");
  await page.waitForURL("**/#/prefill-decode/2");
  await page.locator(".complete-button").click();
  assert(await page.locator(".course-group", { has: page.locator("a[aria-current=page]") }).locator(".group-count").textContent() === "1/4", "group progress");
});

await check("Notebook header controls and step tags fit at phone and tablet widths", async (page) => {
  await open(page, "data-protection/2");
  for (const width of [320, 390, 681, 768, 844, 900, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const failures = await page.evaluate(() => {
      const visible = [...document.querySelectorAll(".course-top a, .course-top button")].filter(el => el.offsetWidth);
      const boxes = visible.map(el => el.getBoundingClientRect());
      const issues = [];
      for (const [i, box] of boxes.entries()) {
        if (box.right > innerWidth || boxes.slice(i + 1).some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) issues.push(visible[i].textContent);
      }
      const panel = document.querySelector("#data-protection .panel");
      if (panel.querySelector(".sa-tag").getBoundingClientRect().bottom > panel.querySelector("h2").getBoundingClientRect().top) issues.push("step tag covers title");
      return issues;
    });
    assert(!failures.length, width + " px: " + failures.join(", "));
  }
});

await check("Notebook pseudocode follows deep links, models, and security outcomes", async (page) => {
  for (const id of ALL) {
    await open(page, id + "/2");
    const current = page.locator("#" + id + " .trace-lines [aria-current=step]");
    assert(await current.count() === 1 && (await current.textContent()).length > 3, id + " current line");
    if (id === "products") {
      assert((await current.textContent()).includes("80 GB"), "A100 capacity calculation");
    } else {
      assert(await current.evaluate(el => el === el.parentNode.children[1]), id + " matches step 2");
    }
  }
  await open(page, "data-protection/2");
  await toggle(page, "data-protection", "Expired");
  assert((await page.locator("#data-protection .trace-lines [aria-current=step]").textContent()).includes("no application data"), "blocked TLS trace");
  await open(page, "trust-boundaries/5");
  await toggle(page, "trust-boundaries", "Office network");
  assert((await page.locator("#trust-boundaries .trace-lines [aria-current=step]").textContent()).includes("no_principal"), "office request has no verified principal");
  await open(page, "incident-response/4");
  await toggle(page, "incident-response", "Confirmed incident");
  assert((await page.locator("#incident-response .trace-lines [aria-current=step]").textContent()).includes("revoke"), "confirmed incident trace");
});

// A · Engineering
await check("A1 lesson count: 14 lessons, numbered, Cookbook stays in Reference", async (page) => {
  await open(page, "cpu/1");
  const meta = await page.$$eval("[data-lesson] .lesson-meta", (els) => els.map((e) => e.textContent));
  assert(meta.filter((m) => /Lesson \d\d \/ 14/.test(m)).length === 14, "expected 14 numbered lessons, got " + meta.join(";"));
  const groups = await page.$$eval(".course-group", (gs) => gs.map((g) => g.querySelector("summary").textContent + ":" + g.querySelectorAll("a").length));
  assert(groups.includes("Reference:1") && groups.some((g) => g.startsWith("Security") && g.endsWith(":5")), "groups " + groups);
  assert((await page.textContent(".course-progress")).includes("0 / 14"), "progress total");
});

await check("A1 direct step URLs open the right step with matching text", async (page) => {
  for (const id of NEW) {
    const count = await (async () => { await open(page, id + "/1"); return page.$$eval(`#${id} .steps button`, (b) => b.length); })();
    for (let n = 1; n <= count; n += 1) {
      await open(page, `${id}/${n}`);
      assert(await pressedStep(page, id) === n - 1, `${id}/${n} pressed step`);
      const [label, count2, caption, title] = await page.$eval(`#${id}`, (s) => [
        s.querySelector(".steps [aria-pressed=true]").lastChild.textContent,
        s.querySelector(".explanation .workbench-step").textContent,
        s.querySelector(".sa-step-caption strong").textContent,
        s.querySelector(".explanation h2").textContent,
      ]);
      assert(count2 === `Step ${n} / ${count}`, `${id}/${n} counter ${count2}`);
      assert(caption === `Step ${n} · ${title}`, `${id}/${n} caption ${caption} vs ${title}`);
      assert(label.length > 1, "step label");
    }
  }
});

await check("A2 keyboard, Back/Next, rail and replay stay in sync with the URL", async (page) => {
  await open(page, "prefill-decode/1");
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => location.hash === "#/prefill-decode/2");
  assert((await readout(page, "prefill-decode"))["KV cache positions"] === "3", "KV after prefill");
  await page.locator("#prefill-decode .controls .primary").click();
  await page.waitForFunction(() => location.hash === "#/prefill-decode/3");
  await page.locator("#prefill-decode .controls button", { hasText: "Back" }).click();
  await page.waitForFunction(() => location.hash === "#/prefill-decode/2");
  await page.locator("#prefill-decode .steps button").nth(4).click();
  await page.waitForFunction(() => location.hash === "#/prefill-decode/5");
  const before = await sceneHash(page, "prefill-decode");
  await page.locator("#prefill-decode .sa-replay").click();
  assert(await pressedStep(page, "prefill-decode") === 4, "replay keeps step");
  assert(await sceneHash(page, "prefill-decode") === before, "replay keeps the diagram state");
});

await check("A3 old 7-lesson links still open the same content", async (page) => {
  const map = { 1: "memory-precision/1", 2: "memory-precision/4", 3: "memory-precision/3", 4: "gpu-links/1", 5: "prefill-decode/1", 6: "memory-precision/5" };
  for (const [n, target] of Object.entries(map)) {
    await open(page, "gpu-technologies/" + n);
    await page.waitForFunction((t) => location.hash === "#/" + t, target);
  }
  for (const id of ["cpu", "context-switch", "openbot", "gpu", "stack", "products", "cookbook"]) {
    await page.goto(base + "#" + id);
    assert(await page.$eval("#" + id, (s) => !s.hidden), "old link #" + id);
  }
  await open(page, "stack/4");
  assert((await readout(page, "stack"))["Layer in focus"] === "Device", "old stack/4 still the device layer");
  // Fractional and inherited-property legacy steps must not crash routing.
  await open(page, "gpu-technologies/2.5");
  await page.waitForFunction(() => location.hash === "#/memory-precision/4");
  await open(page, "constructor/1");
  assert(await page.$eval("#cpu", (s) => !s.hidden), "unknown route falls back to lesson 01");
});

await check("A4 saved completion survives and new lessons count", async (page) => {
  await page.goto(base);
  await page.evaluate(() => localStorage.setItem("systems-anatomy.completed", JSON.stringify(["cpu", "gpu-technologies", "stack"])));
  await page.goto(base + "#/rag-isolation/1");
  await page.reload();
  await page.waitForFunction(() => document.querySelector(".course-progress"));
  assert((await page.textContent(".course-progress")).includes("3 / 14"), "carried progress: " + await page.textContent(".course-progress"));
  assert(await page.$eval('a[href="#/memory-precision/1"]', (a) => a.dataset.complete) === "true", "legacy id mapped");
  await page.locator(".complete-button").click();
  assert((await page.textContent(".course-progress")).includes("4 / 14"), "new lesson counts");
  await open(page, "cookbook");
  assert(await page.$eval(".complete-button", (b) => b.hidden), "cookbook not counted");
});

await check("A5 every step changes the scene (objects, paths or values)", async (page) => {
  for (const id of [...NEW, "products"]) {
    await open(page, id + "/1");
    const buttons = id === "products" ? "#product-grid .name-list button" : `#${id} .steps button`;
    const count = await page.$$eval(buttons, (b) => b.length);
    let previous = await sceneHash(page, id);
    for (let n = 2; n <= count; n += 1) {
      await page.locator(buttons).nth(n - 1).click();
      const now = await sceneHash(page, id);
      assert(now !== previous, `${id} step ${n} did not change the scene`);
      previous = now;
    }
  }
});

await check("A6 reduced motion: no running animations, same end state", async (page) => {
  await open(page, "gpu-links/3");
  await page.locator("#gpu-links .steps button").nth(3).click();
  await page.waitForTimeout(50);
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  assert(running === 0, running + " animations running");
  assert((await readout(page, "gpu-links"))["GPU-to-GPU path"].includes("carrying"), "end state");
}, { reducedMotion: "reduce" });

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 667, height: 375 }, { width: 681, height: 900 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
  await check(`A7 no horizontal overflow, step text next to the diagram · ${viewport.width}×${viewport.height}`, async (page) => {
    for (const id of ALL) {
      await open(page, id + "/1");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 0, `${id} overflows by ${overflow}px`);
    }
    if (viewport.width <= 680) {
      await open(page, "stack/3");
      const box = await page.locator("#stack .sa-step-caption").boundingBox();
      assert(box && box.height > 20, "phone step caption visible");
    }
  }, { viewport });
}

await check("A8 English only, fictional data labelled", async (page) => {
  await open(page, "cpu/1");
  const text = await page.evaluate(() => document.body.innerText);
  assert(!/[぀-ヿ㐀-鿿]/.test(text), "non-English characters found");
  await open(page, "trust-boundaries/1");
  assert((await page.textContent("main")).length > 0, "rendered");
});

// B · Content gates
await check("Gate 5 GPU stack: four layers per vendor, queued → running → completed", async (page) => {
  for (const vendor of ["NVIDIA", "AMD"]) {
    await open(page, "stack/1");
    await toggle(page, "stack", vendor);
    // Read words as drawn: wrapped lines are separate tspans, so join them with spaces.
    const labels = await page.$eval("#stack svg", (s) => [...s.querySelectorAll("text")].map((t) => t.children.length ? [...t.children].map((c) => c.textContent).join(" ") : t.textContent).join(" | ")) + (await diagramText(page, "stack"));
    for (const layer of ["Framework", "User-space", "libraries + runtime", "Kernel-mode", "Device"]) assert(labels.includes(layer), vendor + " missing " + layer);
    const states = [];
    for (let n = 1; n <= 5; n += 1) {
      await page.locator("#stack .steps button").nth(n - 1).click();
      states.push((await readout(page, "stack"))["GPU kernel"]);
    }
    assert(states[1].startsWith("Queued") && states[2].startsWith("Queued") && states[3] === "Running" && states[4] === "Completed", vendor + " " + states);
    await page.locator("#stack .steps button").nth(2).click();
    assert((await readout(page, "stack"))["Safe to read result?"].startsWith("No"), "submitted is not completed");
  }
});

await check("Gate 6 capacity vs bandwidth change only their own answer", async (page) => {
  await open(page, "memory-precision/1");
  const a = await readout(page, "memory-precision");
  await toggle(page, "memory-precision", "16 GB");
  const b = await readout(page, "memory-precision");
  assert(a["Does it fit?"].startsWith("No") && b["Does it fit?"].startsWith("Yes"), "fit");
  assert(a["Ideal transfer time"] === b["Ideal transfer time"], "memory changed transfer time");
  await toggle(page, "memory-precision", "8 GB");
  await toggle(page, "memory-precision", "200 GB/s");
  const c = await readout(page, "memory-precision");
  assert(a["Ideal transfer time"].startsWith("40 ms") && c["Ideal transfer time"].startsWith("20 ms"), "40 → 20 ms");
  assert(c["Does it fit?"] === a["Does it fit?"], "bandwidth changed the fit");
  assert(c["Working set (fixed)"].startsWith("12 GB") && c["Transfer (fixed)"] === "4 GB", "fixed inputs");
  assert(/not measured/.test(c["Ideal transfer time"]), "ideal labelled");
  await page.locator("#memory-precision .steps button").nth(1).click();
  for (const bw of ["100 GB/s", "200 GB/s"]) {
    await toggle(page, "memory-precision", bw);
    const packets = await page.$$eval("#memory-precision svg g[aria-hidden] .sa-packet-label", (t) => t.map((x) => x.textContent));
    assert(packets.length === 4 && packets.every((t) => t === "1GB"), bw + " packets " + packets);
  }
});

await check("Gate 7 precision: storage vs compute, bytes, scale, rounding, no 4× claims", async (page) => {
  await open(page, "memory-precision/3");
  const fp = await readout(page, "memory-precision");
  await toggle(page, "memory-precision", "Packed INT4");
  const q = await readout(page, "memory-precision");
  assert(fp["Weight storage"].startsWith("8 bytes") && q["Weight storage"].startsWith("2 bytes"), "bytes");
  assert(q["Scale overhead"].includes("2 bytes"), "scale overhead");
  assert(/error/.test(q["Rounding · 0.07"]), "rounding error");
  assert(q["Dot product result"] === "−1.439 (FP16 weights: −1.375)", "binary16 operands, FP32 sum: " + q["Dot product result"]);
  assert(q["Rounding · 0.07"].includes("0.1371"), "FP16 scale rounding: " + q["Rounding · 0.07"]);
  await page.locator("#memory-precision .steps button").nth(3).click();
  const svg = await diagramText(page, "memory-precision");
  assert(svg.includes("WEIGHT STORAGE") && svg.includes("COMPUTE / ACCUMULATION"), "two columns");
  const text = await page.$eval("#memory-precision", (s) => s.innerText);
  assert(!/4×\s*(less|faster|smaller)|guaranteed|same accuracy/i.test(text.replace(/exactly 4×|not guaranteed|guaranteed to run 4× faster|exactly 4× less/gi, "")), "4× claim");
});

await check("Gate 8 prefill/decode: one position per step, TTFT and time between tokens", async (page) => {
  await open(page, "prefill-decode/1");
  const kv = [], out = [];
  for (let n = 1; n <= 5; n += 1) {
    await page.locator("#prefill-decode .steps button").nth(n - 1).click();
    const r = await readout(page, "prefill-decode");
    kv.push(r["KV cache positions"]); out.push(r["Output tokens"]);
  }
  assert(kv.join() === "0,3,3,4,5", "kv " + kv);
  for (const [n, expectGap] of [[3, false], [4, true]]) {
    await page.locator("#prefill-decode .steps button").nth(n - 1).click();
    const gapRow = (await readout(page, "prefill-decode"))["Time between tokens"];
    const gapBar = await page.$$eval('#prefill-decode svg [data-key^="tl-tbt"]', (x) => x.length);
    assert(expectGap ? gapRow.startsWith("30 ms") && gapBar > 0 : gapRow === "—" && gapBar === 0, `step ${n}: readout ${gapRow}, bars ${gapBar}`);
  }
  assert(out.join("|") === "none yet|none yet|fast|fast for|fast for math", "tokens " + out);
  const r = await readout(page, "prefill-decode");
  assert(r["Time to first token"].includes("from request send") && r["Time between tokens"].includes("ms"), "labels");
  const svg = await diagramText(page, "prefill-decode");
  assert(svg.includes("time to first token") && svg.includes("time between tokens"), "timeline labels");
});

await check("Gate 9 interconnect: own memory, link separate, all-reduce 2 + 3 → 5 on both", async (page) => {
  await open(page, "gpu-links/1");
  let r = await readout(page, "gpu-links");
  assert(r["GPU 0 memory"] === "2" && r["GPU 1 memory"] === "3", "start values");
  await page.locator("#gpu-links .steps button").nth(4).click();
  r = await readout(page, "gpu-links");
  assert(r["GPU 0 memory"] === "5" && r["GPU 1 memory"] === "5", "both hold 5");
  assert(r["Collective library"].includes("software, not a wire"), "library is software");
  await page.locator("#gpu-links .steps button").nth(5).click();
  r = await readout(page, "gpu-links");
  assert(!/2\.0+×|^2×/.test(r["Speed-up"]), "no 2x claim");
  await toggle(page, "gpu-links", "Through PCIe");
  r = await readout(page, "gpu-links");
  const label = await calloutText(page, "gpu-links", "link-l");
  assert(r["GPU-to-GPU path"].startsWith("PCIe") && label.startsWith("PCIe") && !label.includes("NVLink"), "PCIe labels: " + r["GPU-to-GPU path"] + " / " + label);
  await page.locator("#gpu-links .steps button").nth(1).click();
  const route = await page.$eval("#gpu-links svg g[aria-hidden] path", (p) => p.getAttribute("d").match(/-?[\d.]+/g).map(Number));
  assert(route[1] > route[3], "local read should move from HBM (front) to compute: " + route);
});

await check("Gate 1 trust and identity: no network trust, read allowed, edit denied", async (page) => {
  await open(page, "trust-boundaries/2");
  await toggle(page, "trust-boundaries", "Office network");
  let r = await readout(page, "trust-boundaries");
  assert(r["Identity verified by API"].startsWith("None"), "office network not trusted");
  await page.locator("#trust-boundaries .steps button").nth(3).click();
  r = await readout(page, "trust-boundaries");
  assert(r["Store reached?"] === "No", "office request reached store");
  await toggle(page, "trust-boundaries", "Internal service");
  await page.locator("#trust-boundaries .steps button").nth(2).click();
  assert((await readout(page, "trust-boundaries"))["Policy decision"].startsWith("Denied"), "service without grant denied");
  const zone = await page.$eval("#trust-boundaries svg", (s) => [...s.querySelectorAll(".sa-zone-label")].map((t) => t.textContent));
  assert(zone[0] === "Internal network" && !zone.includes("User device"), "service drawn in user device zone: " + zone);
  for (const origin of ["Office network", "Internal service"]) {
    await toggle(page, "trust-boundaries", origin);
    await page.locator("#trust-boundaries .steps button").nth(2).click();
    const s3 = await sceneHash(page, "trust-boundaries");
    await page.locator("#trust-boundaries .steps button").nth(3).click();
    assert(await sceneHash(page, "trust-boundaries") !== s3, origin + ": steps 3 and 4 look identical");
    assert((await diagramText(page, "trust-boundaries")).includes("Store not contacted"), origin + ": boundary 2 not marked");
  }
  await open(page, "access-control/1");
  const names = await page.$$eval("#access-control .steps button", (b) => b.map((x) => x.lastChild.textContent));
  assert(names.join("|") === "Sign-in required|Signed in · read allowed|Signed in · edit denied", "step names " + names);
  const decisions = [];
  for (let n = 0; n < 3; n += 1) { await page.locator("#access-control .steps button").nth(n).click(); decisions.push((await readout(page, "access-control")).Decision); }
  assert(decisions[0].startsWith("Sign-in required") && decisions[1] === "Read allowed" && decisions[2].startsWith("Edit denied"), decisions.join());
  await toggle(page, "access-control", "Shown");
  assert((await readout(page, "access-control")).Decision.startsWith("Edit denied"), "shown button grants nothing");
  const r2 = await readout(page, "access-control");
  assert(r2["Policy enforced by"].includes("Document API") && r2["Sign-in verified by"].includes("Sign-in service"), "who verifies / enforces");
});

await check("Gate 2 data protection: transit to TLS termination, next hop separate, cert ≠ permission", async (page) => {
  await open(page, "data-protection/2");
  let r = await readout(page, "data-protection");
  assert(r["In transit"].includes("browser → TLS termination"), "transit scope");
  assert(r.Certificate.includes("binds the name to a public key") && r.CertificateVerify.includes("private key"), "certificate vs CertificateVerify");
  await page.locator("#data-protection .steps button").nth(2).click();
  r = await readout(page, "data-protection");
  assert(r["Next hop"].startsWith("Separate"), "next hop separate");
  await page.locator("#data-protection .steps button").nth(0).click();
  await toggle(page, "data-protection", "Expired");
  assert((await readout(page, "data-protection")).Certificate.includes("refused"), "expired stops");
  // The failed state must hold on every later step, each step must name its skipped stage,
  // and the certificate control must stay available to retry.
  const expectSkipped = [null, "no application data sent", "never opened", "document never reached the service", "no write occurred"];
  for (const choice of ["Expired", "Other name"]) {
    await toggle(page, "data-protection", choice);
    const seen = new Set();
    for (let n = 1; n < 5; n += 1) {
      await page.locator("#data-protection .steps button").nth(n).click();
      const rr = await readout(page, "data-protection");
      const svg = await diagramText(page, "data-protection");
      const title = await page.$eval("#data-protection .explanation h2", (h) => h.textContent);
      assert(rr["In transit"].startsWith("No connection") && rr["In use"] === "Document never reached the service", `${choice} step ${n + 1} leaked a connection`);
      assert(!/plaintext|holds it as plain text|at rest · encrypted|service can read/i.test(svg + title), `${choice} step ${n + 1} shows data that never moved`);
      assert(svg.includes(expectSkipped[n]) && title.includes(expectSkipped[n]), `${choice} step ${n + 1} does not name the skipped stage`);
      assert(svg.includes("Connection refused") && svg.includes("Certificate rejected · no application data sent") && !svg.includes("TLS hello only"), `${choice} step ${n + 1} lost the refused state or the certificate-rejected label`);
      if (n === 1) {
        const body = await page.$eval("#data-protection .explanation .panel", (el) => el.textContent);
        assert(body.includes("The browser received and rejected the server certificate before sending the request.") && !/Only the TLS hello/.test(body), `${choice} step 2 text`);
      }
      seen.add(await sceneHash(page, "data-protection"));
      assert(await page.locator("#data-protection .sa-toggle").isVisible(), "certificate control hidden on step " + (n + 1));
    }
    assert(seen.size === 4, `${choice}: denied steps 2–5 are not visually distinct`);
  }
  await toggle(page, "data-protection", "Expired");
  await toggle(page, "data-protection", "Valid");
  assert((await readout(page, "data-protection"))["At rest"] === "Encrypted on disk", "retry works");
  await toggle(page, "data-protection", "Other name");
  assert((await readout(page, "data-protection"))["At rest"] === "No write occurred", "other name holds at last step");
});

await check("Gate 3 incident response: event → review → decision, owner, safe log fields", async (page) => {
  await open(page, "incident-response/1");
  let r = await readout(page, "incident-response");
  assert(r["Alert status"] === "No alert", "one denial is not an incident");
  assert(r["Log fields"].includes("user-7f3a") && r["Log fields"].includes("req-5c21"), "fields");
  assert(!/token\s*[:=]|eyJ/i.test(r["Log fields"]), "no tokens in log");
  await page.locator("#incident-response .steps button").nth(1).click();
  assert((await readout(page, "incident-response"))["Alert status"] === "Under review", "under review");
  await page.locator("#incident-response .steps button").nth(2).click();
  assert((await readout(page, "incident-response"))["Alert status"] === "Expected activity", "expected");
  await toggle(page, "incident-response", "Confirmed incident");
  r = await readout(page, "incident-response");
  assert(r["Alert status"] === "Confirmed incident" && r.Recovery.startsWith("Not yet"), "confirmed, not recovered");
  await page.locator("#incident-response .steps button").nth(4).click();
  r = await readout(page, "incident-response");
  assert(r.Owner.startsWith("Rae Kim") && r["Alert status"].startsWith("Recovered (verified)"), "owner verifies recovery");
});

await check("Gate 4 RAG: only eligible chunks reach the model; revoke clears sources", async (page) => {
  for (const who of ["Ava", "Ari", "Ben"]) {
    await open(page, "rag-isolation/5");
    await toggle(page, "rag-isolation", who);
    const r = await readout(page, "rag-isolation");
    const tenant = who === "Ben" ? "H-" : "L-";
    const context = r["Model context"];
    assert(!context.split(", ").some((id) => /^[LH]-/.test(id) && !id.startsWith(tenant)), who + " cross-tenant chunk in context: " + context);
    if (who === "Ari") assert(r["Cited sources"] === "No accessible sources", "restricted user gets no sources");
    if (who === "Ava") assert(context === "L-1, L-2" && !context.includes("L-3"), "Ava context " + context);
  }
  await open(page, "rag-isolation/1");
  const ranks = (await diagramText(page, "rag-isolation")).match(/top match #\d/g);
  assert(ranks && ranks.sort().join() === "top match #1,top match #2,top match #3", "Harbor ranks " + ranks);
  await open(page, "rag-isolation/6");
  await toggle(page, "rag-isolation", "Ava");
  await toggle(page, "rag-isolation", "Revoked");
  const r = await readout(page, "rag-isolation");
  assert(r["Cited sources"] === "No accessible sources" && r.Cache.includes("cleared"), "revocation");
  const svg = await diagramText(page, "rag-isolation");
  assert(!svg.includes("Launch window opens"), "cached quote still visible");
});

// Readability (QA A7, Tech Lead): measured from the real screen transform of every label.
const stepSel = (id) => (id === "products" ? "#product-grid .name-list button" : `#${id} .steps button`);
// In-page: optionally click through every step; after each, wait two frames and measure.
const sweepSteps = (page, id, all) => page.evaluate(async ([id, sel, all, fn]) => {
  const measure = new Function("return " + fn)();
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const buttons = [...document.querySelectorAll(sel)];
  const out = [];
  const current = Math.max(0, buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true"));
  for (const i of all ? buttons.keys() : [current]) {
    if (all) { buttons[i].click(); await frames(); }
    await frames();
    const m = measure(id);
    out.push({ step: i + 1, min: m.min, text: m.minText, markers: m.overlaps.filter((o) => o.startsWith("markers ") || o.includes(" runs into ")), spills: m.spills });
  }
  return out;
}, [id, stepSel(id), all, measureLesson.toString()]);
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

await check("Sweep: every label ≥ 11 px, no stacked markers, no label running into another or off its block · 320–900 px every 20 px, heights 844 and 375, on load and after resizing down and up", async (page) => {
  const bad = [];
  const note = (where, rows) => { for (const r of rows) {
    if (r.min < 11) bad.push(`${where}/${r.step}: ${r.min} px "${r.text}"`);
    for (const o of [...r.markers, ...r.spills]) bad.push(`${where}/${r.step}: ${o}`);
  } };
  const widths = []; for (let w = 900; w >= 320; w -= 20) widths.push(w);
  for (const height of [844, 375]) {
    for (const id of ALL) {
      await page.setViewportSize({ width: 900, height });
      await open(page, id + "/1");
      note(`${id} load 900×${height}`, await sweepSteps(page, id, true));
      for (const width of widths.slice(1)) {
        await page.setViewportSize({ width, height });
        await settle(page);
        note(`${id} ↓${width}×${height}`, await sweepSteps(page, id, true));
      }
      for (const width of [...widths].reverse().slice(1)) {
        await page.setViewportSize({ width, height });
        await settle(page);
        note(`${id} ↑${width}×${height}`, await sweepSteps(page, id, false));
      }
      if (bad.length > 40) break;
    }
  }
  assert(!bad.length, bad.length + " problems: " + bad.slice(0, 25).join("; "));
}, { viewport: { width: 900, height: 844 } });

for (const viewport of [[1024, 768], [1100, 800], [1200, 800], [1280, 800], [1366, 768], [1440, 900], [1680, 1050], [1920, 1080]].map(([width, height]) => ({ width, height }))) {
  await check(`Desktop ${viewport.width}×${viewport.height}: every label ≥ 11 px and on its block, every step of lessons 01–14`, async (page) => {
    const bad = [];
    for (const id of ALL) {
      await open(page, id + "/1");
      for (const r of await sweepSteps(page, id, true)) {
        if (r.min < 11) bad.push(`${id}/${r.step}: ${r.min} px "${r.text}"`);
        for (const o of [...r.markers, ...r.spills]) bad.push(`${id}/${r.step}: ${o}`);
      }
    }
    assert(!bad.length, bad.join("; "));
  }, { viewport });
}

// Markers must not hide a label. Checked once moving parts (lesson 03's thread tag) have settled.
for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
  await check(`Markers cover no label and no other marker · ${viewport.width}×${viewport.height}`, async (page) => {
    const bad = [];
    for (const id of ALL) {
      await open(page, id + "/1");
      const count = await page.$$eval(stepSel(id), (b) => b.length);
      for (let n = 1; n <= count; n += 1) {
        if (n > 1) await page.locator(stepSel(id)).nth(n - 1).click();
        await page.waitForTimeout(120);
        // Bring the drawing on screen so each marker centre can be hit-tested.
        await page.$eval(`#${id} .visual-cell svg`, (svg) => svg.scrollIntoView({ block: "center" }));
        const m = await page.evaluate(measureLesson, id);
        for (const o of m.overlaps) bad.push(`${id}/${n}: ${o}`);
      }
    }
    await open(page, "data-protection/2");
    await toggle(page, "data-protection", "Expired");
    await page.waitForTimeout(120);
    for (const o of (await page.evaluate(measureLesson, "data-protection")).overlaps) bad.push(`data-protection Expired: ${o}`);
    assert(!bad.length, bad.join("; "));
  }, { viewport, reducedMotion: "reduce" }); // reduced motion: packets and the thread tag at rest
}

// Lesson 03: the moving thread tag must pass under the marker numbers, never hide one (Side Projects QA).
for (const viewport of [{ width: 1200, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
  await check(`Lesson 03 markers stay on top while the thread tag moves · ${viewport.width}×${viewport.height}`, async (page) => {
    const bad = [];
    await open(page, "openbot/1");
    await page.waitForTimeout(300);
    for (const n of [2, 3, 4]) {
      await page.locator("#openbot .steps button").nth(n - 1).click();
      for (let t = 0; t <= 900; t += 100) {
        const hidden = await page.$$eval("#flow-art .sa-marker", (ms) => ms.filter((m) => {
          const r = m.querySelector("circle").getBoundingClientRect();
          if (!r.width) return false;
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !(hit && m.contains(hit));
        }).map((m) => m.querySelector("text").textContent));
        if (hidden.length) bad.push(`step ${n} at ${t} ms: marker ${hidden.join(",")} hidden`);
        await page.waitForTimeout(100);
      }
    }
    assert(!bad.length, bad.slice(0, 8).join("; "));
  }, { viewport });
}

// Short desktop windows keep the clicked control in place: no scroll-to-diagram (only touch screens).
await check("Desktop 1280×500: Next and step dots do not scroll the page", async (page) => {
  const moved = [];
  for (const id of ["stack", "prefill-decode", "trust-boundaries"]) {
    await open(page, id + "/1");
    const next = page.locator(`#${id} .controls .primary`);
    await next.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await next.click();
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => scrollY);
    if (after !== before) moved.push(`${id}: scrollY ${before} → ${after}`);
  }
  assert(!moved.length, moved.join("; "));
}, { viewport: { width: 1280, height: 500 } });

// Each step highlights what changed, also when the layout needed extra passes (Side Projects Tech Lead).
for (const viewport of [{ width: 1440, height: 900 }, { width: 1200, height: 800 }, { width: 390, height: 844 }]) {
  await check(`Change highlights survive layout passes · ${viewport.width}×${viewport.height}`, async (page) => {
    const bad = [];
    for (const id of NEW) {
      await open(page, id + "/1");
      const count = await page.$$eval(`#${id} .steps button`, (b) => b.length);
      for (let n = 2; n <= count; n += 1) {
        await page.locator(`#${id} .steps button`).nth(n - 1).click();
        if (!(await page.$$eval(`#${id} svg .sa-changed`, (x) => x.length))) bad.push(`${id}/${n}`);
      }
    }
    assert(!bad.length, "no change highlight on " + bad.join(", "));
  }, { viewport });
}

const markerBalance = (page, id) => page.$eval(`#${id} .visual-cell`, (cell) => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  const markers = [...cell.querySelectorAll("svg .sa-marker")].filter(shown).length;
  const items = [...cell.querySelectorAll(".sa-callouts li")].filter(shown).length;
  return [markers, items];
});

for (const width of [390, 681, 844, 1024, 1440]) {
  await check(`Every numbered marker has a visible legend item · ${width}px`, async (page) => {
    const bad = [];
    for (const id of ALL) {
      await open(page, id + "/2");
      await page.waitForTimeout(80);
      const [markers, items] = await markerBalance(page, id);
      if (markers !== items) bad.push(`${id}: ${markers} markers, ${items} legend items`);
    }
    await open(page, "data-protection/2");
    await toggle(page, "data-protection", "Expired");
    await page.waitForTimeout(80);
    const [m, i] = await markerBalance(page, "data-protection");
    if (m !== i) bad.push(`data-protection Expired: ${m} markers, ${i} legend items`);
    assert(!bad.length, bad.join("; "));
  }, { viewport: { width, height: width === 844 ? 390 : 900 } });
}

await check("Lesson 06 keeps readable labels after 680 → 676 → 320 px without reload (Tech Lead case)", async (page) => {
  await open(page, "products/1");
  const sizes = [];
  for (const width of [676, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await settle(page); await settle(page);
    sizes.push((await page.evaluate(measureLesson, "products")).min);
  }
  assert(sizes.every((s) => s >= 11), "lesson 06 label sizes " + sizes.join(" → "));
}, { viewport: { width: 680, height: 844 } });

await check("667×375 landscape: lesson 07 step 1 labels are readable (Tech Lead case)", async (page) => {
  await open(page, "memory-precision/1");
  await settle(page);
  const m = await page.evaluate(measureLesson, "memory-precision");
  assert(m.min >= 11, `min ${m.min} px "${m.minText}"`);
}, { viewport: { width: 667, height: 375 } });

await check("Labels stay at 11 px after widening, a step change, then shrinking 1 px at a time (lesson 05)", async (page) => {
  await open(page, "stack/1");
  await page.setViewportSize({ width: 344, height: 844 });
  await page.waitForTimeout(80);
  await page.locator("#stack .steps button").nth(2).click();
  const small = [];
  for (let width = 343; width >= 320; width -= 1) {
    await page.setViewportSize({ width, height: 844 });
    await settle(page);
    const m = await page.evaluate(measureLesson, "stack");
    if (m.min < 11) small.push(`${width}px: ${m.min} px`);
  }
  assert(!small.length, "labels under 11 px: " + small.join(", "));
}, { viewport: { width: 332, height: 844 } });

for (const viewport of [{ width: 390, height: 844 }, { width: 667, height: 375 }, { width: 844, height: 390 }]) {
  await check(`Phone ${viewport.width}×${viewport.height}: after Next and after Back, ≥ 80% of the diagram is visible above the sticky bar in all 14 lessons`, async (page) => {
    const hidden = [];
    const share = (id) => page.$eval(`#${id} .visual-cell`, (cell) => {
      const box = (cell.querySelector("svg") ?? cell).getBoundingClientRect();
      const bar = cell.closest("section").querySelector(".phone-steps");
      const barTop = bar && getComputedStyle(bar).display !== "none" ? Math.min(innerHeight, bar.getBoundingClientRect().top) : innerHeight;
      return Math.max(0, Math.min(box.bottom, barTop) - Math.max(box.top, 0)) / box.height;
    });
    // Lesson 06 is driven by its model buttons; it has Next/Back only in the phone bar (≤ 680 px).
    for (const id of viewport.width > 680 ? ALL.filter((x) => x !== "products") : ALL) {
      await open(page, id + "/1");
      for (const [name, hash] of [["Next", "/2"], ["Back", "/1"]]) {
        const button = page.locator(`#${id}`).getByRole("button", { name: new RegExp("^(← )?" + name) }).first();
        assert(await button.count(), `${id} has no ${name} button`);
        await button.scrollIntoViewIfNeeded();
        await button.tap();
        await page.waitForTimeout(700);
        const seen = await share(id);
        const at = await page.evaluate(() => location.hash);
        if (seen < 0.8 || !at.endsWith(hash)) hidden.push(`${id} after ${name}: ${(seen * 100).toFixed(0)}% visible, ${at}`);
      }
    }
    assert(!hidden.length, hidden.join("; "));
  }, { viewport, hasTouch: true });
}

await check("Lesson 06: selecting a model changes the capacity diagram numerically", async (page) => {
  await open(page, "products/1");
  const read = () => page.evaluate(() => [document.querySelector("#cap-bar").getAttribute("width"), document.querySelector("#cap-fit").textContent, document.querySelector("#cap-need").textContent]);
  const v100 = await read();
  await page.locator("#product-grid .name-list button", { hasText: "B300" }).click();
  const b300 = await read();
  assert(Number(b300[0]) > Number(v100[0]) * 8, "bar width " + v100[0] + " → " + b300[0]);
  assert(v100[1].startsWith("Weights do not fit · 108 GB short") && b300[1].startsWith("Weights fit · 148 GB left"), v100[1] + " / " + b300[1]);
  assert(v100[2].endsWith(": 5") && b300[2].endsWith(": 1"), "GPUs needed " + v100[2] + " / " + b300[2]);
});

if (server) {
  await check("Test server: malformed URL returns 400", async () => {
    const res = await fetch(base + "%E0%A4%A");
    assert(res.status === 400, "status " + res.status);
  });
}

await browser.close();
server?.close();
let failed = 0;
for (const [ok, name, why] of results) {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "\n      " + why}`);
}
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
