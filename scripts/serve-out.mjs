// Serves ./out under the GitHub Pages basePath, like Pages does (for e2e tests and local checks).
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "/steam-profile-enhancer";
const port = Number(process.env.PORT ?? 4173);
const root = join(process.cwd(), "out");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".woff2": "font/woff2", ".ico": "image/x-icon", ".png": "image/png" };

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (!url.pathname.startsWith(base)) {
    res.writeHead(302, { Location: base + "/" }).end();
    return;
  }
  let p = normalize(decodeURIComponent(url.pathname.slice(base.length) || "/")).replace(/^(\.\.[/\\])+/, "");
  let file = join(root, p);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404, { "Content-Type": types[".html"] });
    createReadStream(join(root, "404.html")).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
}).listen(port, () => console.log(`serving out/ at http://localhost:${port}${base}/`));
