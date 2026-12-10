#!/usr/bin/env node
/**
 * Generates the committed marketing assets:
 *   public/home/*.webp   art used by the homepage previews
 *   public/og/*.jpg      1200×630 social cards (one per tool + home)
 *   public/icon-*.png    PNG app icons (PWA install, Apple touch icon)
 *
 * Run it after changing tool titles or the art: `npm run assets`.
 * It needs the gallery to be built first (`node scripts/build-gallery.mjs`).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const pub = (...p) => path.join(root, "public", ...p);
await mkdir(pub("home"), { recursive: true });
await mkdir(pub("og"), { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/* ───────── original art (SVG → WebP) ───────── */

function stars(n, w, h, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => `<circle cx="${(rnd() * w).toFixed(1)}" cy="${(rnd() * h).toFixed(1)}" r="${(rnd() * 1.6 + 0.3).toFixed(2)}" fill="#fff" opacity="${(rnd() * 0.7 + 0.3).toFixed(2)}"/>`).join("");
}

const synth = (w = 1280, h = 720) => {
  const horizon = h * 0.62;
  const lines = [];
  for (let i = 1; i < 14; i++) {
    const y = horizon + Math.pow(i / 13, 2.2) * (h - horizon);
    lines.push(`<line x1="0" x2="${w}" y1="${y}" y2="${y}" stroke="#ff4fd8" stroke-opacity="${0.25 + i / 20}" stroke-width="${1 + i / 6}"/>`);
  }
  for (let i = -18; i <= 18; i++) lines.push(`<line x1="${w / 2 + i * 26}" y1="${horizon}" x2="${w / 2 + i * 190}" y2="${h}" stroke="#ff4fd8" stroke-opacity=".55" stroke-width="1.6"/>`);
  const sunR = h * 0.27;
  const bands = Array.from({ length: 7 }, (_, i) => `<rect x="0" y="${horizon - sunR * 0.62 + i * sunR * 0.11}" width="${w}" height="${2 + i * 2.4}" fill="#1a0533"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0225"/><stop offset=".55" stop-color="#3b0a63"/><stop offset="1" stop-color="#ff3d81"/></linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe46b"/><stop offset=".6" stop-color="#ff7a3d"/><stop offset="1" stop-color="#ff2f8f"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0533"/><stop offset="1" stop-color="#05010f"/></linearGradient>
    <clipPath id="sc"><rect x="0" y="0" width="${w}" height="${horizon}"/></clipPath>
    <clipPath id="sunc"><circle cx="${w / 2}" cy="${horizon - sunR * 0.15}" r="${sunR}"/></clipPath>
    <filter id="glow"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>
  ${stars(160, w, horizon * 0.8)}
  <g clip-path="url(#sc)">
    <circle cx="${w / 2}" cy="${horizon - sunR * 0.15}" r="${sunR * 1.08}" fill="#ff5fa0" opacity=".35" filter="url(#glow)"/>
    <circle cx="${w / 2}" cy="${horizon - sunR * 0.15}" r="${sunR}" fill="url(#sun)"/>
    <g clip-path="url(#sunc)">${bands}</g>
  </g>
  <path d="M0 ${horizon} L${w * 0.1} ${horizon - 70} L${w * 0.18} ${horizon - 30} L${w * 0.27} ${horizon - 110} L${w * 0.36} ${horizon - 20} L${w * 0.42} ${horizon} Z" fill="#2a0748"/>
  <path d="M${w * 0.58} ${horizon} L${w * 0.66} ${horizon - 60} L${w * 0.74} ${horizon - 130} L${w * 0.83} ${horizon - 45} L${w * 0.9} ${horizon - 90} L${w} ${horizon - 20} L${w} ${horizon} Z" fill="#2a0748"/>
  <rect y="${horizon}" width="${w}" height="${h - horizon}" fill="url(#floor)"/>
  ${lines.join("")}
  <rect y="${horizon - 1}" width="${w}" height="3" fill="#ff8ae2"/>
</svg>`;
};

const tall = (w = 630, h = 1500) => {
  const ridge = (y, amp, seed, color) => {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    let d = `M0 ${h} L0 ${y}`;
    for (let x = 0; x <= w; x += 30) d += ` L${x} ${(y - rnd() * amp).toFixed(1)}`;
    return `<path d="${d} L${w} ${h} Z" fill="${color}"/>`;
  };
  const windows = [];
  let s = 3;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const bw = 24 + rnd() * 40, bx = i * (w / 16), bh = 120 + rnd() * 260;
    windows.push(`<rect x="${bx}" y="${h - bh}" width="${bw}" height="${bh}" fill="#070b1c"/>`);
    for (let y = h - bh + 10; y < h - 8; y += 14) for (let x = bx + 5; x < bx + bw - 5; x += 9) if (rnd() > 0.55) windows.push(`<rect x="${x}" y="${y}" width="4" height="6" fill="${rnd() > 0.5 ? "#ffd36b" : "#6be3ff"}" opacity=".85"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#030712"/><stop offset=".45" stop-color="#0d1b4a"/><stop offset=".75" stop-color="#3a2a7a"/><stop offset="1" stop-color="#e86a92"/></linearGradient>
    <radialGradient id="moon"><stop offset="0" stop-color="#fffbe6"/><stop offset=".7" stop-color="#f6e7b0"/><stop offset="1" stop-color="#f6e7b0" stop-opacity="0"/></radialGradient>
    <linearGradient id="aur" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3cffb4" stop-opacity="0"/><stop offset=".5" stop-color="#3cffb4" stop-opacity=".45"/><stop offset="1" stop-color="#7a5cff" stop-opacity="0"/></linearGradient>
    <filter id="b"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#sky)"/>
  ${stars(260, w, h * 0.7, 11)}
  <path d="M-40 380 C 160 260, 300 520, 680 300 L 680 420 C 320 600, 180 360, -40 500 Z" fill="url(#aur)" filter="url(#b)"/>
  <circle cx="${w * 0.7}" cy="240" r="90" fill="url(#moon)"/>
  <circle cx="${w * 0.7}" cy="240" r="62" fill="#fff8dc"/>
  ${ridge(h * 0.62, 160, 5, "#1b1747")}
  ${ridge(h * 0.72, 120, 9, "#120f33")}
  ${ridge(h * 0.8, 70, 13, "#0a0a22")}
  ${windows.join("")}
</svg>`;
};

async function art(name, svg, width) {
  await sharp(Buffer.from(svg)).resize({ width }).webp({ quality: 82 }).toFile(pub("home", `${name}.webp`));
}
await art("synth", synth(), 960);
await art("tall", tall(), 420);
await sharp(Buffer.from(synth())).resize({ width: 40 }).webp({ quality: 90 }).toFile(pub("home", "synth-tiny.webp"));

// gallery previews → light webp copies for the homepage strip
const gallery = ["neon-night-workshop", "snowfall-chrome", "sakura-petals", "retro-crt", "cyberpunk-glitch"];
for (const g of gallery) {
  const src = pub("gallery", g, "preview.png");
  if (!existsSync(src)) throw new Error(`missing ${src}: run node scripts/build-gallery.mjs first`);
  await sharp(src).resize({ width: 480 }).webp({ quality: 80 }).toFile(pub("home", `${g}.webp`));
}

/* ───────── icons ───────── */
const icon = await readFile(pub("icon.svg"));
for (const size of [192, 512]) await sharp(icon, { density: 300 }).resize(size, size).png().toFile(pub(`icon-${size}.png`));
await sharp(icon, { density: 300 }).resize(180, 180).flatten({ background: "#080606" }).png().toFile(pub("apple-touch-icon.png"));

/* ───────── social cards ───────── */
const toolsSrc = await readFile(path.join(root, "src/lib/tools.ts"), "utf8");
const tools = [...toolsSrc.matchAll(/\{ id: "([^"]+)", href: "[^"]+", title: "([^"]+)", short: "[^"]+", group: "(\w+)", desc: "((?:[^"\\]|\\.)*)"/g)].map((m) => ({ id: m[1], title: m[2], group: m[3], desc: m[4] }));
if (tools.length < 30) throw new Error(`parsed only ${tools.length} tools from tools.ts`);
const GROUP = { showcase: "Showcase makers", design: "Design", profile: "Profile", text: "Text", media: "Media utilities", library: "Library & help" };
const BG = { showcase: "synth", design: "neon-night-workshop", profile: "synth", text: "retro-crt", media: "snowfall-chrome", library: "sakura-petals" };

