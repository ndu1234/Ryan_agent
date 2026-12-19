/* Ryan's Agent: chat, essay writer and essay library. Saved to the shared library (/api/library), with a copy in this browser. */
(() => {
"use strict";

// ---------- Constants ----------
const KEYS = { chats: "ra.chats", essays: "ra.essays", pw: "ra.pw", draft: "ra.draft", prefs: "ra.prefs", sync: "ra.sync", removed: "ra.removed" };
const EXTS = ["pdf","docx","png","jpg","jpeg","gif","webp","txt","md","csv","json","py","html","xml","tsv","log","js","css"];
const MAX_UPLOAD = 3 * 1024 * 1024;   // raw bytes per message
const MAX_BODY = 4_200_000;           // Vercel request limit is about 4.5 MB
const TYPES = ["Argumentative","Persuasive","Expository","Narrative","Descriptive","Compare and contrast","Cause and effect","Literary analysis","Research paper","Personal statement","Reflective"];
const TONES = ["Academic","Formal","Conversational","Reflective","Persuasive"];
const LEVELS = ["Middle school","High school","College","Graduate"];
const CITES = ["None","MLA","APA","Chicago"];
const TEMPLATES = [
  { id: "classic", name: "Classic", note: "MLA" },
  { id: "modern", name: "Modern", note: "Clean" },
  { id: "editorial", name: "Editorial", note: "Magazine" },
  { id: "academic", name: "Academic", note: "APA" },
];
const REVISE_QUICK = ["Make it more concise","Strengthen the thesis","Improve the flow between paragraphs","Add a counterargument and rebuttal","Use simpler language","Make the conclusion stronger","Add more specific evidence","Expand it by about 300 words"];

const ICON = {
  send: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5"/></svg>',
  stop: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="4" width="8" height="8" rx="1.5"/></svg>',
  clip: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m15.5 9.5-5.8 5.8a3.5 3.5 0 0 1-5-5l6.4-6.4a2.3 2.3 0 0 1 3.3 3.3l-6.3 6.3a1.2 1.2 0 0 1-1.7-1.7l5.6-5.6"/></svg>',
  mic: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="7.2" y="2.5" width="5.6" height="9.5" rx="2.8"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5"/></svg>',
  plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 4v12M4 10h12"/></svg>',
  trash: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6"/></svg>',
  side: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="14" height="12" rx="2.5"/><path d="M8 4v12"/></svg>',
  grid: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/><rect x="2" y="9" width="5" height="5" rx="1.2"/><rect x="9" y="9" width="5" height="5" rx="1.2"/></svg>',
  list: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>',
  more: '<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg>',
  star: '<svg viewBox="0 0 20 20" fill="currentColor"><path d="m10 2.6 2.3 4.7 5.2.8-3.8 3.6.9 5.1L10 14.4l-4.6 2.4.9-5.1L2.5 8.1l5.2-.8z"/></svg>',
  starO: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="m10 2.6 2.3 4.7 5.2.8-3.8 3.6.9 5.1L10 14.4l-4.6 2.4.9-5.1L2.5 8.1l5.2-.8z"/></svg>',
  pen: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 3.5 16.5 6.5 7 16H4v-3z"/></svg>',
  spark: '<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 1.5c.4 3.9 2.6 6.1 6.5 6.5-3.9.4-6.1 2.6-6.5 6.5-.4-3.9-2.6-6.1-6.5-6.5 3.9-.4 6.1-2.6 6.5-6.5zM16 13c.2 1.7 1.1 2.6 2.8 2.8-1.7.2-2.6 1.1-2.8 2.8-.2-1.7-1.1-2.6-2.8-2.8 1.7-.2 2.6-1.1 2.8-2.8z"/></svg>',
};

// ---------- Small helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
function persist(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch { toast("This browser's storage is full. Export a backup, then delete old chats."); return false; }
}
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const fmtTime = (t) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const mlaDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const words = (s) => (String(s || "").replace(/[#*_>`\[\]()]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ---------- State ----------
const S = {
  pw: localStorage.getItem(KEYS.pw) || "",
  chats: load(KEYS.chats, []),
  essays: load(KEYS.essays, []),
  prefs: Object.assign({ view: "grid", sort: "new", filter: "All" }, load(KEYS.prefs, {})),
  chatId: null,
  pendingFiles: [],
  busy: null,          // AbortController for the running request
  model: "",
};
const slimChat = (c) => ({ ...c, messages: c.messages.map(stripFiles) });
const saveChats = () => { const ok = persist(KEYS.chats, S.chats.map(slimChat)); scheduleSync(); return ok; };
const saveEssays = () => { const ok = persist(KEYS.essays, S.essays); scheduleSync(); return ok; };
const savePrefs = () => persist(KEYS.prefs, S.prefs);
const stripFiles = (m) => m.files ? { ...m, files: m.files.map((f) => ({ name: f.name })) } : m;

// ---------- Markdown ----------
function inline(text) {
  const codes = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
       .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>")
       .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, "$1<em>$2</em>")
       .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
       .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}
function md(src) {
  const lines = String(src || "").replace(/\r/g, "").split("\n");
  const out = [];
  const isBlock = (l) => /^(#{1,4}\s|```|>|\s*[-*+]\s+|\s*\d+[.)]\s+|(-{3,}|\*{3,})\s*$)/.test(l);
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      out.push(`<pre><code>${esc(buf.join("\n"))}</code></pre>`); i++; continue;
    }
    if (!l.trim()) { i++; continue; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { const n = Math.min(h[1].length + (h[1].length === 1 ? 0 : 0), 4); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
    if (/^>/.test(l)) {
      const buf = [];
      while (i < lines.length && /^>/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
      out.push(`<blockquote>${md(buf.join("\n"))}</blockquote>`); continue;
    }
    if (/^\s*[-*+]\s+/.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*+]\s+/, ""));
      out.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(l)) {
      const start = parseInt(l, 10) || 1; const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push(`<ol${start !== 1 ? ` start="${start}"` : ""}>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ol>`); continue;
    }
    const buf = [lines[i++]];
    while (i < lines.length && lines[i].trim() && !isBlock(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${buf.map(inline).join("<br>")}</p>`);
  }
  return out.join("");
}
function splitTitle(text) {
  const t = String(text || "").trim();
  const m = t.match(/^#\s+(.+)\n?([\s\S]*)$/);
  if (m) return { title: m[1].trim(), body: m[2].trim() };
  const first = t.split("\n")[0].replace(/[#*_]/g, "").trim();
  return { title: first.length > 80 ? first.slice(0, 77) + "..." : first, body: t };
}

// ---------- Essay documents (templates) ----------
function essayBodyHTML(content) {
  // Wrap a Works Cited / References section so hanging indents apply.
  const m = String(content || "").match(/^(#{1,3}\s*(Works Cited|References|Bibliography|Sources)\s*)$/im);
  if (!m) return md(content);
  const idx = content.indexOf(m[0]);
  return md(content.slice(0, idx)) + `<div class="refs">${md(content.slice(idx))}</div>`;
}
function docHTML(e, opts = {}) {
  const tpl = opts.template || e.template || "modern";
  const meta = e.meta || {};
  const date = meta.date || mlaDate(e.createdAt);
  const mla = [meta.author || "Ryan", meta.instructor, meta.course, date].filter(Boolean).map(esc).join("<br>");
  const content = opts.preview ? String(e.content || "").slice(0, 1400) : e.content;
  return `<article class="doc t-${tpl}">
    <div class="doc-head"><div class="mla">${mla}</div><div class="kicker">${esc(e.type || "Essay")}</div></div>
    <h1>${esc(e.title || "Untitled essay")}</h1>
    <span class="byline">${esc(meta.author || "Ryan")}${tpl === "academic" && meta.course ? "<br>" + esc(meta.course) : ""}${tpl === "academic" && meta.instructor ? "<br>" + esc(meta.instructor) : ""}<br>${esc(date)}</span>
    <div class="body">${essayBodyHTML(content)}</div>
  </article>`;
}
const SAMPLE = { title: "The Quiet Power of Habit", type: "Expository", createdAt: Date.now(), meta: {},
  content: "Most change does not arrive in a single dramatic moment. It accumulates in small choices repeated until they become the shape of a life.\n\nResearchers have long noted that habits form through a loop of cue, routine and reward, and that loop explains why lasting change feels slow." };

// ---------- API ----------
async function api(body, signal) {
  const r = await fetch("/api/chat", {
    method: "POST", signal,
    headers: { "Content-Type": "application/json", "X-App-Password": S.pw },
    body: JSON.stringify(body),
  });
  let data = {};
  try { data = await r.json(); } catch {}
  if (r.status === 401) { lock("Your password changed. Sign in again."); throw Object.assign(new Error("locked"), { quiet: true }); }
  if (!r.ok || data.error) throw new Error(data.error || (r.status === 413 ? "Those files are too big to send." : `Something went wrong (${r.status}).`));
  return data;
}

// ---------- Shared library sync ----------
// Each item is pushed as a new revision that names the ones it replaces. When two devices
// save at once, both revisions survive and are merged here, so no edit is lost.
const Sync = {
  open: false, running: false, again: false, timer: null, last: 0, warned: false, off: false,
  state: load(KEYS.sync, {}),       // "essays/ID" -> { revs: [...], hash } as last synced
  removed: load(KEYS.removed, []),  // deleted here, not yet deleted online
  gone: new Set(),                  // revisions known to be replaced
};
const saveSync = () => { try { localStorage.setItem(KEYS.sync, stable(Sync.state)); localStorage.setItem(KEYS.removed, JSON.stringify(Sync.removed)); } catch {} };
const stable = (v) => Array.isArray(v) ? `[${v.map((x) => stable(x ?? null)).join()}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + stable(v[k])).join()}}` : JSON.stringify(v ?? null);
function hashOf(v) {
  const s = stable(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
const listOf = (kind) => kind === "essays" ? S.essays : S.chats;
const slim = (kind, x) => kind === "chats" ? slimChat(x) : x;
const findItem = (key) => { const [kind, id] = key.split("/"); return listOf(kind).find((x) => x.id === id); };
const okId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id);
// Anything from outside this browser is checked before it is shown.
function cleanItem(kind, x) {
  if (!x || !okId(x.id)) return null;
  const str = (v, d = "") => typeof v === "string" ? v : d, num = (v) => Number.isFinite(v) ? v : 0;
  const base = { ...x, title: str(x.title, "Untitled"), createdAt: num(x.createdAt), updatedAt: num(x.updatedAt) };
  if (kind === "chats") return { ...base, messages: (Array.isArray(x.messages) ? x.messages : []).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => Array.isArray(m.files) ? { ...m, files: m.files.filter(Boolean).map((f) => ({ name: str(f.name, "file") })) } : m) };
  return { ...base, content: str(x.content), type: str(x.type, "Essay"), template: TEMPLATES.some((t) => t.id === x.template) ? x.template : "modern",
    meta: Object.fromEntries(["author", "instructor", "course", "date"].map((k) => [k, str(x.meta?.[k])])),
    versions: (Array.isArray(x.versions) ? x.versions : []).filter((v) => v && okId(v.id) && typeof v.content === "string").map((v) => ({ id: v.id, title: str(v.title), content: v.content, at: num(v.at), label: str(v.label, "Version") })) };
}
// Same inputs give the same result on every device. The latest edit wins; older work is kept.
function mergeItems(kind, items) {
  const sorted = [...items].sort((a, b) => a.updatedAt - b.updatedAt || (hashOf(a) < hashOf(b) ? -1 : 1));
  const win = sorted[sorted.length - 1];
  if (kind === "essays") {
    const map = new Map(); sorted.forEach((e) => (e.versions || []).forEach((v) => map.set(v.id, v)));
    const versions = [...map.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    if (versions.length > 25) versions.splice(1, versions.length - 25);
    return { ...win, versions };
  }
  const seen = new Set(), messages = [];
  let n = 0;
  while (sorted.every((c) => c.messages[n] && hashOf(c.messages[n]) === hashOf(win.messages[n]))) n++;
  messages.push(...win.messages.slice(0, n));
  sorted.forEach((c) => c.messages.slice(n).forEach((m) => { const h = hashOf(m); if (!seen.has(h)) { seen.add(h); messages.push(m); } }));
  return { ...win, messages };
}
async function library(body) {
  const r = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json", "X-App-Password": S.pw }, body: JSON.stringify(body) });
  let data = {}; try { data = await r.json(); } catch {}
  if (r.status === 401) { lock("Your password changed. Sign in again."); throw Object.assign(new Error("locked"), { quiet: true }); }
  if (!r.ok) throw Object.assign(new Error(data.error || `Sync failed (${r.status})`), { off: data.off, skip: r.status === 400 || r.status === 413 });
  return data;
}
async function inBatches(list, size, run) { for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(run)); }
function syncStatus(text, title = "") { const el = $("#syncState"); if (el) { el.textContent = text; el.title = title; } }
function scheduleSync(ms = 800) { if (!Sync.open || Sync.off) return; clearTimeout(Sync.timer); Sync.timer = setTimeout(syncNow, ms); }
function removeOnline(kind, id) { const key = `${kind}/${id}`; if (!Sync.removed.includes(key)) Sync.removed.push(key); saveSync(); }

async function pushChanges() {
  let skipped = 0;
  await inBatches([...Sync.removed], 4, async (key) => {
    if (!findItem(key)) { const [kind, id] = key.split("/"); await library({ op: "delete", kind, id }); }
    (Sync.state[key]?.revs || []).forEach((r) => Sync.gone.add(`${key}/${r}`));
    Sync.removed = Sync.removed.filter((k) => k !== key); delete Sync.state[key]; saveSync();   // an undone delete uploads again below
  });
  const dirty = ["essays", "chats"].flatMap((kind) => listOf(kind).filter((x) => okId(x.id) && (kind === "essays" || x.messages.length))
    .map((x) => ({ key: `${kind}/${x.id}`, kind, item: slim(kind, x) })))
    .map((d) => ({ ...d, hash: hashOf(d.item) })).filter((d) => Sync.state[d.key]?.hash !== d.hash);
  if (dirty.length) syncStatus("Saving...");
  await inBatches(dirty, 4, async ({ key, kind, item, hash }) => {
    const parents = Sync.state[key]?.revs || [];
    try {
      const { rev } = await library({ op: "put", kind, id: item.id, item, parents });
      parents.forEach((r) => Sync.gone.add(`${key}/${r}`));
      Sync.state[key] = { revs: [rev], hash }; saveSync();
    } catch (e) { if (!e.skip) throw e; skipped++; }
  });
  return skipped;
}
async function pullChanges() {
  const online = await library({ op: "list" });
  const live = (key) => (online.items[key] || []).filter((r) => !Sync.gone.has(`${key}/${r}`));
  const wanted = Object.keys(online.items).flatMap((key) => {
    if (Sync.removed.includes(key)) return [];
    const known = findItem(key) ? Sync.state[key]?.revs || [] : [];
    return live(key).filter((r) => !known.includes(r)).map((r) => `${key}/${r}`);
  });
  const got = {};
  for (let queue = wanted; queue.length;) {
    const batch = queue.slice(0, 20), res = await library({ op: "get", refs: batch });
    Object.assign(got, res.items);
    queue = [...(res.more ? batch.filter((r) => !res.items[r]) : []), ...queue.slice(20)];
    if (res.more && !Object.keys(res.items).length) break;
  }
  if (S.busy || !Sync.open) { Sync.again = true; return; }
  // No waiting from here on, so edits made during the download are seen.
  const changed = new Set(), byKey = {};
  Object.entries(got).forEach(([ref, v]) => { const i = ref.lastIndexOf("/"); (byKey[ref.slice(0, i)] ||= []).push({ rev: ref.slice(i + 1), parents: v.parents || [], item: v.item }); });
  Object.entries(byKey).forEach(([key, revs]) => {
    if (Sync.removed.includes(key)) return;
    const [kind] = key.split("/"), mine = findItem(key), st = Sync.state[key];
    const replaced = new Set(revs.flatMap((r) => r.parents));
    const heads = revs.filter((r) => !replaced.has(r.rev)).map((r) => ({ ...r, item: cleanItem(kind, r.item) })).filter((r) => r.item);
    if (!heads.length) return;
    const mineSlim = mine && slim(kind, mine), mineHash = mine && hashOf(mineSlim);
    const stillMine = mine ? (st?.revs || []).filter((r) => live(key).includes(r) && !replaced.has(r)) : [];
    const keepMine = mine && (mineHash !== st?.hash || stillMine.length);
    const merged = mergeItems(kind, [...heads.map((h) => h.item), ...(keepMine ? [mineSlim] : [])]);
    const hash = hashOf(merged), saved = heads.some((h) => hashOf(h.item) === hash) || (stillMine.length && hash === st.hash);
    replaced.forEach((r) => Sync.gone.add(`${key}/${r}`));
    Sync.state[key] = { revs: [...heads.map((h) => h.rev), ...stillMine], hash: saved ? hash : "" };   // "" uploads the merge
    if (hash === mineHash) return;
    changed.add(key);
    if (!mine) { listOf(kind).push(merged); return; }
    if (kind === "chats") {   // attachments stay in memory on this device
      const files = new Map(mine.messages.filter((m) => m.files).map((m) => [hashOf(stripFiles(m)), m.files]));
      merged.messages = merged.messages.map((m) => files.has(hashOf(m)) ? { ...m, files: files.get(hashOf(m)) } : m);
    }
    Object.keys(mine).forEach((k) => delete mine[k]); Object.assign(mine, merged);   // same object, so open pages stay linked
  });
  Object.keys(Sync.state).filter((key) => !online.items[key]?.length).forEach((key) => {
    const [kind, id] = key.split("/"), mine = findItem(key);
    if (mine && online.deleted.includes(key) && hashOf(slim(kind, mine)) === Sync.state[key].hash) {
      const l = listOf(kind); l.splice(l.findIndex((x) => x.id === id), 1); changed.add(key);
    }
    delete Sync.state[key];   // still here and not deleted online: upload it again
  });
  saveSync();
  if (changed.size) { persist(KEYS.essays, S.essays); persist(KEYS.chats, S.chats.map(slimChat)); refreshView(changed); }
}
async function syncNow() {
  if (!Sync.open || Sync.off) return;
  if (Sync.running) { Sync.again = true; return; }
  if (S.busy) return scheduleSync(2000);   // wait for the reply being written
  Sync.running = true; clearTimeout(Sync.timer);
  try {
    await pushChanges();
    if (S.busy || !Sync.open) { Sync.again = true; return; }
    await pullChanges();
    const skipped = await pushChanges();   // upload anything that was merged
    Sync.last = now(); Sync.warned = false;
    syncStatus(skipped ? "Some items not saved" : "Saved", skipped ? "Some items are too big to save online. They're only in this browser." : "Saved to the shared library");
  } catch (e) {
    if (e.quiet) return;
    if (e.off) { Sync.off = true; syncStatus("On this device", "Shared storage isn't set up, so work is saved in this browser only."); return; }
    syncStatus("Not synced", "Changes are kept in this browser and will sync later.");
    if (!Sync.warned) { Sync.warned = true; toast("Couldn't reach the shared library. Changes are kept here and will sync later."); }
    scheduleSync(30000);
  } finally {
    Sync.running = false;
    if (Sync.again) { Sync.again = false; scheduleSync(); }
  }
}
// Show changes from other devices without disturbing what someone is typing.
function refreshView(changed) {
  const [, view = "chat", id] = (location.hash || "#/chat").split("/");
  if (view === "essays") { if ($(".scrim")) return; if ($("#essaySearch")?.value || document.activeElement?.id === "essaySearch") drawResults($("#essaySearch").value); else route(); }
  else if (view === "essay") { if (!changed.has(`essays/${id}`) || $("#editBody") || $(".scrim") || document.activeElement?.dataset?.m) return; const top = $("#readerScroll")?.scrollTop || 0; route(); if ($("#readerScroll")) $("#readerScroll").scrollTop = top; }
  else if (view === "chat") {
    if (S.chatId && !currentChat()) { S.chatId = null; history.replaceState(null, "", "#/chat"); renderThread(); }
    else if (changed.has(`chats/${S.chatId}`)) renderThread();
    renderChatList($("#chatSearch")?.value || "");
  }
}
const syncIfStale = () => { if (document.visibilityState === "visible" && now() - Sync.last > 15000) syncNow(); };
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" ? syncNow() : syncIfStale());
window.addEventListener("focus", syncIfStale);
window.addEventListener("online", () => syncNow());
window.addEventListener("storage", (e) => { if (e.key === KEYS.sync) scheduleSync(); });   // another tab synced

// ---------- Toasts, modals, menus ----------
function toast(msg, action) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  if (action) {
    const b = document.createElement("button");
    b.className = "btn btn-sm"; b.style.cssText = "margin-left:12px;color:inherit;background:rgba(127,127,127,.25)";
    b.textContent = action.label;
    b.onclick = () => { action.run(); el.remove(); };
    el.appendChild(b);
  }
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), action ? 6000 : 2600);
}
function modal(html, onMount) {
  closeMenus();
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { scrim.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(scrim);
  onMount?.(scrim, close);
  ($("textarea, input", scrim) || $("button.btn-primary", scrim))?.focus();
  return close;
}
function confirmBox({ title, text, ok = "Delete", danger = true }) {
  return new Promise((resolve) => {
    modal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="actions">
      <button class="btn btn-secondary" data-x>Cancel</button>
      <button class="btn ${danger ? "btn-primary" : "btn-primary"}" data-ok style="${danger ? "background:var(--danger)" : ""}">${esc(ok)}</button></div>`,
      (root, close) => {
        $("[data-x]", root).onclick = () => { close(); resolve(false); };
        $("[data-ok]", root).onclick = () => { close(); resolve(true); };
        $("[data-ok]", root).focus();
      });
  });
}
function closeMenus() { $$(".menu").forEach((m) => m.remove()); }
function menu(anchor, items) {
  const open = anchor.parentElement.querySelector(".menu");
  closeMenus();
  if (open) return;
  const m = document.createElement("div");
  m.className = "menu"; m.setAttribute("role", "menu");
  items.forEach((it) => {
    if (it === "-") { m.appendChild(document.createElement("hr")); return; }
    const b = document.createElement("button");
    b.textContent = it.label; b.setAttribute("role", "menuitem");
    if (it.danger) b.className = "danger";
    b.onclick = () => { closeMenus(); it.run(); };
    m.appendChild(b);
  });
  anchor.parentElement.appendChild(m);
}
document.addEventListener("mousedown", (e) => { if (!e.target.closest(".menu-wrap")) closeMenus(); });

// ---------- Files ----------
function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, size: file.size, data: String(r.result).split(",")[1] || "" });
    r.onerror = () => reject(new Error(`Couldn't read ${file.name}`));
    r.readAsDataURL(file);
  });
}
async function addFiles(list, target, after) {
  for (const file of list) {
    const ext = file.name.split(".").pop().toLowerCase();
    if (!EXTS.includes(ext)) { toast(`${file.name}: that file type isn't supported.`); continue; }
    const used = target.reduce((n, f) => n + f.size, 0);
    if (used + file.size > MAX_UPLOAD) { toast(`${file.name} is too big. Up to 3 MB of files per message.`); continue; }
    try { target.push(await readFile(file)); } catch (e) { toast(e.message); }
  }
  after();
}
function filePills(files, removable) {
  return files.map((f, i) => `<span class="file-pill">${ICON.clip.replace("<svg", '<svg width="13" height="13"')}${esc(f.name)}${removable ? `<button type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">&times;</button>` : ""}</span>`).join("");
}
function enableDrop(onFiles) {
  let overlay = null, depth = 0;
  const show = (on) => {
    if (on && !overlay) { overlay = document.createElement("div"); overlay.className = "drop-overlay"; overlay.textContent = "Drop files to attach"; document.body.appendChild(overlay); }
    if (!on && overlay) { overlay.remove(); overlay = null; }
  };
  const enter = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); depth++; show(true); } };
  const leave = () => { depth = Math.max(0, depth - 1); if (!depth) show(false); };
  const over = (e) => e.preventDefault();
  const drop = (e) => { e.preventDefault(); depth = 0; show(false); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); };
  document.addEventListener("dragenter", enter); document.addEventListener("dragleave", leave);
  document.addEventListener("dragover", over); document.addEventListener("drop", drop);
  return () => { show(false); document.removeEventListener("dragenter", enter); document.removeEventListener("dragleave", leave); document.removeEventListener("dragover", over); document.removeEventListener("drop", drop); };
}

