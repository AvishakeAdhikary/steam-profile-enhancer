// Turns an approved gallery issue into gallery/<slug>/. Used by .github/workflows/gallery.yml.
//   ISSUE_BODY=… ISSUE_URL=… node scripts/gallery-intake.mjs
// Only zips attached to the issue on github.com are fetched. Nothing in the zip is ever executed.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { validateEntry } from "./build-gallery.mjs";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MAX_ZIP = 20 * 1024 * 1024;
const ALLOWED = new Set(["entry.json", "project.spe", "preview.gif", "preview.png", "preview.jpg", "preview.webp"]);

/** The first attached zip in the issue body (GitHub's attachment hosts only). */
export function findAttachment(body) {
  const m = String(body ?? "").match(/https:\/\/github\.com\/(?:user-attachments\/files\/\d+|[\w.-]+\/[\w.-]+\/files\/\d+)\/[^\s)\]"'<>]+\.zip/i);
  return m ? m[0] : null;
}

export function slugFrom(title, taken) {
  const base =
    String(title ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 44) || "entry";
  let s = base.length < 2 ? `${base}-x` : base;
  for (let i = 2; taken(s); i++) s = `${base}-${i}`;
  return s;
}

/** Picks the entry files out of the zip: either at the top level or inside one folder. */
export function extract(zipBytes) {
  const files = unzipSync(zipBytes);
  const out = {};
  for (const [path, data] of Object.entries(files)) {
    if (path.endsWith("/")) continue;
    const parts = path.split("/");
    if (parts[0] === "__MACOSX" || parts.at(-1).startsWith("._")) continue;
    if (parts.length > 2 || parts.some((p) => p === ".." || p === "")) throw new Error(`unexpected path in zip: ${path}`);
    const name = parts.at(-1);
    if (name.startsWith(".")) continue;
    if (!ALLOWED.has(name)) throw new Error(`unexpected file in zip: ${name}`);
    if (out[name]) throw new Error(`zip holds two ${name} files`);
    out[name] = data;
  }
  if (!out["entry.json"] || !out["project.spe"]) throw new Error("the zip needs entry.json and project.spe (use “share yours” in the gallery to make it)");
  return out;
}

async function main() {
  const out = (k, v) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${k}<<__EOF__\n${v}\n__EOF__\n`);
  const fail = (msg) => {
    console.error(msg);
    out("error", msg);
    process.exit(1);
  };
  const url = findAttachment(process.env.ISSUE_BODY);
  if (!url) fail("No submission zip found. Drag the gallery_….zip file into the issue and wait for the link to appear.");
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) fail(`Couldn't download the attachment (HTTP ${res.status}).`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_ZIP) fail("The zip is over 20 MB.");
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_ZIP) fail("The zip is over 20 MB.");

  let files;
  try {
    files = extract(bytes);
  } catch (e) {
    fail(`The zip can't be used: ${e.message}`);
  }
  let entry;
  try {
    entry = JSON.parse(new TextDecoder().decode(files["entry.json"]));
  } catch {
    fail("entry.json in the zip isn't valid JSON.");
  }
  if (process.env.ISSUE_URL) entry.source = process.env.ISSUE_URL;
  files["entry.json"] = new TextEncoder().encode(JSON.stringify(entry, null, 2) + "\n");

  const slug = slugFrom(entry.title, (s) => existsSync(join(ROOT, "gallery", s)));
  const dir = join(ROOT, "gallery", slug);
  mkdirSync(dir, { recursive: true });
  for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, name), data);
  const { errors } = validateEntry(dir);
  if (errors.length) {
    rmSync(dir, { recursive: true, force: true });
    fail(`The entry didn't pass the gallery check:\n${errors.map((e) => `- ${e.replace(`${slug}: `, "")}`).join("\n")}`);
  }
  out("slug", slug);
  out("title", JSON.parse(readFileSync(join(dir, "entry.json"), "utf8")).title);
  console.log(`gallery/${slug} ready`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
