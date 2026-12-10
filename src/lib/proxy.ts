/**
 * Optional Cloudflare Worker proxy (see /proxy in the repo). Without it, only CORS-enabled URLs work.
 */
export async function proxiedFetch(url: string, proxyBase: string, init?: RequestInit): Promise<Response> {
  const direct = async () => {
    const r = await fetch(url, init);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  };
  if (!proxyBase) return direct();
  const base = proxyBase.replace(/\/+$/, "");
  const r = await fetch(`${base}/media?url=${encodeURIComponent(url)}`, init);
  if (!r.ok) throw new Error(`proxy HTTP ${r.status}`);
  return r;
}

export async function proxyJson<T>(proxyBase: string, path: string, params: Record<string, string>): Promise<T> {
  if (!proxyBase) throw new Error("No proxy configured — add your Worker URL in Settings.");
  const base = proxyBase.replace(/\/+$/, "");
  const q = new URLSearchParams(params).toString();
  const r = await fetch(`${base}${path}?${q}`);
  if (!r.ok) throw new Error(`proxy HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json() as Promise<T>;
}

export interface ImportedProfile {
  url: string;
  steamid: string | null;
  name: string;
  realName: string;
  level: number;
  avatar: string | null;
  frame: string | null;
  background: { kind: "image" | "video"; url: string; mp4?: string | null; poster?: string | null } | null;
  summary: string;
  badgeCount: number;
  gameCount: number;
}

export interface ShopItem {
  id: string;
  appid: number;
  name: string;
  cost: number;
  animated: boolean;
  thumb: string | null;
  image: string | null;
  webm: string | null;
  mp4: string | null;
}

export const fetchProfile = (proxy: string, url: string) => proxyJson<ImportedProfile>(proxy, "/profile", { url });

export const fetchShop = (proxy: string, p: { q?: string; type?: string; cursor?: string; sort?: string }) =>
  proxyJson<{ items: ShopItem[]; next: string | null; total: number | null }>(proxy, "/points-shop", Object.fromEntries(Object.entries(p).filter(([, v]) => v)) as Record<string, string>);

export const steamApi = <T>(proxy: string, path: string, params: Record<string, string>) => proxyJson<T>(proxy, "/steam-api", { path, ...params });

/** Downloads media through the proxy as a File (so it can go through the normal import pipeline). */
export async function proxyFile(proxy: string, url: string, name?: string): Promise<File> {
  const r = await proxiedFetch(url, proxy);
  const b = await r.blob();
  return new File([b], name ?? decodeURIComponent(new URL(url).pathname.split("/").pop() || "file"), { type: b.type });
}
