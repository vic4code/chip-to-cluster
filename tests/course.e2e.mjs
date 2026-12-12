// End-to-end checks for the High Performance Computing course.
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

const NEW = ["machine", "cpu-core", "os-basics", "gpu-cores", "gpu-sm", "gpu-memory", "stack", "product-names", "memory-precision", "gpu-links", "gpu-packages", "ai-software-stack", "model-parallelism", "pipeline-bubbles", "training-optimization", "prefill-decode", "inference-optimization", "kv-cache", "quantization", "bottlenecks", "optimization-playbook", "datacenter", "slurm-cluster", "cluster-optimization", "vendor-map", "benchmarks", "customer-problems", "serving-engines", "disaggregated-serving", "speculative-decoding", "inference-runtimes", "rust-serving", "dgx-spark", "ai-hardware-2026", "tpu"];
const ALL = ["machine", "cpu-core", "os-basics", "gpu-cores", "gpu-sm", "gpu-memory", "openbot", "gpu", "stack", "products", "product-names", "memory-precision", "gpu-links", "gpu-packages", "ai-software-stack", "model-parallelism", "pipeline-bubbles", "training-optimization", "prefill-decode", "inference-optimization", "kv-cache", "quantization", "bottlenecks", "optimization-playbook", "datacenter", "slurm-cluster", "cluster-optimization", "vendor-map", "benchmarks", "customer-problems", "serving-engines", "disaggregated-serving", "speculative-decoding", "inference-runtimes", "rust-serving", "dgx-spark", "ai-hardware-2026", "tpu"];
const results = [];
const engine = process.env.COURSE_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch();

