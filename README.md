# Steam Profile Enhancer (SPE)

A free, local-first suite for making Steam profile showcases. Files are processed in your browser and never uploaded. There are no accounts, watermarks or daily limits. It is a static Next.js site hosted on GitHub Pages and works offline after the first visit.

**Live site:** https://avishakeadhikary.github.io/steam-profile-enhancer/ · **Docs:** [wiki](https://github.com/AvishakeAdhikary/steam-profile-enhancer/wiki)

## Tools

| Group | Routes |
|---|---|
| **Showcase** | `/workshop` (tiers 1–3, showcase A + B; span, rows, cells, long, squares and strip modes), `/artwork`, `/featured`, `/screenshot`, `/video-showcase`, `/guide-cover` |
| **Design** | `/designer` (layers, 22 text styles, 16 particle effects, 44 looks, frames, chroma key, mask brush, still animation, 16 templates, export to all layouts at once), `/character`, `/background` (cuts a 1920px background into aligned showcases and an avatar) |
| **Profile** | `/preview` (every showcase type; PNG and MP4/WebM export; optional import from Steam), `/planner` (level, XP, points, slots), `/avatar` |
| **Text** | `/text/info-box`, `/text/center`, `/text/name`, `/text/about`, `/text/art`, `/text/guide`, `/text/achievement-word` |
| **Media** | `/convert` (to GIF, MP4, WebM, APNG, WebP, PNG, JPG, frames or a sprite sheet), `/optimizer`, `/loop`, `/hexfix`, `/upscale` |
| **Library** | `/library` (projects, `.spe` import and export), `/kit` (whole profile in one ZIP), `/backgrounds` (Points Shop browser), `/guide`, `/settings` |

**Inputs:** MP4, MOV, WebM, MKV, AVI, WMV, FLV, MPEG, TS, 3GP, OGV, GIF, APNG, WebP, AVIF, PNG, JPG, BMP, ICO, SVG, TIFF, HEIC and PSD. The real format is detected from the file's bytes; uncommon codecs are decoded with ffmpeg.wasm.

**Outputs:** GIF, PNG or JPG for Steam. Each file is fitted to its size budget (5 MB, or 2 MB for guide covers) and hex-fixed so GIFs stay animated. Parts of one showcase stay frame-synced.

**Rendering:** WebGL2 when a hardware GPU is available, otherwise Canvas 2D on the CPU. You can override this in Settings or with `?engine=cpu` / `?engine=gpu`.

**ZIP names:** each ZIP is called `<project>_<kind>_<YYYY-MM-DD>.zip`. Inside, folders are numbered in upload order, for example `01_workshop-A_tier3/01_workshop-A_row1_part1.gif`, alongside a `00_README.txt` with upload steps.

## Develop

```sh
npm install          # also copies the ffmpeg core into public/ffmpeg
npm run dev
npm run typecheck
npm test             # Vitest unit tests
npm run build        # static export into out/
npm run test:e2e     # Playwright against out/ (GPU + forced-CPU projects)
```

To build for a GitHub Pages project site, set the base path. The deploy workflow does this automatically from the repository name:

```sh
NEXT_PUBLIC_BASE_PATH=/steam-profile-enhancer npm run build
node scripts/serve-out.mjs   # http://localhost:4173/steam-profile-enhancer/
```

## Deploy

`.github/workflows/deploy.yml` runs on every push to `main` or `master`. It typechecks, runs the unit tests, builds, and publishes `out/` to GitHub Pages. In the repository settings, set **Settings → Pages → Source** to **GitHub Actions**.

## Optional proxy

Static sites can't read Steam pages, the Points Shop or the Steam Web API, because those don't send CORS headers. `proxy/` contains a small Cloudflare Worker for profile import, the backgrounds browser, Steam CDN media and the achievement word planner. See [proxy/README.md](proxy/README.md). Every other tool works without it.

## Layout

```
src/app/            one thin page per route
src/components/     ui/, shell/, studio/ (shared editor), steam/ (Steam-styled previews), tools/
src/engine/         decode, scene + renderer (GL / 2D), encoders, fit, hexfix, zip
src/lib/steam/      specs (all Steam dimensions and limits), layout, naming, bbcode, profile painter
proxy/              optional Cloudflare Worker
tests/              unit/, e2e/, fixtures/
```
