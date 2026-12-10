/* SPE Uploader background: keeps the upload queue in IndexedDB and hands one file at a time to the Steam page. */
/* global SPE, importScripts */
if (typeof SPE === "undefined" && typeof importScripts === "function") importScripts("shared.js");

const api = globalThis.chrome ?? globalThis.browser;
const DB = "spe-uploader";

function db() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function kv(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction("kv", mode);
    const req = fn(tx.objectStore("kv"));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
}
const get = (k) => kv("readonly", (s) => s.get(k));
const put = (k, v) => kv("readwrite", (s) => s.put(v, k));
const del = (k) => kv("readwrite", (s) => s.delete(k));

const b64ToBlob = (b64, type) => {
  const bin = atob(b64);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type });
};
async function blobToB64(blob) {
  const u = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

async function settings() {
  return Object.assign({ autoNext: true, autoSubmit: false }, (await get("settings")) || {});
}

/** job = { id, label, created, items: [{ order, name, title, mode, type, status, data }], cursor, awaiting } */
async function job() {
  return (await get("job")) || null;
}

function publicItem(j, i) {
  const it = j.items[i];
  return it ? { index: i, total: j.items.length, order: it.order, name: it.name, title: it.title, mode: it.mode, status: it.status } : null;
}

function summary(j) {
  if (!j) return null;
  return { id: j.id, label: j.label, created: j.created, cursor: j.cursor, awaiting: j.awaiting, items: j.items.map((_, i) => publicItem(j, i)) };
}

function nextPending(j, from) {
  for (let i = from; i < j.items.length; i++) if (j.items[i].status === "pending") return i;
  return -1;
}

/* Public Steam pages the site may ask for (profile import, Points Shop). Nothing else is fetched,
 * and never with your Steam cookies, so the site only ever sees what a logged-out visitor would. */
const NET_ALLOWED = [
  (u) => u.hostname === "steamcommunity.com" && /^\/(id|profiles)\/[^/]+\/?$/.test(u.pathname),
  (u) => u.hostname === "api.steampowered.com" && u.pathname === "/ILoyaltyRewardsService/QueryRewardItems/v1/",
];
const NET_MAX = 4 * 1024 * 1024;

const handlers = {
  /* from the SPE site (bridge.js) */
  async "net:get"(m) {
    let u;
    try {
      u = new URL(m.url);
    } catch {
      return { ok: false, status: 0, error: "bad url" };
    }
    if (u.protocol !== "https:" || !NET_ALLOWED.some((f) => f(u))) return { ok: false, status: 0, error: "the extension only reads Steam profile pages and the Points Shop" };
    const r = await fetch(u.toString(), { credentials: "omit", headers: { "Accept-Language": "en" } });
    const text = await r.text();
    return { ok: r.ok, status: r.status, text: text.slice(0, NET_MAX) };
  },
  async "job:begin"(m) {
    await put("draft", { id: m.id, label: m.label, created: Date.now(), items: [], cursor: 0, awaiting: null });
    return { ok: true };
  },
  async "job:item"(m) {
    const d = await get("draft");
    if (!d || d.id !== m.id) return { ok: false, error: "no job in progress" };
    d.items.push({ order: m.item.order, name: m.item.name, title: m.item.title, mode: m.item.mode, type: m.item.type, status: "pending", data: b64ToBlob(m.item.b64, m.item.type) });
    await put("draft", d);
    return { ok: true, count: d.items.length };
  },
  async "job:end"(m) {
    const d = await get("draft");
    if (!d || d.id !== m.id) return { ok: false, error: "no job in progress" };
    d.items.sort((a, b) => a.order - b.order);
    await put("job", d);
    await del("draft");
    if (m.open) await api.tabs.create({ url: SPE.UPLOAD_URL });
    return { ok: true, count: d.items.length };
  },

  /* from the Steam page (steam.js) */
  async "steam:current"() {
    const j = await job();
    if (!j) return { job: null };
    const i = nextPending(j, 0);
    if (i < 0) return { job: summary(j), item: null, settings: await settings() };
    const it = j.items[i];
    return { job: summary(j), item: Object.assign(publicItem(j, i), { b64: await blobToB64(it.data), type: it.type }), settings: await settings() };
  },
  async "steam:submitted"(m) {
    const j = await job();
    if (!j) return { ok: false };
    j.awaiting = m.index;
    await put("job", j);
    return { ok: true };
  },
  async "steam:landed"(m) {
    // an item page loaded: if it shows the title of the file we filled in, that upload went through
    const j = await job();
    if (!j || j.awaiting === null || j.awaiting === undefined) return { done: false };
    const i = j.awaiting;
    const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const want = norm(j.items[i].title).slice(0, 24);
    if (!want || !(m.titles || []).some((t) => norm(t).includes(want))) return { done: false };
    j.items[i].status = "done";
    j.awaiting = null;
    j.cursor = i + 1;
    await put("job", j);
    const next = nextPending(j, 0);
    return { done: true, item: publicItem(j, i), next: next >= 0 ? publicItem(j, next) : null, url: SPE.UPLOAD_URL, settings: await settings() };
  },
  async "steam:skip"(m) {
    const j = await job();
    if (!j || !j.items[m.index]) return { ok: false };
    j.items[m.index].status = "skipped";
    j.awaiting = null;
    await put("job", j);
    return { ok: true };
  },

  /* from the popup */
  async "popup:state"() {
    return { job: summary(await job()), settings: await settings() };
  },
  async "popup:settings"(m) {
    const s = Object.assign(await settings(), m.settings);
    await put("settings", s);
    return { settings: s };
  },
  async "popup:clear"() {
    await del("job");
    await del("draft");
    return { ok: true };
  },
  async "popup:reset-item"(m) {
    const j = await job();
    if (!j || !j.items[m.index]) return { ok: false };
    j.items[m.index].status = "pending";
    await put("job", j);
    return { ok: true };
  },
  async "popup:open"() {
    await api.tabs.create({ url: SPE.UPLOAD_URL });
    return { ok: true };
  },
};

api.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const h = msg && handlers[msg.type];
  if (!h) return false;
  h(msg)
    .then(sendResponse)
    .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});