async function check(name, fn, options = {}) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return; // ONLY=regex runs a subset
  if (process.env.TRACE || process.env.CI) console.error("RUN   " + name); // TRACE=1 (and CI) shows which check is running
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
// A hash-only goto resolves before the page's hashchange handler runs; the extra task lets the
// router show the new lesson before any check reads it.
const open = async (page, hash) => {
  await page.goto(base + "#/" + hash);
  await page.waitForFunction(() => document.querySelector(".course-progress"));
  await page.evaluate(() => new Promise((done) => setTimeout(done, 0)));
};
const readout = (page, lesson) => page.$$eval(`#${lesson} .state-rows > div`, (rows) => Object.fromEntries(rows.map((r) => [r.querySelector("dt").textContent, r.querySelector("dd").textContent])));
const toggle = (page, lesson, text) => page.locator(`#${lesson} .sa-toggle button`, { hasText: text }).first().click();
const pressedStep = (page, lesson) => page.$eval(`#${lesson} .steps`, (el) => [...el.querySelectorAll("button")].findIndex((b) => b.getAttribute("aria-pressed") === "true"));
const sceneHash = (page, lesson) => page.$eval(`#${lesson} svg`, (svg) => {
  const clone = svg.cloneNode(true);
  clone.querySelectorAll("g[aria-hidden]").forEach((g) => g.replaceChildren()); // in-flight packets
  // Hash only what is drawn: drop bookkeeping attributes that are never rendered.
  clone.querySelectorAll("[data-key],[data-sig]").forEach((n) => { n.removeAttribute("data-key"); n.removeAttribute("data-sig"); });
  // The entry delay is timing, not drawing: a replay staggers the same items differently.
  return clone.getAttribute("viewBox") + clone.innerHTML.replace(/ class="sa-changed( sa-new)?"| sa-changed( sa-new)?/g, "").replace(/ ?--sa-delay: \d+ms;/g, "").replace(/ style=""/g, "");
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
await check("Header tabs, search and context match the selected lesson", async (page) => {
  await open(page, "machine/1");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Learn", "a lesson sits under Learn");
  await page.getByRole("navigation", { name: "Site" }).getByText("Glossary").click();
  await page.waitForURL("**/#/glossary");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Glossary", "glossary entry");
  await open(page, "machine/1"); // the glossary page has a search box of its own
  await page.keyboard.press("/");
  await page.getByRole("searchbox").fill("no such topic");
  assert(await page.locator("#search-empty").isVisible(), "empty search");
  await page.getByRole("searchbox").fill("prefill");
  await page.locator("#search-results a").first().filter({ hasText: "Prefill and decode" }).waitFor();
  await page.getByRole("searchbox").press("Enter");
  await page.waitForURL("**/#/prefill-decode/1");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Learn", "tab follows search (prefill-decode is a lesson)");
  assert(!await page.locator("#lesson-search").isVisible(), "search closes");
  await page.keyboard.press("ArrowRight");
  await page.waitForURL("**/#/prefill-decode/2");
  await page.locator(".complete-button").click();
  assert(await page.locator(".course-group", { has: page.locator("a[aria-current=page]") }).locator(".group-count").textContent() === "1/4", "group progress (06. LLM Inference has 4 lessons)");
});

await check("Coach layer: chips, metric cards, key idea, what changed, checklist, pause and replay keys", async (page) => {
  for (const id of ALL.concat(["products"])) {
    await open(page, id + "/1");
    const chips = await page.locator(`#${id} .lesson-chips .chip`).count();
    assert(chips === 3, id + " lesson chips: " + chips);
    const learn = await page.locator(`#${id} .learn-card li`).count();
    assert(learn >= 3, id + " learn items: " + learn);
    const metrics = await page.$$eval(`#${id} .metric`, (els) => els.map((m) => [m.querySelector("dt").textContent, m.querySelector("dd").textContent]));
    const state = await readout(page, id);
    assert(metrics.length >= 1 && metrics.every(([k, v]) => state[k] === v), id + " metric cards mirror the live state");
    const idea = await page.locator(`#${id} .key-idea`).isVisible();
    const note = await page.locator(`#${id} .sa-notice`).isVisible().catch(() => false);
    assert(idea !== note, id + " exactly one key-idea box");
  }
  await open(page, "prefill-decode/1");
  assert(!await page.locator("#prefill-decode .what-changed").isVisible(), "no diff on the first step");
  assert(await page.locator('#prefill-decode .learn-card li[data-done="true"]').count() === 0, "nothing ticked at step 1");
  await page.locator("#prefill-decode .controls .primary").click();
  await page.waitForURL("**/#/prefill-decode/2");
  const changed = await page.$$eval("#prefill-decode .what-changed li", (els) => els.map((li) => li.dataset.sign + li.textContent));
  assert(changed.some((c) => c.startsWith("~Phase: Prefill")), "what changed lists the new phase: " + changed.join(" | "));
  assert(await page.locator('#prefill-decode .learn-card li[data-done="true"]').count() === 1, "KV item ticked at step 2");
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press(" ");
  assert(await page.locator("#prefill-decode .sa-pause").getAttribute("aria-pressed") === "true", "Space pauses");
  assert(await page.evaluate(() => document.documentElement.classList.contains("sa-paused")), "paused class");
  await page.keyboard.press(" ");
  assert(await page.locator("#prefill-decode .sa-pause").getAttribute("aria-pressed") === "false", "Space resumes");
  await page.waitForTimeout(1800);
  const running = () => page.$eval("#prefill-decode svg", (svg) => svg.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && !a.effect?.target?.classList?.contains("sa-ring") && !a.effect?.target?.classList?.contains("sa-led-glow")).length); // arrival rings and busy-LED glow are ambient and keep going (pause and reduced motion stop them)
  assert(await running() === 0, "step animation has finished before replay");
  await page.locator("#prefill-decode .controls button", { hasText: "Back" }).focus();
  await page.keyboard.press("r");
  assert(page.url().endsWith("#/prefill-decode/2"), "R keeps the step");
  assert(await running() > 0, "R (even with focus on a button) restarts the step's animation");
  // Pausing never hides the next step: moving on resumes.
  await page.locator("body").click({ position: { x: 5, y: 300 } });
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowRight");
  await page.waitForURL("**/#/prefill-decode/3");
  assert(await page.locator("#prefill-decode .sa-pause").getAttribute("aria-pressed") === "false", "a new step resumes the animation");
  assert(await page.locator("#prefill-decode .learn-card li").first().textContent().then((t) => t.includes("(covered)")), "checklist state is announced");
});

await check("Coach metric cards: every card visible, labels ≥ 11 px, clear of Replay/Pause at all widths", async (page) => {
  for (const width of [320, 390, 667, 844, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    for (const id of ["prefill-decode", "gpu-links", "memory-precision", "inference-optimization", "machine", "products"]) {
      await open(page, id + (id === "products" ? "/1" : "/2"));
      const issues = await page.evaluate((id) => {
        const sec = document.getElementById(id), strip = sec.querySelector(".metric-strip"), out = [];
        const sb = strip.getBoundingClientRect();
        for (const m of strip.querySelectorAll(".metric")) {
          const b = m.getBoundingClientRect();
          if (b.right > sb.right + 1 || b.bottom > sb.bottom + 1 || b.right > innerWidth || b.left < 0) out.push("clipped card");
          for (const t of m.querySelectorAll("dt, dd")) if (parseFloat(getComputedStyle(t).fontSize) < 11) out.push("label < 11px");
          const dt = m.querySelector("dt");
          if (dt.scrollWidth > dt.clientWidth + 1) out.push("label cut off");
        }
        for (const t of sec.querySelectorAll(".sa-scene-tools button")) {
          const b = t.getBoundingClientRect();
          if (b.left < sb.right && b.right > sb.left && b.top < sb.bottom && b.bottom > sb.top) out.push("covers Replay/Pause");
        }
        return [...new Set(out)];
      }, id);
      assert(!issues.length, `${width}px ${id}: ${issues.join(", ")}`);
    }
  }
});

await check("Retired Security lesson links open the course start instead of a random step", async (page) => {
  for (const hash of ["trust-boundaries/1", "access-control/2", "data-protection/3", "incident-response/4", "rag-isolation/3"]) {
    await open(page, hash);
    await page.waitForURL("**/#/machine/1");
    assert(!await page.locator("#machine").isHidden(), hash + " shows lesson 01");
  }
});

await check("Notebook header controls and step tags fit at phone and tablet widths", async (page) => {
  await open(page, "ai-software-stack/2");
  for (const width of [320, 390, 681, 768, 844, 900, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const failures = await page.evaluate(() => {
      const visible = [...document.querySelectorAll(".course-top a, .course-top button")].filter(el => el.offsetWidth);
      const boxes = visible.map(el => el.getBoundingClientRect());
      const issues = [];
      for (const [i, box] of boxes.entries()) {
        if (box.right > innerWidth || boxes.slice(i + 1).some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) issues.push(visible[i].textContent);
      }
      const panel = document.querySelector("#ai-software-stack .panel");
      if (panel.querySelector(".sa-tag").getBoundingClientRect().bottom > panel.querySelector("h2").getBoundingClientRect().top) issues.push("step tag covers title");
      return issues;
    });
    assert(!failures.length, width + " px: " + failures.join(", "));
  }
});

await check("Notebook pseudocode follows deep links, models, and vendor toggles", async (page) => {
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
  await open(page, "ai-software-stack/2");
  await toggle(page, "ai-software-stack", "AMD · ROCm");
  assert((await page.locator("#ai-software-stack .trace-lines [aria-current=step]").textContent()).includes("aiter"), "AMD stack trace");
  await open(page, "inference-optimization/1");
  await toggle(page, "inference-optimization", "MXFP4");
  assert((await page.locator("#inference-optimization .trace-lines [aria-current=step]").textContent()).includes("MXFP4"), "MXFP4 trace");
  await open(page, "slurm-cluster/2");
  await toggle(page, "slurm-cluster", "AMD");
  assert((await page.locator("#slurm-cluster .trace-lines [aria-current=step]").textContent()).includes("rsmi"), "AMD GRES trace");
  await open(page, "cluster-optimization/1");
  await toggle(page, "cluster-optimization", "Unbound");
  assert((await page.locator("#cluster-optimization .trace-lines [aria-current=step]").textContent()).includes("unbound"), "unbound affinity trace");
});

// A · Engineering
await check("A1 lesson count: 38 lessons in 10 numbered chapters, Cookbook on Cheatsheets", async (page) => {
  await open(page, "machine/1");
  const meta = await page.$$eval("[data-lesson] .lesson-meta", (els) => els.map((e) => e.textContent));
  assert(meta.filter((m) => /^Lesson \d of \d$/.test(m)).length === 38, "expected 38 lessons placed in a chapter, got " + meta.join(";"));
  // Read only the group name (the summary also holds a "0/3" progress counter).
  const groups = await page.$$eval(".course-group", (gs) => gs.map((g) => g.querySelector("summary > span").textContent + ":" + g.querySelectorAll("a").length));
  const want = ["01. Foundations:3", "02. GPU Basics:4", "03. Request Path:4", "04. Reading Hardware:3", "05. Multi-GPU Training:4", "06. LLM Inference:4", "07. Serving Engines:5", "08. Clusters:3", "09. Find & Fix:3", "10. Industry:5"];
  const got = groups;
  assert(JSON.stringify(got) === JSON.stringify(want), "groups " + got.join(" | "));
  assert((await page.textContent(".course-progress")).includes("0 / 38"), "progress total");
  // The cookbook and the companion notes moved from the rail to the Cheatsheets page.
  await open(page, "cheatsheets");
  const sheets = await page.$$eval("#cheatsheets-root a", (as) => as.map((a) => [a.getAttribute("href"), a.textContent]));
  assert(sheets[0][0] === "#/cookbook" && sheets.length === 10 && sheets.slice(1).every(([href, text]) => href.startsWith("https://github.com/vic4code/high-performance-computing/blob/main/") && text.includes("↗")), "cheatsheets " + JSON.stringify(sheets));
});

await check("Navigation: 4 header tabs, 10 numbered chapters in the rail, lesson head shows its chapter and Lesson k of n", async (page) => {
  await open(page, "kv-cache/1");
  const tabs = await page.$$eval(".course-top .top-links a", (as) => as.map((a) => a.textContent));
  assert(JSON.stringify(tabs) === JSON.stringify(["Learn", "Practice", "Cheatsheets", "Glossary"]), "tabs " + tabs.join(","));
  const chapters = await page.$$eval("#course-nav .course-group summary > span", (s) => s.map((x) => x.textContent));
  assert(chapters.length === 10 && chapters.every((c, i) => c.startsWith(String(i + 1).padStart(2, "0") + ". ")), "chapters " + chapters.join(","));
  assert(await page.textContent(".rail-title") === "Course · 38 lessons", "rail heading");
  assert(await page.locator("#course-nav a[aria-current=page]").textContent() === "KV Cache", "short rail name");
  const [chapter, position, title, hook] = await page.$eval("#kv-cache .lesson-head", (h) => [h.querySelector(".lesson-context strong").textContent, h.querySelector(".lesson-meta").textContent, h.querySelector("h1").textContent, h.querySelector(".lesson-hook")?.textContent]);
  assert(chapter === "06. LLM Inference" && position === "Lesson 2 of 4", "lesson head " + chapter + " / " + position);
  assert(title.length > "KV Cache".length && hook?.endsWith("?"), "long H1 and hook: " + title + " | " + hook);
  // Learn reopens the last lesson; Practice and Cheatsheets are routes of their own.
  await open(page, "practice");
  assert(await page.locator("#practice").count() === 1 && await page.textContent("#practice h1") === "Practice", "practice page");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Practice", "practice tab active");
  assert(await page.$eval("#tab-learn", (a) => a.hash) === "#/kv-cache/1", "Learn goes back to the last lesson");
  assert(await page.locator("#course-nav a[aria-current=page]").count() === 0, "no rail lesson selected on Practice");
  await open(page, "cookbook");
  assert(await page.locator(".top-links [aria-current=page]").textContent() === "Cheatsheets", "cookbook sits under Cheatsheets");
});

await check("A1 direct step URLs open the right step with matching text", async (page) => {
  for (const id of NEW) {
    const count = await (async () => { await open(page, id + "/1"); return page.$$eval(`#${id} .steps button`, (b) => b.length); })();
    for (let n = 1; n <= count; n += 1) {
      await open(page, `${id}/${n}`);
      // A hash-only navigation renders the step on the next frame; wait for it instead of racing it.
      await page.waitForFunction(([lesson, i]) => document.querySelectorAll(`#${lesson} .steps button`)[i]?.getAttribute("aria-pressed") === "true", [id, n - 1], { timeout: 3000 }).catch(() => {});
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
  for (const id of ["openbot", "gpu", "stack", "products", "cookbook"]) {
    await page.goto(base + "#" + id);
    assert(await page.$eval("#" + id, (s) => !s.hidden), "old link #" + id);
  }
  // The retired hand-drawn CPU lessons now open "What the operating system does".
  for (const old of ["cpu/2", "context-switch/1"]) {
    await open(page, old);
    await page.waitForFunction(() => location.hash.startsWith("#/os-basics/"));
    assert(await page.$eval("#os-basics", (s) => !s.hidden), "old link #" + old);
  }
  await open(page, "stack/4");
  assert((await readout(page, "stack"))["Layer in focus"] === "Device", "old stack/4 still the device layer");
  // Fractional and inherited-property legacy steps must not crash routing.
  await open(page, "gpu-technologies/2.5");
  await page.waitForFunction(() => location.hash === "#/memory-precision/4");
  await open(page, "constructor/1");
  assert(await page.$eval("#machine", (s) => !s.hidden), "unknown route falls back to lesson 01");
});

await check("A4 saved completion survives and new lessons count", async (page) => {
  await page.goto(base);
  await page.evaluate(() => localStorage.setItem("systems-anatomy.completed", JSON.stringify(["cpu", "gpu-technologies", "stack"])));
  await page.goto(base + "#/inference-optimization/1");
  await page.reload();
  await page.waitForFunction(() => document.querySelector(".course-progress"));
  assert((await page.textContent(".course-progress")).includes("3 / 38"), "carried progress: " + await page.textContent(".course-progress"));
  assert(await page.$eval('a[href="#/memory-precision/1"]', (a) => a.dataset.complete) === "true", "legacy id mapped");
  await page.locator(".complete-button").click();
  assert((await page.textContent(".course-progress")).includes("4 / 38"), "new lesson counts");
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

await check("Glossary: search filters cards and an inline term opens its popover", async (page) => {
  await open(page, "glossary");
  const total = await page.$$eval(".gl-card", (c) => c.length);
  assert(total >= 100, "entries " + total);
  await page.fill("#gl-search", "wavefront");
  const shown = await page.$$eval(".gl-card:not([hidden]) h3", (h) => h.map((x) => x.textContent));
  assert(shown.includes("Wavefront") && shown.length < total, "search " + shown);
  await open(page, "gpu-cores/2");
  const term = page.locator('#gpu-cores .explanation .gl-term[data-gl="sm"]').first();
  await term.click();
  const [hidden, text] = await page.$eval("#gl-pop", (p) => [p.hidden, p.textContent]);
  assert(!hidden && text.includes("CU (compute unit)") && (await term.getAttribute("aria-expanded")) === "true", "popover " + text);
  await page.keyboard.press("Escape");
  assert(await page.$eval("#gl-pop", (p) => p.hidden), "Escape closes");
  // Course search also finds glossary terms.
  await page.keyboard.press("/");
  await page.getByRole("searchbox").fill("wavefront");
  assert(await page.locator("#search-results [data-term]").count() > 0, "search lists glossary terms");
});

// Practice (#/practice): catalog of short exercises; progress in localStorage "hpc.practice".
const PRACTICE_TOTAL = 28;
await check("Practice catalog: 28 cards, counter, type filters, valid lesson links, English only", async (page) => {
  await open(page, "practice");
  assert(await page.locator("#practice .pr-card").count() === PRACTICE_TOTAL, "cards " + await page.locator("#practice .pr-card").count());
  assert((await page.textContent("#practice .pr-counter")).trim() === `0 of ${PRACTICE_TOTAL} done`, "counter " + await page.textContent("#practice .pr-counter"));
  const cards = await page.$$eval("#practice .pr-card", (list) => list.map((c) => [c.querySelector(".pr-card-link")?.textContent, c.querySelector(".pr-card-lesson")?.textContent, c.querySelector(".pr-facts")?.textContent]));
  assert(cards.every(([title, lesson, facts]) => title && lesson && /^(Beginner|Intermediate|Advanced) · \d+ min$/.test(facts)), "card fields " + JSON.stringify(cards.find(([t, l, f]) => !t || !l || !/min$/.test(f ?? ""))));
  for (const [label, count] of [["Fix the bottleneck", 6], ["Spot the weak point", 5], ["Do the math", 6], ["Quick check", 11], ["All", PRACTICE_TOTAL]]) {
    await page.locator("#practice .pr-chip", { hasText: label }).click();
    assert(await page.locator("#practice .pr-card").count() === count, label + " shows " + await page.locator("#practice .pr-card").count());
  }
  // Every "Review the lesson" target is a real lesson step.
  const bad = await page.evaluate(() => window.HPCPractice.items().filter((x) => !document.getElementById(x.lesson) || !(x.step >= 1 && x.step <= (window.SystemsAnatomyScenes.lessons[x.lesson]?.steps?.length ?? 0))).map((x) => x.id));
  assert(bad.length === 0, "bad lesson links " + bad);
  // The launch kernel<<<8, 256>>> is on gpu-cores step 3 ("Launch"), not the chip map.
  assert(await page.evaluate(() => window.HPCPractice.items().find((x) => x.id === "idle-sms").step) === 3, "idle-sms links to the Launch step");
  assert(await page.locator("#lesson-navigation").isHidden(), "lesson footer hidden on practice");
  let text = await page.evaluate(() => document.body.innerText);
  for (const id of await page.evaluate(() => window.HPCPractice.items().map((x) => x.id))) {
    await open(page, "practice/" + id);
    text += await page.textContent("#practice");
    const words = (await page.textContent("#practice .pr-prompt")).replace("(illustrative)", "").trim().split(/\s+/).length;
    assert(words <= 60, `${id} prompt has ${words} words`);
  }
  assert(!/[぀-ヿ㐀-鿿가-힯]/.test(text), "non-English characters found");
  await open(page, "machine/1");
  assert(await page.locator("#practice").isHidden() && await page.locator("#machine").isVisible(), "leaving practice shows the lesson");
});

await check("Practice: back/forward, unknown id, bad saved progress, focus on the title", async (page) => {
  await open(page, "practice");
  await page.evaluate(() => localStorage.setItem("hpc.practice", "{not json"));
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#practice .pr-counter"));
  assert((await page.textContent("#practice .pr-counter")).trim() === `0 of ${PRACTICE_TOTAL} done`, "corrupt progress reads as none");
  await page.locator("#practice .pr-card-link").first().click();
  await page.waitForFunction(() => /^#\/practice\/./.test(location.hash));
  assert(await page.evaluate(() => document.activeElement?.matches("#practice h1")), "focus moves to the item title");
  await page.goBack();
  await page.waitForFunction(() => location.hash === "#/practice");
  assert(await page.locator("#practice .pr-card").count() === PRACTICE_TOTAL, "back returns to the catalog");
  await page.goForward();
  await page.waitForFunction(() => /^#\/practice\/./.test(location.hash));
  assert(await page.locator("#practice .pr-prompt").isVisible(), "forward reopens the item");
  await open(page, "practice/no-such-item");
  assert(await page.evaluate(() => location.hash) === "#/practice" && await page.locator("#practice .pr-card").count() === PRACTICE_TOTAL, "unknown id falls back to the catalog");
});

await check("Practice: solving a fix and a math item marks Solved, counts, and survives a reload", async (page) => {
  await open(page, "practice/first-token");
  await page.locator("#practice .pr-option", { hasText: "Tokenize the prompt faster" }).click();
  assert(await page.$eval("#practice .pr-feedback", (f) => f.dataset.result) === "wrong", "wrong answer flagged");
  assert((await page.textContent("#practice .pr-counter")).startsWith("0 of"), "wrong answer does not count");
  await page.locator("#practice .pr-option", { hasText: "Continuous batching" }).click();
  const after = await page.textContent("#practice .pr-feedback");
  assert(after.includes("400 ms → 20 ms") && after.includes("478 ms → 76 ms"), "before/after numbers " + after);
  assert((await page.textContent("#practice .pr-counter")).startsWith("1 of"), "counter after fix");
  assert(await page.locator("#practice .pr-item-head .pr-solved").isVisible(), "Solved badge on item");
  await open(page, "practice/kv-bytes");
  await page.fill("#practice .pr-math input", "1000");
  await page.locator("#practice .pr-check").click();
  assert(await page.$eval("#practice .pr-feedback", (f) => f.dataset.result) === "wrong", "far-off number rejected");
  assert((await page.textContent("#practice .pr-feedback")).includes("131,072"), "formula shown after answering");
  await page.fill("#practice .pr-math input", "65,536"); // forgot K and V: close, but not solved
  await page.locator("#practice .pr-check").click();
  assert(await page.$eval("#practice .pr-feedback", (f) => f.dataset.result) === "wrong", "half answer (missing K and V) not accepted");
  assert((await page.textContent("#practice .pr-counter")).startsWith("1 of"), "close answer does not count");
  await page.fill("#practice .pr-math input", "abc");
  await page.locator("#practice .pr-check").click();
  assert((await page.textContent("#practice .pr-feedback")).includes("Enter a number"), "text input asks for a number");
  await page.fill("#practice .pr-math input", "130,000"); // within 15%
  await page.locator("#practice .pr-check").click();
  assert(await page.$eval("#practice .pr-feedback", (f) => f.dataset.result) === "right", "answer within 15% accepted");
  assert((await page.textContent("#practice .pr-counter")).trim() === `2 of ${PRACTICE_TOTAL} done`, "counter after math");
  await open(page, "practice/decode-wait");
  await page.locator('#practice [data-part="hbm"]').click();
  assert(await page.$eval("#practice .pr-feedback", (f) => f.dataset.result) === "right", "diagram part accepted");
  await page.goto(base + "#/practice");
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#practice .pr-card"));
  assert((await page.textContent("#practice .pr-counter")).trim() === `3 of ${PRACTICE_TOTAL} done`, "progress after reload " + await page.textContent("#practice .pr-counter"));
  const solved = await page.$$eval("#practice .pr-card[data-solved] .pr-card-link", (l) => l.map((a) => a.getAttribute("href")));
  assert(solved.length === 3 && solved.includes("#/practice/first-token") && solved.includes("#/practice/kv-bytes"), "solved cards " + solved);
  assert(await page.locator('#practice .pr-card[data-id="kv-bytes"] .pr-solved').textContent() === "Solved ✓", "Solved badge on card");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("hpc.practice")));
  assert(stored.includes("first-token") && stored.includes("kv-bytes"), "stored " + stored);
});

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  await check(`Practice items fit and stack, answered, one of each type · ${viewport.width}×${viewport.height}`, async (page) => {
    const answer = {
      "first-token": (p) => p.locator("#practice .pr-option", { hasText: "Continuous batching" }).click(),
      "kv-room": (p) => p.locator("#practice .pr-option", { hasText: "FP8" }).click(),
      "decode-wait": (p) => p.locator('#practice [data-part="hbm"]').click(),
      "narrow-pipe": (p) => p.locator('#practice [data-part="pcie"]').click(),
      "kv-bytes": async (p) => { await p.fill("#practice .pr-math input", "131072"); await p.locator("#practice .pr-check").click(); },
      "check-machine": (p) => p.locator("#practice .pr-option").first().click(),
    };
    for (const [id, act] of Object.entries(answer)) {
      await open(page, "practice/" + id);
      await act(page);
      const [overflowX, scrollH] = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth, document.documentElement.scrollHeight]);
      assert(overflowX <= 0, `${id} overflows by ${overflowX}px`);
      if (viewport.width >= 1440) assert(scrollH <= viewport.height, `${id} scrolls: ${scrollH}px`);
      const boxes = await page.$$eval("#practice .pr-crumb, #practice .pr-item-head, #practice .pr-prompt, #practice .pr-work, #practice .pr-feedback, #practice .pr-actions", (els) => els.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom, r.left, r.right]));
      for (let i = 1; i < boxes.length; i += 1) assert(boxes[i][0] >= boxes[i - 1][1] - 1, `${id} block ${i} overlaps the one above`);
      assert(boxes.every(([, , left, right]) => left >= 0 && right <= viewport.width), `${id} block off screen`);
    }
    await open(page, "practice");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert(overflow <= 0, "catalog overflows by " + overflow);
  }, { viewport });
}

await check("A8 English only, computing track rendered", async (page) => {
  await open(page, "machine/1");
  const text = await page.evaluate(() => document.body.innerText);
  assert(!/[぀-ヿ㐀-鿿]/.test(text), "non-English characters found");
  await open(page, "ai-software-stack/1");
  assert((await page.textContent("main")).length > 0, "rendered");
});

await check("A8b every Markdown file in the repo is English", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith(".md")) {
        readFileSync(path, "utf8").split("\n").forEach((line, i) => {
          if (/[　-〿぀-ヿ㐀-鿿＀-￯]/.test(line)) found.push(`${path.slice(root.length + 1)}:${i + 1}`);
        });
      }
    }
  };
  walk(root);
  assert(found.length === 0, "non-English text in " + found.slice(0, 5).join(", ") + (found.length > 5 ? ` (+${found.length - 5} more)` : ""));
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
  const route = await page.$eval("#gpu-links svg .sa-motion path", (p) => p.getAttribute("d").match(/-?[\d.]+/g).map(Number));
  assert(route[1] > route[3], "local read should move from HBM (front) to compute: " + route);
});

