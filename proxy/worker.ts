/**
 * SPE optional proxy — a Cloudflare Worker. Not part of the static site build.
 *
 *   GET /health                      → { ok, features }
 *   GET /profile?url=<profile url>   → public profile basics (name, level, avatar, frame, background, summary)
 *   GET /points-shop?q=&type=&cursor= → Points Shop profile backgrounds (static | animated | all)
 *   GET /media?url=<url>             → streams an allow-listed media file with CORS
 *   GET /steam-api?path=<allowed>&…  → Steam Web API passthrough, key injected (needs STEAM_API_KEY)
 *
 * Env vars (wrangler.toml / dashboard):
 *   ALLOWED_ORIGINS  comma-separated origins allowed to call the proxy ("*" = any)
 *   STEAM_API_KEY    optional secret: `wrangler secret put STEAM_API_KEY` (enables /steam-api)
 *   MEDIA_HOSTS      optional extra comma-separated host suffixes allowed by /media
 */

interface Env {
  ALLOWED_ORIGINS?: string;
  STEAM_API_KEY?: string;
  MEDIA_HOSTS?: string;
}

const VERSION = "1.1.0";
const MAX_MEDIA = 200 * 1024 * 1024;

const STEAM_HOSTS = ["steamcommunity.com", "steamstatic.com", "steampowered.com", "steamusercontent.com", "steamcdn-a.akamaihd.net", "steamuserimages-a.akamaihd.net"];

