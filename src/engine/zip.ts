import { zip, type Zippable } from "fflate";
import { archiveName, folderName, sliceFileName, type ShowcaseNameParts } from "@/lib/steam/naming";
import type { ExportedFile } from "./export";

export interface ZipShowcase {
  parts: ShowcaseNameParts;
  files: ExportedFile[];
  rows?: number;
  /** extra notes for the README */
  notes?: string[];
}

export interface ZipExtra {
  path: string;
  data: Uint8Array | string;
}

const enc = new TextEncoder();

function uploadSteps(sc: ZipShowcase): string[] {
  const s = sc.parts.showcase;
  if (s.startsWith("workshop"))
    return [
      "Upload each file as a Workshop item (Artwork upload page → type: Workshop / via helper extension), in file-name order.",
      "Edit Profile → Featured Showcase → My Workshop Showcase → pick the items in the same order (left→right, top→bottom).",
      sc.parts.tier && sc.parts.tier > 1 ? `This showcase uses tier ${sc.parts.tier} (${sc.parts.tier} rows) — upgrade it in the Points Shop if needed.` : "",
    ].filter(Boolean);
  if (s === "artwork" || s === "screenshot" || s === "video")
    return ["Upload 01 (main, 506px) first, then 02 (side, 100px).", `Edit Profile → Featured Showcase → ${s === "artwork" ? "Artwork" : s === "screenshot" ? "Screenshot" : "Video"} Showcase → choose main then side.`];
  if (s === "featured") return ["Upload the file as Artwork.", "Edit Profile → Featured Showcase → Featured Artwork Showcase → choose it."];
  if (s.startsWith("guide")) return ["Use the image as your guide's preview image (≤ 2 MB).", "Edit Profile → Featured Showcase → Favorite Guide → choose the guide."];
  return [];
}

export function buildReadme(project: string, showcases: ZipShowcase[], extraNotes: string[] = []): string {
  const lines: string[] = [];
  lines.push(`Steam Profile Enhancer — ${project}`);
  lines.push(`Generated ${new Date().toISOString()}`);
  lines.push("");
  lines.push("Files are numbered in UPLOAD ORDER. Folders are numbered in PROFILE ORDER (top → bottom).");
  lines.push("Animated files already end with the 0x21 byte Steam needs to keep them animated.");
  lines.push("");
  showcases.forEach((sc, i) => {
    lines.push(`── ${folderName(i + 1, sc.parts)} ──`);
    for (const f of sc.files) {
      const kb = (f.bytes.length / 1024).toFixed(0);
      lines.push(`  ${sliceFileName(f.slice, sc.parts, f.ext, sc.rows)}   ${f.width}×${f.height}  ${f.frames > 1 ? `${f.frames} frames  ` : ""}${kb} KB${f.overBudget ? "  ⚠ over 5 MB" : ""}`);
    }
    for (const s of uploadSteps(sc)) lines.push(`  • ${s}`);
    for (const n of sc.notes ?? []) lines.push(`  • ${n}`);
    lines.push("");
  });
  if (extraNotes.length) {
    lines.push("Notes:");
    extraNotes.forEach((n) => lines.push(`  • ${n}`));
    lines.push("");
  }
  lines.push("Upload guide: open the app → Guide (it is kept up to date with Steam's upload changes).");
  return lines.join("\n");
}

/** Single-showcase exports put files directly in one folder; kits nest numbered folders. */
export async function buildZip(project: string, showcases: ZipShowcase[], extras: ZipExtra[] = [], opts: { single?: boolean; notes?: string[]; kind?: string } = {}): Promise<{ blob: Blob; name: string }> {
  const tree: Zippable = {};
  const put = (path: string, data: Uint8Array) => {
    tree[path] = [data, { level: 0 }]; // media is already compressed; store
  };
  showcases.forEach((sc, i) => {
    const folder = opts.single && showcases.length === 1 ? "" : `${folderName(i + 1, sc.parts)}/`;
    for (const f of sc.files) put(folder + sliceFileName(f.slice, sc.parts, f.ext, sc.rows), f.bytes);
  });
  for (const e of extras) put(e.path, typeof e.data === "string" ? enc.encode(e.data) : e.data);
  tree["00_README.txt"] = [enc.encode(buildReadme(project, showcases, opts.notes)), { level: 6 }];
  const data = await new Promise<Uint8Array>((res, rej) => zip(tree, { level: 0 }, (err, out) => (err ? rej(err) : res(out))));
  return { blob: new Blob([data as BlobPart], { type: "application/zip" }), name: archiveName(project, opts.kind) };
}

/** Generic zip of named files (utility tools). */
export async function zipFiles(files: { name: string; data: Uint8Array }[], name: string): Promise<{ blob: Blob; name: string }> {
  const tree: Zippable = {};
  for (const f of files) {
    // keep duplicate names: "a.gif", "a (2).gif", …
    let n = f.name;
    for (let i = 2; tree[n]; i++) n = f.name.replace(/(\.[^.]+)?$/, ` (${i})$1`);
    tree[n] = [f.data, { level: 0 }];
  }
  const data = await new Promise<Uint8Array>((res, rej) => zip(tree, (err, out) => (err ? rej(err) : res(out))));
  return { blob: new Blob([data as BlobPart], { type: "application/zip" }), name };
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
