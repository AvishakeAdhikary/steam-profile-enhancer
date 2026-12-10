# Steam Profile Enhancer (SPE)

A free, local-first suite for making Steam profile showcases. Files are processed in your browser and never uploaded. There are no accounts, watermarks or daily limits. It is a static Next.js site hosted on GitHub Pages and works offline after the first visit.

**Live site:** https://avishakeadhikary.github.io/steam-profile-enhancer/ · **Docs:** [wiki](https://github.com/AvishakeAdhikary/steam-profile-enhancer/wiki)

## Tools

| Group | Routes |
|---|---|
| **Showcase** | `/workshop` (tiers 1–3, showcase A + B; span, rows, cells, long, squares and strip modes), `/artwork`, `/featured`, `/screenshot`, `/video-showcase`, `/guide-cover` |
| **Design** | `/designer` (layers, 22 text styles, 16 particle effects, 44 looks, frames, chroma key, mask brush, AI cut-out, still animation, 16 templates, export to all layouts at once), `/character`, `/background` (cuts a 1920px background into aligned showcases and an avatar), `/remove-bg` (AI background removal for images, GIFs and video), `/depth` (AI depth map → 3D parallax GIF/MP4, depth PNG, point cloud) |
| **Profile** | `/preview` (every showcase type; PNG and MP4/WebM export; optional import from Steam), `/planner` (level, XP, points, slots), `/avatar` |
| **Text** | `/text/info-box`, `/text/center`, `/text/name`, `/text/about`, `/text/art`, `/text/guide`, `/text/achievement-word` |
| **Media** | `/convert` (to GIF, MP4, WebM, APNG, WebP, PNG, JPG, frames or a sprite sheet), `/optimizer`, `/loop`, `/hexfix`, `/upscale` (classic filters or on-device AI) |
| **Library** | `/library` (projects, `.spe` import and export), `/kit` (whole profile in one ZIP), `/backgrounds` (Points Shop browser), `/gallery` (community designs), `/uploader` (browser extension and drop-a-zip queue), `/connect` (profile import setup), `/guide`, `/settings` |

**Inputs:** MP4, MOV, WebM, MKV, AVI, WMV, FLV, MPEG, TS, 3GP, OGV, GIF, APNG, WebP, AVIF, PNG, JPG, BMP, ICO, SVG, TIFF, HEIC and PSD. The real format is detected from the file's bytes; uncommon codecs are decoded with ffmpeg.wasm.

**Outputs:** GIF, PNG or JPG for Steam. Each file is fitted to its size budget (5 MB, or 2 MB for guide covers) and hex-fixed so GIFs stay animated. Parts of one showcase stay frame-synced.

**Rendering:** WebGL2 when a hardware GPU is available, otherwise Canvas 2D on the CPU. You can override this in Settings or with `?engine=cpu` / `?engine=gpu`.

**On-device AI:** background removal (MODNet, ISNet, ISNet anime), upscaling (APISR anime, Swin2SR photo) and depth (Depth Anything V2) run in your browser with ONNX Runtime Web: WebGPU when available, otherwise WebAssembly. A model downloads from Hugging Face the first time you use it (6–176 MB, size shown first) and is cached; manage or delete models in Settings. Images never leave your device.

**Accessibility:** every route passes an axe-core WCAG 2.2 AA audit (`tests/e2e/a11y.spec.ts`). Everything works from the keyboard: Tab to the "skip to content" link, Ctrl+K for the command palette, `?` for all shortcuts, `~` for the terminal. Animations follow your reduced-motion setting.

**ZIP names:** each ZIP is called `<project>_<kind>_<YYYY-MM-DD>.zip`. Inside, folders are numbered in upload order, for example `01_workshop-A_tier3/01_workshop-A_row1_part1.gif`, alongside a `00_README.txt` with upload steps.

## Develop

