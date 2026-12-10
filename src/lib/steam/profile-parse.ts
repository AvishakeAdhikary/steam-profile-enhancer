/**
 * Reads a public Steam profile page's HTML. Used for every route that ends up with the page text:
 * the SPE extension fetching it, a page the user saved (Ctrl+S) and dropped in, or pasted source.
 * The optional proxy (proxy/worker.ts) runs the same rules on its side.
 */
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

export class ProfileError extends Error {}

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

/** Turns "name", a SteamID64, or any steamcommunity.com profile link into the canonical profile URL. */
export function normalizeProfileUrl(input: string): string {
  const s = input.trim().replace(/[?#].*$/, "");
  if (!s) throw new ProfileError("Paste your profile link, custom URL name or SteamID64.");
  if (/^\d{17}$/.test(s)) return `https://steamcommunity.com/profiles/${s}`;
  if (/^[\w-]{2,64}$/.test(s)) return `https://steamcommunity.com/id/${s}`;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    throw new ProfileError("That doesn't look like a Steam profile link.");
  }
  const m = /^\/(id|profiles)\/([^/]+)/.exec(u.pathname);
  if (!/(^|\.)steamcommunity\.com$/i.test(u.hostname) || !m) throw new ProfileError("Expected a link like steamcommunity.com/id/yourname or steamcommunity.com/profiles/7656119…");
  return `https://steamcommunity.com/${m[1]}/${m[2]}`;
}

export function parseProfileHtml(html: string, fallbackUrl = ""): ImportedProfile {
  if (!/actual_persona_name|profile_header_summary|playerAvatarAutoSizeInner/.test(html)) throw new ProfileError("This isn't a Steam profile page. Open your profile on steamcommunity.com and save that page.");
  if (/profile_private_info/.test(html) && !/friendPlayerLevelNum/.test(html)) throw new ProfileError("That profile is private. Set Edit Profile → Privacy Settings → My profile to Public, then try again.");
  if (/error_ctn/.test(html) && !/actual_persona_name/.test(html)) throw new ProfileError("Steam says that profile doesn't exist.");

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

/** Points Shop background, as the Backgrounds browser shows it. */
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

interface RewardDef {
  appid: number;
  defid: number;
  point_cost: string;
  community_item_data?: { item_name?: string; item_title?: string; item_image_small?: string; item_image_large?: string; item_movie_webm?: string; item_movie_mp4?: string; animated?: boolean };
}

/** Steam's item CDN (sends CORS headers, so the page can load these directly). */
export const itemImage = (appid: number, file?: string) => (file ? `https://shared.fastly.steamstatic.com/community_assets/images/items/${appid}/${file}` : null);

export function shopQueryUrl(p: { q?: string; cursor?: string; sort?: string }): string {
  const input: Record<string, unknown> = { community_item_classes: [3], count: 60, sort: p.sort === "new" ? 2 : 1, sort_descending: true };
  if (p.q) input.search_term = p.q;
  if (p.cursor) input.cursor = p.cursor;
  return `https://api.steampowered.com/ILoyaltyRewardsService/QueryRewardItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`;
}

export function parseShop(json: unknown, type = "all"): { items: ShopItem[]; next: string | null; total: number | null } {
  const data = json as { response?: { definitions?: RewardDef[]; next_cursor?: string; total_count?: number } };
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
        thumb: itemImage(d.appid, c.item_image_small) ?? itemImage(d.appid, c.item_image_large),
        image: itemImage(d.appid, c.item_image_large),
        webm: itemImage(d.appid, c.item_movie_webm),
        mp4: itemImage(d.appid, c.item_movie_mp4),
      };
    })
    .filter((i) => (type === "animated" ? i.animated : type === "static" ? !i.animated : true));
  return { items, next: data.response?.next_cursor ?? null, total: data.response?.total_count ?? null };
}