// ---------- Dictation (the browser's own speech recognition) ----------
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let dictation = null;   // { rec, field, btn, placeholder, onType }
const micButton = (target, cls = "") => Recognition
  ? `<button type="button" class="icon-btn mic-btn ${cls}" data-mic="${target}" aria-label="Dictate" aria-pressed="false" title="Dictate">${ICON.mic}</button>` : "";
// Every search bar is built here, so each one gets the mic.
const searchBar = (id, label) => `<div class="search-wrap"><input class="search" id="${id}" type="search" placeholder="${label}" aria-label="${label}">${micButton("#" + id)}</div>`;
function stopDictation() {
  const d = dictation; if (!d) return;
  dictation = null;     // late results are ignored from here on
  d.field.removeEventListener("input", d.onType);
  d.field.placeholder = d.placeholder;
  d.btn.classList.remove("listening");
  d.btn.setAttribute("aria-pressed", "false");
  d.btn.setAttribute("aria-label", "Dictate"); d.btn.title = "Dictate";
  try { d.rec.abort(); } catch {}
}
function startDictation(field, btn) {
  stopDictation();
  const isSearch = field.type === "search";
  const rec = new Recognition();
  rec.lang = navigator.language || "en-US";
  rec.interimResults = true;
  // Android repeats earlier words in continuous mode, so it listens one phrase at a time.
  rec.continuous = !isSearch && !/Android/i.test(navigator.userAgent);
  // Messages: insert at the cursor. Searches: replace what was there.
  const at = field.selectionStart ?? field.value.length, to = field.selectionEnd ?? at;
  const before = isSearch ? "" : field.value.slice(0, at), after = isSearch ? "" : field.value.slice(to);
  const d = { rec, field, btn, placeholder: field.placeholder, onType: (e) => { if (e.isTrusted) stopDictation(); } };
  rec.onresult = (e) => {
    if (dictation !== d) return;
    let text = [...e.results].map((r) => r[0].transcript.trim()).filter(Boolean).join(" ");
    if (isSearch) text = text.replace(/[.,!?]+$/, "");
    if (!text) return;
    const head = before + (before && !/\s$/.test(before) ? " " : "") + text;
    field.value = head + (after && !/^\s/.test(after) ? " " : "") + after;
    field.setSelectionRange(head.length, head.length);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    if (!after) field.scrollTop = field.scrollHeight;
  };
  rec.onerror = (e) => {
    if (dictation !== d) return;
    const msg = {
      "not-allowed": "Microphone access is blocked. Allow it in your browser settings.",
      "service-not-allowed": "Dictation is turned off in this browser or device.",
      "audio-capture": "No microphone found.",
      "no-speech": "Didn't catch that. Try again.",
      network: "Dictation needs an internet connection.",
      "language-not-supported": "Dictation doesn't support your browser's language.",
    }[e.error];
    stopDictation();
    if (msg) toast(msg);
  };
  rec.onend = () => { if (dictation === d) stopDictation(); };
  try { rec.start(); } catch { toast("Couldn't start dictation. Try again."); return; }
  dictation = d;
  field.addEventListener("input", d.onType);
  field.placeholder = "Listening...";
  btn.classList.add("listening");
  btn.setAttribute("aria-pressed", "true");
  btn.setAttribute("aria-label", "Stop dictation"); btn.title = "Stop dictation";
}
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-mic]"); if (!btn) return;
  if (dictation?.btn === btn) return stopDictation();
  const field = $(btn.dataset.mic);
  if (field) startDictation(field, btn);
});

