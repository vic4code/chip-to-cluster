/* Security track (defensive only). One fictional story runs through every lesson:
   Paperlane, a document-sharing service with an "Ask Paperlane" assistant.
   All people, tenants, documents, IDs and times are invented for teaching. */
(() => {
  "use strict";
  const S = window.SystemsAnatomyScenes;
  const L = S.lessons;
  const place = S.place;
  const at = (u, v, z = 0) => [...S.iso(u, v), z];

  const SRC = {
    zt: ["NIST SP 800-207 · Zero Trust Architecture", "https://csrc.nist.gov/pubs/sp/800/207/final"],
    auth: ["NIST SP 800-63B-4 · Authentication and Authenticator Management", "https://csrc.nist.gov/pubs/sp/800/63/b/4/final"],
    authz: ["OWASP Authorization Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html"],
    crypto: ["OWASP Cryptographic Storage Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html"],
    tls: ["RFC 9846 · The TLS Protocol Version 1.3", "https://www.rfc-editor.org/rfc/rfc9846"],
    tlsVerify: ["RFC 9846 §4.5.1 Certificate and §4.5.2 Certificate Verify", "https://www.rfc-editor.org/rfc/rfc9846#section-4.5.2"],
    ir: ["NIST SP 800-61 Rev. 3 · Incident Response Recommendations", "https://csrc.nist.gov/pubs/sp/800/61/r3/final"],
    logging: ["OWASP Logging Cheat Sheet", "https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html"],
    llm08: ["OWASP LLM08:2025 · Vector and Embedding Weaknesses", "https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/"],
  };
  const center = (n, z = 0) => [n.x + n.w / 2, n.y + n.d / 2, z];
  const top = (n) => [n.x + n.w / 2, n.y + n.d / 2, n.h];
  const front = (n, z) => [n.x + n.w / 2, n.y + n.d, z ?? n.h / 2];
  function stations(p, layout) {
    return Object.fromEntries(Object.entries(layout).map(([id, box]) => [id, p.snapStation(box)]));
  }
  function nodes(p, map, tones = {}, dims = {}) {
    for (const [id, n] of Object.entries(map)) {
      p.block({ key: id, x: n.x, y: n.y, z: 0, w: n.w, d: n.d, h: n.h, tone: tones[id] ?? n.tone ?? "base", dim: dims[id], label: n.label, top: n.top, fs: n.fs ?? 12.5 });
    }
  }
  const mid = (a, b, z) => [(a.x + a.w / 2 + b.x + b.w / 2) / 2, (a.y + a.d / 2 + b.y + b.d / 2) / 2, z];

  /* ------------------------------------------------------- 10 · Trust boundaries */
  const trustLayout = {
    browser: place(-300, 70, 130, 80, 50, { label: ["Browser"], top: "Ava's laptop" }),
    signin: place(0, -150, 130, 80, 42, { label: ["Sign-in service"], top: "issues sessions" }),
    api: place(0, 70, 130, 90, 60, { label: ["Document API"], top: "enforces policy" }),
    store: place(300, 70, 130, 80, 54, { label: ["Document store"], top: "doc-1042" }),
  };
  const origins = {
    home: { label: "Home Wi-Fi · signed in", zone: "User device", net: "Home Wi-Fi", who: "Ava (session from sign-in service)", b1: true, policy: true },
    office: { label: "Office network · no sign-in", zone: "Office network", net: "Office network", who: "None · no valid session", b1: false, policy: false },
    service: { label: "Internal service · no grant", zone: "Internal network", net: "Paperlane internal network", who: "Service report-builder (no user)", b1: true, policy: false },
  };

  L["trust-boundaries"] = {
    id: "trust-boundaries",
    title: "Where trust changes",
    goal: "Mark the boundaries one document request crosses and what each side verifies before it passes the request on.",
    viewBox: "-450 -300 900 580",
    compactRotate: true,
    legend: [["Passed", "#2e7556"], ["Stopped", "#a5251f"], ["Logged", "#356283"]],
    toggles: [{ id: "origin", label: "Where the request comes from", options: [["home", "Home Wi-Fi · signed in"], ["office", "Office network · no sign-in"], ["service", "Internal service · no grant"]] }],
    steps: [
      { name: "Map", tag: "Boundaries", title: "Three zones, two boundaries",
        copy: "A request for doc-1042 starts in the browser, reaches the Document API, and the API reads the Document store. Trust changes at each dashed boundary, so each receiving side checks what arrives.",
        note: ["Rule", "Network location adds no trust. A request from the office network gets the same checks as one from home."] },
      { name: "Boundary 1", tag: "Browser → API", title: "The API verifies who is asking",
        copy: (c) => ({
          home: "The request carries a session issued by the sign-in service. The Document API verifies it on arrival: this is Ava.",
          office: "The request comes from the office network but has no valid session. The Document API stops it with “Sign-in required”. Being inside the office network grants nothing.",
          service: "An internal service, report-builder, calls the API with its own service credential. The API verifies that identity. It is a real service, but that alone does not grant access to documents.",
        })[c.origin] },
      { name: "Decide", tag: "Policy", title: "The API enforces the access policy",
        copy: (c) => ({
          home: "The Document API asks the policy: can Ava read doc-1042? Ava is a viewer on it, so the read is allowed.",
          office: "Nothing to decide: the request already stopped at boundary 1.",
          service: "The policy has no grant that lets report-builder read doc-1042, so the API denies it. A verified identity is not the same as permission.",
        })[c.origin] },
      { name: "Boundary 2", tag: "API → store", title: "The store trusts only the API's own identity",
        copy: (c) => c.origin === "home"
          ? "The API reads doc-1042 from the store using the API's own service identity. The store accepts only the API, never browsers directly."
          : "No request reaches the store. Stopping early keeps the data zone untouched." },
      { name: "Record", tag: "Log", title: "Every decision is logged",
        copy: (c) => `The API records time, a pseudonymous principal, resource, action, result and a correlation ID. Result: ${c.origin === "home" ? "allowed" : "denied"}. No session tokens or document text go into the log.` },
    ],
    status: (c) => {
      const o = origins[c.origin];
      if (c.step === 0) return o.label;
      if (!o.b1) return "Stopped at boundary 1 · sign-in required";
      if (c.step >= 2 && !o.policy) return "Stopped by policy · denied";
      return c.step >= 3 ? "Allowed · store reached" : "Passed boundary 1";
    },
    draw(p, c) {
      const TB = stations(p, trustLayout);
      const o = origins[c.origin];
      p.area({ key: "z1", u1: -430, v1: -40, u2: -170, v2: 200, label: o.zone, sig: o.zone });
      p.area({ key: "z2", u1: -145, v1: -270, u2: 145, v2: 200, label: "Paperlane service" });
      p.area({ key: "z3", u1: 170, v1: -40, u2: 430, v2: 200, label: "Data zone" });
      p.line(at(-157, -60), at(-157, 215), { key: "b1" });
      p.line(at(157, -60), at(157, 215), { key: "b2" });
      p.pill({ key: "b1-l", at: [-157, 236], dy: 0, text: "boundary 1", tone: "active", fs: 12, leader: false });
      p.pill({ key: "b2-l", at: [157, 236], dy: 0, text: "boundary 2", tone: "active", fs: 12, leader: false });
      const stop1 = !o.b1 && c.step >= 1;
      const stop2 = o.b1 && !o.policy && c.step >= 2;
      const tones = {
        browser: c.step >= 1 ? "active" : "base",
        api: stop1 || stop2 ? "stop" : c.step >= 1 ? "pass" : "base",
        store: c.step >= 3 && o.policy ? "pass" : "base",
        signin: c.step === 1 && c.origin === "home" ? "active" : "base",
      };
      if (c.origin === "service") TB.browser.top = "report-builder";
      else TB.browser.top = c.origin === "office" ? "office laptop" : "Ava's laptop";
      TB.browser.label = c.origin === "service" ? ["Internal service"] : ["Browser"];
      nodes(p, TB, tones, { store: !(c.step >= 3 && o.policy) && c.step >= 1 });
      p.wire({ key: "w-sign", path: [center(TB.signin, 0), center(TB.api, 0)], state: "soft" });
      const w1 = [center(TB.browser, 0), center(TB.api, 0)];
      const w2 = [center(TB.api, 0), center(TB.store, 0)];
      p.wire({ key: "w1", path: w1, state: c.step === 1 ? (o.b1 ? "flow" : "stop") : c.step > 1 && o.b1 ? "done" : "idle" });
      p.wire({ key: "w2", path: w2, state: c.step === 3 && o.policy ? "flow" : c.step > 3 && o.policy ? "done" : c.step >= 3 ? "stop" : "idle" });
      if (c.step === 1) p.travel({ path: [top(TB.browser), at(-157, 30, 40), o.b1 ? top(TB.api) : at(-175, 30, 40)], tone: o.b1 ? "pass" : "stop", duration: 1100 });
      if (c.step === 3 && o.policy) p.travel({ path: [top(TB.api), at(157, 30, 40), top(TB.store)], tone: "pass", duration: 1000 });
      // Verdict pills.
      if (c.step >= 1) {
        const verdict = !o.b1 ? ["Stopped · sign-in required", "401"] : c.origin === "service" ? ["Identity verified", "service: report-builder"] : ["Session verified", "principal: Ava"];
        p.pill({ key: "v1", at: top(TB.api), dx: -100, dy: -150, anchor: "end", rot: { dx: 50, dy: 30, anchor: "start" }, text: verdict, tone: o.b1 ? "pass" : "stop", fs: 13 });
      }
      if (c.step >= 2 && o.b1) p.pill({ key: "v2", at: top(TB.api), dx: 100, dy: -150, anchor: "start", rot: { dx: 50, dy: 95, anchor: "start" }, text: o.policy ? ["Policy: read doc-1042", "allowed"] : ["Policy: read doc-1042", "denied · no grant"], tone: o.policy ? "pass" : "stop", fs: 13 });
      p.pill({ key: "net", at: top(TB.browser), dx: 0, dy: -100, rot: { dx: -110, dy: 20, anchor: "end" }, text: ["from: " + o.net, "trust added: none"], tone: "light", fs: 12 });
      if (c.step >= 3 && !(o.b1 && o.policy)) {
        p.pill({ key: "b2-stop", at: [157, 165], dy: 0, leader: false, text: ["Store not contacted", "boundary 2 never crossed"], tone: "stop", fs: 12, rot: { dx: 0, dy: 0 } });
      }
      if (c.step === 4) p.pill({ key: "log", at: front(TB.api, 10), dx: 30, dy: 90, anchor: "start", rot: { dx: -70, dy: 50, anchor: "end" }, text: ["logged · " + (o.b1 && o.policy ? "allowed" : "denied"), "corr req-5c21"], tone: "log", fs: 13 });
    },
    readouts(c) {
      const o = origins[c.origin];
      const stopped1 = !o.b1 && c.step >= 1;
      const denied = o.b1 && !o.policy && c.step >= 2;
      return [
        ["Network", o.net + " · adds no trust"],
        ["Identity verified by API", c.step >= 1 ? o.who : "—", stopped1 ? "stop" : c.step >= 1 ? "pass" : null],
        ["Policy decision", c.step >= 2 ? (stopped1 ? "Not reached" : o.policy ? "Read allowed" : "Denied · no grant") : "—", denied ? "stop" : c.step >= 2 && o.policy ? "pass" : null],
        ["Store reached?", c.step >= 3 ? (o.policy && o.b1 ? "Yes · via API service identity" : "No") : "—"],
        ["Logged", c.step >= 4 || stopped1 || denied ? "Yes · " + (o.b1 && o.policy ? "allowed" : "denied") : "Pending", "log"],
      ];
    },
    quiz: [
      { q: "A request reaches the Document API from the office network without a valid session. What should happen?",
        options: ["Allow it, because the office network is internal.", "Stop it with “Sign-in required” and log the attempt.", "Pass it to the store and let the store decide."],
        answer: 1, why: "Zero trust grants no implicit trust based on network location. The API checks every request." },
    ],
    sources: [SRC.zt, SRC.authz],
  };

  /* ---------------------------------------------------- 11 · Sign-in and permission */
  const accessLayout = {
    browser: place(-300, 70, 130, 80, 50, { label: ["Browser"] }),
    signin: place(-300, -140, 130, 80, 42, { label: ["Sign-in service"], top: "verifies sign-in" }),
    api: place(0, 70, 130, 90, 60, { label: ["Document API"], top: "enforces policy" }),
    policy: place(0, -140, 130, 80, 40, { label: ["Access policy"], top: "decides" }),
    store: place(300, 70, 130, 80, 54, { label: ["Document store"], top: "doc-1042" }),
  };

  L["access-control"] = {
    id: "access-control",
    title: "Sign-in and permission",
    goal: "See who verifies sign-in and who enforces the policy, using one document and three requests.",
    viewBox: "-470 -290 940 580",
    compactRotate: true,
    legend: [["Passed", "#2e7556"], ["Stopped", "#a5251f"], ["Logged", "#356283"]],
    toggles: [{ id: "button", label: "Edit button in the page", steps: [2], options: [["hidden", "Hidden"], ["shown", "Shown"]] }],
    steps: [
      { name: "Sign-in required", tag: "No session", title: "Sign-in required",
        copy: "Ava opens doc-1042 before signing in. The request has no valid session, so the Document API answers “Sign-in required” and never asks the store.",
        note: ["Who does what", "The sign-in service verifies credentials and issues sessions. The Document API verifies the session on every request and enforces the policy."] },
      { name: "Signed in · read allowed", tag: "Read", title: "Signed in · read allowed",
        copy: "Ava signs in at the sign-in service with a password and a second factor, and receives a short-lived session. The API verifies the session, asks the policy whether a viewer may read doc-1042, gets “allow”, and returns the document." },
      { name: "Signed in · edit denied", tag: "Edit", title: "Signed in · edit denied",
        copy: (c) => `Ava sends an edit for doc-1042. Her session is still valid, but the policy says viewers cannot edit, so the API denies it with 403 and logs it. The Edit button is ${c.button === "hidden" ? "hidden" : "shown"} in the page, and the result is the same either way.`,
        note: ["Hidden is not protected", "Hiding a button is a convenience. Access is decided on the server for every request."] },
    ],
    status: (c) => ["No session · stopped", "Session valid · read allowed", "Session valid · edit denied"][c.step],
    draw(p, c) {
      const AC = stations(p, accessLayout);
      const tones = {
        browser: "active",
        signin: c.step === 1 ? "active" : "base",
        api: c.step === 1 ? "pass" : "stop",
        policy: c.step >= 1 ? (c.step === 1 ? "pass" : "stop") : "base",
        store: c.step === 1 ? "pass" : "base",
      };
      AC.browser.top = c.step === 0 ? "not signed in" : "Ava · viewer";
      nodes(p, AC, tones, { store: c.step !== 1, policy: c.step === 0 });
      p.wire({ key: "w-sign", path: [center(AC.signin, 0), center(AC.browser, 0)], state: c.step === 1 ? "flow" : "soft" });
      p.wire({ key: "w-pol", path: [center(AC.policy, 0), center(AC.api, 0)], state: c.step >= 1 ? "flow" : "soft" });
      const w1 = [center(AC.browser, 0), center(AC.api, 0)];
      p.wire({ key: "w1", path: w1, state: c.step === 0 ? "stop" : "flow" });
      p.wire({ key: "w2", path: [center(AC.api, 0), center(AC.store, 0)], state: c.step === 1 ? "flow" : "idle" });
      const ok = c.step === 1;
      if (c.step === 1) {
        p.travel({ path: [top(AC.signin), top(AC.browser)], tone: "pass", label: "S", duration: 800 });
        p.travel({ path: [top(AC.browser), top(AC.api)], tone: "pass", delay: 800, duration: 800, keep: false });
        p.travel({ path: [top(AC.api), top(AC.policy), top(AC.api)], tone: "pass", delay: 1600, duration: 900, keep: false });
        p.travel({ path: [top(AC.api), top(AC.store), top(AC.api), top(AC.browser)], tone: "pass", label: "doc", delay: 2500, duration: 1400 });
      } else {
        p.travel({ path: [top(AC.browser), top(AC.api)], tone: "stop", duration: 900 });
        if (c.step === 2) p.travel({ path: [top(AC.api), top(AC.policy)], tone: "stop", delay: 900, duration: 700 });
      }
      const verdict = [["Sign-in required", "401 · store not asked"], ["Read allowed", "viewer · read doc-1042"], ["Edit denied", "403 · viewer cannot edit"]][c.step];
      p.pill({ key: "verdict", at: top(AC.api), dx: 110, dy: -150, anchor: "start", rot: { dx: 50, dy: 60, anchor: "start" }, text: verdict, tone: ok ? "pass" : "stop", fs: 14 });
      p.pill({ key: "req", at: front(AC.browser, 0), dx: 0, dy: 70, rot: { dx: 60, dy: -30, anchor: "start" }, text: c.step === 2 ? ["PATCH doc-1042", "session: valid"] : c.step === 1 ? ["GET doc-1042", "session: valid"] : ["GET doc-1042", "session: none"], tone: "light", fs: 13 });
      if (c.step === 2) {
        p.pill({ key: "btn", at: front(AC.browser, 0), dx: 0, dy: 140, rot: { dx: 60, dy: 30, anchor: "start" }, text: c.button === "hidden" ? ["Edit button: hidden", "request sent anyway"] : ["Edit button: shown", "same server check"], tone: "muted", fs: 12, sig: c.button });
      }
      if (c.step !== 1) p.pill({ key: "log", at: front(AC.api, 0), dx: 0, dy: 90, rot: { dx: 60, dy: 120, anchor: "start" }, text: ["logged · denied", c.step === 0 ? "no principal" : "user-7f3a · edit"], tone: "log", fs: 12 });
    },
    readouts(c) {
      return [
        ["Session", c.step === 0 ? "None" : "Valid · issued by sign-in service"],
        ["Sign-in verified by", c.step === 0 ? "—" : "Sign-in service (credentials) · API (session)"],
        ["Policy enforced by", "Document API, on every request"],
        ["Request", ["Read doc-1042", "Read doc-1042", "Edit doc-1042"][c.step]],
        ["Decision", ["Sign-in required (401)", "Read allowed", "Edit denied (403)"][c.step], c.step === 1 ? "pass" : "stop"],
        ["Document changed?", "No"],
        ["Logged", c.step === 1 ? "Yes · allowed" : "Yes · denied", "log"],
      ];
    },
    quiz: [
      { q: "The Edit button is hidden for viewers. Ava sends an edit request anyway. What protects doc-1042?",
        options: ["Hiding the button", "The Document API checks the policy on this request and denies the edit", "The sign-in service, because she is signed in"],
        answer: 1, why: "Never rely on client-side checks. Validate permission on the server for every request; signing in only proves who she is." },
    ],
    sources: [SRC.auth, SRC.authz, SRC.zt],
  };

  /* ------------------------------------------------------- 12 · Data protection */
  const protectionLayout = {
    browser: place(-360, 50, 120, 80, 50, { label: ["Browser"] }),
    edge: place(-120, 50, 130, 80, 56, { label: ["TLS termination"], top: "edge" }),
    service: place(120, 50, 140, 90, 62, { label: ["Document service"] }),
    storage: place(360, 50, 120, 80, 54, { label: ["Storage"] }),
    keys: place(360, -150, 120, 80, 42, { label: ["Key service"], top: "holds keys" }),
  };
  const certs = {
    valid: { label: "Valid for paperlane.example", ok: true, why: "" },
    expired: { label: "Expired", ok: false, why: "the certificate has expired" },
    other: { label: "Issued for another name", ok: false, why: "the certificate names a different host" },
  };

  // When the certificate check fails, each later step names the stage that was skipped.
  const skipped = [
    null,
    { title: "In transit · no application data sent", copy: "The browser received and rejected the server certificate before sending the request. No request and no document travel between the browser and TLS termination.", node: "edge", pill: ["In transit", "no application data sent"] },
    { title: "Next hop · never opened", copy: "TLS termination never received a request, so it never opened a connection to the Document service, and the service never contacted storage.", node: "service", pill: ["Next hop", "never opened"] },
    { title: "In use · document never reached the service", copy: "The Document service never received the request, so doc-1042 was never loaded into its memory.", node: "service", pill: ["In use", "document never reached the service"] },
    { title: "At rest · no write occurred", copy: "Nothing reached storage, so no data was written and no encryption key was requested from the key service.", node: "storage", pill: ["At rest", "no write occurred"] },
  ];
  const retry = " Switch the certificate to Valid to retry.";

  L["data-protection"] = {
    id: "data-protection",
    title: "In transit, in use, at rest",
    goal: "See which part of the path each protection covers, from the browser to storage.",
    viewBox: "-500 -300 1000 600",
    compactRotate: true,
    legend: [["In transit", "#2e7556"], ["Next hop", "#a87a25"], ["At rest", "#356283"]],
    toggles: [{ id: "cert", label: "Server certificate", options: [["valid", "Valid"], ["expired", "Expired"], ["other", "Other name"]] }],
    steps: [
      { name: "Handshake", tag: "TLS 1.3", title: "Open a TLS 1.3 connection",
        copy: (c) => certs[c.cert].ok
          ? "The browser sends ClientHello with a key share. TLS termination answers with ServerHello, then Certificate, CertificateVerify and Finished: an ordinary 1-RTT handshake. The certificate chain checks out for paperlane.example and the signature verifies, so the connection is used."
          : `The browser checks the certificate and stops: ${certs[c.cert].why}. The browser received and rejected the server certificate, so no application data was sent: no request and no document.` + retry,
        note: ["Certificate vs CertificateVerify", "The certificate binds the name paperlane.example to a public key. CertificateVerify is a signature proving the server holds the matching private key. Neither says what Ava may read."] },
      { name: "In transit", tag: "Browser → TLS termination", title: (c) => certs[c.cert].ok ? "In transit: encrypted to the TLS termination point" : skipped[1].title,
        copy: (c) => certs[c.cert].ok
          ? "The request and the document travel encrypted between the browser and TLS termination. Someone on the network still sees IP addresses, timing and sizes, but not the path, headers or document text."
          : skipped[1].copy + retry },
      { name: "Next hop", tag: "Backend", title: (c) => certs[c.cert].ok ? "The next hop is a separate connection" : skipped[2].title,
        copy: (c) => certs[c.cert].ok ? "TLS ends at the termination point. The hop to the Document service, and the hop from the service to storage, are separate connections that need their own protection, such as TLS with service identities. The first lock does not cover them." : skipped[2].copy + retry },
      { name: "In use", tag: "In use", title: (c) => certs[c.cert].ok ? "In use: the service can read the document" : skipped[3].title,
        copy: (c) => certs[c.cert].ok ? "To work on doc-1042, the Document service holds it as plain text in memory. Limit who and what can run there, and keep document text out of logs." : skipped[3].copy + retry },
      { name: "At rest", tag: "At rest", title: (c) => certs[c.cert].ok ? "At rest: storage is encrypted separately" : skipped[4].title,
        copy: (c) => certs[c.cert].ok ? "Storage keeps doc-1042 encrypted on disk. The encryption keys live in a separate key service, so a copy of the storage alone does not reveal the text. Key access is controlled and logged." : skipped[4].copy + retry },
    ],
    status: (c) => {
      if (!certs[c.cert].ok) return c.step === 0 ? "Connection refused by browser · no application data sent" : skipped[c.step].title;
      return ["Handshake complete", "In transit · encrypted", "Next hop · separate connection", "In use · plaintext in memory", "At rest · encrypted, keys elsewhere"][c.step];
    },
    draw(p, c) {
      const DP = stations(p, protectionLayout);
      const ok = certs[c.cert].ok;
      const tones = {
        browser: "active",
        edge: !ok ? "stop" : c.step <= 1 ? "pass" : "base",
        service: ok && c.step === 3 ? "active" : "base",
        storage: ok && c.step === 4 ? "kv" : "base",
        keys: ok && c.step === 4 ? "work" : "base",
      };
      DP.browser.top = "Ava";
      nodes(p, DP, tones, { service: !ok, storage: !ok, keys: !ok || c.step !== 4 });
      if (!ok) {
        p.wire({ key: "hop1", path: [center(DP.browser, 0), center(DP.edge, 0)], state: "stop" });
        if (c.step === 0) p.travel({ path: [top(DP.browser), top(DP.edge)], label: "CH", tone: "kv", duration: 900, keep: false });
        p.travel({ path: [top(DP.edge), at(-240, -10, 50)], label: "SH", tone: "stop", delay: c.step === 0 ? 950 : 0, duration: 700 });
        const skip = skipped[c.step];
        if (skip) {
          p.block({ key: "skip-mark", ...DP[skip.node], z: 0, tone: "ghost", label: DP[skip.node].label, sig: "skip" + c.step });
          // Mark the hop that never carried traffic for this stage.
          if (c.step === 1) p.span({ key: "skip-span", from: [-360, 150], to: [-120, 150], tone: "active" });
          if (c.step === 2) p.span({ key: "skip-span", from: [-112, 150], to: [360, 150], tone: "active" });
          const onEdge = skip.node === "edge";
          p.pill({ key: "skip", at: onEdge ? front(DP.edge, 0) : top(DP[skip.node]), dx: onEdge ? 190 : 70, dy: onEdge ? 175 : -110, rot: onEdge ? { dx: -80, dy: 30, anchor: "end" } : { dx: 70, dy: 0, anchor: "start" }, text: skip.pill, tone: "muted", fs: 13, sig: "skip" + c.step });
        }
        p.pill({ key: "cert", at: top(DP.edge), dx: 10, dy: -110, rot: { dx: 60, dy: 0, anchor: "start" }, text: ["certificate", certs[c.cert].label], tone: "stop", fs: 13, sig: c.cert });
        p.pill({ key: "refused", at: front(DP.browser, 0), dx: 130, dy: 110, rot: { dx: -80, dy: -20, anchor: "end" }, leader: false, text: ["Connection refused by the browser", "Certificate rejected · no application data sent"], tone: "stop", fs: 13, sig: "refused" });
        return;
      }
      const hop1 = [center(DP.browser, 0), center(DP.edge, 0)];
      const hop2 = [center(DP.edge, 0), center(DP.service, 0)];
      const hop3 = [center(DP.service, 0), center(DP.storage, 0)];
      p.wire({ key: "hop1", path: hop1, state: !ok ? "stop" : c.step === 1 ? "flow" : "done" });
      p.wire({ key: "hop2", path: hop2, state: c.step === 2 ? "flow" : "idle" });
      p.wire({ key: "hop3", path: hop3, state: c.step === 2 || c.step === 4 ? "flow" : "idle" });
      p.wire({ key: "keyw", path: [center(DP.keys, 0), center(DP.storage, 0)], state: c.step === 4 ? "soft" : "idle" });
      if (c.step === 0) {
        p.travel({ path: [top(DP.browser), top(DP.edge)], label: "CH", tone: "kv", duration: 900, keep: false });
        if (ok) p.travel({ path: [top(DP.edge), top(DP.browser)], label: "SH", tone: "pass", delay: 950, duration: 900, keep: false });
        else p.travel({ path: [top(DP.edge), at(-240, -10, 50)], label: "SH", tone: "stop", delay: 950, duration: 700 });
        p.pill({ key: "cert", at: top(DP.edge), dx: 10, dy: -110, rot: { dx: 60, dy: 0, anchor: "start" }, text: ["certificate", certs[c.cert].label], tone: certs[c.cert].ok ? "pass" : "stop", fs: 13, sig: c.cert });
      }
      // In transit lock covers browser → TLS termination only.
      if (ok && c.step >= 1) {
        p.span({ key: "transit", from: [-360, 150], to: [-120, 150], tone: null });
        p.lock({ key: "lock1", at: [-240, 136] });
        p.pill({ key: "transit-l", at: [-240, 180], dy: 0, text: ["in transit", "browser → TLS termination"], tone: "pass", fs: 12, leader: false });
        if (c.step === 1) p.travel({ path: [top(DP.browser), top(DP.edge)], tone: "pass", label: "🔒", duration: 1000, keep: false });
      }
      if (c.step >= 2) {
        p.span({ key: "next", from: [-112, 150], to: [120, 150], tone: "work" });
        p.pill({ key: "next-l", at: [0, 180], dy: 0, text: ["next hop", "separate connection"], tone: "muted", fs: 12, leader: false });
        p.span({ key: "next2", from: [128, 150], to: [360, 150], tone: "work" });
        p.pill({ key: "next2-l", at: [244, 180], dy: 0, text: ["next hop", "separate connection"], tone: "muted", fs: 12, leader: false });
        if (c.step === 2) {
          p.travel({ path: [top(DP.edge), top(DP.service)], tone: "kv", duration: 900, keep: false });
          p.travel({ path: [top(DP.service), top(DP.storage)], tone: "kv", delay: 900, duration: 900, keep: false });
        }
      }
      if (c.step === 3) p.pill({ key: "inuse", at: top(DP.service), dx: 0, dy: -100, rot: { dx: 70, dy: 0, anchor: "start" }, text: ["in use · plaintext in memory", "keep text out of logs"], tone: "active", fs: 13 });
      if (c.step === 4) {
        p.lock({ key: "lock-rest", at: top(DP.storage), tone: "kv" });
        p.pill({ key: "rest", at: front(DP.storage, 0), dx: 0, dy: 160, rot: { dx: 70, dy: 20, anchor: "start" }, text: ["at rest · encrypted", "keys stored separately"], tone: "kv", fs: 13 });
        p.travel({ path: [top(DP.keys), top(DP.storage)], tone: "kv", label: "K", duration: 900, keep: false });
      }
    },
    readouts(c) {
      const ok = certs[c.cert].ok;
      return [
        ["Certificate", certs[c.cert].label + (ok ? " · binds the name to a public key" : " · connection refused"), ok ? "pass" : "stop"],
        ["CertificateVerify", ok ? "Signature valid · server holds the private key" : "Not reached", ok ? "pass" : null],
        ["In transit", ok ? "Encrypted · browser → TLS termination" : "No connection · no application data sent", ok ? "pass" : "stop"],
        ["Next hop", !ok ? "Never opened" : c.step >= 2 ? "Separate connections · edge → service → storage" : "—"],
        ["In use", !ok ? "Document never reached the service" : c.step >= 3 ? "Service memory holds plain text" : "—"],
        ["At rest", !ok ? "No write occurred" : c.step >= 4 ? "Encrypted on disk" : "—", ok && c.step >= 4 ? "log" : null],
        ["Encryption keys", ok && c.step >= 4 ? "Separate key service · access logged" : "—"],
      ];
    },
    quiz: [
      { q: "The browser accepted a valid certificate for paperlane.example. What does that prove?",
        options: ["Ava may read doc-1042.", "The certificate binds that name to a public key, CertificateVerify proved the server holds the private key, and traffic is encrypted up to the TLS termination point.", "doc-1042 is encrypted in the database."],
        answer: 1, why: "Certificate and CertificateVerify are about server identity. Permissions and storage encryption are separate controls." },
    ],
    sources: [SRC.tls, SRC.tlsVerify, SRC.crypto],
  };

  /* ------------------------------------------------------- 13 · Incident response */
  const incidentLayout = {
    api: place(-370, -30, 120, 80, 50, { label: ["Document API"] }),
    logs: place(-170, -30, 110, 80, 42, { label: ["Log store"] }),
    rule: place(30, -30, 110, 80, 42, { label: ["Alert rule"] }),
    owner: place(30, 170, 110, 90, 56, { label: ["Owner"], top: "Rae Kim" }),
    contain: place(220, -150, 110, 70, 34, { label: ["Contain"] }),
    verify: place(220, 30, 110, 70, 34, { label: ["Verify"] }),
    improve: place(220, 210, 110, 70, 34, { label: ["Improve"] }),
  };
  const logLine = "2026-11-30T09:14:07Z · user-7f3a · doc-1042 · edit · denied · req-5c21";
  const outcomes = {
    expected: { label: "Expected activity", decide: "Expected activity", contain: ["Nothing to contain"], verify: ["No recovery needed"], improve: ["Tune the rule", "for team moves"] },
    confirmed: { label: "Confirmed incident", decide: "Confirmed incident", contain: ["Link disabled", "sessions revoked"], verify: ["Recovered", "checks passed"], improve: ["Links expire", "by default"] },
  };

  L["incident-response"] = {
    id: "incident-response",
    title: "From alert to recovery",
    goal: "Follow one fictional event from a denied request to a decision, and see who owns each response step.",
    viewBox: "-480 -300 960 620",
    compactRotate: true,
    legend: [["Event", "#a84028"], ["Logged", "#356283"], ["Verified", "#2e7556"]],
    toggles: [{ id: "outcome", label: "What the review finds", steps: [2, 3, 4, 5], options: [["expected", "Expected activity"], ["confirmed", "Confirmed incident"]] }],
    steps: [
      { name: "Access denied", tag: "Event", title: "One request is denied",
        copy: "user-7f3a tries to edit doc-1042 and the Document API denies it. The log entry records time, a pseudonymous principal, resource ID, action, result and correlation ID.",
        note: ["Not a breach", "One denial means a control worked. The log keeps no session token and no document text."] },
      { name: "Alert under review", tag: "Detect", title: "An alert opens and gets an owner",
        copy: "A rule fires: 12 denied edits on another team's documents within 5 minutes by user-7f3a. The alert is under review and Rae Kim, the on-call security lead, owns it.",
        note: ["An alert is a question", "Under review does not mean anything was lost or recovered."] },
      { name: "Decide", tag: "Analyse", title: (c) => outcomes[c.outcome].decide,
        copy: (c) => c.outcome === "expected"
          ? "Rae correlates by principal and correlation ID. user-7f3a moved teams this morning and an old sync job kept retrying edits. Nothing was read or changed. Decision: expected activity."
          : "Rae correlates by principal and correlation ID. The same principal downloaded 30 documents through a share link that should have expired. Decision: confirmed incident, owned by Rae." },
      { name: "Contain", tag: "Respond", title: (c) => c.outcome === "expected" ? "Nothing to contain" : "Contain",
        copy: (c) => c.outcome === "expected"
          ? "Rae closes the alert with the reason recorded, and asks the sync job's owner to remove the stale job."
          : "Rae disables the share link and revokes the principal's sessions. Logs are preserved for the investigation." },
      { name: "Verify recovery", tag: "Recover", title: (c) => c.outcome === "expected" ? "No recovery needed" : "Verify recovery before closing",
        copy: (c) => c.outcome === "expected"
          ? "Nothing was affected, so there is nothing to restore. The alert is closed as expected activity."
          : "Rae checks that the link now returns “not found”, the sessions are gone, and user-7f3a has made no further access for 24 hours. Only then is the status set to recovered." },
      { name: "Improve", tag: "Improve", title: "Record improvements",
        copy: (c) => c.outcome === "expected"
          ? "Rae records one improvement: the alert rule learns about recent team moves, so the next sync retry does not page anyone."
          : "Rae records improvements: share links expire by default, bulk downloads through links raise an alert, and the case is reviewed in the next tabletop exercise." },
    ],
    status: (c) => {
      if (c.step === 0) return "Access denied · logged";
      if (c.step === 1) return "Alert under review · owner Rae Kim";
      if (c.outcome === "expected") return c.step >= 3 ? "Closed · expected activity" : "Expected activity";
      return ["", "", "Confirmed incident", "Containing", "Recovered · verified", "Recovered · improvements recorded"][c.step];
    },
    draw(p, c) {
      const IR = stations(p, incidentLayout);
      const conf = c.outcome === "confirmed";
      const tones = {
        api: c.step === 0 ? "stop" : "base",
        logs: c.step === 0 ? "kv" : "base",
        rule: c.step === 1 ? "active" : "base",
        owner: c.step >= 1 ? "ink" : "base",
        contain: c.step === 3 && conf ? "active" : "base",
        verify: c.step === 4 && conf ? "pass" : "base",
        improve: c.step === 5 ? "active" : "base",
      };
      const dims = { contain: c.step < 3 || !conf, verify: c.step < 4 || !conf, improve: c.step < 5, owner: c.step === 0 };
      nodes(p, IR, tones, dims);
      p.wire({ key: "w-log", path: [center(IR.api, 0), center(IR.logs, 0)], state: c.step === 0 ? "kv" : "done" });
      p.wire({ key: "w-rule", path: [center(IR.logs, 0), center(IR.rule, 0)], state: c.step === 1 ? "flow" : c.step > 1 ? "done" : "idle" });
      p.wire({ key: "w-own", path: [center(IR.rule, 0), center(IR.owner, 0)], state: c.step === 1 ? "flow" : c.step > 1 ? "done" : "idle" });
      for (const id of ["contain", "verify", "improve"]) p.wire({ key: "w-" + id, path: [center(IR.owner, 0), center(IR[id], 0)], state: (id === "contain" && c.step === 3 && conf) || (id === "verify" && c.step === 4 && conf) || (id === "improve" && c.step === 5) ? "flow" : "idle" });
      if (c.step === 0) {
        p.travel({ path: [top(IR.api), top(IR.logs)], tone: "kv", label: "log", duration: 1000 });
        p.pill({ key: "line", at: top(IR.logs), dx: 60, dy: -120, rot: { dx: 0, dy: 90 }, text: ["time · principal · resource · action · result · corr", logLine.replace(/^2026-11-30T/, "")], tone: "kv", fs: 12 });
        p.pill({ key: "no", at: front(IR.api, 0), dx: 0, dy: 90, rot: { dx: -80, dy: 10, anchor: "end" }, text: ["not logged:", "tokens · document text"], tone: "light", fs: 12 });
      }
      if (c.step === 1) {
        p.travel({ path: [top(IR.logs), top(IR.rule), top(IR.owner)], tone: "active", label: "!", duration: 1400 });
        p.pill({ key: "alert", at: top(IR.rule), dx: -60, dy: -110, rot: { dx: -80, dy: 0, anchor: "end" }, text: ["Alert under review", "12 denied edits · 5 min"], tone: "active", fs: 13 });
      }
      if (c.step >= 1) p.pill({ key: "owner-l", at: top(IR.owner), dx: -150, dy: 70, anchor: "end", rot: { dx: 0, dy: 75 }, text: ["owner: Rae Kim", "on-call security lead"], tone: "dark", fs: 12 });
      if (c.step >= 2) {
        const o = outcomes[c.outcome];
        p.pill({ key: "decision", at: top(IR.owner), dx: -150, dy: 0, anchor: "end", rot: { dx: 0, dy: -110 }, text: ["Decision", o.decide], tone: conf ? "stop" : "pass", fs: 13, sig: c.outcome });
      }
      if (c.step >= 3) p.pill({ key: "contain-l", at: top(IR.contain), dx: 96, dy: 0, rot: { dx: 0, dy: 70, anchor: "middle" }, anchor: "start", text: outcomes[c.outcome].contain, tone: conf ? "active" : "muted", fs: 12, sig: c.outcome });
      if (c.step >= 4) p.pill({ key: "verify-l", at: top(IR.verify), dx: 96, dy: 0, rot: { dx: 0, dy: 70, anchor: "middle" }, anchor: "start", text: outcomes[c.outcome].verify, tone: conf ? "pass" : "muted", fs: 12, sig: c.outcome });
      if (c.step >= 5) p.pill({ key: "improve-l", at: top(IR.improve), dx: 96, dy: 0, rot: { dx: 0, dy: 70, anchor: "middle" }, anchor: "start", text: outcomes[c.outcome].improve, tone: "active", fs: 12, sig: c.outcome });
      if (c.step >= 3 && c.step <= 5 && (conf || c.step === 5)) {
        const target = ["contain", "verify", "improve"][c.step - 3];
        p.travel({ path: [top(IR.owner), top(IR[target])], tone: c.step === 4 ? "pass" : "active", duration: 900 });
      }
    },
    readouts(c) {
      const conf = c.outcome === "confirmed";
      const status = c.step === 0 ? "No alert" : c.step === 1 ? "Under review" : !conf ? (c.step >= 3 ? "Closed · expected activity" : "Expected activity") : ["", "", "Confirmed incident", "Containing", "Recovered (verified)", "Recovered (verified)"][c.step];
      return [
        ["Event", "Access denied · " + logLine.slice(11, 19) + " UTC"],
        ["Log fields", "time · user-7f3a · doc-1042 · edit · denied · req-5c21"],
        ["Excluded from logs", "Session tokens · document text"],
        ["Alert status", status, conf && c.step >= 4 ? "pass" : c.step >= 1 ? "log" : null],
        ["Owner", c.step >= 1 ? "Rae Kim (on-call security lead)" : "—"],
        ["Containment", c.step >= 3 ? outcomes[c.outcome].contain.join(" · ") : "—"],
        ["Recovery", c.step >= 4 ? outcomes[c.outcome].verify.join(" · ") : conf && c.step >= 2 ? "Not yet · verify first" : "—", conf && c.step >= 4 ? "pass" : null],
      ];
    },
    quiz: [
      { q: "One “Access denied” entry appears for doc-1042. What is it?",
        options: ["A confirmed breach", "A logged event: review it in context, possibly as part of an alert", "Proof that the system recovered"],
        answer: 1, why: "A denial shows a control worked. Only analysis can turn events into a confirmed incident." },
      { q: "Which log entry follows the logging guidance?",
        options: ["time · user-7f3a · doc-1042 · edit · denied · req-5c21", "time · Ava's session token · full document text", "time · the password she typed"],
        answer: 0, why: "Log when, where, who and what. Keep session identifiers, access tokens, passwords and sensitive data out of logs." },
    ],
    sources: [SRC.ir, SRC.logging],
  };

  /* --------------------------------------------------------- 14 · RAG isolation */
  const docs = [
    { id: "L-1", tenant: "lumen", title: "Q3 launch plan", group: "project", quote: "Launch window opens 14 September.", rel: 3 },
    { id: "L-2", tenant: "lumen", title: "Launch timeline", group: "project", quote: "Beta invites go out 1 September.", rel: 4 },
    { id: "L-3", tenant: "lumen", title: "Office calendar", group: "staff", quote: "", rel: 6 },
    { id: "H-1", tenant: "harbor", title: "Q3 launch brief", group: "harbor", quote: "Harbor's launch starts 2 September.", rel: 0 },
    { id: "H-2", tenant: "harbor", title: "Launch checklist", group: "harbor", quote: "Press kit due 28 August.", rel: 1 },
    { id: "H-3", tenant: "harbor", title: "Launch date memo", group: "harbor", quote: "Date confirmed by leadership.", rel: 2 },
  ];
  const people = {
    ava: { name: "Ava", tenant: "lumen", tenantName: "Lumen Studio", groups: ["staff", "project"], groupText: "staff, launch project" },
    ari: { name: "Ari", tenant: "lumen", tenantName: "Lumen Studio", groups: ["staff"], groupText: "staff only" },
    ben: { name: "Ben", tenant: "harbor", tenantName: "Harbor Labs", groups: ["harbor"], groupText: "Harbor launch team" },
  };
  const QUESTION = "When does the Q3 launch start?";
  function eligibility(c) {
    const who = people[c.who];
    const revoked = c.step === 5 && c.access === "revoked";
    return docs.map((doc) => {
      const sameTenant = doc.tenant === who.tenant;
      let reason = "eligible";
      if (!sameTenant) reason = "other tenant";
      else if (!who.groups.includes(doc.group)) reason = "no permission";
      else if (revoked && doc.group !== "staff") reason = "access revoked";
      return { ...doc, eligible: reason === "eligible", reason };
    });
  }
  function retrieved(c) {
    return eligibility(c).filter((d) => d.eligible && d.quote).sort((a, b) => a.rel - b.rel).slice(0, 3);
  }

  L["rag-isolation"] = {
    id: "rag-isolation",
    title: "Keep RAG answers inside permissions",
    goal: "Ask one question as three people and see which document chunks may reach the model, and why.",
    viewBox: "-520 -300 1020 600",
    compactRotate: true,
    legend: [["Eligible", "#2e7556"], ["Retrieved · in context", "#a84028"], ["Not eligible · never searched", "#c9bba9"]],
    toggles: [
      { id: "who", label: "Who asks", options: [["ava", "Ava · Lumen, project member"], ["ari", "Ari · Lumen, no project access"], ["ben", "Ben · Harbor Labs"]] },
      { id: "access", label: "Launch folder access", steps: [5], options: [["active", "Active"], ["revoked", "Revoked"]] },
    ],
    steps: [
      { name: "Ask", tag: "Question", title: "Ask the same question",
        copy: (c) => `${people[c.who].name} asks Ask Paperlane: “${QUESTION}” Harbor Labs' three launch documents are the most similar to this question in the whole index.` },
      { name: "Verify identity", tag: "Identity", title: "Start from the verified identity",
        copy: (c) => `The assistant uses the identity from the verified session, not a name typed into the chat: ${people[c.who].name}, tenant ${people[c.who].tenantName}, groups: ${people[c.who].groupText}.` },
      { name: "Check permissions", tag: "Eligibility", title: "Check current document permissions",
        copy: (c) => {
          const e = eligibility(c).filter((d) => d.eligible).map((d) => d.id);
          return `Permissions are checked now, not when the documents were indexed. Eligible for ${people[c.who].name}: ${e.join(", ")}. Every other document is excluded before any similarity search.`;
        },
        note: ["Filter first", "Ineligible chunks are never searched, so they cannot enter the model context, even if they would rank highest."] },
      { name: "Eligible chunks", tag: "Retrieval", title: "Search only eligible chunks",
        copy: (c) => {
          const r = retrieved(c);
          return r.length ? `The search ranks only eligible chunks and keeps the best ${r.length}: ${r.map((d) => d.id).join(", ")}.` : "No eligible chunk is relevant to the question, so retrieval returns nothing.";
        } },
      { name: "Context → sources", tag: "Answer", title: "Model context, then cited sources",
        copy: (c) => {
          const r = retrieved(c);
          if (!r.length) return "The model context contains no documents, and the answer says so: “No accessible sources.” Nothing is guessed from other tenants' data.";
          return "Only the eligible chunks enter the model context. The answer cites them: " + r.map((d) => d.id + " " + d.title).join(", ") + ".";
        } },
      { name: "Revoke, re-ask", tag: "Revocation", title: "Revoke access, then ask again",
        copy: (c) => c.access === "active"
          ? `Switch launch folder access to Revoked, then the question is asked again with ${people[c.who].name}'s current permissions.`
          : "Access was revoked, so the re-asked question finds no accessible sources. The previous answer's titles and quotes are cleared from the cache instead of being shown again.",
        note: ["Current permissions", "Eligibility is computed on every question, and cached answers that relied on revoked documents are discarded."] },
    ],
    status: (c) => {
      if (c.step < 2) return people[c.who].name + " · " + people[c.who].tenantName;
      const r = retrieved(c);
      if (c.step === 2) return eligibility(c).filter((d) => d.eligible).length + " eligible documents";
      return r.length ? r.length + " eligible chunks in context" : "No accessible sources";
    },
    draw(p, c) {
      const who = people[c.who];
      const el = eligibility(c);
      const r = c.step >= 3 ? retrieved(c) : [];
      const showElig = c.step >= 2;
      const asker = p.snapStation(place(-410, 30, 100, 80, 54));
      const check = p.snapStation(place(-240, 30, 110, 80, 44));
      const context = p.snapStation(place(350, -40, 120, 90, 54));
      const answer = p.snapStation(place(350, 160, 120, 80, 44));
      p.block({ key: "asker", ...asker, z: 0, tone: "active", label: [who.name], top: who.tenantName, fs: 14, sig: c.who });
      p.block({ key: "check", ...check, z: 0, tone: c.step >= 1 && c.step <= 2 ? "ink" : "base", label: ["Identity +", "permissions"], fs: 12 });
      p.area({ key: "zl", u1: -140, v1: -230, u2: 250, v2: -20, label: "Lumen Studio", tone: who.tenant === "lumen" ? "active" : null });
      p.area({ key: "zh", u1: -140, v1: 40, u2: 250, v2: 250, label: "Harbor Labs", tone: who.tenant === "harbor" ? "active" : null });
      const screen = { "L-1": [-50, -100], "L-2": [60, -100], "L-3": [170, -100], "H-1": [-50, 170], "H-2": [60, 170], "H-3": [170, 170] };
      const pos = {};
      for (const [id, [u, v]] of Object.entries(screen)) {
        const b = p.snapStation(place(u, v, 60, 60, 30));
        pos[id] = [b.x, b.y];
      }
      for (const d of el) {
        const [x, y] = pos[d.id];
        const picked = r.some((x2) => x2.id === d.id);
        const tone = !showElig ? "base" : picked ? "active" : d.eligible ? "pass" : "ghost";
        p.block({ key: "doc-" + d.id, x, y, z: 0, w: 60, d: 60, h: d.eligible || !showElig ? 30 : 10, tone, top: d.id, fs: 12, sig: tone });
        if (c.step === 0 && d.tenant === "harbor") p.pill({ key: "rank-" + d.id, at: [x + 30, y + 30, 30], dx: 0, dy: 74, text: "top match #" + (d.rel + 1), tone: "muted", fs: 11, leader: false });
        if (showElig && !d.eligible && c.step <= 3) p.pill({ key: "why-" + d.id, at: [x + 30, y + 30, 10], dx: 0, dy: d.tenant === "harbor" ? 64 : -58, text: d.reason, tone: "light", fs: 11, leader: false, sig: d.reason });
      }
      p.block({ key: "context", ...context, z: 0, tone: c.step >= 4 && r.length ? "active" : "base", label: ["Model context"], top: c.step >= 4 ? (r.length ? r.map((d) => d.id).join(" ") : "empty") : "", fs: 13, sig: "ctx" + r.map((d) => d.id).join() + (c.step >= 4) });
      p.block({ key: "answer", ...answer, z: 0, tone: c.step >= 4 ? (r.length ? "pass" : "stop") : "base", label: ["Answer"], fs: 13, sig: "ans" + r.length + (c.step >= 4) });
      p.wire({ key: "w-ask", path: [center(asker, 0), center(check, 0)], state: c.step <= 1 ? "flow" : "done" });
      p.wire({ key: "w-idx", path: [center(check, 0), at(-140, 30)], state: c.step === 2 || c.step === 3 ? "flow" : "idle" });
      p.wire({ key: "w-ctx", path: [at(250, 30), center(context, 0)], state: c.step === 4 && r.length ? "flow" : "idle" });
      p.wire({ key: "w-ans", path: [center(context, 0), center(answer, 0)], state: c.step >= 4 ? "flow" : "idle" });
      if (c.step === 0) {
        p.pill({ key: "q", at: top(asker), dx: 40, dy: -110, rot: { dx: 70, dy: 0, anchor: "start" }, text: ["“" + QUESTION + "”"], tone: "dark", fs: 13 });
        p.travel({ path: [top(asker), top(check)], tone: "active", label: "?", duration: 1000, keep: false });
      }
      if (c.step === 1) p.pill({ key: "id", at: top(check), dx: 0, dy: -110, rot: { dx: 70, dy: 0, anchor: "start" }, text: ["verified session", who.name + " · " + who.tenantName, "groups: " + who.groupText], tone: "dark", fs: 12, sig: c.who });
      if (c.step === 3) for (const d of r) p.travel({ path: [[pos[d.id][0] + 30, pos[d.id][1] + 30, 30], at(250, 0, 30)], tone: "active", duration: 1000, keep: false });
      if (c.step === 4) {
        if (r.length) for (const [i, d] of r.entries()) p.travel({ path: [[pos[d.id][0] + 30, pos[d.id][1] + 30, 30], at(250, 0, 30), top(context)], tone: "active", delay: i * 250, duration: 1200, keep: false });
        p.travel({ path: [top(context), top(answer)], tone: r.length ? "pass" : "stop", delay: 1300, duration: 700, keep: false });
      }
      if (c.step >= 4) {
        const cleared = c.step === 5 && c.access === "revoked";
        const lines = r.length ? ["Cited sources", ...r.map((d) => d.id + " · " + d.title), "“" + r[0].quote + "”"] : cleared ? ["No accessible sources", "cached titles + quotes cleared"] : ["No accessible sources"];
        p.pill({ key: "cites", at: front(answer, 0), dx: -40, dy: 96, rot: { dx: -70, dy: 0, anchor: "end" }, text: lines, tone: r.length ? "pass" : "stop", fs: 12, sig: lines.join() + c.step });
      }
    },
    readouts(c) {
      const who = people[c.who];
      const el = eligibility(c);
      const r = c.step >= 3 ? retrieved(c) : [];
      return [
        ["Verified identity", c.step >= 1 ? who.name + " · " + who.tenantName : "—"],
        ["Groups", c.step >= 1 ? who.groupText : "—"],
        ["Eligible documents", c.step >= 2 ? el.filter((d) => d.eligible).map((d) => d.id).join(", ") || "none" : "—", c.step >= 2 ? "pass" : null],
        ["Excluded before search", c.step >= 2 ? el.filter((d) => !d.eligible).map((d) => d.id + " (" + d.reason + ")").join(", ") : "—", c.step >= 2 ? "stop" : null],
        ["Model context", c.step >= 4 ? (r.length ? r.map((d) => d.id).join(", ") : "No documents") : "—"],
        ["Cited sources", c.step >= 4 ? (r.length ? r.map((d) => d.id).join(", ") : "No accessible sources") : "—", c.step >= 4 && !r.length ? "stop" : null],
        ["Cache", c.step === 5 && c.access === "revoked" ? "Earlier titles and quotes cleared" : "Keyed to current permissions"],
      ];
    },
    quiz: [
      { q: "A Harbor Labs chunk is the closest match to Ava's question. What should happen?",
        options: ["Retrieve it but hide it from the final answer.", "It never enters the search or the model context, because Ava's verified identity and current permissions make it ineligible.", "Include it, and tell the model not to reveal it."],
        answer: 1, why: "Use permission-aware stores and strict partitioning between tenants. Filtering after the model has seen a chunk is too late." },
      { q: "Ava's access was revoked after her last question. She asks again. What should she see?",
        options: ["The earlier answer from the cache.", "“No accessible sources”, with the earlier titles and quotes gone.", "The same answer without citations."],
        answer: 1, why: "Eligibility comes from current permissions on every question, and cached results from revoked documents are discarded." },
    ],
    sources: [SRC.llm08, SRC.authz, SRC.zt],
  };
})();