```sh
npm install          # also copies ffmpeg + ONNX Runtime into public/, packs the extension and proxy, builds the gallery
npm run dev
npm run typecheck
npm test             # Vitest unit tests
npm run build        # static export into out/
npm run test:e2e     # Playwright against out/ (GPU + forced-CPU projects, axe audit, extension)
SPE_AI_E2E=1 npx playwright test tests/e2e/ai.spec.ts   # also run the AI models (downloads ~150 MB)
npm run assets       # regenerate social cards (public/og), homepage art (public/home) and PNG icons
```

### Search and sharing

Every tool page has its own title, description, canonical URL, 1200×630 social card and schema.org data (`src/lib/seo.ts`), plus a short "about this tool" section with related tools. The build also writes `sitemap.xml`, `robots.txt` and `llms.txt`. To verify the site in Google Search Console or Bing Webmaster Tools with the HTML-tag method, add the token as a repository variable named `GOOGLE_SITE_VERIFICATION` or `BING_SITE_VERIFICATION` and redeploy.

To build for a GitHub Pages project site, set the base path. The deploy workflow does this automatically from the repository name:

```sh
NEXT_PUBLIC_BASE_PATH=/steam-profile-enhancer npm run build
node scripts/serve-out.mjs   # http://localhost:4173/steam-profile-enhancer/
```

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main` or `master`. It typechecks, runs the unit tests, builds, and publishes `out/` to GitHub Pages. In the repository settings, set **Settings → Pages → Source** to **GitHub Actions**.

## Uploader extension

`extension/` is a small Manifest V3 extension for Chrome, Edge and Firefox. Exporters get a **send to uploader** button, and the `/uploader` page takes a dropped kit zip or loose images to queue by hand. On Steam's upload page the extension attaches each file in order, fills in the title and sets the hidden fields for long artwork. You tick Steam's agreement and press Save yourself (auto-save is opt-in). It also reads public Steam profile pages and the Points Shop for the site (logged out, nothing else), so profile import works without a proxy.

The build packs two zips, because Chrome rejects `background.scripts` in MV3 and Firefox has no MV3 service workers: `public/downloads/spe-uploader-chrome.zip` (from `manifest.json`) and `spe-uploader-firefox.zip` (with `manifest.firefox.json` merged in).

> **Workshop and screenshot uploads:** since 2 December 2026 Steam reportedly saves everything sent from its upload page as Artwork, so the old `consumer_app_id=480` / `file_type` values no longer make Workshop items or screenshots. The site and the extension say so before you upload. Artwork and Featured Artwork are unaffected.

## Community gallery

Entries live in `gallery/<slug>/` (`entry.json`, `project.spe`, optional preview) and are published at build time by `scripts/build-gallery.mjs`, which also validates them (`npm run gallery:check`). People share from **Gallery → share yours**, which makes a submission zip and opens the GitHub issue form. Adding the `gallery:approved` label to the issue makes `.github/workflows/gallery.yml` unpack and validate the zip and open a pull request. See [gallery/README.md](gallery/README.md).

## Optional proxy

Static sites can't read Steam pages, the Points Shop or the Steam Web API, because those don't send CORS headers (Steam's image CDNs do, so media loads directly). The SPE extension covers profile import and the Points Shop. `proxy/` is a small Cloudflare Worker for people who can't install extensions, and for the achievement word planner (it keeps the Steam API key server-side). The build also writes it as one plain-JavaScript file, `public/downloads/spe-proxy.js`, so the `/connect` page can walk anyone through pasting it into Cloudflare's dashboard without a command line. See [proxy/README.md](proxy/README.md). Every other tool works without it.

## Layout

```
src/app/            one thin page per route
src/components/     ui/, shell/, studio/ (shared editor), steam/ (Steam-styled previews), tools/
src/engine/         decode, scene + renderer (GL / 2D), encoders, fit, hexfix, zip
src/lib/steam/      specs (all Steam dimensions and limits), layout, naming, bbcode, profile painter
src/engine/ai/      ONNX models, worker, tiling, matting, depth parallax
extension/          SPE Uploader browser extension
gallery/            community gallery entries
proxy/              optional Cloudflare Worker
tests/              unit/, e2e/, fixtures/
```
