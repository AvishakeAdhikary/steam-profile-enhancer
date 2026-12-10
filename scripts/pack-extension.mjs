// Zips extension/ into the downloads the site offers:
//   public/downloads/spe-uploader-chrome.zip   Chrome, Edge, Brave, Opera (MV3 service worker)
//   public/downloads/spe-uploader-firefox.zip  Firefox (manifest.firefox.json merged in: event-page background, gecko id)
//   public/downloads/spe-uploader.zip          same as the Chrome zip, for links made before the split
// Chrome rejects "background.scripts" in MV3 and Firefox has no MV3 service workers, so one manifest can't serve both.
import { readdirSync, readFileSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { zipSync, strToU8 } from "fflate";

const toPath = (u) => u.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const dir = toPath(new URL("../extension/", import.meta.url));
const out = toPath(new URL("../public/downloads/", import.meta.url));
const mtime = new Date("2026-01-01");

const files = {};
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (!n.startsWith(".") && !n.endsWith(".md") && n !== "manifest.json" && n !== "manifest.firefox.json") files[relative(dir, p).replaceAll("\\", "/")] = [readFileSync(p), { mtime }];
  }
};
walk(dir);

const chrome = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const overlay = JSON.parse(readFileSync(join(dir, "manifest.firefox.json"), "utf8"));
delete overlay._comment;
const firefox = { ...chrome, ...overlay };

const pack = (manifest) => zipSync({ ...files, "manifest.json": [strToU8(JSON.stringify(manifest, null, 2) + "\n"), { mtime }] }, { level: 9 });
mkdirSync(out, { recursive: true });
const zc = pack(chrome);
const zf = pack(firefox);
writeFileSync(join(out, "spe-uploader-chrome.zip"), zc);
writeFileSync(join(out, "spe-uploader-firefox.zip"), zf);
writeFileSync(join(out, "spe-uploader.zip"), zc);
writeFileSync(join(out, "spe-uploader.json"), JSON.stringify({ version: chrome.version, bytes: zc.length, chromeBytes: zc.length, firefoxBytes: zf.length, files: Object.keys(files).length + 1 }));
console.log(`spe-uploader ${chrome.version}: chrome ${(zc.length / 1024).toFixed(1)} KB, firefox ${(zf.length / 1024).toFixed(1)} KB`);
