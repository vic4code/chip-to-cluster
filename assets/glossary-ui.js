/* Glossary UI: the #/glossary page (search, category chips, A-Z cards) and inline term
   popovers in lesson text. Loads after the main inline script, so every lesson section exists.
   Public API: window.HPCGlossaryOpen(id) opens #/glossary, scrolls to and highlights an entry,
   and returns true when the entry exists. The route itself is never rewritten except to open
   #/glossary; related terms scroll in place. */
(function () {
  "use strict";
  const entries = Array.isArray(window.HPCGlossary) ? window.HPCGlossary : [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const categories = window.HPCGlossaryCategories || [...new Set(entries.map((entry) => entry.category))];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const canHover = matchMedia("(hover: hover) and (pointer: fine)");
  const SKIP_SECTIONS = new Set(["home", "glossary", "cookbook"]);
  const MAX_PER_BLOCK = 4;
  // Common words: linked only when a block has room after the specific terms.
  const GENERIC = new Set(["latency", "bandwidth", "throughput", "capacity", "batching", "token", "weights", "thread",
    "register", "node", "rack", "host", "tiling", "cuda-core", "gpu-kernel", "chiplet", "package", "attention"]);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // ---------------------------------------------------------------- styles
  const css = `
.gl-page { display: grid; gap: 16px; margin-top: 14px; }
.gl-tools { display: grid; gap: 10px; position: sticky; top: 0; z-index: 3; padding: 10px 0 8px; background: var(--paper, #f3f0e9); }
.gl-search-row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.gl-search { flex: 1 1 260px; min-width: 0; min-height: 44px; padding: 8px 12px; font: inherit; font-size: 16px; color: var(--ink, #29292d);
  background: #fffdf8; border: 1.5px solid var(--edge, #2a292d); border-radius: 9px; box-shadow: 0 2px 0 var(--edge, #2a292d); }
.gl-search:focus-visible { outline: 3px solid #5279b2; outline-offset: 2px; }
.gl-count { font-size: .8rem; color: var(--quiet, #615e59); white-space: nowrap; }
.gl-chips { display: flex; flex-wrap: wrap; gap: 6px; }
button.gl-chip { min-height: 34px; padding: 3px 11px; border: 1.5px solid var(--edge, #2a292d); border-radius: 999px; box-shadow: 0 1.5px 0 var(--edge, #2a292d);
  background: #fffdf8; color: var(--ink, #29292d); font: 700 .74rem/1.4 var(--ui-mono, ui-monospace, monospace); white-space: nowrap; }
button.gl-chip small { font-size: 11px; font-weight: 500; color: var(--quiet, #615e59); margin-left: 4px; }
button.gl-chip[aria-pressed="true"] { background: var(--go, #cfe5b4); color: var(--go-ink, #1f3a12); border-color: var(--edge, #2a292d); }
.gl-az { display: flex; flex-wrap: wrap; gap: 3px; }
button.gl-az-btn { min-height: 30px; min-width: 30px; padding: 2px 6px; font: 700 .76rem/1 var(--ui-mono, ui-monospace, monospace); border: 1px solid var(--line, #dcd6cb);
  border-radius: 6px; background: var(--panel, #faf8f2); color: var(--ink, #29292d); }
button.gl-az-btn:disabled { opacity: .35; }
.gl-letter { display: grid; gap: 10px; scroll-margin-top: 204px; }
.gl-letter > h2 { margin: 4px 0 0; font-size: 1.05rem; display: flex; align-items: center; gap: 10px; }
.gl-letter > h2::after { content: ""; flex: 1; height: 1px; background: var(--line, #dcd6cb); }
.gl-cards { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); }
.gl-card { display: grid; gap: 7px; align-content: start; padding: 13px 15px; border: 1px solid var(--line, #dcd6cb); border-radius: 13px; background: var(--panel, #faf8f2);
  scroll-margin-top: 160px; transition: box-shadow .3s, border-color .3s; }
.gl-card:focus { outline: none; }
.gl-card h3 { margin: 0; font-size: 1rem; line-height: 1.3; letter-spacing: -.02em; }
.gl-card .gl-cat { font-size: .7rem; color: var(--quiet, #615e59); text-transform: uppercase; letter-spacing: .04em; }
.gl-card p { margin: 0; }
.gl-card .gl-short { color: var(--ink, #29292d); font-weight: 600; font-size: .88rem; }
.gl-card .gl-detail { color: var(--quiet, #615e59); font-size: .84rem; }
.gl-vendors { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; font-size: .76rem; }
.gl-vendor { display: inline-flex; gap: 5px; align-items: baseline; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--edge, #2a292d); background: #fffdf8; }
.gl-vendor b { font-size: 11px; letter-spacing: .03em; }
.gl-vendor.gl-nv { background: #e3efd6; }
.gl-vendor.gl-amd { background: #f8dfd6; }
.gl-swap { color: var(--quiet, #615e59); }
.gl-learn { font-size: .8rem; }
.gl-learn a { color: inherit; font-weight: 650; }
.gl-related { display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: .78rem; color: var(--quiet, #615e59); }
.gl-related a { color: var(--ink, #29292d); }
.gl-empty { padding: 20px; text-align: center; color: var(--quiet, #615e59); border: 1px dashed var(--line, #dcd6cb); border-radius: 13px; }
.gl-card.gl-flash { border-color: var(--edge, #2a292d); box-shadow: 0 0 0 3px var(--go, #cfe5b4), 0 2px 0 4px var(--edge, #2a292d); }
@media (prefers-reduced-motion: no-preference) { .gl-card.gl-flash { animation: gl-pulse 1.2s ease-out 1; } }
@keyframes gl-pulse { 0% { transform: scale(1.015); } 100% { transform: none; } }
@media (max-width: 680px) {
  .gl-tools { position: static; }
  .gl-cards { grid-template-columns: minmax(0, 1fr); }
  .gl-chips, .gl-az { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; scrollbar-width: thin; }
  .gl-card { padding: 12px; }
  .gl-letter, .gl-card { scroll-margin-top: 12px; }
}
button.gl-term, button.gl-term:hover, button.gl-term:not(:disabled):active {
  display: inline !important; font: inherit !important; color: inherit !important; background: none !important; border: 0 !important;
  padding: 0 !important; margin: 0 !important; min-height: 0 !important; min-width: 0 !important; height: auto !important; width: auto !important;
  border-radius: 2px !important; box-shadow: none !important; transform: none !important; line-height: inherit !important;
  letter-spacing: inherit !important; vertical-align: baseline !important; text-align: inherit !important; cursor: help;
  text-decoration: underline dotted !important; text-decoration-thickness: 1.5px !important; text-underline-offset: 3px !important;
  text-decoration-color: #a07d4a !important; -webkit-tap-highlight-color: transparent; }
button.gl-term:hover, button.gl-term[aria-expanded="true"] { background: #f7e2a8 !important; text-decoration-style: solid !important; }
button.gl-term:focus-visible { outline: 2px solid #5279b2 !important; outline-offset: 1px; }
.gl-pop { position: fixed; z-index: 1000; left: 8px; top: 8px; width: min(330px, calc(100vw - 16px)); box-sizing: border-box; padding: 12px 14px; display: grid; gap: 7px;
  background: #fffdf8; color: var(--ink, #29292d); border: 1.5px solid var(--edge, #2a292d); border-radius: 11px; box-shadow: 0 3px 0 var(--edge, #2a292d), 0 10px 26px #28201f30;
  font: 13px/1.5 var(--ui-mono, ui-monospace, monospace); text-align: left; }
.gl-pop[hidden] { display: none; }
.gl-pop:focus { outline: none; }
.gl-pop strong { font-size: .95rem; letter-spacing: -.02em; }
.gl-pop p { margin: 0; color: var(--ink, #29292d); }
.gl-pop .gl-vendors { font-size: .76rem; }
.gl-pop a { color: inherit; font-weight: 700; justify-self: start; }
`;
  const style = el("style");
  style.id = "gl-style";
  style.textContent = css;
  document.head.append(style);

  // ---------------------------------------------------------------- lesson lookup
  // Numbers come from the rendered lesson headers ("Lesson 05 / 30"), so they follow the course order.
  function lessonInfo(id) {
    const section = document.getElementById(id);
    if (!section || !section.matches("[data-lesson]")) return null;
    const meta = section.querySelector(".lesson-meta");
    const match = meta && /Lesson\s+(\d+)/.exec(meta.textContent);
    const title = section.querySelector(".lesson-head h1, h1");
    return { number: match ? match[1] : null, title: title ? title.textContent.trim() : id };
  }

  function vendorRow(entry) {
    if (!entry.nvidia && !entry.amd) return null;
    if (entry.nvidia && entry.amd && entry.nvidia.toLowerCase() === entry.amd.toLowerCase()) return null;
    const row = el("div", "gl-vendors");
    row.setAttribute("aria-label", "Vendor names");
    const pill = (cls, label, value) => {
      const p = el("span", "gl-vendor " + cls);
      p.append(el("b", null, label), el("span", null, value));
      return p;
    };
    if (entry.nvidia) row.append(pill("gl-nv", "NVIDIA", entry.nvidia));
    if (entry.nvidia && entry.amd) row.append(el("span", "gl-swap", "↔"));
    if (entry.amd) row.append(pill("gl-amd", "AMD", entry.amd));
    return row;
  }

  // ---------------------------------------------------------------- glossary page
  const root = document.getElementById("glossary-root");
  const cards = new Map();
  let search = null;
  let activeCategory = "All";
  let applyFilter = () => {};

  function letterOf(term) {
    const c = term.trim().charAt(0).toUpperCase();
    return /[A-Z]/.test(c) ? c : "#";
  }

  function buildPage() {
    if (!root) return;
    const sorted = [...entries].sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }));
    const page = el("div", "gl-page");
    const tools = el("div", "gl-tools");
    const searchRow = el("div", "gl-search-row");
    search = el("input", "gl-search");
    search.type = "search";
    search.id = "gl-search";
    search.placeholder = "Search " + entries.length + " terms (SM, warp, KV cache)";
    search.setAttribute("aria-label", "Search the glossary");
    search.autocomplete = "off";
    search.spellcheck = false;
    const count = el("output", "gl-count");
    count.setAttribute("aria-live", "polite");
    count.htmlFor = "gl-search";
    searchRow.append(search, count);

    const chips = el("div", "gl-chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", "Filter by category");
    const chipButtons = ["All", ...categories].map((name) => {
      const button = el("button", "gl-chip", name);
      button.type = "button";
      button.dataset.category = name;
      const n = name === "All" ? entries.length : entries.filter((entry) => entry.category === name).length;
      button.append(el("small", null, String(n)));
      button.setAttribute("aria-label", name + " (" + n + " terms)");
      button.setAttribute("aria-pressed", String(name === activeCategory));
      button.addEventListener("click", () => {
        activeCategory = name;
        chipButtons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        applyFilter();
      });
      return button;
    });
    chips.append(...chipButtons);

    const az = el("nav", "gl-az");
    az.setAttribute("aria-label", "Jump to letter");
    tools.append(searchRow, chips, az);

    const list = el("div", "gl-list");
    const groups = new Map();
    for (const entry of sorted) {
      const letter = letterOf(entry.term);
      if (!groups.has(letter)) {
        const group = el("section", "gl-letter");
        group.id = "gl-letter-" + (letter === "#" ? "num" : letter);
        group.append(el("h2", null, letter));
        const grid = el("div", "gl-cards");
        group.append(grid);
        groups.set(letter, { group, grid });
        list.append(group);
      }
      const card = buildCard(entry);
      cards.set(entry.id, card);
      groups.get(letter).grid.append(card);
    }
    const letterButtons = new Map();
    for (const letter of "#ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
      if (letter === "#" && !groups.has("#")) continue;
      const button = el("button", "gl-az-btn", letter);
      button.type = "button";
      button.setAttribute("aria-label", letter === "#" ? "Terms starting with a number" : "Terms starting with " + letter);
      button.disabled = !groups.has(letter);
      button.addEventListener("click", () => {
        const target = groups.get(letter);
        // The sticky tool bar wraps to more rows on narrower screens: leave room for its real height.
        const bar = button.closest(".gl-tools");
        if (target && bar && getComputedStyle(bar).position === "sticky") target.group.style.scrollMarginTop = Math.ceil(bar.getBoundingClientRect().height) + 18 + "px";
        if (target) target.group.scrollIntoView({ block: "start", behavior: reduceMotion.matches ? "auto" : "smooth" });
      });
      letterButtons.set(letter, button);
      az.append(button);
    }
    const empty = el("p", "gl-empty", "No term matches. Try a vendor name (CU, wavefront, LDS) or a shorter word.");
    empty.hidden = true;
    page.append(tools, list, empty);
    root.replaceChildren(page);

    applyFilter = () => {
      const query = search.value.trim().toLowerCase();
      let shown = 0;
      for (const entry of entries) {
        const card = cards.get(entry.id);
        const inCategory = activeCategory === "All" || entry.category === activeCategory;
        const haystack = card.dataset.search;
        const visible = inCategory && (!query || haystack.includes(query));
        card.hidden = !visible;
        if (visible) shown += 1;
      }
      for (const [letter, { group, grid }] of groups) {
        const any = [...grid.children].some((card) => !card.hidden);
        group.hidden = !any;
        const button = letterButtons.get(letter);
        if (button) button.disabled = !any;
      }
      empty.hidden = shown > 0;
      count.textContent = shown + " of " + entries.length + " terms";
    };
    search.addEventListener("input", applyFilter);
    search.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && search.value) { search.value = ""; applyFilter(); event.stopPropagation(); }
    });
    applyFilter();
  }

  function buildCard(entry) {
    const card = el("article", "gl-card");
    card.id = "gl-" + entry.id;
    card.tabIndex = -1;
    card.dataset.term = entry.id;
    card.dataset.search = [entry.term, ...(entry.aliases || []), entry.short, entry.nvidia || "", entry.amd || ""].join(" \u0001 ").toLowerCase();
    card.append(el("span", "gl-cat", entry.category), el("h3", null, entry.term));
    const vendors = vendorRow(entry);
    if (vendors) card.append(vendors);
    card.append(el("p", "gl-short", entry.short), el("p", "gl-detail", entry.detail));
    const info = lessonInfo(entry.lesson);
    if (info) {
      const learn = el("p", "gl-learn", "Learn it in: ");
      const link = el("a", null, (info.number ? "Lesson " + info.number + " · " : "") + info.title + " (step " + entry.step + ")");
      link.href = "#/" + entry.lesson + "/" + entry.step;
      learn.append(link);
      card.append(learn);
    }
    const related = (entry.related || []).filter((id) => byId.has(id));
    if (related.length) {
      const row = el("p", "gl-related");
      row.append(el("span", null, "Related:"));
      for (const id of related) {
        const link = el("a", null, byId.get(id).term);
        link.href = "#/glossary/" + id;
        link.dataset.glRelated = id;
        row.append(link);
      }
      card.append(row);
    }
    return card;
  }

  // Related links stay on the page: scroll and highlight instead of changing the route.
  if (root) root.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-gl-related]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    highlight(link.dataset.glRelated);
  });

  let flashTimer = null;
  function highlight(id) {
    const card = cards.get(id);
    if (!card) return false;
    if (card.hidden) {
      if (search) search.value = "";
      activeCategory = "All";
      root.querySelectorAll(".gl-chip").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.category === "All")));
      applyFilter();
    }
    root.querySelectorAll(".gl-flash").forEach((node) => node.classList.remove("gl-flash"));
    card.scrollIntoView({ block: "center", behavior: reduceMotion.matches ? "auto" : "smooth" });
    card.classList.add("gl-flash");
    card.focus({ preventScroll: true });
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => card.classList.remove("gl-flash"), 2600);
    return true;
  }

  function glossaryShown() {
    const section = document.getElementById("glossary");
    return Boolean(section && !section.hidden);
  }

  // Opens #/glossary (if needed), waits for the router to show it, then scrolls to the entry.
  function openGlossary(id) {
    if (!byId.has(id)) return false;
    closePopover(false);
    if (!/^#\/glossary(\/|$)/.test(location.hash)) location.hash = "#/glossary";
    const started = performance.now();
    const settle = () => {
      if (glossaryShown()) { requestAnimationFrame(() => highlight(id)); return; }
      if (performance.now() - started < 3000) requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
    return true;
  }
  window.HPCGlossaryOpen = openGlossary;

  // #/glossary/<id> deep links (the router shows the glossary and ignores the extra part).
  function routeDeepLink() {
    const match = /^#\/glossary\/([\w-]+)/.exec(location.hash);
    if (match && byId.has(match[1])) openGlossary(match[1]);
  }

  // ---------------------------------------------------------------- inline terms
  const WORD = "A-Za-z0-9_";
  function escapeRe(text) { return text.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"); }
  function allowedIn(entry, lessonId) {
    if (entry.inline === false) return false;
    if (entry.onlyIn && !entry.onlyIn.includes(lessonId)) return false;
    return !(entry.notIn && entry.notIn.includes(lessonId));
  }
  // One matcher per lesson, built from the entries allowed there, so an alias excluded in a lesson
  // (L2 as a GPU cache inside the CPU lesson) never hides a shorter or different match.
  function buildMatchers(lessonId) {
    const sensitive = [];
    const insensitive = [];
    const lookup = new Map();
    for (const entry of entries) {
      if (!allowedIn(entry, lessonId)) continue;
      for (const alias of entry.aliases || []) {
        if (!alias || alias.length < 2) continue;
        const exact = /[A-Z]/.test(alias);
        const key = exact ? alias : alias.toLowerCase();
        if (lookup.has(key)) continue;
        lookup.set(key, entry);
        (exact ? sensitive : insensitive).push(alias);
      }
    }
    const make = (list, flags) => {
      if (!list.length) return null;
      const body = list.sort((a, b) => b.length - a.length).map(escapeRe).join("|");
      try { return new RegExp("(?<![" + WORD + "])(?:" + body + ")(?![" + WORD + "])", flags); }
      catch (error) { return new RegExp("\\b(?:" + body + ")\\b", flags); } // engines without lookbehind
    };
    return { cs: make(sensitive, "g"), ci: make(insensitive, "gi"), lookup };
  }
  const matcherCache = new Map();
  function matchersFor(lessonId) {
    if (!matcherCache.has(lessonId)) matcherCache.set(lessonId, buildMatchers(lessonId));
    return matcherCache.get(lessonId);
  }

  const BLOCK_SELECTOR = [
    ".explanation > .panel > p:not(.eyebrow):not(.workbench-step):not(.key-hints):not(.sa-tag):not(#request-state):not(#gpu-state)",
    ".explanation > .panel .sa-notice > span",
    ".explanation > .panel .key-idea > span",
  ].join(",");
  const SKIP_TAGS = new Set(["A", "BUTTON", "CODE", "KBD", "PRE", "SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OUTPUT"]);
  const processed = new WeakMap();

  function textNodesOf(block) {
    const nodes = [];
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        for (let p = node.parentNode; p && p !== block; p = p.parentNode) {
          if (SKIP_TAGS.has(p.nodeName) || p.namespaceURI === "http://www.w3.org/2000/svg") return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  }

  function unwrap(block) {
    block.querySelectorAll("button.gl-term").forEach((button) => button.replaceWith(document.createTextNode(button.textContent)));
    block.normalize();
  }

  function wrapBlock(block, lessonId) {
    const text = block.textContent;
    const state = processed.get(block);
    if (state === text && (block.querySelector("button.gl-term") || !block.dataset.glHas)) return;
    if (block.querySelector("button.gl-term")) unwrap(block);
    processed.set(block, text);
    const matchers = matchersFor(lessonId);
    const entryFor = (found) => matchers.lookup.get(found) || matchers.lookup.get(found.toLowerCase()) || null;
    const candidates = [];
    let position = 0;
    for (const node of textNodesOf(block)) {
      const value = node.nodeValue;
      for (const re of [matchers.cs, matchers.ci]) {
        if (!re) continue;
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(value))) {
          const entry = entryFor(m[0]);
          if (entry) {
            candidates.push({ node, start: m.index, end: m.index + m[0].length, entry, order: position + m.index });
          }
          if (m[0].length === 0) re.lastIndex += 1;
        }
      }
      position += value.length + 1;
    }
    // Resolve overlaps: earlier first, then longer.
    candidates.sort((a, b) => a.order - b.order || (b.end - b.start) - (a.end - a.start));
    const kept = [];
    for (const c of candidates) {
      const clash = kept.some((k) => k.node === c.node && c.start < k.end && k.start < c.end);
      if (!clash) kept.push(c);
    }
    // First occurrence of each entry, specific terms before common words, at most MAX_PER_BLOCK.
    const seen = new Set();
    const firsts = kept.filter((c) => (seen.has(c.entry.id) ? false : (seen.add(c.entry.id), true)));
    const chosen = firsts
      .map((c) => ({ c, rank: GENERIC.has(c.entry.id) ? 1 : 0 }))
      .sort((a, b) => a.rank - b.rank || a.c.order - b.c.order)
      .slice(0, MAX_PER_BLOCK)
      .map(({ c }) => c);
    if (!chosen.length) { delete block.dataset.glHas; return; }
    block.dataset.glHas = "1";
    // Wrap from the end of each text node so earlier offsets stay valid.
    chosen.sort((a, b) => b.order - a.order);
    for (const c of chosen) {
      const node = c.node;
      const after = node.splitText(c.start);
      after.splitText(c.end - c.start);
      const button = el("button", "gl-term", after.nodeValue);
      button.type = "button";
      button.dataset.gl = c.entry.id;
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", "gl-pop");
      button.setAttribute("aria-haspopup", "dialog");
      after.replaceWith(button);
    }
  }

  const panelObservers = [];
  function lessonPanels() {
    return [...document.querySelectorAll("section[data-lesson]")]
      .filter((section) => !SKIP_SECTIONS.has(section.id))
      .map((section) => ({ id: section.id, panel: section.querySelector(".explanation > .panel") }))
      .filter((item) => item.panel);
  }

  function applyPanel(item, observer) {
    try {
      if (observer) observer.disconnect();
      const section = item.panel.closest("section");
      for (const block of section.querySelectorAll(BLOCK_SELECTOR)) wrapBlock(block, item.id);
      if (popover.trigger && !popover.trigger.isConnected) closePopover(false);
    } catch (error) {
      // Never break a lesson because of the glossary layer.
    } finally {
      if (observer) {
        observer.takeRecords();
        observer.observe(item.panel, { childList: true, subtree: true, characterData: true });
      }
    }
  }

  function watchPanels() {
    for (const item of lessonPanels()) {
      let frame = 0;
      const observer = new MutationObserver(() => {
        if (frame) return;
        frame = requestAnimationFrame(() => { frame = 0; applyPanel(item, observer); });
      });
      panelObservers.push(observer);
      applyPanel(item, observer);
    }
  }

  // ---------------------------------------------------------------- popover
  const popover = { node: null, trigger: null, pinned: false, hoverTimer: 0, leaveTimer: 0 };
  function buildPopover() {
    const node = el("div", "gl-pop");
    node.id = "gl-pop";
    node.setAttribute("role", "dialog");
    node.tabIndex = -1;
    node.hidden = true;
    document.body.append(node);
    popover.node = node;
    node.addEventListener("mouseenter", () => clearTimeout(popover.leaveTimer));
    node.addEventListener("mouseleave", () => { if (!popover.pinned) scheduleClose(); });
    node.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-gl-open]");
      if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
      event.preventDefault();
      openGlossary(link.dataset.glOpen);
    });
    // Tab past the last (or first) link returns to the term that opened the popover.
    node.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const stops = [...node.querySelectorAll("a[href],button")];
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === node && stops.length) { event.preventDefault(); (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus(); return; }
      if (stops.length && document.activeElement !== edge) return;
      event.preventDefault();
      closePopover(true);
    });
    node.addEventListener("focusout", (event) => {
      const next = event.relatedTarget;
      if (next && !node.contains(next) && next !== popover.trigger) closePopover(false);
    });
  }

  function fillPopover(entry) {
    const node = popover.node;
    node.replaceChildren();
    node.setAttribute("aria-label", entry.term);
    node.append(el("strong", null, entry.term));
    const vendors = vendorRow(entry);
    if (vendors) node.append(vendors);
    node.append(el("p", null, entry.short));
    const more = el("a", null, "More in the glossary →");
    more.href = "#/glossary/" + entry.id;
    more.dataset.glOpen = entry.id;
    node.append(more);
  }

  function placePopover() {
    const { node, trigger } = popover;
    if (!node || !trigger || node.hidden) return;
    const rects = trigger.getClientRects();
    const box = rects.length ? rects[0] : trigger.getBoundingClientRect();
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    const margin = 8;
    let left = Math.min(Math.max(margin, box.left), innerWidth - width - margin);
    left = Math.max(margin, left);
    let top = box.bottom + 6;
    if (top + height > innerHeight - margin && box.top - height - 6 >= margin) top = box.top - height - 6;
    top = Math.max(margin, Math.min(top, innerHeight - height - margin));
    node.style.left = Math.round(left) + "px";
    node.style.top = Math.round(top) + "px";
  }

  function openPopover(trigger, { pinned, focus }) {
    const entry = byId.get(trigger.dataset.gl);
    if (!entry) return;
    clearTimeout(popover.leaveTimer);
    if (popover.trigger && popover.trigger !== trigger) popover.trigger.setAttribute("aria-expanded", "false");
    popover.trigger = trigger;
    popover.pinned = pinned;
    fillPopover(entry);
    popover.node.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    placePopover();
    if (focus) popover.node.querySelector("a").focus({ preventScroll: true });
  }

  function closePopover(returnFocus) {
    clearTimeout(popover.hoverTimer);
    clearTimeout(popover.leaveTimer);
    if (!popover.node || popover.node.hidden) return;
    popover.node.hidden = true;
    const trigger = popover.trigger;
    popover.trigger = null;
    popover.pinned = false;
    if (trigger) {
      trigger.setAttribute("aria-expanded", "false");
      if (returnFocus && trigger.isConnected) trigger.focus({ preventScroll: true });
    }
  }

  function scheduleClose() {
    clearTimeout(popover.leaveTimer);
    popover.leaveTimer = setTimeout(() => { if (!popover.pinned) closePopover(false); }, 220);
  }

  function installPopoverEvents() {
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest && event.target.closest("button.gl-term");
      if (!trigger) return;
      event.preventDefault();
      const keyboard = event.detail === 0; // Enter or Space on the button
      if (popover.trigger === trigger && !popover.node.hidden && (popover.pinned || keyboard)) { closePopover(keyboard); return; }
      openPopover(trigger, { pinned: true, focus: keyboard });
    });
    document.addEventListener("pointerdown", (event) => {
      if (!popover.node || popover.node.hidden) return;
      if (popover.node.contains(event.target) || (event.target.closest && event.target.closest("button.gl-term"))) return;
      closePopover(false);
    }, true);
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !popover.node || popover.node.hidden) return;
      const inside = popover.node.contains(document.activeElement) || document.activeElement === popover.trigger;
      closePopover(inside || popover.pinned);
      event.stopPropagation();
    }, true);
    document.addEventListener("mouseover", (event) => {
      if (!canHover.matches) return;
      const trigger = event.target.closest && event.target.closest("button.gl-term");
      if (!trigger) return;
      clearTimeout(popover.leaveTimer);
      if (popover.trigger === trigger && !popover.node.hidden) return;
      if (popover.pinned && !popover.node.hidden) return;
      clearTimeout(popover.hoverTimer);
      popover.hoverTimer = setTimeout(() => { if (trigger.matches(":hover")) openPopover(trigger, { pinned: false, focus: false }); }, 280);
    });
    document.addEventListener("mouseout", (event) => {
      const trigger = event.target.closest && event.target.closest("button.gl-term");
      if (!trigger) return;
      clearTimeout(popover.hoverTimer);
      if (popover.trigger === trigger && !popover.pinned) scheduleClose();
    });
    addEventListener("scroll", () => {
      if (!popover.node || popover.node.hidden) return;
      if (!popover.pinned) { closePopover(false); return; }
      placePopover();
    }, { passive: true, capture: true });
    addEventListener("resize", placePopover);
    addEventListener("hashchange", () => { closePopover(false); routeDeepLink(); });
  }

  // ---------------------------------------------------------------- start
  try { buildPage(); } catch (error) { if (root) root.textContent = "The glossary could not be shown."; }
  buildPopover();
  installPopoverEvents();
  try { watchPanels(); } catch (error) { /* lessons still work without inline terms */ }
  routeDeepLink();
})();
