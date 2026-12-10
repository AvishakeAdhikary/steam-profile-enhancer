"use client";
/**
 * Model downloads, kept in Cache Storage ("spe-models-v1") so each model is fetched once and the
 * AI tools then work offline. The service worker leaves this cache alone.
 */
export const MODEL_CACHE = "spe-models-v1";

const hasCaches = () => typeof caches !== "undefined";

export async function isModelCached(url: string): Promise<boolean> {
  if (!hasCaches()) return false;
  const c = await caches.open(MODEL_CACHE);
  return !!(await c.match(url));
}

export async function fetchModel(url: string, onProgress?: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  if (hasCaches()) {
    const c = await caches.open(MODEL_CACHE);
    const hit = await c.match(url);
    if (hit) return hit.arrayBuffer();
  }
  const res = await fetch(url, { signal, mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok || !res.body) throw new Error(`model download failed (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress?.(loaded, total);
  }
  const buf = new Uint8Array(loaded);
  let o = 0;
  for (const ch of chunks) {
    buf.set(ch, o);
    o += ch.length;
  }
  if (hasCaches()) {
    try {
      const c = await caches.open(MODEL_CACHE);
      await c.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream", "content-length": String(loaded) } }));
    } catch {
      // quota exceeded: still usable for this session
    }
  }
  return buf.buffer;
}

export interface CachedModel {
  url: string;
  bytes: number;
}

export async function listCachedModels(): Promise<CachedModel[]> {
  if (!hasCaches()) return [];
  const c = await caches.open(MODEL_CACHE);
  const out: CachedModel[] = [];
  for (const req of await c.keys()) {
    const r = await c.match(req);
    const len = Number(r?.headers.get("content-length")) || (r ? (await r.clone().arrayBuffer()).byteLength : 0);
    out.push({ url: req.url, bytes: len });
  }
  return out;
}

export async function deleteCachedModel(url?: string) {
  if (!hasCaches()) return;
  if (!url) {
    await caches.delete(MODEL_CACHE);
    return;
  }
  const c = await caches.open(MODEL_CACHE);
  await c.delete(url);
}
