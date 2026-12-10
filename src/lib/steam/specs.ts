/**
 * Single source of truth for Steam profile geometry, limits and costs.
 *
 * Geometry measured on live profiles (Dec 2026, 1920px viewport, profilev2.css):
 *  - profile content column: 976px centred; left column 652px at x+12; right column 288px at x+676
 *  - showcase block (.profile_customization_block): padding 20/10/11/10 → inner width 632px
 *  - workshop multi-item: 5 cells per row, each 20% of 632 = 126.4px slot, 2px margin → 122.4px item,
 *    4px gap between items/rows; a 150px-wide upload displays at 122.4px (scale 0.816)
 *  - workshop showcase has a 78px "player header" above the grid
 *  - featured artwork (.myart): header hidden, image 630px at block+11/+16
 *  - artwork / screenshot / video showcases: 506px + 100px images, 9px apart, under a 40px title bar
 *  - background: 1920px wide, centred on the page; profile content starts at bg x=472, left column x=484,
 *    first showcase block top at bg y=240
 */

export const MB = 1024 * 1024;

export const LIMITS = {
  /** max upload size Steam accepts for artwork / workshop / screenshot files */
  uploadBytes: 5 * MB,
  /** default budget we fit to (headroom under the hard limit) */
  defaultBudgetBytes: Math.floor(4.95 * MB),
  /** favourite-guide preview images reliably upload under 2MB */
  guideCoverBytes: 2 * MB,
  nicknameChars: 32,
  /** commonly reported limit for the Custom Info Box (Valve publishes none) */
  infoBoxChars: 8000,
  summaryChars: 8000,
  achievementSlots: 7,
  maxInputBytes: 500 * MB,
} as const;

export const PROFILE = {
  backgroundWidth: 1920,
  backgroundHeight: 1080,
  contentWidth: 976,
  contentX: 472, // in background coordinates
  headerHeight: 224,
  leftColX: 12, // relative to content
  leftColTop: 240, // background coordinate of first showcase block
  leftColWidth: 652,
  rightColX: 676,
  rightColWidth: 288,
  blockGap: 12,
  blockPadTop: 20,
  blockPadX: 10,
  blockPadBottom: 11,
  blockInner: 632,
  titleBarHeight: 40,
  avatar: { x: 24, y: 34, size: 166, frameScale: 1.22 },
} as const;

export const AVATAR = { full: 184, medium: 64, small: 32 } as const;

/** Steam's per-showcase upgrade (Points Shop) model */
export const POINTS = {
  showcaseUpgrade: 3000, // per level (L1→L2, L2→L3)
  extraShowcaseSlot: 6000,
  staticBackground: 500,
  animatedBackground: 2000,
  pointsPerDollar: 100,
} as const;

export type ShowcaseKind =
  | "workshop"
  | "artwork"
  | "featured"
  | "screenshot"
  | "video"
  | "guide"
  | "infobox"
  | "achievements"
  | "completionist"
  | "items"
  | "trade"
  | "review"
  | "favgame"
  | "group"
  | "badges"
  | "gamecollector";

export interface ShowcaseMeta {
  kind: ShowcaseKind;
  label: string;
  /** produces image files (vs. text / data driven) */
  media: boolean;
  upgradable: boolean;
  /** has the 40px title bar on the profile */
  titleBar: boolean;
  description: string;
}

