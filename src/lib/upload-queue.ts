/**
 * Turns files the user drops on the Uploader page (SPE kit zips, or loose GIF/PNG/JPG) into an
 * ordered upload list. Pure functions, so the rules are unit-tested.
 */
import { unzipSync } from "fflate";
import type { UploadMode } from "./extension";

export interface QueuedFile {
  key: string;
  /** path inside the zip (or the file name) */
  path: string;
  name: string;
  bytes: Uint8Array;
  type: string;
  width: number;
  height: number;
  /** showcase the folder/file name points to, e.g. "workshop-A", "artwork", "screenshot" */
  showcase: string;
  mode: UploadMode | null;
}

const MIME: Record<string, string> = { gif: "image/gif", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** Width × height from the file header (GIF, PNG, JPEG); 0×0 if unknown. */
export function imageSize(b: Uint8Array): { width: number; height: number } {
  if (b.length > 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const m = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC)
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: (b[i + 7] << 8) | b[i + 8], height: (b[i + 5] << 8) | b[i + 6] };
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) i += 2;
      else i += 2 + len;
    }
  }
  return { width: 0, height: 0 };
}

const ext = (p: string) => (p.split(".").pop() ?? "").toLowerCase();

/** Which showcase a kit path belongs to: the folder name if there is one ("01_workshop-A_tier3/…"), else the file name. */
export function showcaseFromPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  const src = (parts.length > 1 ? parts[parts.length - 2] : parts[0]).toLowerCase();
  const m = /^(?:\d+_)?([a-z]+(?:-[a-z]+)*?)(?:-([a-z]))?(?:_|$|\.)/.exec(src);
  if (!m) return "artwork";
  const base = m[1];
  const known = ["workshop", "artwork", "featured", "screenshot", "video-showcase", "guide-cover", "background", "avatar"];
  const hit = known.find((k) => base === k || base.startsWith(k));
  if (!hit) return "artwork";
  return m[2] && hit === "workshop" ? `workshop-${m[2].toUpperCase()}` : hit;
}

/** Steam upload route for a file. Null = can't go through the upload page (guide covers, avatars, backgrounds). */
export function modeFor(showcase: string, width: number, height: number): UploadMode | null {
  if (/^(guide-cover|avatar|background)/.test(showcase)) return null;
  if (showcase.startsWith("workshop")) return "workshop";
  const tall = width > 0 && height > width * 2;
  if (showcase === "screenshot") return tall ? "screenshot" : "artwork";
  return tall ? "artwork-long" : "artwork";
}

let seq = 0;
function entry(path: string, bytes: Uint8Array): QueuedFile | null {
  const e = ext(path);
  if (!MIME[e]) return null;
  const name = path.split("/").pop()!;
  // the kit's own preview image isn't something to upload
  if (/^00_preview\./i.test(name)) return null;
  const { width, height } = imageSize(bytes);
  const showcase = showcaseFromPath(path);
  return { key: `q${++seq}`, path, name, bytes, type: MIME[e], width, height, showcase, mode: modeFor(showcase, width, height) };
}

/** Natural sort, so "row1_part10" comes after "row1_part9" and numbered folders keep upload order. */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Reads dropped files: zips are opened, images kept, everything else reported as skipped. */
export async function readDropped(files: File[]): Promise<{ items: QueuedFile[]; skipped: string[] }> {
  const items: QueuedFile[] = [];
  const skipped: string[] = [];
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (ext(f.name) === "zip" || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
      let tree: Record<string, Uint8Array>;
      try {
        tree = unzipSync(bytes);
      } catch {
        skipped.push(`${f.name} (couldn't open the zip)`);
        continue;
      }
      const paths = Object.keys(tree)
        .filter((p) => !p.endsWith("/") && !p.startsWith("__MACOSX/"))
        .sort(naturalCompare);
      for (const p of paths) {
        const it = entry(p, tree[p]);
        if (it) items.push(it);
        else if (!/\.(txt|md|json)$/i.test(p) && !/00_preview\./i.test(p)) skipped.push(`${f.name}: ${p}`);
      }
    } else {
      const it = entry(f.name, bytes);
      if (it) items.push(it);
      else skipped.push(`${f.name} (Steam only takes GIF, PNG or JPG)`);
    }
  }
  return { items, skipped };
}
