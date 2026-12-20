// Private lead sheet for the owner, viewable on a phone.
//
// - Only answers at /p/<LEADS_PATH>. LEADS_PATH is a long random string kept in a
//   Netlify environment variable, so the real address is not in this repo.
//   Every other /p/... address returns 404.
// - GET serves the passcode page. POST with the right passcode (env LEADS_CODE)
//   returns the lead data, which lives in Netlify Blobs (store "leads", key "data"),
//   never in GitHub. Upload it with PoolData/.../export_for_website.py --upload.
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
    const data = await getStore("leads").get("data", { type: "text" });
    if (!data) return json({ error: "No lead data uploaded yet" }, 503);
    return json(data);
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

<script>
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  const safeUrl = (u) => /^(https?:|mailto:|tel:)/i.test(u) ? u : "#";
  let DATA = null, cur = 0;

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
      DATA = await r.json();
      sessionStorage.setItem("lc", code);
      $("gate").classList.add("hide"); $("app").classList.remove("hide");
      buildTabs(); show(0);
    } catch (e) { $("err").textContent = "Network error. Try again."; }
    finally { $("go").disabled = false; }
  }
  $("gf").addEventListener("submit", (e) => { e.preventDefault(); unlock($("code").value); });
  const saved = sessionStorage.getItem("lc"); if (saved) unlock(saved);

  function buildTabs() {
    $("tabs").innerHTML = DATA.tabs.map((t, i) =>
      '<button data-i="' + i + '">' + esc(t.label) + " (" + t.leads.length + ")</button>").join("");
    $("tabs").onclick = (e) => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); };
    const fix = () => document.documentElement.style.setProperty("--hh", $("hd").offsetHeight + "px");
    fix(); addEventListener("resize", fix);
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

  function card(l) {
    const phone = (l.p || [])[0], email = (l.e || [])[0];
    const meta = [l.k, l.c, l.t && "Tier " + l.t, l.pool && "Pool: " + l.pool].filter(Boolean).join(" · ");
    let acts = "";
    if (phone) acts += '<a href="tel:' + esc(phone.replace(/[^\d+]/g, "")) + '">Call</a>';
    if (email) acts += '<a href="mailto:' + esc(email) + '">Email</a>';
    if (l.m) acts += '<a href="' + esc(safeUrl(l.m)) + '" target="_blank" rel="noopener noreferrer">Map</a>';
    if (l.w) acts += '<a href="' + esc(safeUrl(l.w)) + '" target="_blank" rel="noopener noreferrer">Website</a>';
    const row = (k, v) => v ? '<div class="row"><b>' + k + ":</b> " + v + "</div>" : "";
    const list = (k, arr, f) => arr && arr.length ? '<div class="row"><b>' + k + ":</b><ul>" +
      arr.map((x) => "<li>" + f(x) + "</li>").join("") + "</ul></div>" : "";
    const link = (u) => '<a href="' + esc(safeUrl(u)) + '" target="_blank" rel="noopener noreferrer">' + esc(u) + "</a>";
    const addr = [l.a, l.c, l.z && "AL " + l.z].filter(Boolean).join(", ");
    const more =
      row("Also called", esc(l.o)) +
      list("Phones", l.p, (x) => '<a href="tel:' + esc(x.replace(/[^\d+]/g, "")) + '">' + esc(x) + "</a>") +
      list("Emails", l.e, (x) => '<a href="mailto:' + esc(x) + '">' + esc(x) + "</a>") +
      row("Website", l.w && link(l.w)) + list("Social", l.s, link) +
      row("Address", esc(addr)) + row("Neighborhood", esc(l.h)) +
      row("ZIP median income", l.i && "$" + Number(l.i).toLocaleString()) +
      row("Doors / units", esc(l.doors)) + row("Pool communities", esc(l.pc)) +
      row("County pool permit", l.permit ? "Yes" : "") + row("Last inspection", esc(l.insp)) +
      list("Communities (" + (l.cm || []).length + ")", l.cm, esc) +
      row("Why", esc(l.y)) + row("Source", esc(l.src));
    return '<div class="card t' + esc(l.t || "") + '"><div class="top"><div class="name">' + esc(l.n) +
      '</div><div class="meta">' + esc(meta) + '</div><div class="acts">' + acts +
      '</div></div><div class="more">' + more + "</div></div>";
  }

  function render() {
    const q = $("search").value.trim().toLowerCase(), t = $("tier").value, k = $("kind").value;
    const all = DATA.tabs[cur].leads;
    const out = all.filter((l) => (!t || l.t === t) && (!k || l.k === k) &&
      (!q || JSON.stringify(l).toLowerCase().includes(q)));
    $("count").textContent = out.length + " of " + all.length + " " + DATA.tabs[cur].noun;
    $("list").innerHTML = out.slice(0, 400).map(card).join("") +
      (out.length > 400 ? '<p style="text-align:center;color:#5b6b7a">Showing first 400 — search to narrow.</p>' : "");
  }
  $("search").addEventListener("input", render);
  $("tier").addEventListener("change", render);
  $("kind").addEventListener("change", render);
  $("list").addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    const c = e.target.closest(".card"); if (c) c.classList.toggle("open");
  });
})();
</script>
</body>
</html>`;