// ---------- Router ----------
let cleanup = null;
function route() {
  closeMenus();
  stopDictation();
  cleanup?.(); cleanup = null;
  const [, view = "chat", id] = (location.hash || "#/chat").split("/");
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === (view === "essay" ? "essays" : view)));
  const main = $("#view");
  window.scrollTo(0, 0);
  if (view === "essays") renderLibrary(main);
  else if (view === "essay") renderReader(main, id);
  else if (view === "write") renderWrite(main);
  else renderChat(main, id);
}
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

// =====================================================================
// CHAT
// =====================================================================
function chatGroups(list) {
  const day = 864e5, t0 = new Date().setHours(0, 0, 0, 0);
  const g = { Today: [], "Previous 7 days": [], "Previous 30 days": [], Older: [] };
  list.forEach((c) => {
    const t = c.updatedAt;
    (t >= t0 ? g.Today : t >= t0 - 7 * day ? g["Previous 7 days"] : t >= t0 - 30 * day ? g["Previous 30 days"] : g.Older).push(c);
  });
  return g;
}
function renderChat(main, id) {
  const chat = S.chats.find((c) => c.id === id) || null;
  S.chatId = chat ? chat.id : null;
  if (id && !chat) { history.replaceState(null, "", "#/chat"); }
  main.innerHTML = `<div class="view chat-layout">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-head">
        <button class="btn btn-primary" id="newChat">${ICON.plus} New chat</button>
        ${searchBar("chatSearch", "Search chats")}
      </div>
      <div class="chat-list" id="chatList"></div>
      <div class="sidebar-foot">Chats and essays are shared with everyone who has the password.</div>
    </aside>
    <section class="chat-main">
      <div class="chat-scroll" id="chatScroll"><div class="thread" id="thread"></div></div>
      <div class="composer-dock">
        <form class="composer" id="composer">
          <div class="attach-row" id="attachRow" hidden></div>
          <div class="composer-row">
            <button type="button" class="icon-btn only-mobile" id="sideToggle" aria-label="Show chats">${ICON.side}</button>
            <button type="button" class="icon-btn" id="attachBtn" aria-label="Attach files" title="Attach PDF, Word, images or text">${ICON.clip}</button>
            <input type="file" id="fileInput" multiple hidden accept="${EXTS.map((e) => "." + e).join(",")}">
            <label class="sr-only" for="input">Message</label>
            <textarea id="input" rows="1" placeholder="Message Ryan's Agent"></textarea>
            ${micButton("#input")}
            <button class="send-btn" id="sendBtn" type="submit" aria-label="Send" disabled>${ICON.send}</button>
          </div>
        </form>
        <div class="composer-hint">Enter to send, Shift + Enter for a new line. Paste a link and it will read the page.</div>
      </div>
    </section>
  </div>`;

  const input = $("#input"), send = $("#sendBtn");
  renderChatList();
  renderThread();

  $("#newChat").onclick = () => { S.pendingFiles = []; go("#/chat"); };
  $("#chatSearch").oninput = (e) => renderChatList(e.target.value);
  $("#sideToggle").onclick = () => $("#sidebar").classList.toggle("open");
  $("#attachBtn").onclick = () => $("#fileInput").click();
  $("#fileInput").onchange = (e) => { addFiles([...e.target.files], S.pendingFiles, showAttachments); e.target.value = ""; };
  const sync = () => {
    input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 220) + "px";
    if (!S.busy) send.disabled = !input.value.trim() && !S.pendingFiles.length;
  };
  input.addEventListener("input", sync);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("#composer").requestSubmit(); }
  });
  input.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); addFiles(files, S.pendingFiles, showAttachments); }
  });
  $("#composer").onsubmit = (e) => {
    e.preventDefault();
    if (S.busy) { S.busy.abort(); return; }
    stopDictation();
    const text = input.value; input.value = ""; sync();
    sendMessage(text);
  };
  showAttachments();
  setBusyUI();
  cleanup = enableDrop((files) => addFiles(files, S.pendingFiles, showAttachments));
  if (matchMedia("(min-width: 761px)").matches) input.focus();

  function showAttachments() {
    const row = $("#attachRow"); if (!row) return;
    row.hidden = !S.pendingFiles.length;
    row.innerHTML = filePills(S.pendingFiles, true);
    $$("[data-rm]", row).forEach((b) => b.onclick = () => { S.pendingFiles.splice(+b.dataset.rm, 1); showAttachments(); });
    sync();
  }
}
function renderChatList(q = "") {
  const box = $("#chatList"); if (!box) return;
  const query = q.trim().toLowerCase();
  const list = [...S.chats].sort((a, b) => b.updatedAt - a.updatedAt)
    .filter((c) => !query || c.title.toLowerCase().includes(query) || c.messages.some((m) => m.content.toLowerCase().includes(query)));
  if (!list.length) { box.innerHTML = `<div class="list-label">${query ? "No matching chats" : "No chats yet"}</div>`; return; }
  const groups = chatGroups(list);
  box.innerHTML = Object.entries(groups).filter(([, v]) => v.length).map(([k, v]) => `
    <div class="list-label">${k}</div>
    ${v.map((c) => `<div class="chat-item ${c.id === S.chatId ? "active" : ""}" role="button" tabindex="0" data-id="${c.id}">
      <span class="t">${esc(c.title)}</span>
      <button class="icon-btn del" data-del="${c.id}" aria-label="Delete chat">${ICON.trash}</button></div>`).join("")}`).join("");
  $$(".chat-item", box).forEach((el) => {
    const open = () => { $("#sidebar")?.classList.remove("open"); go(`#/chat/${el.dataset.id}`); };
    el.onclick = (e) => { if (!e.target.closest("[data-del]")) open(); };
    el.onkeydown = (e) => { if (e.key === "Enter") open(); };
  });
  $$("[data-del]", box).forEach((b) => b.onclick = async (e) => {
    e.stopPropagation();
    const c = S.chats.find((x) => x.id === b.dataset.del);
    if (!(await confirmBox({ title: "Delete this chat?", text: `"${c.title}" will be deleted from the shared library, on every device.` }))) return;
    S.chats = S.chats.filter((x) => x.id !== c.id); removeOnline("chats", c.id); saveChats();
    if (S.chatId === c.id) go("#/chat"); else renderChatList($("#chatSearch")?.value || "");
    toast("Chat deleted", { label: "Undo", run: () => { S.chats.push(c); saveChats(); renderChatList(); } });
  });
}
function currentChat() { return S.chats.find((c) => c.id === S.chatId); }
function renderThread() {
  const thread = $("#thread"); if (!thread) return;
  const chat = currentChat();
  if (!chat || !chat.messages.length) {
    const hour = new Date().getHours();
    const hello = hour < 12 ? "Good morning, Ryan." : hour < 18 ? "Good afternoon, Ryan." : "Good evening, Ryan.";
    thread.innerHTML = `<div class="welcome">
      <h1 class="headline">${hello}</h1>
      <p class="subhead">Ask anything, share a link or a file, or start an essay.</p>
      <div class="suggestions">
        <button class="suggestion" data-s="Help me brainstorm a strong thesis for an essay about social media and teen mental health."><strong>Brainstorm a thesis</strong><span>For an essay on social media and teens</span></button>
        <button class="suggestion" data-go="#/write"><strong>Write an essay</strong><span>Pick a type, length and style</span></button>
        <button class="suggestion" data-s="Summarize this page in five bullet points: https://en.wikipedia.org/wiki/Photosynthesis"><strong>Summarize a link</strong><span>Paste any public page</span></button>
        <button class="suggestion" data-s="Make me a realistic study plan for this week. I have three exams and work two evenings."><strong>Plan my week</strong><span>Study schedule around exams</span></button>
      </div></div>`;
    $$("[data-s]", thread).forEach((b) => b.onclick = () => sendMessage(b.dataset.s));
    $$("[data-go]", thread).forEach((b) => b.onclick = () => go(b.dataset.go));
    return;
  }
  thread.innerHTML = chat.messages.map((m, i) => msgHTML(m, i, chat)).join("");
  wireMessages(thread, chat);
  scrollDown();
}
function msgHTML(m, i, chat) {
  const files = m.files?.length ? `<div class="files">${filePills(m.files)}</div>` : "";
  if (m.role === "user") return `<div class="msg user">${files}<div class="bubble">${esc(m.content)}</div></div>`;
  const last = i === chat.messages.length - 1;
  return `<div class="msg assistant" data-i="${i}"><div class="bubble md">${md(m.content)}</div>
    <div class="msg-actions">
      <button class="btn" data-act="copy">Copy</button>
      <button class="btn" data-act="essay">Save as essay</button>
      ${last ? '<button class="btn" data-act="retry">Retry</button>' : ""}
    </div></div>`;
}
function wireMessages(root, chat) {
  $$(".msg.assistant", root).forEach((el) => {
    const m = chat.messages[+el.dataset.i];
    $$("[data-act]", el).forEach((b) => b.onclick = async () => {
      if (b.dataset.act === "copy") { await navigator.clipboard.writeText(m.content); toast("Copied"); }
      if (b.dataset.act === "essay") {
        const { title, body } = splitTitle(m.content);
        const e = newEssay({ title, content: body, type: "From chat", template: "modern" });
        toast("Saved to Essays", { label: "Open", run: () => go(`#/essay/${e.id}`) });
      }
      if (b.dataset.act === "retry") {
        chat.messages.pop(); saveChats();
        const lastUser = chat.messages[chat.messages.length - 1];
        renderThread(); runChat(chat, lastUser);
      }
    });
  });
}
function scrollDown() { const s = $("#chatScroll"); if (s) s.scrollTop = s.scrollHeight; }
function setBusyUI() {
  const send = $("#sendBtn"); if (!send) return;
  send.classList.toggle("stop", !!S.busy);
  send.innerHTML = S.busy ? ICON.stop : ICON.send;
  send.setAttribute("aria-label", S.busy ? "Stop" : "Send");
  send.disabled = S.busy ? false : !$("#input").value.trim() && !S.pendingFiles.length;
}
function sendMessage(text) {
  text = (text || "").trim();
  if (S.busy || (!text && !S.pendingFiles.length)) return;
  const files = S.pendingFiles; S.pendingFiles = [];
  $("#attachRow") && ($("#attachRow").hidden = true);
  let chat = currentChat();
  if (!chat) {
    const title = (text || files.map((f) => f.name).join(", ")).replace(/\s+/g, " ").slice(0, 60);
    chat = { id: uid(), title, createdAt: now(), updatedAt: now(), messages: [] };
    S.chats.push(chat); S.chatId = chat.id;
    history.replaceState(null, "", `#/chat/${chat.id}`);
  }
  const msg = { role: "user", content: text || "Please look at the attached file(s).", at: now() };
  if (files.length) msg.files = files;
  chat.messages.push(msg); chat.updatedAt = now(); saveChats();
  renderChatList($("#chatSearch")?.value || "");
  renderThread();
  runChat(chat, msg);
}
function chatPayload(chat) {
  const msgs = chat.messages.map((m) => ({ role: m.role, content: m.content }));
  let budget = MAX_BODY - JSON.stringify(msgs).length;
  for (let i = chat.messages.length - 1; i >= 0; i--) {
    const files = (chat.messages[i].files || []).filter((f) => f.data);
    const names = (chat.messages[i].files || []).map((f) => f.name);
    if (!names.length) continue;
    const size = files.reduce((n, f) => n + f.data.length + 80, 0);
    if (files.length && size <= budget) { msgs[i].files = files; budget -= size; }
    else msgs[i].content += `\n\n(Earlier I attached: ${names.join(", ")})`;
  }
  return msgs;
}
async function runChat(chat, userMsg) {
  const thread = $("#thread");
  const pending = document.createElement("div");
  pending.className = "msg assistant";
  const hasLink = /https?:\/\//.test(userMsg.content), hasFiles = userMsg.files?.length;
  const label = hasLink ? "Reading the link" : hasFiles ? "Reading your files" : "Thinking";
  pending.innerHTML = `<div class="thinking"><span class="dots"><span></span><span></span><span></span></span><span id="thinkLabel">${label}</span></div>`;
  thread?.appendChild(pending); scrollDown();
  const started = now();
  const tick = setInterval(() => { const s = Math.round((now() - started) / 1000); const el = $("#thinkLabel"); if (el && s >= 3) el.textContent = `${label} · ${s}s`; }, 1000);
  S.busy = new AbortController(); setBusyUI();
  try {
    const data = await api({ messages: chatPayload(chat) }, S.busy.signal);
    chat.messages.push({ role: "assistant", content: data.reply, at: now() });
    chat.updatedAt = now(); saveChats();
  } catch (e) {
    if (e.quiet) return;
    // Put the message back so it can be edited or resent.
    const idx = chat.messages.lastIndexOf(userMsg);
    if (idx >= 0) chat.messages.splice(idx, 1);
    if (!chat.messages.length) { removeOnline("chats", chat.id); S.chats = S.chats.filter((c) => c !== chat); S.chatId = null; history.replaceState(null, "", "#/chat"); }
    saveChats();
    const input = $("#input");
    if (input && !input.value) { input.value = userMsg.content === "Please look at the attached file(s)." ? "" : userMsg.content; input.dispatchEvent(new Event("input")); }
    if (userMsg.files) S.pendingFiles = userMsg.files.filter((f) => f.data);
    if (e.name !== "AbortError") toast(e.message);
  } finally {
    clearInterval(tick);
    S.busy = null;
    if ($("#thread") && (location.hash.startsWith("#/chat"))) {
      renderThread(); renderChatList($("#chatSearch")?.value || ""); setBusyUI();
      const row = $("#attachRow");
      if (row) { row.hidden = !S.pendingFiles.length; row.innerHTML = filePills(S.pendingFiles, true);
        $$("[data-rm]", row).forEach((b) => b.onclick = () => { S.pendingFiles.splice(+b.dataset.rm, 1); row.innerHTML = filePills(S.pendingFiles, true); row.hidden = !S.pendingFiles.length; }); }
    }
  }
}