function wrap(text, max) {
  const out = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    if ((line + " " + w).trim().length > max) {
      out.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  if (line.trim()) out.push(line.trim());
  return out;
}

async function card(file, { kicker, title, desc, bg }) {
  const W = 1200, H = 630;
  const titleLines = wrap(title, 22).slice(0, 2);
  const descLines = wrap(desc, 54).slice(0, 3);
  const ty = 250 - (titleLines.length - 1) * 40;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#080606" stop-opacity=".97"/><stop offset=".62" stop-color="#080606" stop-opacity=".88"/><stop offset="1" stop-color="#080606" stop-opacity=".25"/></linearGradient>
    <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#ffffff" opacity=".08"/></pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#fade)"/>
  <rect width="${W}" height="${H}" fill="url(#dots)"/>
  <rect x="0" y="0" width="${W}" height="6" fill="#fb2c36"/>
  <g font-family="JetBrains Mono, Cascadia Mono, Consolas, monospace">
    <text x="72" y="118" font-size="26" fill="#fb2c36">&gt; ${esc(kicker)}</text>
    ${titleLines.map((l, i) => `<text x="72" y="${ty + i * 80}" font-size="70" font-weight="800" fill="#f3efef">${esc(l)}</text>`).join("")}
    ${descLines.map((l, i) => `<text x="72" y="${ty + titleLines.length * 80 + 10 + i * 40}" font-size="28" fill="#c9bfbe">${esc(l)}</text>`).join("")}
    <circle cx="86" cy="552" r="9" fill="#56d57b"/>
    <text x="108" y="562" font-size="26" fill="#aca2a1">free · no sign-up · no watermark · runs in your browser</text>
    <text x="${W - 72}" y="118" font-size="24" fill="#8e8383" text-anchor="end">Steam Profile Enhancer</text>
  </g>
</svg>`;
  const back = await sharp(pub("home", `${bg}.webp`)).resize(W, H, { fit: "cover" }).modulate({ brightness: 0.9, saturation: 1.15 }).toBuffer();
  await sharp(back).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 84, mozjpeg: true }).toFile(pub("og", file));
}

await card("home.jpg", {
  kicker: "steam profile showcase maker",
  title: "Steam Profile Enhancer",
  desc: `Animated workshop, artwork and featured showcases, background cutter, designer and profile preview. ${tools.length} free tools.`,
  bg: "synth",
});
for (const t of tools) await card(`${t.id}.jpg`, { kicker: GROUP[t.group].toLowerCase(), title: t.title, desc: t.desc.replace(/\\"/g, '"'), bg: BG[t.group] });

console.log(`assets: ${tools.length + 1} social cards, ${gallery.length + 2} homepage images, 3 icons`);
