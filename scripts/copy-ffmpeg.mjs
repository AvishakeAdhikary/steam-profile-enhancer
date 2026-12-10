// Copies the ffmpeg.wasm single-thread core + the @ffmpeg/ffmpeg ESM worker into public/ffmpeg
// so they are served same-origin from GitHub Pages (no COOP/COEP, no CDN).
import { cpSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "public", "ffmpeg");
const core = join(root, "node_modules", "@ffmpeg", "core", "dist", "esm");
const lib = join(root, "node_modules", "@ffmpeg", "ffmpeg", "dist", "esm");

if (!existsSync(core) || !existsSync(lib)) {
  console.warn("[copy-ffmpeg] @ffmpeg packages not installed; skipping");
  process.exit(0);
}
mkdirSync(join(out, "core"), { recursive: true });
for (const f of ["ffmpeg-core.js", "ffmpeg-core.wasm"]) cpSync(join(core, f), join(out, "core", f));
// the whole ESM build is served statically and imported at runtime (kept out of the bundle)
for (const f of readdirSync(lib).filter((f) => f.endsWith(".js"))) cpSync(join(lib, f), join(out, f));
console.log("[copy-ffmpeg] copied ffmpeg core + worker to public/ffmpeg");