await check("Gate 10 AI software stack: CUDA vs ROCm 1:1 layers across all 5 steps", async (page) => {
  await open(page, "ai-software-stack/2");
  let r = await readout(page, "ai-software-stack");
  assert(r["Key components"].includes("CUTLASS") && r["1:1 counterpart"].includes("AITER"), "NVIDIA fused layer");
  await toggle(page, "ai-software-stack", "AMD · ROCm");
  r = await readout(page, "ai-software-stack");
  assert(r["Key components"].includes("Composable Kernel") && r["Key components"].includes("AITER"), "AMD fused layer");
  await page.locator("#ai-software-stack .steps button").nth(2).click();
  r = await readout(page, "ai-software-stack");
  assert(r["Key components"].includes("hipBLASLt") && r["Key components"].includes("RCCL"), "AMD math/comm");
});

await check("Gate 11 model & data parallelism: DDP vs FSDP, TP intra-node, PP/CP/EP", async (page) => {
  await open(page, "model-parallelism/1");
  let r = await readout(page, "model-parallelism");
  assert(r["Parallel dimension"].includes("DDP"), "DDP default");
  await toggle(page, "model-parallelism", "ZeRO-3 / FSDP");
  r = await readout(page, "model-parallelism");
  assert(r["Collective primitive"].includes("All-Gather"), "FSDP collective");
  await page.locator("#model-parallelism .steps button").nth(1).click();
  r = await readout(page, "model-parallelism");
  assert(r["Recommended domain"].includes("NVLink"), "TP inside node");
  await toggle(page, "model-parallelism", "AMD · xGMI");
  r = await readout(page, "model-parallelism");
  assert(r["Recommended domain"].includes("Infinity Fabric"), "AMD xGMI");
  await page.locator("#model-parallelism .steps button").nth(4).click();
  r = await readout(page, "model-parallelism");
  assert(r["Collective primitive"].includes("All-to-All") && r["Collective primitive"].includes("rocSHMEM"), "MoE EP");
});

