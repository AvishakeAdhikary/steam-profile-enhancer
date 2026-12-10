"use client";
import { strToU8, zip, type Zippable } from "fflate";
import { BASE_PATH } from "@/lib/base-path";
import { getBlob, type ProjectRecord } from "@/lib/idb";
import { exportSpe, importSpe } from "@/lib/spe-file";
import { slugify } from "@/lib/steam/naming";

/** Community gallery: entries live in the repo under gallery/<slug>/ and are published as static files. */

export const REPO = "AvishakeAdhikary/steam-profile-enhancer";
export const PROJECT_TOOLS = ["designer", "character", "workshop", "artwork", "featured", "screenshot", "video-showcase", "guide-cover"] as const;
export const LICENSES = [
  { value: "CC0-1.0", label: "CC0: anyone may use it, no credit needed" },
  { value: "CC-BY-4.0", label: "CC BY 4.0: anyone may use it, with credit" },
] as const;

export interface GalleryEntry {
  slug: string;
  title: string;
  author: string;
  tool: string;
  tags: string[];
  description: string;
  license: string;
  added: string;
  source?: string;
  preview: string;
  spe: string;
  bytes: number;
  animated: boolean;
}

export const galleryUrl = (path: string) => `${BASE_PATH}/gallery/${path}`;

export async function fetchGallery(): Promise<GalleryEntry[]> {
  const r = await fetch(galleryUrl("index.json"), { cache: "no-cache" });
  if (!r.ok) throw new Error(`gallery index: HTTP ${r.status}`);
  const j = (await r.json()) as { version: number; entries: GalleryEntry[] };
  return j.entries ?? [];
}

/** Downloads an entry's project into the library and returns the new project. */
export async function importEntry(e: GalleryEntry): Promise<ProjectRecord> {
  const r = await fetch(galleryUrl(e.spe));
  if (!r.ok) throw new Error(`download failed (HTTP ${r.status})`);
  return importSpe(await r.blob());
}

/** Searches title, author, tags and description; every word must match somewhere. */
export function matchEntry(e: GalleryEntry, q: string): boolean {
  const hay = `${e.title} ${e.author} ${e.tags.join(" ")} ${e.description} ${e.tool}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

export interface SubmissionMeta {
  title: string;
  author: string;
  tags: string[];
  description: string;
  license: string;
}

export function cleanTags(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(/[,\s]+/)
        .map((t) =>
          t
            .toLowerCase()
            .replace(/[^a-z0-9-]/g, "")
            .replace(/^-+/, "")
            .slice(0, 20),
        )
        .filter((t) => /^[a-z0-9]/.test(t)),
    ),
  ].slice(0, 6);
}

/** Problems that would make the gallery check reject the entry (same rules as scripts/build-gallery.mjs). */
export function submissionProblems(m: SubmissionMeta, p: ProjectRecord | null): string[] {
  const out: string[] = [];
  if (!p) out.push("pick a project from your library");
  else if (!(PROJECT_TOOLS as readonly string[]).includes(p.tool)) out.push(`projects from “${p.tool}” can't go in the gallery`);
  else if (!p.thumb) out.push("this project has no preview: open it and use “save to library” again");
  if (m.title.trim().length < 3 || m.title.length > 60 || /[<>]/.test(m.title)) out.push("title: 3–60 characters, no < >");
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,38}$/.test(m.author)) out.push("name: 1–39 letters, digits, spaces, _ . -");
  if (m.description.length > 280 || /[<>]/.test(m.description)) out.push("description: up to 280 characters, no < >");
  return out;
}

/** Builds the zip people attach to the submission issue: <slug>/{entry.json, project.spe, preview.png}. */
export async function buildSubmission(m: SubmissionMeta, p: ProjectRecord): Promise<{ blob: Blob; name: string; slug: string }> {
  const slug = slugify(m.title).slice(0, 48) || "entry";
  const entry = { title: m.title.trim(), author: m.author.trim(), tool: p.tool, tags: m.tags, description: m.description.trim(), license: m.license, added: new Date().toISOString().slice(0, 10) };
  const spe = new Uint8Array(await (await exportSpe(p)).arrayBuffer());
  const tree: Zippable = {
    [`${slug}/entry.json`]: strToU8(JSON.stringify(entry, null, 2) + "\n"),
    [`${slug}/project.spe`]: [spe, { level: 0 }],
  };
  const thumb = p.thumb ? await getBlob(p.thumb) : undefined;
  if (thumb && thumb.type === "image/png") tree[`${slug}/preview.png`] = [new Uint8Array(await thumb.arrayBuffer()), { level: 0 }];
  const data = await new Promise<Uint8Array>((res, rej) => zip(tree, (e, d) => (e ? rej(e) : res(d))));
  return { blob: new Blob([data as BlobPart], { type: "application/zip" }), name: `gallery_${slug}.zip`, slug };
}

/** A new-issue link with the submission form partly filled in. */
export function issueUrl(m: SubmissionMeta, tool: string): string {
  const q = new URLSearchParams({ template: "gallery.yml", title: `[gallery] ${m.title.trim()}`, "entry-tool": tool, "entry-tags": m.tags.join(", "), "entry-license": m.license === "CC-BY-4.0" ? "CC BY 4.0" : "CC0" });
  return `https://github.com/${REPO}/issues/new?${q}`;
}