// =====================================================================
// ESSAYS: data
// =====================================================================
function newEssay({ title, content, type = "Essay", template = "modern", brief = null }) {
  const e = {
    id: uid(), title: title || "Untitled essay", content: content || "", type, template, brief,
    meta: { author: "Ryan", instructor: "", course: "", date: "" },
    favorite: false, createdAt: now(), updatedAt: now(),
    versions: [{ id: uid(), title: title || "Untitled essay", content: content || "", at: now(), label: "Original" }],
  };
  S.essays.push(e); saveEssays();
  return e;
}
function addVersion(e, title, content, label) {
  if (!S.essays.includes(e)) S.essays.push(e);   // deleted on another device while open here
  e.title = title; e.content = content; e.updatedAt = now();
  e.versions = e.versions || [];
  e.versions.push({ id: uid(), title, content, at: now(), label });
  if (e.versions.length > 25) e.versions.splice(1, e.versions.length - 25);
  saveEssays();
}
function essayStats(e) {
  const w = words(e.content);
  const paras = String(e.content || "").split(/\n\s*\n/).filter((p) => p.trim() && !/^#/.test(p.trim())).length;
  const perPage = e.template === "classic" || e.template === "academic" ? 275 : 500;
  return { words: w, minutes: Math.max(1, Math.round(w / 230)), paras, pages: Math.max(1, Math.ceil(w / perPage)) };
}

// =====================================================================
// ESSAYS: library
// =====================================================================
function renderLibrary(main) {
  const types = ["All", "Favorites", ...new Set(S.essays.map((e) => e.type).filter(Boolean))];
  if (!types.includes(S.prefs.filter)) S.prefs.filter = "All";
  main.innerHTML = `<div class="view">
    <section class="hero container">
      <p class="eyebrow">Essays</p>
      <h1 class="headline">Everything you've written.</h1>
      <p class="subhead">${S.essays.length ? `${plural(S.essays.length, "essay")}, ${plural(S.essays.reduce((n, e) => n + words(e.content), 0), "word")} in total.` : "Your essays will live here, ready to read, edit and export."}</p>
      <div class="hero-actions"><a class="btn btn-primary btn-lg" href="#/write">Write an essay</a><button class="link-chevron" id="importBtn">Import a backup</button></div>
    </section>
    <section class="container">
      ${S.essays.length ? `<div class="toolbar">
        <div class="chips" id="filters">${types.map((t) => `<button class="chip ${t === S.prefs.filter ? "active" : ""}" data-f="${esc(t)}">${esc(t)}</button>`).join("")}</div>
        <div class="toolbar-right">
          ${searchBar("essaySearch", "Search essays")}
          <select class="select" id="sort" aria-label="Sort">
            ${[["new", "Newest"], ["old", "Oldest"], ["edited", "Recently edited"], ["az", "Title A to Z"], ["long", "Longest"]].map(([v, l]) => `<option value="${v}" ${S.prefs.sort === v ? "selected" : ""}>${l}</option>`).join("")}
          </select>
          <div class="segmented" role="group" aria-label="Layout">
            <button data-v="grid" class="${S.prefs.view === "grid" ? "active" : ""}" aria-label="Grid">${ICON.grid}</button>
            <button data-v="list" class="${S.prefs.view === "list" ? "active" : ""}" aria-label="List">${ICON.list}</button>
          </div>
        </div></div>` : ""}
      <div id="essayResults"></div>
    </section></div>`;
  $("#importBtn").onclick = () => $("#importInput").click();
  const draw = () => drawResults($("#essaySearch")?.value || "");
  $$("#filters .chip").forEach((c) => c.onclick = () => { S.prefs.filter = c.dataset.f; savePrefs(); $$("#filters .chip").forEach((x) => x.classList.toggle("active", x === c)); draw(); });
  $("#essaySearch") && ($("#essaySearch").oninput = debounce(draw, 120));
  $("#sort") && ($("#sort").onchange = (e) => { S.prefs.sort = e.target.value; savePrefs(); draw(); });
  $$(".segmented [data-v]").forEach((b) => b.onclick = () => { S.prefs.view = b.dataset.v; savePrefs(); $$(".segmented [data-v]").forEach((x) => x.classList.toggle("active", x === b)); draw(); });
  draw();
}
function drawResults(q) {
  const box = $("#essayResults"); if (!box) return;
  if (!S.essays.length) {
    box.innerHTML = `<div class="empty"><div class="empty-art">✍️</div><h3>No essays yet.</h3><p>Write your first one, or save any chat reply as an essay.</p></div>`;
    return;
  }
  const query = q.trim().toLowerCase();
  let list = S.essays.filter((e) =>
    (S.prefs.filter === "All" || (S.prefs.filter === "Favorites" ? e.favorite : e.type === S.prefs.filter)) &&
    (!query || e.title.toLowerCase().includes(query) || e.content.toLowerCase().includes(query) || (e.type || "").toLowerCase().includes(query)));
  const sorters = { new: (a, b) => b.createdAt - a.createdAt, old: (a, b) => a.createdAt - b.createdAt, edited: (a, b) => b.updatedAt - a.updatedAt,
    az: (a, b) => a.title.localeCompare(b.title), long: (a, b) => words(b.content) - words(a.content) };
  list = list.sort(sorters[S.prefs.sort] || sorters.new);
  if (!list.length) { box.innerHTML = `<div class="empty"><h3>Nothing found.</h3><p>Try a different search or filter.</p></div>`; return; }
  if (S.prefs.view === "list") {
    box.innerHTML = `<div class="list">${list.map((e) => `<button class="row" data-id="${e.id}">
      <span class="title">${e.favorite ? "★ " : ""}${esc(e.title)}</span><span class="muted hide-sm">${esc(e.type || "Essay")}</span>
      <span class="muted">${words(e.content).toLocaleString()} words</span><span class="muted hide-sm">${fmtDate(e.updatedAt)}</span></button>`).join("")}</div>`;
  } else {
    box.innerHTML = `<div class="grid">${list.map((e) => `<button class="card" data-id="${e.id}">
      <div class="card-thumb"><div class="page">${docHTML(e, { preview: true })}</div></div>
      <div class="card-body"><h3 class="card-title">${e.favorite ? "★ " : ""}${esc(e.title)}</h3>
      <div class="card-meta"><span class="pill">${esc(e.type || "Essay")}</span><span>${words(e.content).toLocaleString()} words · ${fmtDate(e.updatedAt)}</span></div></div>
    </button>`).join("")}</div>`;
  }
  $$("[data-id]", box).forEach((b) => b.onclick = () => go(`#/essay/${b.dataset.id}`));
}

// =====================================================================
// ESSAYS: write
// =====================================================================
function renderWrite(main) {
  const d = Object.assign({ topic: "", type: "Argumentative", words: 800, tone: "Academic", level: "High school", citation: "None", title: "", notes: "", template: "modern" }, load(KEYS.draft, {}));
  const files = [];
  main.innerHTML = `<div class="view">
    <section class="hero container">
      <p class="eyebrow">Write</p>
      <h1 class="headline">Start with an idea.<br>Finish with an essay.</h1>
      <p class="subhead">Describe the assignment, choose the style, and get a full draft saved to your library.</p>
    </section>
    <section class="container"><form class="form-card" id="writeForm" novalidate>
      <div class="field"><label for="topic">Topic or assignment prompt</label>
        <textarea class="textarea" id="topic" placeholder="Example: Should schools ban phones during class? Take a clear position and support it with evidence." required>${esc(d.topic)}</textarea></div>
      <div class="field"><span class="label">Essay type</span><div class="chips" id="typeChips">${TYPES.map((t) => `<button type="button" class="chip ${t === d.type ? "active" : ""}" data-v="${t}">${t}</button>`).join("")}</div></div>
      <div class="field"><label for="len">Length <span class="help" id="pages"></span></label>
        <div class="range-row"><input type="range" id="len" min="250" max="3000" step="50" value="${d.words}"><span class="range-val" id="lenVal"></span></div></div>
      <div class="two-col">
        <div class="field"><span class="label">Tone</span><div class="chips" id="toneChips">${TONES.map((t) => `<button type="button" class="chip ${t === d.tone ? "active" : ""}" data-v="${t}">${t}</button>`).join("")}</div></div>
        <div class="field"><label for="level">Level</label><select class="select" id="level" style="width:100%;padding:12px 36px 12px 16px;border-radius:12px">${LEVELS.map((l) => `<option ${l === d.level ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      </div>
      <div class="field"><span class="label">Citations</span><div class="segmented" id="citeSeg">${CITES.map((c) => `<button type="button" data-v="${c}" class="${c === d.citation ? "active" : ""}">${c}</button>`).join("")}</div></div>
      <div class="field"><span class="label">Template <span class="help">You can switch anytime</span></span>
        <div class="template-picker" id="tplPick">${TEMPLATES.map((t) => `<button type="button" class="tpl ${t.id === d.template ? "active" : ""}" data-v="${t.id}"><div class="mini">${docHTML(SAMPLE, { template: t.id })}</div>${t.name}</button>`).join("")}</div></div>
      <div class="two-col">
        <div class="field"><label for="wtitle">Working title <span class="help">Optional</span></label><input class="input" id="wtitle" value="${esc(d.title)}" placeholder="Leave blank to let it choose"></div>
        <div class="field"><span class="label">Sources <span class="help">Optional files</span></span>
          <button type="button" class="btn btn-secondary" id="srcBtn" style="width:100%;height:50px;border-radius:12px">${ICON.clip} Attach PDFs, docs or images</button>
          <input type="file" id="srcInput" multiple hidden accept="${EXTS.map((e) => "." + e).join(",")}">
          <div class="attach-row" id="srcRow" style="padding:8px 0 0" hidden></div></div>
      </div>
      <div class="field"><label for="notes">Anything else? <span class="help">Optional</span></label>
        <textarea class="textarea" id="notes" style="min-height:90px" placeholder="Points to include, sources to use, your teacher's rubric, a link to read...">${esc(d.notes)}</textarea></div>
      <div class="form-actions"><span class="muted">Drafts usually take 30 to 90 seconds.</span>
        <button class="btn btn-primary btn-lg" type="submit" id="writeBtn">${ICON.spark} Write essay</button></div>
    </form></section></div>`;

  const val = () => ({
    topic: $("#topic").value, type: $("#typeChips .active")?.dataset.v, words: +$("#len").value,
    tone: $("#toneChips .active")?.dataset.v, level: $("#level").value, citation: $("#citeSeg .active")?.dataset.v,
    title: $("#wtitle").value, notes: $("#notes").value, template: $("#tplPick .active")?.dataset.v,
  });
  const saveDraft = debounce(() => persist(KEYS.draft, val()), 300);
  const single = (sel) => $$(`${sel} [data-v]`).forEach((b) => b.onclick = () => { $$(`${sel} [data-v]`).forEach((x) => x.classList.toggle("active", x === b)); saveDraft(); onCite(); });
  ["#typeChips", "#toneChips", "#citeSeg", "#tplPick"].forEach(single);
  const showLen = () => { const w = +$("#len").value; $("#lenVal").textContent = `${w.toLocaleString()} words`; $("#pages").textContent = `About ${Math.max(1, Math.round(w / 275))} double-spaced ${Math.round(w / 275) === 1 ? "page" : "pages"}`; };
  $("#len").oninput = () => { showLen(); saveDraft(); };
  showLen();
  let lastCite = d.citation;
  function onCite() {
    const c = $("#citeSeg .active")?.dataset.v;
    if (c === lastCite) return; lastCite = c;
    const tpl = c === "MLA" ? "classic" : c === "APA" ? "academic" : null;
    if (tpl) $$("#tplPick [data-v]").forEach((x) => x.classList.toggle("active", x.dataset.v === tpl));
    saveDraft();
  }
  ["#topic", "#wtitle", "#notes", "#level"].forEach((s) => $(s).addEventListener("input", saveDraft));
  const showSrc = () => { const r = $("#srcRow"); r.hidden = !files.length; r.innerHTML = filePills(files, true); $$("[data-rm]", r).forEach((b) => b.onclick = () => { files.splice(+b.dataset.rm, 1); showSrc(); }); };
  $("#srcBtn").onclick = () => $("#srcInput").click();
  $("#srcInput").onchange = (e) => { addFiles([...e.target.files], files, showSrc); e.target.value = ""; };
  cleanup = enableDrop((f) => addFiles(f, files, showSrc));

  $("#writeForm").onsubmit = async (e) => {
    e.preventDefault();
    const v = val();
    if (!v.topic.trim()) { $("#topic").focus(); $("#topic").classList.add("shake"); setTimeout(() => $("#topic").classList.remove("shake"), 400); toast("Add a topic or prompt first."); return; }
    const brief = { topic: v.topic, type: v.type, length: `about ${v.words} words`, tone: v.tone, level: v.level,
      citation: v.citation === "None" ? "" : v.citation, title: v.title, notes: v.notes, files };
    const card = $("#writeForm");
    card.innerHTML = `<div class="progress-card"><div class="progress-ring"></div>
      <h2 style="margin:0;font-size:28px;letter-spacing:-.02em">Writing your essay</h2>
      <p class="muted" id="elapsed" style="color:var(--text-2);margin:8px 0 0">${esc(v.type)} · about ${v.words.toLocaleString()} words</p>
      <ul class="steps" id="steps"><li>Reading the brief</li><li>Planning the argument</li><li>Drafting paragraphs</li><li>Polishing and citing</li></ul>
      <button type="button" class="btn btn-secondary" id="cancelWrite" style="margin-top:26px">Cancel</button></div>`;
    const ctl = new AbortController(); S.busy = ctl;
    $("#cancelWrite").onclick = () => ctl.abort();
    const marks = [0, 6, 18, 45], t0 = now();
    const tick = setInterval(() => {
      const s = (now() - t0) / 1000;
      $$("#steps li").forEach((li, i) => { li.classList.toggle("done", s >= (marks[i + 1] ?? 1e9)); li.classList.toggle("on", s >= marks[i] && s < (marks[i + 1] ?? 1e9)); });
      const el = $("#elapsed"); if (el) el.textContent = `${v.type} · about ${v.words.toLocaleString()} words · ${Math.round(s)}s`;
    }, 500);
    try {
      const data = await api({ mode: "essay", brief }, ctl.signal);
      const essay = newEssay({ title: data.title, content: data.content, type: v.type, template: v.template,
        brief: { ...brief, files: files.map((f) => f.name) } });
      localStorage.removeItem(KEYS.draft);
      if (location.hash.startsWith("#/write")) { toast("Saved to Essays"); go(`#/essay/${essay.id}`); }
      else toast(`"${essay.title}" is ready`, { label: "Open", run: () => go(`#/essay/${essay.id}`) });
    } catch (err) {
      if (err.quiet) return;
      if (err.name !== "AbortError") toast(err.message);
      if ($("#writeForm") && location.hash.startsWith("#/write")) renderWrite(main);
    } finally { clearInterval(tick); S.busy = null; }
  };
}