await check("Gate 12 training optimization: NeMo vs Primus, BF16 vs FP8/FP4 with FP32 master", async (page) => {
  await open(page, "training-optimization/4");
  let r = await readout(page, "training-optimization");
  assert(r["Active strategy"].includes("BF16") && r["Master weights"].includes("FP32"), "BF16 baseline");
  await toggle(page, "training-optimization", "FP8 / FP4");
  r = await readout(page, "training-optimization");
  assert(r["Active strategy"].includes("FP8 / FP4"), "low-precision training");
  await toggle(page, "training-optimization", "AMD · ROCm Primus");
  await page.locator("#training-optimization .steps button").nth(4).click();
  r = await readout(page, "training-optimization");
  assert(r["Training stack"].includes("Primus"), "AMD Primus suite");
});

await check("Gate 13 inference optimization: NVFP4 vs MXFP4, TRT-LLM/Dynamo vs Quark/AITER/SGLang", async (page) => {
  await open(page, "inference-optimization/1");
  let r = await readout(page, "inference-optimization");
  assert(r["Quantization format"].includes("NVFP4") && r["Quantization format"].includes("16 elements"), "NVFP4 spec");
  await toggle(page, "inference-optimization", "MXFP4");
  r = await readout(page, "inference-optimization");
  assert(r["Quantization format"].includes("MXFP4") && r["Quantization format"].includes("32 elements") && r["Scale & hardware"].includes("E8M0"), "MXFP4 spec");
  await toggle(page, "inference-optimization", "AMD · Quark");
  await page.locator("#inference-optimization .steps button").nth(3).click();
  r = await readout(page, "inference-optimization");
  assert(r["KV transfer / cache"].includes("Mooncake"), "AMD PD transfer");
});

