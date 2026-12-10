import { FEATURED, GUIDE, SPLIT, WORKSHOP, type WorkshopTier } from "./specs";

/** One output file cut from the composed canvas. Coordinates are in canvas (source) pixels. */
export interface Slice {
  id: string;
  /** 1-based upload order inside its showcase */
  order: number;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
  /** semantic role used for naming: part / main / side / featured / cover / … */
  role: string;
}

export interface ShowcaseLayout {
  kind: LayoutKind;
  /** full canvas the scene is rendered into */
  width: number;
  height: number;
  slices: Slice[];
  /** display px per canvas px on the real profile */
  displayScale: number;
}

export type LayoutKind = "workshop" | "squares" | "artwork" | "screenshot" | "video" | "featured" | "guide" | "custom";

export interface WorkshopLayoutOptions {
  tier: WorkshopTier;
  /** height of each part in source px */
  partHeight: number;
  /** hide image content behind Steam's 4px gaps so the picture reads continuous on the profile */
  gapAware: boolean;
}

/** Steam gap & margin converted to source pixels */
export const WORKSHOP_SRC = {
  margin: WORKSHOP.margin / WORKSHOP.scale, // ≈2.45
  gap: WORKSHOP.gapDisplay / WORKSHOP.scale, // ≈4.9
};

export function workshopLayout({ tier, partHeight, gapAware }: WorkshopLayoutOptions): ShowcaseLayout {
  const rows = tier;
  const cols = WORKSHOP.cols;
  const w = WORKSHOP.partWidth;
  const h = Math.max(1, Math.round(partHeight));
  const m = gapAware ? WORKSHOP_SRC.margin : 0;
  const g = gapAware ? WORKSHOP_SRC.gap : 0;
  const width = Math.round(2 * m + cols * w + (cols - 1) * g);
  const height = Math.round(2 * m + rows * h + (rows - 1) * g);
  const slices: Slice[] = [];
  let order = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      slices.push({
        id: `r${r + 1}c${c + 1}`,
        order: order++,
        x: Math.round(m + c * (w + g)),
        y: Math.round(m + r * (h + g)),
        w,
        h,
        row: r + 1,
        col: c + 1,
        role: "part",
      });
    }
  }
  return { kind: "workshop", width, height, slices, displayScale: WORKSHOP.scale };
}

/** Workshop "squares": a strip of 150×150 tiles per row. */
export function squaresLayout(tier: WorkshopTier, gapAware: boolean): ShowcaseLayout {
  return { ...workshopLayout({ tier, partHeight: WORKSHOP.partWidth, gapAware }), kind: "squares" };
}

export interface SplitLayoutOptions {
  kind: "artwork" | "screenshot" | "video";
  height: number;
  gapAware: boolean;
  /** "shorten right image": side column height as a fraction of main */
  sideHeightRatio?: number;
}

export function splitLayout({ kind, height, gapAware, sideHeightRatio = 1 }: SplitLayoutOptions): ShowcaseLayout {
  const h = Math.max(1, Math.round(height));
  const gap = gapAware ? SPLIT.gap : 0;
  const width = SPLIT.mainWidth + gap + SPLIT.sideWidth;
  const sideH = Math.max(1, Math.round(h * Math.min(1, Math.max(0.1, sideHeightRatio))));
  return {
    kind,
    width,
    height: h,
    displayScale: 1,
    slices: [
      { id: "main", order: 1, x: 0, y: 0, w: SPLIT.mainWidth, h, row: 1, col: 1, role: "main-506" },
      { id: "side", order: 2, x: SPLIT.mainWidth + gap, y: 0, w: SPLIT.sideWidth, h: sideH, row: 1, col: 2, role: "side-100" },
    ],
  };
}

export function featuredLayout(height: number): ShowcaseLayout {
  const h = Math.max(1, Math.round(height));
  return {
    kind: "featured",
    width: FEATURED.width,
    height: h,
    displayScale: 1,
    slices: [{ id: "featured", order: 1, x: 0, y: 0, w: FEATURED.width, h, row: 1, col: 1, role: "featured-630" }],
  };
}

export function guideLayout(presetId: string, custom?: { w: number; h: number }): ShowcaseLayout {
  const p = GUIDE.presets.find((x) => x.id === presetId) ?? GUIDE.presets[0];
  const w = custom?.w ?? p.w;
  const h = custom?.h ?? p.h;
  return {
    kind: "guide",
    width: w,
    height: h,
    displayScale: GUIDE.displayWidth / w,
    slices: [{ id: "cover", order: 1, x: 0, y: 0, w, h, row: 1, col: 1, role: "cover" }],
  };
}

export function singleLayout(w: number, h: number): ShowcaseLayout {
  return { kind: "custom", width: w, height: h, displayScale: 1, slices: [{ id: "image", order: 1, x: 0, y: 0, w, h, row: 1, col: 1, role: "image" }] };
}

/** Height that preserves a source's aspect ratio when it spans the full layout width. */
export function autoHeightForWidth(srcW: number, srcH: number, canvasW: number): number {
  if (!srcW || !srcH) return canvasW;
  return Math.round((srcH / srcW) * canvasW);
}

/** For workshop: part height so a source spanning all rows keeps its aspect. */
export function workshopAutoPartHeight(srcW: number, srcH: number, tier: WorkshopTier, gapAware: boolean): number {
  const probe = workshopLayout({ tier, partHeight: 100, gapAware });
  const totalH = autoHeightForWidth(srcW, srcH, probe.width);
  const m = gapAware ? WORKSHOP_SRC.margin : 0;
  const g = gapAware ? WORKSHOP_SRC.gap : 0;
  return Math.max(16, Math.round((totalH - 2 * m - (tier - 1) * g) / tier));
}
