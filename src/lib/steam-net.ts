"use client";
/**
 * Steam data the browser can't read on its own (steamcommunity.com pages and the Steam Web API send no
 * CORS headers). Tries, in order: your proxy (Settings), the SPE browser extension, then gives up with
 * a pointer to the connect guide. Images and videos on Steam's CDNs load directly; they allow it.
 */
import { detectUploader, extensionCanFetch, extensionFetch } from "./extension";
import { fetchProfile, fetchShop } from "./proxy";
import { normalizeProfileUrl, parseProfileHtml, parseShop, shopQueryUrl, ProfileError, type ImportedProfile, type ShopItem } from "./steam/profile-parse";

export const CONNECT_PAGE = "/connect/";

export class NotConnectedError extends Error {
  constructor() {
    super("SPE needs a way to read Steam pages: install the free SPE extension (one minute), or drop in your saved profile page. See “Connect to Steam”.");
    this.name = "NotConnectedError";
  }
}

export type SteamRoute = "proxy" | "extension" | null;

export async function steamRoute(proxy: string): Promise<SteamRoute> {
  if (proxy) return "proxy";
  return extensionCanFetch(await detectUploader()) ? "extension" : null;
}

export async function loadProfile(input: string, proxy: string): Promise<{ profile: ImportedProfile; via: SteamRoute }> {
  const url = normalizeProfileUrl(input);
  const via = await steamRoute(proxy);
  if (via === "proxy") return { profile: await fetchProfile(proxy, url), via };
  if (via === "extension") {
    const r = await extensionFetch(`${url}/?l=english`);
    if (!r.ok) throw new ProfileError(r.status === 404 ? "Steam says that profile doesn't exist." : `Steam answered with HTTP ${r.status}. Try again in a minute.`);
    return { profile: parseProfileHtml(r.text, url), via };
  }
  throw new NotConnectedError();
}

export async function loadShop(p: { q?: string; type?: string; cursor?: string; sort?: string }, proxy: string): Promise<{ items: ShopItem[]; next: string | null; total: number | null }> {
  const via = await steamRoute(proxy);
  if (via === "proxy") return fetchShop(proxy, p);
  if (via === "extension") {
    const r = await extensionFetch(shopQueryUrl(p));
    if (!r.ok) throw new Error(`Steam's Points Shop answered with HTTP ${r.status}. Try again in a minute.`);
    return parseShop(JSON.parse(r.text), p.type ?? "all");
  }
  throw new NotConnectedError();
}

/** A profile page the user saved from their browser (File → Save page, or Ctrl+S) and dropped in. */
export async function profileFromSavedPage(file: File): Promise<ImportedProfile> {
  if (file.size > 8 * 1024 * 1024) throw new ProfileError("That file is too big to be a saved profile page. Drop the .html file, not the folder next to it.");
  return parseProfileHtml(await file.text());
}