// Readability (QA A7, Tech Lead): measured from the real screen transform of every label.
const stepSel = (id) => (id === "products" ? "#product-grid .name-list button" : `#${id} .steps button`);
// In-page: optionally click through every step; after each, wait two frames and measure.
const sweepSteps = (page, id, all) => page.evaluate(async ([id, sel, all, fn]) => {
  const measure = new Function("return " + fn)();
  // Two frames, or 250 ms if the browser stops painting under load; a lost frame must not hang the run.
  const frames = () => new Promise((r) => { setTimeout(r, 250); requestAnimationFrame(() => requestAnimationFrame(r)); });
  const buttons = [...document.querySelectorAll(sel)];
  const out = [];
  const current = Math.max(0, buttons.findIndex((b) => b.getAttribute("aria-pressed") === "true"));
  for (const i of all ? buttons.keys() : [current]) {
    if (all) { buttons[i].click(); await frames(); }
    await frames();
    // Measure the settled drawing: a block that is still sliding in (sa-enter lifts and scales it) is not where it will rest.
    for (const anim of document.getAnimations()) if (anim.animationName === "sa-enter" || anim.id === "sa-move") anim.finish();
    const m = measure(id);
    out.push({ step: i + 1, min: m.min, text: m.minText, markers: m.overlaps.filter((o) => o.startsWith("markers ") || o.includes(" runs into ")), spills: m.spills });
  }
  return out;
}, [id, stepSel(id), all, measureLesson.toString()]);
const settle = (page) => page.evaluate(() => new Promise((r) => { setTimeout(r, 250); requestAnimationFrame(() => requestAnimationFrame(r)); }));
// A stuck page fails this check with the lesson and width instead of hanging CI until its time limit.
const guard = (promise, where, ms = 60000) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("stuck at " + where)), ms))]);