const API_PATHS = new Set([
  "IPlayerService/GetOwnedGames/v1",
  "IPlayerService/GetSteamLevel/v1",
  "ISteamUser/ResolveVanityURL/v1",
  "ISteamUser/GetPlayerSummaries/v2",
  "ISteamUserStats/GetSchemaForGame/v2",
  "ISteamUserStats/GetPlayerAchievements/v1",
]);

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allowed = (env.ALLOWED_ORIGINS ?? "*").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = allowed.includes("*") || allowed.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin || "*" : "null",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(data: unknown, req: Request, env: Env, status = 200, maxAge = 300): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}`, ...cors(req, env) } });
}

function hostAllowed(u: URL, env: Env): boolean {
  if (u.protocol !== "https:") return false;
  const extra = (env.MEDIA_HOSTS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const h = u.hostname.toLowerCase();
  return [...STEAM_HOSTS, ...extra].some((s) => h === s || h.endsWith(`.${s}`));
}

/* profile page parsing: keep in step with src/lib/steam/profile-parse.ts (tests/unit/proxy.test.ts checks they agree) */
const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

function htmlToText(h: string): string {
  return decode(
    h
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(div|p)>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/\t/g, ""),
  )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const pick = (re: RegExp, s: string) => re.exec(s)?.[1] ?? null;

export function parseProfileHtml(html: string, fallbackUrl = "") {
  if (!/actual_persona_name|profile_header_summary|playerAvatarAutoSizeInner/.test(html)) throw new Error("This isn't a Steam profile page. Open your profile on steamcommunity.com and save that page.");
  if (/profile_private_info/.test(html) && !/friendPlayerLevelNum/.test(html)) throw new Error("That profile is private. Set Edit Profile → Privacy Settings → My profile to Public, then try again.");
  if (/error_ctn/.test(html) && !/actual_persona_name/.test(html)) throw new Error("Steam says that profile doesn't exist.");

  // avatar area: optional frame (<div class="profile_avatar_frame"><picture>…) then the avatar <picture>
  const avStart = html.indexOf('class="playerAvatarAutoSizeInner"');
  const avEnd = avStart < 0 ? -1 : html.indexOf("profile_header_centered_col", avStart);
  const avatarBlock = avStart < 0 ? "" : html.slice(avStart, avEnd > avStart ? avEnd : avStart + 4000);
  const frameBlock = pick(/class="profile_avatar_frame">([\s\S]*?)<\/div>/, avatarBlock) ?? "";
  const lastUrl = (block: string) => {
    // the <img> is last and carries the full (animated) version; reduced-motion <source>s come first
    const urls = [...block.matchAll(/(?:src|srcset)="([^"\s]+)/g)].map((m) => decode(m[1]));
    return urls.at(-1) ?? null;
  };
  const frame = frameBlock ? lastUrl(frameBlock) : null;
  const avatar = lastUrl(frameBlock ? avatarBlock.replace(frameBlock, "") : avatarBlock);
  const count = (label: string) => Number(pick(new RegExp(`count_link_label">${label}</span>(?:&nbsp;|\\s)*<span class="profile_count_link_total">\\s*([\\d,]+)`), html)?.replace(/,/g, "") ?? 0);
  const animBg = pick(/class="profile_animated_background">[\s\S]*?<source src="([^"]+\.webm)"/, html);
  const animBgMp4 = pick(/class="profile_animated_background">[\s\S]*?<source src="([^"]+\.mp4)"/, html);
  const staticBg = pick(/has_profile_background[^"]*"\s+style="background-image:\s*url\(\s*'([^']+)'\s*\)/, html);
  const poster = pick(/class="profile_animated_background">\s*<video[^>]+poster="([^"]+)"/, html);
  const summaryHtml = pick(/class="profile_summary">([\s\S]*?)<\/div>/, html);
  const canonical = pick(/<link rel="canonical" href="([^"]+)"/, html) ?? pick(/"url":"(https:\\\/\\\/steamcommunity\.com\\\/(?:id|profiles)\\\/[^"]+)"/, html)?.replace(/\\\//g, "/") ?? fallbackUrl;

  // a page saved as "Webpage, Complete" points images at local files; only web links are usable
  const web = (u: string | null) => (u && /^https?:\/\//i.test(u) ? u : null);
  const bg = animBg && web(animBg) ? { kind: "video" as const, url: animBg, mp4: web(animBgMp4), poster: web(poster) } : web(staticBg) ? { kind: "image" as const, url: staticBg! } : null;
  return {
    url: canonical.replace(/\/+$/, ""),
    steamid: pick(/"steamid":"(\d+)"/, html),
    name: decode(pick(/class="actual_persona_name">([^<]*)</, html) ?? ""),
    realName: decode(pick(/class="header_real_name ellipsis">\s*<bdi>([^<]*)<\/bdi>/, html) ?? ""),
    level: Number(pick(/class="friendPlayerLevelNum">(\d+)</, html) ?? 0),
    avatar: web(avatar),
    frame: web(frame),
    background: bg,
    summary: summaryHtml ? htmlToText(summaryHtml) : "",
    badgeCount: count("Badges"),
    gameCount: count("Games"),
  };
}

async function profile(req: Request, env: Env, target: string): Promise<Response> {
  let u: URL;
  try {
    u = new URL(/^\d{17}$/.test(target) ? `https://steamcommunity.com/profiles/${target}` : target.includes("://") ? target : target.includes("/") ? `https://${target}` : `https://steamcommunity.com/id/${target}`);
  } catch {
    return json({ error: "bad url" }, req, env, 400);
  }
  if (!/(^|\.)steamcommunity\.com$/.test(u.hostname) || !/^\/(id|profiles)\/[^/]+/.test(u.pathname)) return json({ error: "expected a steamcommunity.com/id/… or /profiles/… link" }, req, env, 400);
  const base = `https://steamcommunity.com${/^\/(id|profiles)\/[^/]+/.exec(u.pathname)![0]}`;
  const r = await fetch(`${base}/?l=english`, { headers: { "User-Agent": "Mozilla/5.0 (SPE proxy)", "Accept-Language": "en" }, cf: { cacheTtl: 300 } } as RequestInit);
  if (!r.ok) return json({ error: `steam HTTP ${r.status}` }, req, env, 502);
  try {
    return json(parseProfileHtml(await r.text(), base), req, env);
  } catch (e) {
    return json({ error: (e as Error).message }, req, env, 404);
  }
}

interface RewardDef {
  appid: number;
  defid: number;
  community_item_class: number;
  point_cost: string;
  community_item_data?: { item_name?: string; item_title?: string; item_image_small?: string; item_image_large?: string; item_movie_webm?: string; item_movie_mp4?: string; animated?: boolean };
}

async function pointsShop(req: Request, env: Env, q: URLSearchParams): Promise<Response> {
  const input: Record<string, unknown> = {
    community_item_classes: [3], // profile backgrounds
    count: 60,
    sort: q.get("sort") === "new" ? 2 : 1,
    sort_descending: true,
  };
  if (q.get("q")) input.search_term = q.get("q");
  if (q.get("cursor")) input.cursor = q.get("cursor");
  const api = `https://api.steampowered.com/ILoyaltyRewardsService/QueryRewardItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
  const r = await fetch(api, { cf: { cacheTtl: 3600 } } as RequestInit);
  if (!r.ok) return json({ error: `steam HTTP ${r.status}` }, req, env, 502);
  const data = (await r.json()) as { response?: { definitions?: RewardDef[]; next_cursor?: string; total_count?: number } };
  const type = q.get("type") ?? "all";
  const img = (appid: number, f?: string) => (f ? `https://shared.fastly.steamstatic.com/community_assets/images/items/${appid}/${f}` : null);
  const items = (data.response?.definitions ?? [])
    .map((d) => {
      const c = d.community_item_data ?? {};
      const animated = !!(c.animated || c.item_movie_webm || c.item_movie_mp4);
      return {
        id: `${d.appid}_${d.defid}`,
        appid: d.appid,
        name: c.item_title || c.item_name || "",
        cost: Number(d.point_cost),
        animated,
        thumb: img(d.appid, c.item_image_small) ?? img(d.appid, c.item_image_large),
        image: img(d.appid, c.item_image_large),
        webm: img(d.appid, c.item_movie_webm),
        mp4: img(d.appid, c.item_movie_mp4),
      };
    })
    .filter((i) => (type === "animated" ? i.animated : type === "static" ? !i.animated : true));
  return json({ items, next: data.response?.next_cursor ?? null, total: data.response?.total_count ?? null }, req, env, 200, 3600);
}

async function media(req: Request, env: Env, target: string): Promise<Response> {
  let u: URL;
  try {
    u = new URL(target);
  } catch {
    return json({ error: "bad url" }, req, env, 400);
  }
  if (!hostAllowed(u, env)) return json({ error: "host not allowed" }, req, env, 403);
  const r = await fetch(u.toString(), { cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit);
  if (!r.ok || !r.body) return json({ error: `upstream HTTP ${r.status}` }, req, env, 502);
  const len = Number(r.headers.get("Content-Length") ?? 0);
  if (len > MAX_MEDIA) return json({ error: "file too large" }, req, env, 413);
  const type = r.headers.get("Content-Type") ?? "application/octet-stream";
  if (!/^(image|video)\//.test(type) && type !== "application/octet-stream") return json({ error: `not media (${type})` }, req, env, 415);
  return new Response(r.body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400", ...(len ? { "Content-Length": String(len) } : {}), ...cors(req, env) } });
}

async function steamApi(req: Request, env: Env, q: URLSearchParams): Promise<Response> {
  if (!env.STEAM_API_KEY) return json({ error: "STEAM_API_KEY is not set on this proxy" }, req, env, 501);
  const path = q.get("path") ?? "";
  if (!API_PATHS.has(path)) return json({ error: "path not allowed" }, req, env, 403);
  const p = new URLSearchParams(q);
  p.delete("path");
  p.delete("key");
  p.set("key", env.STEAM_API_KEY);
  const r = await fetch(`https://api.steampowered.com/${path}/?${p}`, { cf: { cacheTtl: path.includes("Schema") ? 86400 : 300 } } as RequestInit);
  const body = await r.text();
  return new Response(body, { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300", ...cors(req, env) } });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, env) });
    if (req.method !== "GET") return json({ error: "GET only" }, req, env, 405);
    const url = new URL(req.url);
    const q = url.searchParams;
    try {
      switch (url.pathname.replace(/\/+$/, "") || "/") {
        case "/":
        case "/health":
          return json({ ok: true, name: "spe-proxy", version: VERSION, features: { profile: true, pointsShop: true, media: true, steamApi: !!env.STEAM_API_KEY } }, req, env, 200, 0);
        case "/profile":
          return profile(req, env, q.get("url") ?? "");
        case "/points-shop":
          return pointsShop(req, env, q);
        case "/media":
          return media(req, env, q.get("url") ?? "");
        case "/steam-api":
          return steamApi(req, env, q);
        default:
          return json({ error: "not found" }, req, env, 404);
      }
    } catch (e) {
      return json({ error: (e as Error).message }, req, env, 500);
    }
  },
};
