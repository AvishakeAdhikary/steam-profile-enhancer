import type { Slice } from "./layout";

/**
 * Naming convention — every file starts with its upload order so it sorts correctly everywhere:
 *   <archive>: <project>_steam-kit_<YYYY-MM-DD>.zip
 *   <folder>:  NN_<showcase>[-<variant>][_tierN]/
 *   <file>:    NN_<showcase>[-<variant>]_<role-detail>.<ext>
 */

export function slugify(input: string, fallback = "untitled"): string {
  const s = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return s || fallback;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function isoDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function archiveName(project: string, kind = "steam-kit", d = new Date()): string {
  return `${slugify(project)}_${kind}_${isoDate(d)}.zip`;
}

export interface ShowcaseNameParts {
  /** e.g. "workshop", "artwork", "featured", "guide-cover" */
  showcase: string;
  /** e.g. "A" / "B" for the two workshop showcases */
  variant?: string;
  tier?: number;
}

export function showcaseLabel({ showcase, variant }: ShowcaseNameParts): string {
  return variant ? `${showcase}-${variant}` : showcase;
}

export function folderName(index: number, parts: ShowcaseNameParts): string {
  const tier = parts.tier && parts.showcase.startsWith("workshop") ? `_tier${parts.tier}` : "";
  return `${pad2(index)}_${showcaseLabel(parts)}${tier}`;
}

export function sliceFileName(slice: Slice, parts: ShowcaseNameParts, ext: string, rowCount = 1): string {
  const label = showcaseLabel(parts);
  let detail: string;
  if (slice.role === "part") detail = rowCount > 1 || parts.showcase.startsWith("workshop") ? `row${slice.row}_part${slice.col}` : `part${slice.col}`;
  else detail = slice.role.startsWith(label + "-") ? slice.role.slice(label.length + 1) : slice.role;
  return `${pad2(slice.order)}_${label}_${detail}.${ext.replace(/^\./, "")}`;
}

export function genericFileName(order: number, label: string, detail: string, ext: string): string {
  return `${pad2(order)}_${slugify(label)}${detail ? `_${detail}` : ""}.${ext.replace(/^\./, "")}`;
}

/** Strips any extension and appends a new one. */
export function withExt(name: string, ext: string): string {
  return name.replace(/\.[^./\\]+$/, "") + "." + ext.replace(/^\./, "");
}