await check("Sweep: every label ≥ 11 px, no stacked markers, no label running into another or off its block · 320–900 px every 20 px, heights 844 and 375, on load and after resizing down and up", async (page) => {
  const bad = [];
  const note = (where, rows) => { for (const r of rows) {
    if (r.min < 11) bad.push(`${where}/${r.step}: ${r.min} px "${r.text}"`);
    for (const o of [...r.markers, ...r.spills]) bad.push(`${where}/${r.step}: ${o}`);
  } };
  const widths = []; for (let w = 900; w >= 320; w -= 20) widths.push(w);
  // One lesson at a time on a fresh document; a lesson that stalls once is retried once on a new one.
  const sweepLesson = async (id, height) => {
    const found = [];
    const add = (where, rows) => found.push([where, rows]);
    await page.goto("about:blank");
    await page.setViewportSize({ width: 900, height });
    await open(page, id + "/1");
    add(`${id} load 900×${height}`, await guard(sweepSteps(page, id, true), `${id} load 900×${height}`));
    for (const width of widths.slice(1)) {
      await page.setViewportSize({ width, height });
      await guard(settle(page), `${id} ↓${width}×${height} settle`);
      add(`${id} ↓${width}×${height}`, await guard(sweepSteps(page, id, true), `${id} ↓${width}×${height}`));
    }
    for (const width of [...widths].reverse().slice(1)) {
      await page.setViewportSize({ width, height });
      await guard(settle(page), `${id} ↑${width}×${height} settle`);
      add(`${id} ↑${width}×${height}`, await guard(sweepSteps(page, id, false), `${id} ↑${width}×${height}`));
    }
    return found;
  };
  for (const height of [844, 375]) {
    for (const id of ALL) {
      let found;
      try { found = await sweepLesson(id, height); }
      catch (error) {
        if (!String(error.message).startsWith("stuck at")) throw error;
        console.error("retry " + id + " at height " + height + " after: " + error.message);
        found = await sweepLesson(id, height);
      }
      for (const [where, rows] of found) note(where, rows);
      if (bad.length > 40) break;
    }
  }
  assert(!bad.length, bad.length + " problems: " + bad.slice(0, 25).join("; "));
}, { viewport: { width: 900, height: 844 } });