// =====================================================================
// ESSAYS: reader
// =====================================================================
function renderReader(main, id) {
  const e = S.essays.find((x) => x.id === id);
  if (!e) { main.innerHTML = `<div class="view"><div class="empty"><h3>That essay isn't here.</h3><p>It may have been deleted, or it is still loading from the shared library.</p><a class="btn btn-primary" href="#/essays">Back to Essays</a></div></div>`; return; }
  let editing = false, viewing = null; // viewing = a past version being previewed
  main.innerHTML = `<div class="view reader-view">
    <div class="reader-bar"><div class="inner">
      <div class="left"><a class="btn btn-ghost" href="#/essays" style="padding-left:0">‹ Essays</a><span class="reader-title" id="rTitle"></span></div>
      <div class="right" id="rActions"></div>
    </div></div>
    <div class="reader"><div class="reader-scroll" id="readerScroll"><div class="sheet" id="sheet"></div></div><aside class="side" id="side"></aside></div></div>`;

  function actions() {
    const box = $("#rActions");
    if (editing) {
      box.innerHTML = `<span class="muted" id="liveCount" style="font-size:13px;color:var(--text-2)"></span>
        <button class="btn btn-secondary btn-sm" id="cancelEdit">Cancel</button><button class="btn btn-primary btn-sm" id="saveEdit">Save</button>`;
      $("#cancelEdit").onclick = () => { editing = false; draw(); };
      $("#saveEdit").onclick = () => {
        const t = $("#editTitle").value.trim() || "Untitled essay", c = $("#editBody").value;
        if (t !== e.title || c !== e.content) { addVersion(e, t, c, "Edited"); toast("Saved"); }
        editing = false; draw();
      };
      return;
    }
    box.innerHTML = `<div class="segmented" id="tplSeg" role="group" aria-label="Template">${TEMPLATES.map((t) => `<button data-v="${t.id}" class="${(e.template || "modern") === t.id ? "active" : ""}" title="${t.note}">${t.name}</button>`).join("")}</div>
      <button class="btn btn-secondary btn-sm" id="editBtn">${ICON.pen} Edit</button>
      <button class="btn btn-primary btn-sm" id="reviseBtn">${ICON.spark} Revise</button>
      <div class="menu-wrap"><button class="icon-btn" id="moreBtn" aria-label="More actions">${ICON.more}</button></div>`;
    $$("#tplSeg [data-v]").forEach((b) => b.onclick = () => { e.template = b.dataset.v; saveEssays(); draw(); });
    $("#editBtn").onclick = () => { editing = true; viewing = null; draw(); };
    $("#reviseBtn").onclick = revise;
    $("#moreBtn").onclick = (ev) => menu(ev.currentTarget, [
      { label: e.favorite ? "Remove from favorites" : "Add to favorites", run: () => { e.favorite = !e.favorite; saveEssays(); toast(e.favorite ? "Added to favorites" : "Removed from favorites"); } },
      { label: "Copy text", run: async () => { await navigator.clipboard.writeText(`${e.title}\n\n${plainText(e.content)}`); toast("Copied"); } },
      "-",
      { label: "Download for Word (.doc)", run: () => downloadWord(e) },
      { label: "Download Markdown (.md)", run: () => download(`${slug(e.title)}.md`, `# ${e.title}\n\n${e.content}\n`, "text/markdown") },
      { label: "Download plain text (.txt)", run: () => download(`${slug(e.title)}.txt`, `${e.title}\n\n${plainText(e.content)}\n`, "text/plain") },
      { label: "Print or save as PDF", run: () => window.print() },
      "-",
      { label: "Duplicate", run: () => { const c = newEssay({ title: e.title + " (copy)", content: e.content, type: e.type, template: e.template, brief: e.brief }); c.meta = { ...e.meta }; saveEssays(); go(`#/essay/${c.id}`); toast("Duplicated"); } },
      { label: "Discuss in chat", run: () => { const c = { id: uid(), title: `About: ${e.title}`.slice(0, 60), createdAt: now(), updatedAt: now(), messages: [] }; S.chats.push(c); saveChats(); go(`#/chat/${c.id}`); setTimeout(() => { const i = $("#input"); if (i) { i.value = `Here is my essay "${e.title}":\n\n${e.content}\n\nWhat are its biggest strengths and weaknesses?`; i.dispatchEvent(new Event("input")); i.focus(); } }, 50); } },
      { label: "Delete essay", danger: true, run: remove },
    ]);
  }
  function sheet() {
    const box = $("#sheet");
    if (editing) {
      box.innerHTML = `<input class="input" id="editTitle" value="${esc(e.title)}" aria-label="Title" style="font-size:24px;font-weight:600;margin-bottom:18px;background:transparent;box-shadow:inset 0 -1px 0 var(--hairline);border-radius:0;padding:10px 0;color:var(--paper-text)">
        <textarea class="editor" id="editBody" aria-label="Essay text">${esc(e.content)}</textarea>`;
      const count = () => { $("#liveCount").textContent = `${words($("#editBody").value).toLocaleString()} words`; };
      $("#editBody").addEventListener("input", count); count();
      $("#editBody").focus();
      return;
    }
    const shown = viewing ? { ...e, title: viewing.title, content: viewing.content } : e;
    box.innerHTML = (viewing ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;background:var(--accent-soft);color:var(--accent);padding:10px 14px;border-radius:12px;margin:-40px 0 30px;font:14px var(--font)">
        <span>Viewing "${esc(viewing.label)}" from ${fmtTime(viewing.at)}</span>
        <span><button class="btn btn-sm btn-secondary" id="backCur">Back to current</button> <button class="btn btn-sm btn-primary" id="restore">Restore this version</button></span></div>` : "") + docHTML(shown);
    if (viewing) {
      $("#backCur").onclick = () => { viewing = null; draw(); };
      $("#restore").onclick = () => { addVersion(e, viewing.title, viewing.content, `Restored "${viewing.label}"`); viewing = null; draw(); toast("Version restored"); };
    }
  }
  function side() {
    const st = essayStats(viewing ? { ...e, content: viewing.content } : e);
    const m = e.meta || (e.meta = {});
    $("#side").innerHTML = `
      <div class="panel"><h4>At a glance</h4><div class="stats">
        <div class="stat"><b>${st.words.toLocaleString()}</b><span>Words</span></div>
        <div class="stat"><b>${st.minutes} min</b><span>Reading time</span></div>
        <div class="stat"><b>${st.paras}</b><span>Paragraphs</span></div>
        <div class="stat"><b>~${st.pages}</b><span>Pages</span></div></div></div>
      <div class="panel"><h4>Heading</h4>
        <div style="display:grid;gap:8px">
          <input class="input" data-m="author" placeholder="Your name" value="${esc(m.author ?? "Ryan")}" style="padding:9px 12px;font-size:14px">
          <input class="input" data-m="instructor" placeholder="Instructor" value="${esc(m.instructor || "")}" style="padding:9px 12px;font-size:14px">
          <input class="input" data-m="course" placeholder="Course" value="${esc(m.course || "")}" style="padding:9px 12px;font-size:14px">
          <input class="input" data-m="date" placeholder="${esc(mlaDate(e.createdAt))}" value="${esc(m.date || "")}" style="padding:9px 12px;font-size:14px">
        </div></div>
      <div class="panel"><h4>Details</h4><dl class="kv">
        <dt>Type</dt><dd>${esc(e.type || "Essay")}</dd>
        ${e.brief?.citation ? `<dt>Citations</dt><dd>${esc(e.brief.citation)}</dd>` : ""}
        ${e.brief?.level ? `<dt>Level</dt><dd>${esc(e.brief.level)}</dd>` : ""}
        <dt>Created</dt><dd>${fmtDate(e.createdAt)}</dd><dt>Edited</dt><dd>${fmtTime(e.updatedAt)}</dd></dl></div>
      ${(e.versions || []).length > 1 ? `<div class="panel"><h4>Versions</h4><div class="versions">${[...e.versions].reverse().map((v, i) => `
        <button class="version ${(viewing ? viewing.id === v.id : i === 0) ? "current" : ""}" data-ver="${v.id}"><span>${esc(v.label.length > 34 ? v.label.slice(0, 32) + "..." : v.label)}</span><small>${fmtTime(v.at)}</small></button>`).join("")}</div></div>` : ""}
      ${e.brief?.topic ? `<div class="panel"><h4>Original prompt</h4><div class="prompt-text">${esc(e.brief.topic)}</div></div>` : ""}`;
    $$("[data-m]").forEach((inp) => inp.addEventListener("input", debounce(() => { e.meta[inp.dataset.m] = inp.value; saveEssays(); if (!editing) sheet(); }, 250)));
    $$("[data-ver]").forEach((b) => b.onclick = () => {
      const v = e.versions.find((x) => x.id === b.dataset.ver);
      const latest = e.versions[e.versions.length - 1];
      viewing = v.id === latest.id ? null : v; editing = false; draw(); window.scrollTo(0, 0); $("#readerScroll").scrollTop = 0;
    });
  }
  function draw() { $("#rTitle").textContent = e.title; actions(); sheet(); side(); }
  async function remove() {
    if (!(await confirmBox({ title: "Delete this essay?", text: `"${e.title}" and all its versions will be deleted from the shared library, on every device.` }))) return;
    const idx = S.essays.indexOf(e);
    if (idx < 0) return go("#/essays");
    S.essays.splice(idx, 1); removeOnline("essays", e.id); saveEssays(); go("#/essays");
    toast("Essay deleted", { label: "Undo", run: () => { S.essays.splice(idx, 0, e); saveEssays(); route(); } });
  }
  function revise() {
    modal(`<h3>Revise with the agent</h3><p>Describe what to change. A new version is saved, and you can go back anytime.</p>
      <textarea class="textarea" id="revText" placeholder="Example: Tighten the introduction and add a stronger hook."></textarea>
      <div class="quick">${REVISE_QUICK.map((q) => `<button class="chip" type="button">${q}</button>`).join("")}</div>
      <div class="actions"><button class="btn btn-secondary" data-x>Cancel</button><button class="btn btn-primary" data-ok>${ICON.spark} Revise</button></div>`,
      (root, close) => {
        $$(".quick .chip", root).forEach((c) => c.onclick = () => { const t = $("#revText", root); t.value = t.value ? `${t.value.trim()}. ${c.textContent}` : c.textContent; t.focus(); });
        $("[data-x]", root).onclick = close;
        $("[data-ok]", root).onclick = async () => {
          const instructions = $("#revText", root).value.trim();
          if (!instructions) { $("#revText", root).focus(); return; }
          const okBtn = $("[data-ok]", root); okBtn.disabled = true; okBtn.textContent = "Revising...";
          const ctl = new AbortController(); S.busy = ctl;
          $("[data-x]", root).onclick = () => { ctl.abort(); close(); };
          try {
            const data = await api({ mode: "revise", title: e.title, essay: e.content, instructions }, ctl.signal);
            addVersion(e, data.title || e.title, data.content, instructions);
            close(); viewing = null; editing = false;
            if ($("#sheet")) draw();
            toast("Revised. The previous version is saved.");
          } catch (err) {
            if (err.quiet) { close(); return; }
            if (err.name !== "AbortError") { toast(err.message); okBtn.disabled = false; okBtn.innerHTML = `${ICON.spark} Try again`; }
          } finally { S.busy = null; }
        };
      });
  }
  draw();
}
function plainText(content) {
  return String(content || "").replace(/^#{1,4}\s+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/(^|[^*])\*([^*\n]+)\*/g, "$1$2").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
}
const slug = (s) => String(s || "essay").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "essay";
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadWord(e) {
  const tpl = e.template || "modern";
  const times = tpl === "classic" || tpl === "academic";
  const css = times
    ? "body{font-family:'Times New Roman';font-size:12pt;line-height:200%} p{margin:0;text-indent:.5in} h1{font-size:12pt;font-weight:" + (tpl === "academic" ? "bold" : "normal") + ";text-align:center;margin:0} h2,h3{font-size:12pt;font-weight:bold;text-align:center;margin:0} .refs p{text-indent:-.5in;margin-left:.5in} .doc-head .kicker{display:none} .byline{display:" + (tpl === "academic" ? "block" : "none") + ";text-align:center}" + (tpl === "academic" ? " .mla{display:none}" : "")
    : tpl === "editorial"
      ? "body{font-family:Georgia;font-size:12pt;line-height:160%} h1{font-size:28pt;font-weight:normal;text-align:center} p{margin:0 0 10pt} .mla{display:none} .kicker{text-align:center;font-size:9pt;letter-spacing:2pt;text-transform:uppercase;color:#b8860b} .byline{display:block;text-align:center;font-style:italic;color:#666;margin-bottom:24pt}"
      : "body{font-family:Calibri,Arial;font-size:11pt;line-height:150%} h1{font-size:24pt} p{margin:0 0 10pt} .mla{display:none} .kicker{font-size:9pt;text-transform:uppercase;letter-spacing:1pt;color:#6e6e73} .byline{display:none}";
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(e.title)}</title>
    <style>@page{margin:1in} ${css}</style></head><body>${docHTML(e).replace(/<span class="byline">/, '<p class="byline">').replace(/<\/span>\s*<div class="body">/, '</p><div class="body">')}</body></html>`;
  download(`${slug(e.title)}.doc`, html, "application/msword");
}

// ---------- Backup ----------
function exportBackup() {
  const data = { app: "ryans-agent", version: 1, exportedAt: new Date().toISOString(),
    essays: S.essays, chats: S.chats.map((c) => ({ ...c, messages: c.messages.map(stripFiles) })) };
  download(`ryans-agent-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
  toast("Backup downloaded");
}
$("#importInput").addEventListener("change", async (ev) => {
  const f = ev.target.files[0]; ev.target.value = "";
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!Array.isArray(data.essays) && !Array.isArray(data.chats)) throw new Error();
    const merge = (cur, inc) => {
      const map = new Map(cur.map((x) => [x.id, x]));
      let added = 0;
      (inc || []).forEach((x) => {
        if (!x) return;
        const have = map.get(x.id);
        if (!have) added++;
        if (!have || (x.updatedAt || 0) > (have.updatedAt || 0)) map.set(x.id, x);
      });
      return [[...map.values()], added];
    };
    const [essays, ea] = merge(S.essays, (data.essays || []).map((e) => cleanItem("essays", e)));
    const [chats, ca] = merge(S.chats, (data.chats || []).map((c) => cleanItem("chats", c)));
    S.essays = essays; S.chats = chats; saveEssays(); saveChats();
    toast(`Imported ${plural(ea, "essay")} and ${plural(ca, "chat")}`);
    route();
  } catch { toast("That file isn't a Ryan's Agent backup."); }
});

// ---------- Account menu ----------
$("#acctBtn").onclick = (ev) => menu(ev.currentTarget, [
  { label: "Export backup", run: exportBackup },
  { label: "Import backup", run: () => $("#importInput").click() },
  "-",
  { label: "Delete all chats", danger: true, run: async () => {
    if (!S.chats.length) return toast("There are no chats to delete.");
    if (!(await confirmBox({ title: "Delete all chats?", text: `${plural(S.chats.length, "chat")} will be deleted from the shared library, on every device. This can't be undone. Essays are kept.` }))) return;
    S.chats.forEach((c) => removeOnline("chats", c.id));
    S.chats = []; saveChats(); go("#/chat"); toast("All chats deleted");
  } },
  { label: "Lock", run: () => lock() },
]);

