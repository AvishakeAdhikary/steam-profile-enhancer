// Zips extension/ into public/downloads/spe-uploader.zip so the site can offer it for download.
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync } from "fflate";

const root = new URL("../extension/", import.meta.url);
const dir = root.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const files = {};
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (!n.startsWith(".") && !n.endsWith(".md")) files[relative(dir, p).replaceAll("\\", "/")] = [readFileSync(p), { mtime: new Date("2026-01-01") }];
  }
};
walk(dir);
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const out = new URL("../public/downloads/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(out, { recursive: true });
const zip = zipSync(files, { level: 9 });
writeFileSync(join(out, "spe-uploader.zip"), zip);
writeFileSync(join(out, "spe-uploader.json"), JSON.stringify({ version: manifest.version, bytes: zip.length, files: Object.keys(files).length }));
console.log(`spe-uploader ${manifest.version}: ${Object.keys(files).length} files, ${(zip.length / 1024).toFixed(1)} KB`);