for (const viewport of [[1024, 768], [1100, 800], [1200, 800], [1280, 800], [1366, 768], [1440, 900], [1680, 1050], [1920, 1080]].map(([width, height]) => ({ width, height }))) {
  await check(`Desktop ${viewport.width}×${viewport.height}: every label ≥ 11 px and on its block, every step of lessons 01–38`, async (page) => {
    const bad = [];
    for (const id of ALL) {
      await open(page, id + "/1");
      for (const r of await guard(sweepSteps(page, id, true), `${id} at ${viewport.width}px`)) {
        if (r.min < 11) bad.push(`${id}/${r.step}: ${r.min} px "${r.text}"`);
        for (const o of [...r.markers, ...r.spills]) bad.push(`${id}/${r.step}: ${o}`);
      }
    }
    assert(!bad.length, bad.join("; "));
  }, { viewport });
}

// Markers must not hide a label. Checked once moving parts (lesson 07's thread tag) have settled.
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
    await open(page, "ai-software-stack/2");
    await toggle(page, "ai-software-stack", "AMD · ROCm");
    await page.waitForTimeout(120);
    for (const o of (await page.evaluate(measureLesson, "ai-software-stack")).overlaps) bad.push(`ai-software-stack AMD: ${o}`);
    assert(!bad.length, bad.join("; "));
  }, { viewport, reducedMotion: "reduce" }); // reduced motion: packets and the thread tag at rest
}

