// Community gallery: validates gallery/<slug>/ entries and publishes them to public/gallery/.
//   node scripts/build-gallery.mjs           validate + write public/gallery/{index.json,<slug>/…}
//   node scripts/build-gallery.mjs --check   validate only (CI on pull requests); exits 1 on errors
//   node scripts/build-gallery.mjs --check gallery/my-entry   validate one folder
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { strFromU8, unzipSync } from "fflate";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const SRC = join(ROOT, "gallery");
const OUT = join(ROOT, "public", "gallery");

export const PROJECT_TOOLS = ["designer", "character", "workshop", "artwork", "featured", "screenshot", "video-showcase", "guide-cover"];
export const LICENSES = ["CC0-1.0", "CC-BY-4.0"];
const MAX_SPE = 15 * 1024 * 1024;
const MAX_PREVIEW = 4 * 1024 * 1024;
const BLOB_TYPES = /^(image\/(gif|png|jpeg|webp|avif|apng|svg\+xml)|video\/(mp4|webm|quicktime))$/;

const sniff = (b) => {
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "gif";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
};
const isStr = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.length <= max;
// no markup or control characters in anything we render
const clean = (v) => typeof v === "string" && !/[<>\u0000-\u001f\u007f]/.test(v);

/** Validates one entry folder. Returns { entry, spe, preview, errors }. */
export function validateEntry(dir) {
  const slug = basename(dir);
  const errors = [];
  const err = (m) => errors.push(`${slug}: ${m}`);
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(slug)) err("folder name must be 2–48 characters of a–z, 0–9 and -");
  const allowed = new Set(["entry.json", "project.spe", "preview.gif", "preview.png", "preview.jpg", "preview.webp"]);
  for (const f of readdirSync(dir)) if (!allowed.has(f)) err(`unexpected file "${f}"`);

  let entry = null;
  try {
    entry = JSON.parse(readFileSync(join(dir, "entry.json"), "utf8"));
  } catch (e) {
    err(`entry.json is missing or not valid JSON (${e.message})`);
    return { entry: null, spe: null, preview: null, errors };
  }
  const known = new Set(["title", "author", "tool", "tags", "description", "license", "added", "source"]);
  for (const k of Object.keys(entry)) if (!known.has(k)) err(`unknown field "${k}"`);
  if (!isStr(entry.title, 3, 60) || !clean(entry.title)) err("title: 3–60 characters, no < >");
  if (!isStr(entry.author, 1, 39) || !/^[A-Za-z0-9][A-Za-z0-9 _.-]*$/.test(entry.author)) err("author: 1–39 characters (letters, digits, space, _ . -)");
  if (!PROJECT_TOOLS.includes(entry.tool)) err(`tool must be one of ${PROJECT_TOOLS.join(", ")}`);
  if (!Array.isArray(entry.tags) || entry.tags.length > 6 || entry.tags.some((t) => typeof t !== "string" || !/^[a-z0-9][a-z0-9-]{0,19}$/.test(t))) err("tags: up to 6, each 1–20 characters of a–z, 0–9 and -");
  if (entry.description !== undefined && (!isStr(entry.description, 0, 280) || !clean(entry.description))) err("description: up to 280 characters, no < >");
  if (!LICENSES.includes(entry.license)) err(`license must be ${LICENSES.join(" or ")}`);
  if (typeof entry.added !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.added)) err("added: a date like 2026-12-10");
  if (entry.source !== undefined && (typeof entry.source !== "string" || !/^https:\/\/github\.com\/[^\s<>]+$/.test(entry.source))) err("source: a https://github.com/… link (e.g. the submission issue)");

  // the project file
  const speP = join(dir, "project.spe");
  let spe = null;
  let thumb = null;
  if (!existsSync(speP)) err("project.spe is missing");
  else if (statSync(speP).size > MAX_SPE) err(`project.spe is over ${MAX_SPE / 1024 / 1024} MB`);
  else {
    spe = readFileSync(speP);
    try {
      const files = unzipSync(new Uint8Array(spe));
      const names = Object.keys(files);
      const bad = names.filter((n) => n !== "project.json" && !/^blobs\/[A-Za-z0-9_.-]+$/.test(n));
      if (bad.length) err(`project.spe has unexpected files: ${bad.slice(0, 3).join(", ")}`);
      const json = JSON.parse(strFromU8(files["project.json"]));
      if (json.format !== "spe" || json.version !== 1) err("project.spe: not an SPE v1 project");
      const p = json.project ?? {};
      if (entry.tool && p.tool !== entry.tool) err(`project.spe was made in "${p.tool}" but entry.json says "${entry.tool}"`);
      if (!p.state || typeof p.state !== "object") err("project.spe has no project state");
      for (const [k, t] of Object.entries(json.types ?? {})) if (t && !BLOB_TYPES.test(t)) err(`project.spe holds a ${t} file (${k}); only images and video are allowed`);
      for (const m of Object.values(p.media ?? {})) if (!files[`blobs/${m.key}`]) err(`project.spe is missing media "${m.name}"`);
      if (p.thumb && files[`blobs/${p.thumb}`]) thumb = files[`blobs/${p.thumb}`];
    } catch (e) {
      err(`project.spe can't be read (${e.message})`);
    }
  }

  // preview: a file of its own, else the project's thumbnail
  let preview = null;
  const pf = ["preview.gif", "preview.webp", "preview.png", "preview.jpg"].find((f) => existsSync(join(dir, f)));
  if (pf) {
    const b = readFileSync(join(dir, pf));
    const kind = sniff(b);
    if (b.length > MAX_PREVIEW) err(`${pf} is over ${MAX_PREVIEW / 1024 / 1024} MB`);
    else if (!kind || pf !== `preview.${kind}`) err(`${pf} isn't a real ${pf.split(".")[1].toUpperCase()} file`);
    else preview = { bytes: b, ext: kind };
  } else if (thumb && sniff(thumb)) preview = { bytes: Buffer.from(thumb), ext: sniff(thumb) };
  else err("no preview: add preview.gif/png/webp/jpg, or save the project with a thumbnail");

  return { entry, spe, preview, errors };
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes("--check");
  const only = args.filter((a) => !a.startsWith("--")).map((a) => resolve(a));
  if (!existsSync(SRC)) {
    if (!check) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, "index.json"), JSON.stringify({ version: 1, entries: [] }));
    }
    return;
  }
  const dirs = only.length ? only : readdirSync(SRC).map((d) => join(SRC, d)).filter((d) => statSync(d).isDirectory());
  const results = dirs.map(validateEntry);
  const errors = results.flatMap((r) => r.errors);
  if (errors.length) {
    console.error(`gallery: ${errors.length} problem${errors.length === 1 ? "" : "s"}\n` + errors.map((e) => `  - ${e}`).join("\n"));
    if (check) process.exit(1);
  }
  if (check) {
    console.log(`gallery: ${results.length} entr${results.length === 1 ? "y" : "ies"} OK`);
    return;
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const entries = [];
  results.forEach((r, i) => {
    if (r.errors.length) return; // skip broken entries, never break the build
    const slug = basename(dirs[i]);
    mkdirSync(join(OUT, slug), { recursive: true });
    writeFileSync(join(OUT, slug, "project.spe"), r.spe);
    writeFileSync(join(OUT, slug, `preview.${r.preview.ext}`), r.preview.bytes);
    const { title, author, tool, tags, description = "", license, added, source } = r.entry;
    entries.push({ slug, title, author, tool, tags, description, license, added, source, preview: `${slug}/preview.${r.preview.ext}`, spe: `${slug}/project.spe`, bytes: r.spe.length, animated: r.preview.ext === "gif" || r.preview.ext === "webp" });
  });
  entries.sort((a, b) => b.added.localeCompare(a.added) || a.title.localeCompare(b.title));
  writeFileSync(join(OUT, "index.json"), JSON.stringify({ version: 1, entries }));
  console.log(`gallery: ${entries.length} entr${entries.length === 1 ? "y" : "ies"} published`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