// ---------- Keyboard shortcuts ----------
document.addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); S.pendingFiles = []; go("#/chat"); }
  if (e.key === "Escape" && dictation) stopDictation();
  if (!typing && e.key === "/") { const s = $("#essaySearch") || $("#chatSearch"); if (s) { e.preventDefault(); s.focus(); } }
});
window.addEventListener("beforeunload", (e) => { if (S.busy) { e.preventDefault(); e.returnValue = ""; } });

// ---------- Gate ----------
function lock(msg) {
  stopDictation();
  Sync.open = false; clearTimeout(Sync.timer);
  S.pw = ""; localStorage.removeItem(KEYS.pw);
  $("#shell").hidden = true; $("#gate").hidden = false;
  $("#gateErr").textContent = msg || ""; $("#pw").value = ""; $("#pw").focus();
}
function unlock() {
  $("#gate").hidden = true; $("#shell").hidden = false;
  route();
  Sync.open = true; syncNow();
}
$("#gateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("#pw").value;
  S.pw = pw;
  try {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json", "X-App-Password": pw }, body: '{"check":true}' });
    if (r.ok) { localStorage.setItem(KEYS.pw, pw); unlock(); return; }
  } catch { $("#gateErr").textContent = "Couldn't reach the server. Check your connection."; return; }
  $("#gateErr").textContent = "That password isn't right.";
  $("#gateForm").classList.add("shake"); setTimeout(() => $("#gateForm").classList.remove("shake"), 400);
  $("#pw").select();
});
window.addEventListener("hashchange", route);

(async function init() {
  // Bring over the history from the previous version of the page, once.
  try {
    const old = JSON.parse(sessionStorage.getItem("history") || "null");
    if (Array.isArray(old) && old.length && !S.chats.length) {
      const first = old.find((m) => m.role === "user");
      S.chats.push({ id: uid(), title: (first?.content || "Earlier chat").slice(0, 60), createdAt: now(), updatedAt: now(), messages: old.map((m) => ({ role: m.role, content: m.content })) });
      saveChats();
    }
    sessionStorage.removeItem("history");
    const oldPw = localStorage.getItem("pw");
    if (oldPw && !S.pw) { S.pw = oldPw; localStorage.setItem(KEYS.pw, oldPw); }
    localStorage.removeItem("pw");
  } catch {}
  let needPw = true;
  try {
    const info = await (await fetch("/api/chat")).json();
    S.model = info.model || ""; needPw = !!info.password_required;
  } catch {}
  if (!needPw) return unlock();
  if (S.pw) {
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json", "X-App-Password": S.pw }, body: '{"check":true}' });
      if (r.ok) return unlock();
    } catch { return unlock(); }
  }
  lock();
})();
})();