// Lesson 07: the moving thread tag must pass under the marker numbers, never hide one (Side Projects QA).
for (const viewport of [{ width: 1200, height: 800 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 390, height: 844 }]) {
  await check(`Lesson 07 markers stay on top while the thread tag moves · ${viewport.width}×${viewport.height}`, async (page) => {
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
  for (const id of ["stack", "prefill-decode", "inference-optimization"]) {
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
  const markers = [...cell.querySelectorAll("svg .sa-marker")].filter((m) => !m.closest(".sa-motion")).filter(shown).length; // skip fading copies of the last step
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
    await open(page, "inference-optimization/1");
    await toggle(page, "inference-optimization", "MXFP4");
    await page.waitForTimeout(80);
    const [m, i] = await markerBalance(page, "inference-optimization");
    if (m !== i) bad.push(`inference-optimization MXFP4: ${m} markers, ${i} legend items`);
    assert(!bad.length, bad.join("; "));
  }, { viewport: { width, height: width === 844 ? 390 : 900 } });
}

await check("Lesson 10 keeps readable labels after 680 → 676 → 320 px without reload (Tech Lead case)", async (page) => {
  await open(page, "products/1");
  const sizes = [];
  for (const width of [676, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await settle(page); await settle(page);
    sizes.push((await page.evaluate(measureLesson, "products")).min);
  }
  assert(sizes.every((s) => s >= 11), "lesson 10 label sizes " + sizes.join(" → "));
}, { viewport: { width: 680, height: 844 } });

await check("667×375 landscape: lesson 12 step 1 labels are readable (Tech Lead case)", async (page) => {
  await open(page, "memory-precision/1");
  await settle(page);
  const m = await page.evaluate(measureLesson, "memory-precision");
  assert(m.min >= 11, `min ${m.min} px "${m.minText}"`);
}, { viewport: { width: 667, height: 375 } });

await check("Labels stay at 11 px after widening, a step change, then shrinking 1 px at a time (lesson 09)", async (page) => {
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
  await check(`Phone ${viewport.width}×${viewport.height}: after Next and after Back, ≥ 80% of the diagram is visible above the sticky bar in all 38 lessons`, async (page) => {
    const hidden = [];
    const share = (id) => page.$eval(`#${id} .visual-cell`, (cell) => {
      const box = (cell.querySelector("svg") ?? cell).getBoundingClientRect();
      const bar = cell.closest("section").querySelector(".phone-steps");
      const barTop = bar && getComputedStyle(bar).display !== "none" ? Math.min(innerHeight, bar.getBoundingClientRect().top) : innerHeight;
      return Math.max(0, Math.min(box.bottom, barTop) - Math.max(box.top, 0)) / box.height;
    });
    // Lesson 10 is driven by its model buttons; it has Next/Back only in the phone bar (≤ 680 px).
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

await check("Lesson 10: selecting a model changes the capacity diagram numerically", async (page) => {
  await open(page, "products/1");
  const read = () => page.evaluate(() => [document.querySelector("#cap-bar").getAttribute("width"), document.querySelector("#cap-fit").textContent, document.querySelector("#cap-need").textContent]);
  const v100 = await read();
  await page.locator("#product-grid .name-list button", { hasText: "B300" }).click();
  const b300 = await read();
  assert(Number(b300[0]) > Number(v100[0]) * 8, "bar width " + v100[0] + " → " + b300[0]);
  assert(v100[1].startsWith("Weights do not fit · 108 GB short") && b300[1].startsWith("Weights fit · 148 GB left"), v100[1] + " / " + b300[1]);
  assert(v100[2].endsWith(": 5") && b300[2].endsWith(": 1"), "GPUs needed " + v100[2] + " / " + b300[2]);
});

for (const width of [320, 390, 768, 881, 1024, 1101, 1201, 1440, 1501, 1701, 1920]) {
  await check(`Home landing page: headline, chip stage, Learn and Star in the header, labelled hero drawing, no overflow · ${width}px`, async (page) => {
    // First with a saved position: the Learn tab reopens it.
    await open(page, "home");
    await page.evaluate(() => localStorage.setItem("hpc.lastLesson", "#/gpu-sm/6"));
    await page.reload();
    await page.waitForSelector("#home .home-scene svg text");
    const resume = await page.evaluate(() => {
      const link = document.querySelector("#tab-learn");
      const top = [...document.querySelectorAll(".course-top a, .course-top button")].filter((el) => el.offsetWidth);
      const boxes = top.map((el) => el.getBoundingClientRect());
      return { text: link.textContent, hash: link.hash, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        clash: top.filter((el, i) => boxes[i].right > innerWidth + .5 || boxes[i].width < 40 || boxes.slice(i + 1).some((o) => boxes[i].left < o.right && boxes[i].right > o.left && boxes[i].top < o.bottom && boxes[i].bottom > o.top)).map((el) => el.textContent.trim()) };
    });
    assert(resume.text === "Learn" && resume.hash === "#/gpu-sm/6", "resume link " + JSON.stringify(resume));
    assert(resume.overflow <= 0 && !resume.clash.length, "header: overflow " + resume.overflow + ", " + resume.clash.join(", "));
    await page.evaluate(() => { localStorage.removeItem("hpc.lastLesson"); location.hash = "#/gpu-sm/3"; });
    await page.waitForFunction(() => document.querySelector("#tab-learn").hash === "#/gpu-sm/3");
    await page.evaluate(() => localStorage.removeItem("hpc.lastLesson")); // opening a lesson saved it again
    await open(page, "home");
    await page.waitForSelector("#home .home-scene svg text");
    const info = await page.evaluate(() => {
      const home = document.querySelector("#home");
      const svgEl = home.querySelector(".home-scene svg");
      const fonts = [...svgEl.querySelectorAll("text")].filter((t) => t.textContent.trim() && !t.closest("g[aria-hidden]")).map((t) => t.getBoundingClientRect().height);
      const stars = [...document.querySelectorAll("#home a, .course-top a")].filter((a) => /\bStar\b/.test(a.textContent));
      const top = [...document.querySelectorAll(".course-top a, .course-top button")].filter((el) => el.offsetWidth);
      const topBoxes = top.map((el) => el.getBoundingClientRect());
      const stage = [...home.querySelectorAll(".home-stage-chip")].map((el) => el.getBoundingClientRect());
      const box = svgEl.getBoundingClientRect();
      const pills = [...svgEl.querySelectorAll(".sa-namepill")].map((g) => g.getBoundingClientRect());
      return {
        headline: home.querySelector(".home-hero h2")?.textContent, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        stars: stars.map((a) => [a.href, a.target, a.rel]), markers: svgEl.querySelectorAll(".sa-marker").length, pills: pills.length,
        clipped: pills.filter((r) => r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1).length,
        topClash: top.filter((el, i) => topBoxes[i].right > innerWidth + .5 || topBoxes.slice(i + 1).some((o) => topBoxes[i].left < o.right && topBoxes[i].right > o.left && topBoxes[i].top < o.bottom && topBoxes[i].bottom > o.top)).map((el) => el.textContent.trim()),
        stage: stage.length, stageRow: stage.every((r) => Math.abs(r.top - stage[0].top) < 1), stageBottom: Math.max(...stage.map((r) => r.bottom)),
        stageArt: home.querySelectorAll(".home-stage-chip .home-chip-art svg").length, stageCells: home.querySelectorAll(".home-stage-chip .home-work-grid span").length,
        minFont: Math.min(...fonts), cards: home.querySelectorAll(".home-ladder a, .home-asks a").length,
      };
    });
    assert(info.headline === "AI runs on matrix math.", "headline " + info.headline);
    assert(info.overflow <= 0, "horizontal overflow " + info.overflow);
    assert(info.stars.length === 2 && info.stars.every(([href, target, rel]) => href === "https://github.com/vic4code/high-performance-computing" && target === "_blank" && /noopener/.test(rel)), "star links " + JSON.stringify(info.stars));
    assert(info.markers === 0 && info.pills >= 3 && info.clipped === 0, `hero labels: ${info.pills} pills, ${info.markers} markers, ${info.clipped} clipped`);
    assert(info.minFont >= 11, "hero label " + info.minFont.toFixed(1) + " px");
    assert(info.cards >= 12, "cards " + info.cards);
    assert(!info.topClash.length, "header controls collide or overflow: " + info.topClash.join(", "));
    // The three chips sit side by side at every width and are fully on the first screen.
    assert(info.stage === 3 && info.stageRow && info.stageArt === 3 && info.stageCells === 192, "chip stage " + JSON.stringify([info.stage, info.stageRow, info.stageArt, info.stageCells]));
    assert(info.stageBottom <= 900, "chip stage ends at " + Math.round(info.stageBottom) + " px, below the first screen");
    assert(await page.$eval("#tab-learn", (a) => a.hash) === "#/machine/1", "Learn without a saved lesson opens lesson 01");
    await page.locator("#tab-learn").click();
    await page.waitForFunction(() => location.hash === "#/machine/1");
  }, { viewport: { width, height: 900 } });
}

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
