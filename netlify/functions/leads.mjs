// Private lead sheet for the owner, viewable on a phone.
//
// - Only answers at /p/<LEADS_PATH>. LEADS_PATH is a long random string kept in a
//   Netlify environment variable, so the real address is not in this repo.
//   Every other /p/... address returns 404.
// - GET serves the passcode page. POST with the right passcode (env LEADS_CODE)
//   returns the lead data, which lives in Netlify Blobs (store "leads", key "data"),
//   never in GitHub. Upload it with PoolData/.../export_for_website.py --upload.
// - Call results logged from the phone (no answer / confirmed / don't call back)
//   are kept in the same Blobs store under key "calls".
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const config = { path: "/p/*" };

const same = (a, b) => {
  const h = (x) => createHash("sha256").update(String(x)).digest();
  return timingSafeEqual(h(a), h(b));
};

const HEADERS = {
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow, noarchive",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};

const notFound = () =>
  new Response("Not found", { status: 404, headers: { ...HEADERS, "content-type": "text/plain" } });
const json = (body, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { ...HEADERS, "content-type": "application/json" },
  });

export default async (req) => {
  const path = Netlify.env.get("LEADS_PATH");
  const code = Netlify.env.get("LEADS_CODE");
  const slug = new URL(req.url).pathname.replace(/^\/p\//, "").replace(/\/+$/, "");
  if (!path || !code || !same(slug, path)) return notFound();

  if (req.method === "GET") {
    return new Response(PAGE, { headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
  }
  if (req.method === "POST") {
    let body = {};
    try { body = await req.json(); } catch { /* empty */ }
    const given = String(body.code || "").trim().toLowerCase();
    if (!same(given, code.toLowerCase())) {
      await new Promise((r) => setTimeout(r, 1500)); // slow down guessing
      return json({ error: "Wrong passcode" }, 401);
    }
    const store = getStore({ name: "leads", consistency: "strong" });
    const calls = (await store.get("calls", { type: "json" })) || {};

    if (body.action === "log") {
      // body: { id, name, tab, phone, result: "no_answer" | "confirmed" | "dnc" | "reset" }
      const id = String(body.id || "").slice(0, 300);
      const result = String(body.result || "");
      if (!id || !["no_answer", "confirmed", "dnc", "reset"].includes(result)) {
        return json({ error: "Bad request" }, 400);
      }
      if (result === "reset") {
        delete calls[id];
      } else {
        const rec = calls[id] || { name: String(body.name || "").slice(0, 200), tab: String(body.tab || "").slice(0, 60), history: [] };
        rec.history.push({ t: new Date().toISOString(), phone: String(body.phone || "").slice(0, 40), result });
        if (result !== "no_answer") rec.status = result;
        calls[id] = rec;
      }
      await store.setJSON("calls", calls);
      return json({ ok: true, calls });
    }

    const data = await store.get("data", { type: "text" });
    if (!data) return json({ error: "No lead data uploaded yet" }, 503);
    return json('{"data":' + data + ',"calls":' + JSON.stringify(calls) + "}");
  }
  return notFound();
};

const PAGE = String.raw`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0b2a4a">
<title>Lead Sheet</title>
<style>
  :root { --navy:#0b2a4a; --aqua:#1aa6b7; --bg:#f4f8fb; --muted:#5b6b7a; --line:#dde5ec; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
         background:var(--bg); color:#1d2733; -webkit-text-size-adjust:100%; }
  header { background:var(--navy); color:#fff; padding:14px 16px calc(10px); position:sticky; top:0; z-index:5;
           padding-top:calc(14px + env(safe-area-inset-top)); }
  header h1 { margin:0 0 10px; font-size:18px; font-weight:600; }
  #search { width:100%; padding:10px 12px; border-radius:10px; border:0; font-size:16px; }
  #tabs { display:flex; gap:8px; overflow-x:auto; padding:10px 16px; background:#fff;
          border-bottom:1px solid var(--line); position:sticky; top:var(--hh,96px); z-index:4;
          scrollbar-width:thin; -webkit-overflow-scrolling:touch; }
  #tabs button { flex:0 0 auto; border:1px solid var(--line); background:#eef3f7; color:var(--navy);
                 border-radius:999px; padding:7px 13px; font-size:14px; font-weight:600; }
  #tabs button.on { background:var(--aqua); border-color:var(--aqua); color:#fff; }
  #filters { display:flex; gap:8px; padding:10px 16px 0; flex-wrap:wrap; align-items:center; }
  #filters select { padding:7px 8px; border-radius:8px; border:1px solid var(--line); background:#fff; font-size:14px; }
  #count { color:var(--muted); font-size:13px; margin-left:auto; }
  #list { padding:10px 12px 40px; }
  .card { background:#fff; border:1px solid var(--line); border-left:5px solid #ccc; border-radius:10px;
          margin-bottom:10px; overflow:hidden; }
  .card.tA { border-left-color:#2fa86a; } .card.tB { border-left-color:#3d8fd6; }
  .card.tC { border-left-color:#e0b73a; } .card.tD { border-left-color:#aab4bd; }
  .top { padding:11px 12px; }
  .name { font-weight:600; font-size:16px; color:var(--navy); }
  .meta { color:var(--muted); font-size:13px; margin-top:2px; }
  .acts { display:flex; gap:8px; margin-top:9px; flex-wrap:wrap; }
  .acts a { text-decoration:none; font-size:14px; font-weight:600; padding:7px 12px; border-radius:8px;
            background:#e7f6f8; color:#0d7b88; }
  .more { display:none; border-top:1px solid var(--line); padding:10px 12px; font-size:14px; background:#fbfdfe; }
  .card.open .more { display:block; }
  .row { margin:4px 0; } .row b { color:var(--muted); font-weight:600; }
  .more a { color:#0a66c2; word-break:break-all; }
  .more ul { margin:4px 0 4px 18px; padding:0; }
  #gate { max-width:360px; margin:18vh auto 0; padding:24px; text-align:center; }
  #gate h1 { color:var(--navy); font-size:22px; margin:0 0 16px; }
  #gate input { width:100%; padding:13px; font-size:17px; border:1px solid var(--line); border-radius:10px; text-align:center; }
  #gate button { width:100%; margin-top:12px; padding:13px; font-size:17px; font-weight:600; border:0;
                 border-radius:10px; background:var(--aqua); color:#fff; }
  #err { color:#c0392b; min-height:20px; margin-top:10px; font-size:14px; }
  .hide { display:none !important; }
  .badge { display:inline-block; font-size:12px; font-weight:700; padding:2px 8px; border-radius:999px; margin-left:6px; vertical-align:2px; }
  .b-conf { background:#d9f2e6; color:#1d7a4c; } .b-dnc { background:#fde2e1; color:#b03a2e; }
  .card.dnc { opacity:.55; }
  .na { color:#b26a00; font-size:12px; font-weight:600; margin-left:6px; }
  .acts a.log { background:#eef1f4; color:#44525f; }
  #modal { position:fixed; inset:0; background:rgba(11,42,74,.55); display:flex; align-items:flex-end;
           justify-content:center; z-index:20; padding:16px; padding-bottom:calc(16px + env(safe-area-inset-bottom)); }
  #modal .box { background:#fff; border-radius:16px; width:100%; max-width:420px; padding:20px; }
  #modal h2 { margin:0 0 4px; font-size:19px; color:var(--navy); }
  #modal p { margin:0 0 16px; color:var(--muted); font-size:14px; }
  #modal button { display:block; width:100%; padding:14px; margin-top:10px; font-size:17px; font-weight:600;
                  border-radius:12px; border:0; }
  .m-yes { background:var(--aqua); color:#fff; } .m-no { background:#f3e3c6; color:#7a4b00; }
  .m-conf { background:#2fa86a; color:#fff; } .m-dnc { background:#d9534f; color:#fff; }
  .m-cancel { background:#eef1f4; color:#44525f; }
</style>
</head>
<body>
<div id="gate">
  <h1>Lead Sheet</h1>
  <form id="gf" autocomplete="off">
    <input id="code" type="password" placeholder="Passcode" autocapitalize="none" autocorrect="off" spellcheck="false">
    <button type="submit" id="go">Open</button>
  </form>
  <div id="err"></div>
</div>

<div id="app" class="hide">
  <header id="hd">
    <h1>Alabama Aquatics Leads</h1>
    <input id="search" type="search" placeholder="Search name, city, email, phone…">
  </header>
  <nav id="tabs"></nav>
  <div id="filters">
    <select id="tier"></select>
    <select id="kind"></select>
    <span id="count"></span>
  </div>
  <div id="list"></div>
</div>
<div id="modal" class="hide"><div class="box" id="mbox"></div></div>

<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const safeUrl = (u) => /^(https?:|mailto:|tel:)/i.test(u) ? u : "#";
  let DATA = null, CALLS = {}, cur = 0, CODE = "", VIS = [];
  const leadId = (l) => (l.n + "|" + (l.c || "") + "|" + ((l.p || [])[0] || "")).toLowerCase();
  const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: "numeric", day: "numeric", year: "2-digit" });
  const digits = (x) => String(x).replace(/[^\d]/g, "");

  async function unlock(code) {
    $("go").disabled = true; $("err").textContent = "Checking…";
    try {
      const r = await fetch(location.pathname, { method: "POST", headers: { "content-type": "application/json" },
                                                 body: JSON.stringify({ code }) });
      if (!r.ok) {
        sessionStorage.removeItem("lc");
        $("err").textContent = r.status === 401 ? "Wrong passcode." : "Couldn't load leads (" + r.status + ").";
        return;
      }
      const got = await r.json();
      DATA = got.data; CALLS = got.calls || {}; CODE = code;
      sessionStorage.setItem("lc", code);
      $("gate").classList.add("hide"); $("app").classList.remove("hide");
      buildTabs(); show(DATA.tabs[0].leads.length ? 0 : 1);
      checkPending();
    } catch (e) { $("err").textContent = "Network error. Try again."; }
    finally { $("go").disabled = false; }
  }
  $("gf").addEventListener("submit", (e) => { e.preventDefault(); unlock($("code").value); });
  const saved = sessionStorage.getItem("lc"); if (saved) unlock(saved);

  // "Confirmed Leads" is built from the call log, so it is always tab 0.
  function confirmedTab() {
    const leads = [];
    DATA.tabs.forEach((t) => { if (t.kind !== "confirmed") t.leads.forEach((l) => {
      const c = CALLS[leadId(l)]; if (c && c.status === "confirmed") leads.push({ ...l, _tab: t.label });
    }); });
    return { label: "Confirmed Leads", noun: "confirmed leads", kind: "confirmed", leads };
  }
  function buildTabs() {
    const ct = confirmedTab();
    if (DATA.tabs[0] && DATA.tabs[0].kind === "confirmed") DATA.tabs[0] = ct; else DATA.tabs.unshift(ct);
    $("tabs").innerHTML = DATA.tabs.map((t, i) =>
      '<button data-i="' + i + '">' + esc(t.label) + " (" + t.leads.length + ")</button>").join("");
    $("tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); };
    const fix = () => document.documentElement.style.setProperty("--hh", $("hd").offsetHeight + "px");
    fix(); if (!buildTabs.done) { addEventListener("resize", fix); buildTabs.done = true; }
  }

  function fillSelect(sel, label, values) {
    sel.innerHTML = '<option value="">' + label + ": all</option>" +
      values.map((v) => '<option value="' + esc(v) + '">' + esc(v) + "</option>").join("");
    sel.classList.toggle("hide", values.length < 2);
  }

  function show(i) {
    cur = i;
    [...$("tabs").children].forEach((b, j) => b.classList.toggle("on", j === i));
    $("tabs").children[i].scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    const leads = DATA.tabs[i].leads;
    fillSelect($("tier"), "Tier", [...new Set(leads.map((l) => l.t).filter(Boolean))].sort());
    fillSelect($("kind"), "Kind", [...new Set(leads.map((l) => l.k).filter(Boolean))].sort());
    render(); scrollTo(0, 0);
  }

  // latest "no answer" date for one phone number of a lead
  function noAnswer(l, phone) {
    const c = CALLS[leadId(l)]; if (!c) return "";
    const hits = c.history.filter((h) => h.result === "no_answer" && digits(h.phone) === digits(phone));
    if (!hits.length) return "";
    return '<span class="na">No answer' + (hits.length > 1 ? " (" + hits.length + "x)" : "") + " · " +
      fmtDate(hits[hits.length - 1].t) + "</span>";
  }
  const callLink = (l, phone, label) => '<a class="call" data-phone="' + esc(phone) + '" href="tel:' +
    esc(phone.replace(/[^\d+]/g, "")) + '">' + label + "</a>";

  function card(l, idx) {
    const phone = (l.p || [])[0], email = (l.e || [])[0];
    const st = (CALLS[leadId(l)] || {}).status;
    const badge = st === "confirmed" ? '<span class="badge b-conf">Confirmed</span>' :
                  st === "dnc" ? '<span class="badge b-dnc">Don&#39;t call back</span>' : "";
    const meta = [l.k, l.c, l._tab, l.t && "Tier " + l.t, l.pool && "Pool: " + l.pool].filter(Boolean).join(" · ");
    let acts = "";
    if (phone) acts += callLink(l, phone, "Call");
    if (email) acts += '<a href="mailto:' + esc(email) + '">Email</a>';
    if (l.m) acts += '<a href="' + esc(safeUrl(l.m)) + '" target="_blank" rel="noopener noreferrer">Map</a>';
    if (l.w) acts += '<a href="' + esc(safeUrl(l.w)) + '" target="_blank" rel="noopener noreferrer">Website</a>';
    acts += '<a class="log" href="#">Log call</a>';
    const row = (k, v) => v ? '<div class="row"><b>' + k + ":</b> " + v + "</div>" : "";
    const list = (k, arr, f) => arr && arr.length ? '<div class="row"><b>' + k + ":</b><ul>" +
      arr.map((x) => "<li>" + f(x) + "</li>").join("") + "</ul></div>" : "";
    const link = (u) => '<a href="' + esc(safeUrl(u)) + '" target="_blank" rel="noopener noreferrer">' + esc(u) + "</a>";
    const addr = [l.a, l.c, l.z && "AL " + l.z].filter(Boolean).join(", ");
    const more =
      row("Also called", esc(l.o)) +
      list("Phones", l.p, (x) => callLink(l, x, esc(x)) + noAnswer(l, x)) +
      list("Emails", l.e, (x) => '<a href="mailto:' + esc(x) + '">' + esc(x) + "</a>") +
      row("Website", l.w && link(l.w)) + list("Social", l.s, link) +
      row("Address", esc(addr)) + row("Neighborhood", esc(l.h)) +
      row("ZIP median income", l.i && "$" + Number(l.i).toLocaleString()) +
      row("Doors / units", esc(l.doors)) + row("Pool communities", esc(l.pc)) +
      row("County pool permit", l.permit ? "Yes" : "") + row("Last inspection", esc(l.insp)) +
      list("Communities (" + (l.cm || []).length + ")", l.cm, esc) +
      row("Why", esc(l.y)) + row("Source", esc(l.src)) + history(l);
    const na = phone ? noAnswer(l, phone) : "";
    return '<div class="card t' + esc(l.t || "") + (st === "dnc" ? " dnc" : "") + '" data-idx="' + idx +
      '"><div class="top"><div class="name">' + esc(l.n) + badge +
      '</div><div class="meta">' + esc(meta) + na + '</div><div class="acts">' + acts +
      '</div></div><div class="more">' + more + "</div></div>";
  }

  function history(l) {
    const c = CALLS[leadId(l)]; if (!c || !c.history.length) return "";
    const word = { no_answer: "No answer", confirmed: "Confirmed lead", dnc: "Don't call back" };
    return '<div class="row"><b>Call history:</b><ul>' + c.history.slice().reverse().map((h) =>
      "<li>" + fmtDate(h.t) + " · " + esc(h.phone || "") + " · " + word[h.result] + "</li>").join("") +
      '</ul><a href="#" class="reset">Clear call history for this lead</a></div>';
  }

  function render() {
    const q = $("search").value.trim().toLowerCase(), t = $("tier").value, k = $("kind").value;
    const all = DATA.tabs[cur].leads;
    const out = all.filter((l) => (!t || l.t === t) && (!k || l.k === k) &&
      (!q || JSON.stringify(l).toLowerCase().includes(q)));
    $("count").textContent = out.length + " of " + all.length + " " + DATA.tabs[cur].noun;
    VIS = out;
    $("list").innerHTML = out.slice(0, 400).map((l, i) => card(l, i)).join("") +
      (out.length > 400 ? '<p style="text-align:center;color:#5b6b7a">Showing first 400 — search to narrow.</p>' : "");
  }
  $("search").addEventListener("input", render);
  $("tier").addEventListener("change", render);
  $("kind").addEventListener("change", render);
  $("list").addEventListener("click", (e) => {
    const c = e.target.closest(".card"); if (!c) return;
    const l = VIS[+c.dataset.idx], a = e.target.closest("a");
    if (a && a.classList.contains("call")) {
      // the dialer opens; when the page becomes visible again we ask how it went
      localStorage.setItem("pendingCall", JSON.stringify({ id: leadId(l), name: l.n, tab: l._tab || DATA.tabs[cur].label,
                                                           phone: a.dataset.phone, at: Date.now() }));
      return;
    }
    if (a && a.classList.contains("log")) {
      e.preventDefault();
      ask({ id: leadId(l), name: l.n, tab: l._tab || DATA.tabs[cur].label, phone: (l.p || [])[0] || "" });
      return;
    }
    if (a && a.classList.contains("reset")) {
      e.preventDefault();
      if (confirm("Clear the call history for " + l.n + "?")) save({ id: leadId(l), result: "reset" });
      return;
    }
    if (a) return;
    c.classList.toggle("open");
  });

  // ----- after-call questions -----
  function checkPending() {
    const p = JSON.parse(localStorage.getItem("pendingCall") || "null");
    if (!p || !DATA) return;
    localStorage.removeItem("pendingCall");
    if (Date.now() - p.at > 6 * 3600 * 1000) return; // stale
    ask(p);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") setTimeout(checkPending, 300);
  });
  addEventListener("pageshow", () => setTimeout(checkPending, 300));

  function modal(html) { $("mbox").innerHTML = html; $("modal").classList.remove("hide"); }
  function closeModal() { $("modal").classList.add("hide"); }

  function ask(p) {
    modal("<h2>Did they answer?</h2><p>" + esc(p.name) + (p.phone ? " · " + esc(p.phone) : "") + "</p>" +
      '<button class="m-yes" data-a="yes">Yes, they answered</button>' +
      '<button class="m-no" data-a="no">No answer</button>' +
      '<button class="m-cancel" data-a="cancel">I didn&#39;t call</button>');
    $("mbox").onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.a === "no") { save({ ...p, result: "no_answer" }); closeModal(); }
      else if (b.dataset.a === "cancel") closeModal();
      else {
        modal("<h2>How did it go?</h2><p>" + esc(p.name) + "</p>" +
          '<button class="m-conf" data-a="confirmed">Confirmed lead</button>' +
          '<button class="m-dnc" data-a="dnc">Don&#39;t call back</button>' +
          '<button class="m-cancel" data-a="back">Back</button>');
        $("mbox").onclick = (e2) => {
          const b2 = e2.target.closest("button"); if (!b2) return;
          if (b2.dataset.a === "back") return ask(p);
          save({ ...p, result: b2.dataset.a }); closeModal();
        };
      }
    };
  }

  async function save(entry) {
    try {
      const r = await fetch(location.pathname, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: CODE, action: "log", ...entry }) });
      if (!r.ok) throw new Error(r.status);
      CALLS = (await r.json()).calls || {};
    } catch (err) {
      alert("Couldn't save that call result (" + err.message + "). Check your signal and try again.");
      return;
    }
    // refresh counts / badges without jumping back to the top of the list
    const y = scrollY; buildTabs();
    [...$("tabs").children].forEach((b, j) => b.classList.toggle("on", j === cur));
    render(); scrollTo(0, y);
  }
})();
</script>
</body>
</html>`;
