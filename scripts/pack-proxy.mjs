// Turns proxy/worker.ts into public/downloads/spe-proxy.js: one plain-JavaScript file people can paste
// into Cloudflare's dashboard editor (no Node, no wrangler). Its CORS default is this site's origin
// instead of "*", so a pasted Worker only serves SPE unless ALLOWED_ORIGINS says otherwise.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import ts from "typescript";

const toPath = (u) => u.pathname.replace(/^\/([A-Za-z]:)/, "$1");
const src = readFileSync(toPath(new URL("../proxy/worker.ts", import.meta.url)), "utf8");
const site = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://avishakeadhikary.github.io/steam-profile-enhancer").origin;
const { outputText } = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: false } });
const marker = 'env.ALLOWED_ORIGINS ?? "*"';
if (!outputText.includes(marker)) throw new Error(`pack-proxy: couldn't find ${marker} in worker.ts`);
const js = `// SPE proxy for Cloudflare Workers. Paste this whole file into the Worker editor and press Deploy.\n// Source: proxy/worker.ts in the Steam Profile Enhancer repository.\n` + outputText.replace(marker, `env.ALLOWED_ORIGINS ?? ${JSON.stringify(`${site},http://localhost:3000`)}`);
const out = toPath(new URL("../public/downloads/", import.meta.url));
mkdirSync(out, { recursive: true });
writeFileSync(out + "spe-proxy.js", js);
console.log(`spe-proxy.js: ${(js.length / 1024).toFixed(1)} KB, CORS default ${site}`);