export const SHOWCASES: Record<ShowcaseKind, ShowcaseMeta> = {
  workshop: { kind: "workshop", label: "My Workshop", media: true, upgradable: true, titleBar: true, description: "5 items per row; tiers add rows (5 / 10 / 15 files)." },
  artwork: { kind: "artwork", label: "Artwork Showcase", media: true, upgradable: false, titleBar: true, description: "506px main + 100px side, same height." },
  featured: { kind: "featured", label: "Featured Artwork", media: true, upgradable: false, titleBar: false, description: "One 630px-wide image, any height, no title bar." },
  screenshot: { kind: "screenshot", label: "Screenshot Showcase", media: true, upgradable: false, titleBar: true, description: "506px primary + 100px side column." },
  video: { kind: "video", label: "Video Showcase", media: true, upgradable: false, titleBar: true, description: "506px + 100px GIFs (via extension) or YouTube." },
  guide: { kind: "guide", label: "Favorite Guide", media: true, upgradable: false, titleBar: true, description: "Guide cover image (shown ~160px wide) + title and description." },
  infobox: { kind: "infobox", label: "Custom Info Box", media: false, upgradable: false, titleBar: true, description: "BBCode text box with a custom title." },
  achievements: { kind: "achievements", label: "Achievement Showcase", media: false, upgradable: true, titleBar: true, description: "Up to 7 achievement icons per row." },
  completionist: { kind: "completionist", label: "Completionist", media: false, upgradable: true, titleBar: true, description: "Perfect games, more with upgrades." },
  items: { kind: "items", label: "Item Showcase", media: false, upgradable: true, titleBar: true, description: "Inventory items in a grid." },
  trade: { kind: "trade", label: "Items for Trade", media: false, upgradable: true, titleBar: true, description: "Items you are willing to trade." },
  review: { kind: "review", label: "Review Showcase", media: false, upgradable: false, titleBar: true, description: "One featured game review." },
  favgame: { kind: "favgame", label: "Favorite Game", media: false, upgradable: false, titleBar: true, description: "Game capsule, hours and achievements." },
  group: { kind: "group", label: "Favorite Group", media: false, upgradable: false, titleBar: true, description: "Group avatar, name and stats." },
  badges: { kind: "badges", label: "Badge Collector", media: false, upgradable: false, titleBar: true, description: "Badge count and six featured badges." },
  gamecollector: { kind: "gamecollector", label: "Game Collector", media: false, upgradable: true, titleBar: true, description: "Game count and capsules." },
};

/* ───────────── Workshop geometry ───────────── */
export const WORKSHOP = {
  cols: 5,
  partWidth: 150,
  /** displayed width of one item on the profile */
  itemDisplay: 122.4,
  slotDisplay: 126.4,
  margin: 2,
  gapDisplay: 4,
  containerDisplay: 632,
  headerHeight: 78,
  /** display px per source px */
  scale: 122.4 / 150,
  heightPresets: [150, 430, 600, 1000] as const,
  maxTier: 3,
} as const;

export type WorkshopTier = 1 | 2 | 3;

/* ───────────── Artwork-family geometry (artwork, screenshot, video) ───────────── */
export const SPLIT = {
  mainWidth: 506,
  sideWidth: 100,
  gap: 9,
  /** image inset inside block (padding 10 + 1px border) */
  insetX: 11,
} as const;

export const FEATURED = { width: 630, insetX: 11, insetY: 16 } as const;

export const GUIDE = { displayWidth: 160, minHeight: 160, presets: [
  { id: "square", label: "Square", w: 320, h: 320 },
  { id: "tall", label: "Long strip", w: 320, h: 900 },
  { id: "banner", label: "Banner", w: 640, h: 240 },
] } as const;

/* ───────────── Level / slots / XP ───────────── */

/** number of showcase slots unlocked by level (first at 10, one more every 10 levels) */
export function showcaseSlotsForLevel(level: number): number {
  return Math.max(0, Math.floor(level / 10));
}

/** XP needed to go from `level` to `level + 1` */
export function xpForNextLevel(level: number): number {
  return 100 * (Math.floor(level / 10) + 1);
}

/** total XP required to reach `level` from 0 */
export function totalXpForLevel(level: number): number {
  let xp = 0;
  for (let l = 0; l < level; l++) xp += xpForNextLevel(l);
  return xp;
}

export function levelForXp(xp: number): number {
  let level = 0;
  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level++;
  }
  return level;
}

/** Steam level badge colour ring by level band (matches the profile level circle palette) */
export function levelColor(level: number): string {
  const band = Math.floor(level / 10) % 10;
  return ["#9b9b9b", "#c02942", "#d95b43", "#fecc23", "#467a3c", "#4e8ddb", "#7652c9", "#c252c9", "#542437", "#997c52"][band];
}

/** Points-shop cost of a showcase at a given tier, optionally as an extra (non-level) slot */
export function showcasePointCost(tier: number, extraSlot: boolean): number {
  return (extraSlot ? POINTS.extraShowcaseSlot : 0) + Math.max(0, tier - 1) * POINTS.showcaseUpgrade;
}
