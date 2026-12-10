/**
 * Canvas painter for the Steam profile mock-up. One box model drives the on-screen preview,
 * PNG export and video recording, so all three match exactly.
 * Coordinates are in "background pixels": the profile background is 1920 wide, content is 976 at x=472.
 */
import type { ProfileData, ProfileShowcase, ProfileTheme } from "@/store/profile";
import { FEATURED, GUIDE, PROFILE, SHOWCASES, SPLIT, WORKSHOP, levelColor } from "./specs";
import { bbToBlocks, parseBBCode, type Run, type TextBlock } from "./bbcode";

export interface PaintAssets {
  /** frame for a blob key at the current time (null while loading/missing) */
  frame(key: string | null | undefined): CanvasImageSource | null;
  size(key: string | null | undefined): { w: number; h: number } | null;
}

export type ProfileView = "full" | "content";

export interface PaintOptions {
  view: ProfileView;
  /** highlight a showcase (editor) */
  selectedId?: string | null;
  /** overlay text + corner badge for video exports */
  overlay?: { text: string; badge: boolean } | null;
}

export interface Hit {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PaintResult {
  width: number;
  height: number;
  hits: Hit[];
}

const FONT = '"Motiva Sans", "Segoe UI", Arial, Helvetica, sans-serif';
const C = {
  text: "#c4c4c4",
  bright: "#ffffff",
  dim: "#8f98a0",
  link: "#ebebeb",
  heading: "#5aa9d6",
  page: "#0e141b",
  online: "#57cbde",
  ingame: "#90ba3c",
  offline: "#898989",
};

interface ThemeColors {
  block: string;
  bar: [string, string];
  header: string;
  accent: string;
}

export const THEMES: Record<ProfileTheme, ThemeColors & { label: string }> = {
  default: { label: "Default", block: "rgba(0,0,0,.3)", bar: ["rgba(0,0,0,.25)", "rgba(0,0,0,0)"], header: "rgba(0,0,0,.45)", accent: "#5aa9d6" },
  summer: { label: "Summer", block: "rgba(40,20,5,.45)", bar: ["rgba(229,128,48,.55)", "rgba(229,128,48,0)"], header: "rgba(40,20,5,.55)", accent: "#ff9b3d" },
  midnight: { label: "Midnight", block: "rgba(10,15,45,.5)", bar: ["rgba(70,90,210,.55)", "rgba(70,90,210,0)"], header: "rgba(10,15,45,.6)", accent: "#8ea4ff" },
  steel: { label: "Steel", block: "rgba(30,36,42,.55)", bar: ["rgba(150,165,180,.45)", "rgba(150,165,180,0)"], header: "rgba(30,36,42,.6)", accent: "#c3ced8" },
  cosmic: { label: "Cosmic", block: "rgba(35,10,45,.5)", bar: ["rgba(190,70,220,.55)", "rgba(60,90,230,0)"], header: "rgba(35,10,45,.6)", accent: "#e08cff" },
  darkmode: { label: "Dark mode", block: "rgba(0,0,0,.75)", bar: ["rgba(255,255,255,.06)", "rgba(255,255,255,0)"], header: "rgba(0,0,0,.8)", accent: "#bfbfbf" },
};

let measureCtx: CanvasRenderingContext2D | null = null;
function mctx(): CanvasRenderingContext2D {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d")!;
  return measureCtx;
}

/* ───────────────────────── rich text ───────────────────────── */

const BLOCK_STYLE: Record<TextBlock["kind"], { size: number; lh: number; color: string; bold?: boolean; italic?: boolean; before: number }> = {
  p: { size: 13, lh: 19, color: C.text, before: 0 },
  li: { size: 13, lh: 19, color: C.text, before: 0 },
  h1: { size: 20, lh: 28, color: C.heading, before: 6 },
  h2: { size: 17, lh: 24, color: C.heading, before: 5 },
  h3: { size: 14, lh: 20, color: C.heading, bold: true, before: 4 },
  quote: { size: 13, lh: 19, color: "#9db2bf", italic: true, before: 4 },
  code: { size: 12, lh: 17, color: C.text, before: 4 },
  hr: { size: 13, lh: 17, color: C.text, before: 0 },
};

function runFont(r: Run, b: (typeof BLOCK_STYLE)[keyof typeof BLOCK_STYLE]) {
  const fam = r.mono ? '"Courier New", monospace' : FONT;
  return `${r.italic || b.italic ? "italic " : ""}${r.bold || b.bold ? 700 : 400} ${b.size}px ${fam}`;
}

interface Placed {
  x: number;
  y: number;
  text: string;
  run: Run;
  font: string;
  color: string;
  w: number;
}

/** lays out rich text at `width`, returns placed fragments and the height. */
export function layoutRichText(src: string, width: number): { frags: Placed[]; rules: { y: number }[]; boxes: { y: number; h: number; kind: string }[]; height: number } {
  const ctx = mctx();
  const blocks = bbToBlocks(parseBBCode(src));
  const frags: Placed[] = [];
  const rules: { y: number }[] = [];
  const boxes: { y: number; h: number; kind: string }[] = [];
  let y = 0;
  for (const b of blocks) {
    const st = BLOCK_STYLE[b.kind];
    y += st.before;
    if (b.kind === "hr") {
      rules.push({ y: y + 8 });
      y += 17;
      continue;
    }
    const indent = (b.indent ?? 0) * 24 + (b.kind === "quote" ? 12 : 0) + (b.kind === "code" ? 6 : 0);
    const startY = y;
    let x = indent;
    if (b.bullet) {
      ctx.font = `400 13px ${FONT}`;
      frags.push({ x: indent - 14, y, text: b.bullet, run: { text: b.bullet }, font: ctx.font, color: st.color, w: ctx.measureText(b.bullet).width });
    }
    const maxX = width - (b.kind === "quote" || b.kind === "code" ? 12 : 0);
    if (!b.runs.length) y += st.lh;
    let lineHas = false;
    for (const r of b.runs) {
      const font = runFont(r, st);
      ctx.font = font;
      const color = r.link ? C.link : st.color;
      const tokens = b.kind === "code" ? r.text.split(/(\n)/) : r.text.split(/(\s+)/);
      for (const tok of tokens) {
        if (!tok) continue;
        if (tok === "\n") {
          x = indent;
          y += st.lh;
          continue;
        }
        let w = ctx.measureText(tok).width;
        if (x + w > maxX && lineHas) {
          if (/^\s+$/.test(tok)) continue;
          x = indent;
          y += st.lh;
          lineHas = false;
        }
        if (w > maxX - indent) {
          // break very long words
          let chunk = "";
          for (const ch of Array.from(tok)) {
            const cw = ctx.measureText(chunk + ch).width;
            if (x + cw > maxX && chunk) {
              frags.push({ x, y, text: chunk, run: r, font, color, w: ctx.measureText(chunk).width });
              x = indent;
              y += st.lh;
              chunk = ch;
            } else chunk += ch;
          }
          w = ctx.measureText(chunk).width;
          frags.push({ x, y, text: chunk, run: r, font, color, w });
          x += w;
          lineHas = true;
          continue;
        }
        if (!lineHas && /^\s+$/.test(tok)) continue;
        frags.push({ x, y, text: tok, run: r, font, color, w });
        x += w;
        lineHas = true;
      }
    }
    if (b.runs.length) y += st.lh;
    if (b.kind === "quote" || b.kind === "code") {
      boxes.push({ y: startY - 4, h: y - startY + 8, kind: b.kind });
      y += 6;
    }
  }
  return { frags, rules, boxes, height: Math.ceil(y) };
}

function paintRichText(ctx: CanvasRenderingContext2D, layout: ReturnType<typeof layoutRichText>, x: number, y: number, width: number) {
  for (const b of layout.boxes) {
    ctx.fillStyle = b.kind === "code" ? "rgba(0,0,0,.35)" : "rgba(0,0,0,.2)";
    ctx.fillRect(x, y + b.y, width, b.h);
    ctx.strokeStyle = b.kind === "code" ? "#333" : "#56707f";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + b.y + 0.5, width - 1, b.h - 1);
  }
  for (const r of layout.rules) {
    ctx.fillStyle = "#4b4b4b";
    ctx.fillRect(x, y + r.y, width, 1);
  }
  ctx.textBaseline = "top";
  for (const f of layout.frags) {
    ctx.font = f.font;
    const fx = x + f.x, fy = y + f.y + 2;
    if (f.run.spoiler) {
      ctx.fillStyle = "#000";
      ctx.fillRect(fx, fy - 1, f.w, 16);
      continue;
    }
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
    if (f.run.underline || f.run.link) ctx.fillRect(fx, fy + 14, f.w, 1);
    if (f.run.strike) ctx.fillRect(fx, fy + 7, f.w, 1);
  }
}

/* ───────────────────────── helpers ───────────────────────── */

function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

function placeholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label?: string) {
  ctx.fillStyle = "rgba(255,255,255,.05)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(255,255,255,.12)";
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
  if (label && w > 40 && h > 18) {
    ctx.fillStyle = "rgba(255,255,255,.35)";
    ctx.font = `400 11px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + w / 2, y + h / 2, w - 8);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  }
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, weight = 400, maxW?: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  ctx.fillText(s, x, y, maxW);
}

function circle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/* ───────────────────────── showcase bodies ───────────────────────── */

interface Body {
  height: number;
  paint: (ctx: CanvasRenderingContext2D, x: number, y: number) => void;
}

function imgH(a: PaintAssets, key: string | undefined, w: number, fallback: number) {
  const s = a.size(key);
  return s ? (s.h / s.w) * w : fallback;
}

function showcaseBody(s: ProfileShowcase, p: ProfileData, a: PaintAssets): Body {
  const inner = PROFILE.blockInner;
  const img = (key: string | undefined, x: number, y: number, w: number, h: number, label: string) => (ctx: CanvasRenderingContext2D) => {
    const f = a.frame(key);
    const sz = a.size(key);
    if (f && sz) drawCover(ctx, f, sz.w, sz.h, x, y, w, h);
    else placeholder(ctx, x, y, w, h, label);
  };
  switch (s.kind) {
    case "workshop": {
      const n = s.tier * 5;
      const rows: number[] = [];
      for (let r = 0; r < s.tier; r++) {
        let h = 0;
        for (let c = 0; c < 5; c++) h = Math.max(h, imgH(a, s.images[r * 5 + c], WORKSHOP.itemDisplay, WORKSHOP.itemDisplay));
        rows.push(h);
      }
      const gridH = rows.reduce((x, y) => x + y, 0) + (s.tier - 1) * WORKSHOP.gapDisplay + WORKSHOP.margin * 2;
      return {
        height: 78 + gridH,
        paint: (ctx, x, y) => {
          // creator row
          const g = ctx.createLinearGradient(x, y, x + 32, y + 32);
          g.addColorStop(0, "#5a6a7a");
          g.addColorStop(1, "#2a3340");
          ctx.fillStyle = g;
          ctx.fillRect(x + 10, y + 13, 32, 32);
          text(ctx, p.name, x + 52, y + 14, 24, C.bright, 200, inner - 60);
          let yy = y + 78 + WORKSHOP.margin;
          for (let r = 0; r < s.tier; r++) {
            for (let c = 0; c < 5; c++) {
              const i = r * 5 + c;
              if (i >= n) break;
              const h = imgH(a, s.images[i], WORKSHOP.itemDisplay, WORKSHOP.itemDisplay);
              img(s.images[i], x + WORKSHOP.margin + c * WORKSHOP.slotDisplay, yy, WORKSHOP.itemDisplay, h, String(i + 1).padStart(2, "0"))(ctx);
            }
            yy += rows[r] + WORKSHOP.gapDisplay;
          }
        },
      };
    }
    case "artwork":
    case "screenshot":
    case "video": {
      const hm = imgH(a, s.images[0], SPLIT.mainWidth, 300);
      const hs = imgH(a, s.images[1], SPLIT.sideWidth, hm);
      return {
        height: Math.max(hm, hs) + 2,
        paint: (ctx, x, y) => {
          img(s.images[0], x + 1, y + 1, SPLIT.mainWidth, hm, "main 506")(ctx);
          img(s.images[1], x + 1 + SPLIT.mainWidth + SPLIT.gap, y + 1, SPLIT.sideWidth, hs, "100")(ctx);
        },
      };
    }
    case "featured": {
      const h = imgH(a, s.images[0], FEATURED.width, 354);
      return { height: h + 2, paint: (ctx, x, y) => img(s.images[0], x + 1, y + 1, FEATURED.width, h, "featured 630")(ctx) };
    }
    case "guide": {
      const h = Math.max(GUIDE.minHeight * 0.5, imgH(a, s.images[0], GUIDE.displayWidth, GUIDE.displayWidth));
      const desc = layoutRichText(s.text || "Guide description appears here.", inner - GUIDE.displayWidth - 16);
      return {
        height: Math.max(h, 28 + desc.height),
        paint: (ctx, x, y) => {
          img(s.images[0], x, y, GUIDE.displayWidth, h, "cover")(ctx);
          text(ctx, s.title || "Your guide title", x + GUIDE.displayWidth + 12, y, 15, C.bright, 400, inner - GUIDE.displayWidth - 16);
          paintRichText(ctx, desc, x + GUIDE.displayWidth + 12, y + 24, inner - GUIDE.displayWidth - 16);
        },
      };
    }
    case "infobox": {
      const lay = layoutRichText(s.text || "Write something in the Custom Info Box…", inner);
      return { height: Math.max(19, lay.height), paint: (ctx, x, y) => paintRichText(ctx, lay, x, y, inner) };
    }
    case "achievements":
    case "completionist": {
      const per = s.kind === "achievements" ? 7 : 4;
      const rows = s.tier;
      const sz = s.kind === "achievements" ? 64 : 120;
      return {
        height: rows * (sz + 8) + 30,
        paint: (ctx, x, y) => {
          for (let r = 0; r < rows; r++) for (let c = 0; c < per; c++) placeholder(ctx, x + c * (sz + 8), y + r * (sz + 8), sz, s.kind === "achievements" ? sz : sz * 0.47, s.kind === "achievements" ? "" : "game");
          text(ctx, s.kind === "achievements" ? "1,337 achievements · 42 perfect games" : "Perfect games", x, y + rows * (sz + 8) + 6, 13, C.dim);
        },
      };
    }
    case "items":
    case "trade": {
      const rows = s.tier + 1;
      return {
        height: rows * 66 + (s.kind === "trade" ? 30 : 0),
        paint: (ctx, x, y) => {
          for (let r = 0; r < rows; r++) for (let c = 0; c < 6; c++) placeholder(ctx, x + c * 66, y + r * 66, 62, 62);
          if (s.kind === "trade") text(ctx, s.text || "Trade offers welcome", x, y + rows * 66 + 6, 13, C.text, 400, inner);
        },
      };
    }
    case "review":
      return {
        height: 110,
        paint: (ctx, x, y) => {
          placeholder(ctx, x, y, 184, 69, "game capsule");
          text(ctx, "👍 Recommended", x + 196, y, 16, C.bright);
          text(ctx, "128.4 hrs on record", x + 196, y + 24, 12, C.dim);
          text(ctx, s.text || "Your review text appears here…", x, y + 80, 13, C.text, 400, inner);
        },
      };
    case "favgame":
      return {
        height: 150,
        paint: (ctx, x, y) => {
          placeholder(ctx, x, y, 292, 136, "favorite game");
          text(ctx, s.title || p.game || "Favorite game", x + 304, y, 18, C.bright, 400, inner - 304);
          text(ctx, "1,204 hrs on record", x + 304, y + 28, 13, C.dim);
          text(ctx, "Achievement progress  42 / 77", x + 304, y + 50, 13, C.text);
        },
      };
    case "group":
      return {
        height: 80,
        paint: (ctx, x, y) => {
          placeholder(ctx, x, y, 64, 64);
          text(ctx, s.title || "Favorite group", x + 76, y + 4, 18, C.bright, 400, inner - 80);
          text(ctx, "12,345 members · 1,234 in-game · 3,456 online", x + 76, y + 32, 12, C.dim);
        },
      };
    case "badges":
      return {
        height: 90,
        paint: (ctx, x, y) => {
          text(ctx, String(p.badgeCount), x, y + 10, 36, C.bright, 300);
          text(ctx, "Badges Earned", x, y + 54, 12, C.dim);
          for (let i = 0; i < 6; i++) circle(ctx, x + 150 + i * 80 + 32, y + 36, 30, "rgba(255,255,255,.07)");
        },
      };
    case "gamecollector":
      return {
        height: 70 + s.tier * 60,
        paint: (ctx, x, y) => {
          text(ctx, String(p.gameCount), x, y + 4, 36, C.bright, 300);
          text(ctx, "Games Owned", x + 110, y + 20, 12, C.dim);
          for (let r = 0; r < s.tier; r++) for (let c = 0; c < 5; c++) placeholder(ctx, x + c * 126, y + 60 + r * 60, 120, 56);
        },
      };
    default:
      return { height: 60, paint: (ctx, x, y) => placeholder(ctx, x, y, inner, 50, s.kind) };
  }
}

/* ───────────────────────── profile ───────────────────────── */

export function paintProfile(ctx: CanvasRenderingContext2D | null, p: ProfileData, a: PaintAssets, o: PaintOptions): PaintResult {
  const theme = THEMES[p.theme] ?? THEMES.default;
  const cx = PROFILE.contentX;
  const ox = o.view === "full" ? 0 : -(cx - 12);
  const W = o.view === "full" ? PROFILE.backgroundWidth : PROFILE.contentWidth + 24;
  const hits: Hit[] = [];

  // pre-layout showcases
  const blocks = p.showcases.map((s) => {
    const meta = SHOWCASES[s.kind];
    const body = showcaseBody(s, p, a);
    const featured = s.kind === "featured";
    const bar = meta.titleBar ? PROFILE.titleBarHeight : 0;
    const padTop = featured ? 15 : PROFILE.blockPadTop;
    const h = bar + padTop + body.height + PROFILE.blockPadBottom;
    return { s, meta, body, bar, padTop, h };
  });
  let leftH = 0;
  for (const b of blocks) leftH += b.h + PROFILE.blockGap;
  const links = rightLinks(p);
  const rightH = 70 + (p.rightCol.badges ? 110 : 0) + links.length * 34;
  const H = Math.max(PROFILE.backgroundHeight * 0.6, PROFILE.leftColTop + Math.max(leftH, rightH) + 40);
  if (!ctx) return { width: W, height: Math.ceil(H), hits };

  ctx.save();
  ctx.translate(ox, 0);
  // page + background
  ctx.fillStyle = C.page;
  ctx.fillRect(-ox, 0, W, H);
  const bg = a.frame(p.background);
  const bs = a.size(p.background);
  if (bg && bs) {
    if (p.fullWidthBg) drawCover(ctx, bg, bs.w, bs.h, 0, 0, PROFILE.backgroundWidth, Math.max(H, PROFILE.backgroundHeight));
    else {
      const s = PROFILE.backgroundWidth / bs.w;
      ctx.drawImage(bg, 0, 0, PROFILE.backgroundWidth, bs.h * s);
    }
  } else {
    const g = ctx.createRadialGradient(960, 0, 50, 960, 200, 1100);
    g.addColorStop(0, "#2a475e");
    g.addColorStop(1, C.page);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PROFILE.backgroundWidth, H);
  }

  // header
  ctx.fillStyle = theme.header;
  ctx.fillRect(cx, 0, PROFILE.contentWidth, PROFILE.headerHeight);
  // content panel
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.fillRect(cx, PROFILE.headerHeight, PROFILE.contentWidth, H - PROFILE.headerHeight);

  // avatar
  const av = PROFILE.avatar;
  const ax = cx + av.x, ay = av.y;
  ctx.fillStyle = "#1e2a36";
  ctx.fillRect(ax - 1, ay - 1, av.size + 2, av.size + 2);
  const avImg = a.frame(p.avatar), avS = a.size(p.avatar);
  if (avImg && avS) drawCover(ctx, avImg, avS.w, avS.h, ax, ay, av.size, av.size);
  else {
    const g = ctx.createLinearGradient(ax, ay, ax + av.size, ay + av.size);
    g.addColorStop(0, "#3d4c5b");
    g.addColorStop(1, "#1a2129");
    ctx.fillStyle = g;
    ctx.fillRect(ax, ay, av.size, av.size);
  }
  const fr = a.frame(p.frame), frS = a.size(p.frame);
  if (fr && frS) {
    const fs = av.size * av.frameScale;
    ctx.drawImage(fr, ax + av.size / 2 - fs / 2, ay + av.size / 2 - fs / 2, fs, fs);
  }
  // name + summary
  const tx = ax + av.size + 26;
  text(ctx, p.name || " ", tx, ay + 6, 24, C.bright, 300, 420);
  const sub = [p.realName, p.country].filter(Boolean).join("  ·  ");
  if (sub) text(ctx, sub, tx, ay + 40, 13, C.dim, 400, 420);
  const sum = layoutRichText(p.summary, 420);
  ctx.save();
  ctx.beginPath();
  ctx.rect(tx, ay + 66, 430, PROFILE.headerHeight - ay - 76);
  ctx.clip();
  paintRichText(ctx, sum, tx, ay + 66, 420);
  ctx.restore();

  // level
  const rx = cx + PROFILE.rightColX;
  text(ctx, "Level", rx, ay + 2, 24, C.bright, 300);
  ctx.font = `300 24px ${FONT}`;
  const lw = ctx.measureText("Level").width;
  ctx.beginPath();
  ctx.arc(rx + lw + 26, ay + 16, 16, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = levelColor(p.level);
  ctx.stroke();
  ctx.textAlign = "center";
  text(ctx, String(p.level), rx + lw + 26, ay + 8, 16, C.bright, 400);
  ctx.textAlign = "left";
  // edit profile button
  ctx.fillStyle = "rgba(103,193,245,.2)";
  ctx.fillRect(rx, ay + 52, 108, 30);
  text(ctx, "Edit Profile", rx + 14, ay + 60, 14, "#67c1f5");

  // left column
  let y = PROFILE.leftColTop;
  const lx = cx + PROFILE.leftColX;
  for (const b of blocks) {
    ctx.fillStyle = theme.block;
    ctx.fillRect(lx, y, PROFILE.leftColWidth, b.h);
    if (b.bar) {
      const g = ctx.createLinearGradient(lx, 0, lx + PROFILE.leftColWidth, 0);
      g.addColorStop(0, theme.bar[0]);
      g.addColorStop(1, theme.bar[1]);
      ctx.fillStyle = g;
      ctx.fillRect(lx, y, PROFILE.leftColWidth, b.bar);
      const title = b.s.kind === "infobox" || b.s.kind === "guide" ? (b.s.kind === "infobox" ? b.s.title || "Custom Info Box" : b.meta.label) : b.s.label && b.s.kind === "workshop" ? "Workshop Showcase" : b.meta.label;
      text(ctx, title, lx + 10, y + 11, 16, C.bright, 300, PROFILE.leftColWidth - 20);
    }
    const bx = lx + PROFILE.blockPadX, by = y + b.bar + b.padTop;
    ctx.save();
    ctx.beginPath();
    ctx.rect(lx, y + b.bar, PROFILE.leftColWidth, b.h - b.bar);
    ctx.clip();
    b.body.paint(ctx, bx, by);
    ctx.restore();
    hits.push({ id: b.s.id, x: lx + ox, y, w: PROFILE.leftColWidth, h: b.h });
    if (o.selectedId === b.s.id) {
      ctx.strokeStyle = "#fb2c36";
      ctx.lineWidth = 2;
      ctx.strokeRect(lx + 1, y + 1, PROFILE.leftColWidth - 2, b.h - 2);
    }
    y += b.h + PROFILE.blockGap;
  }
  if (!blocks.length) {
    placeholder(ctx, lx, y, PROFILE.leftColWidth, 120, "no showcases yet: add one in the editor or send one from a maker tool");
  }

  // right column
  let ry = PROFILE.leftColTop;
  const status = p.status === "ingame" ? ["Currently In-Game", C.ingame] : p.status === "online" ? ["Currently Online", C.online] : ["Currently Offline", C.offline];
  text(ctx, status[0], rx, ry, 24, status[1], 300, PROFILE.rightColWidth);
  if (p.status === "ingame") text(ctx, p.game, rx, ry + 32, 14, C.ingame, 400, PROFILE.rightColWidth);
  ry += 70;
  if (p.rightCol.badges) {
    text(ctx, "Badges", rx, ry, 16, C.bright, 300);
    text(ctx, String(p.badgeCount), rx + 64, ry, 16, C.dim, 300);
    for (let i = 0; i < 4; i++) circle(ctx, rx + 27 + i * 64, ry + 60, 27, "rgba(255,255,255,.07)");
    ry += 110;
  }
  for (const [label, count] of links) {
    text(ctx, label, rx, ry, 16, C.link, 300);
    if (count) {
      ctx.font = `300 16px ${FONT}`;
      text(ctx, count, rx + ctx.measureText(label).width + 10, ry, 16, C.dim, 300);
    }
    ry += 34;
  }

  // overlay for video exports
  if (o.overlay) {
    if (o.overlay.text) {
      ctx.font = `600 40px ${FONT}`;
      const tw = ctx.measureText(o.overlay.text).width;
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.fillRect(-ox + W / 2 - tw / 2 - 24, 24, tw + 48, 64);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(o.overlay.text, -ox + W / 2, 36);
      ctx.textAlign = "left";
    }
    if (o.overlay.badge) {
      ctx.font = `600 14px "JetBrains Mono", monospace`;
      ctx.fillStyle = "rgba(0,0,0,.6)";
      ctx.fillRect(-ox + W - 200, H - 44, 188, 32);
      ctx.fillStyle = "#fb2c36";
      ctx.fillText("~/ spe", -ox + W - 188, H - 36);
    }
  }
  ctx.restore();
  return { width: W, height: Math.ceil(H), hits };
}

function rightLinks(p: ProfileData): [string, string][] {
  const r = p.rightCol;
  const out: [string, string][] = [];
  if (r.games) out.push(["Games", String(p.gameCount)]);
  if (r.inventory) out.push(["Inventory", ""]);
  if (r.screenshots) out.push(["Screenshots", "214"]);
  if (r.workshop) out.push(["Workshop Items", String(p.showcases.filter((s) => s.kind === "workshop").reduce((n, s) => n + s.images.length, 0) || 15)]);
  if (r.reviews) out.push(["Reviews", "12"]);
  if (r.groups) out.push(["Groups", "7"]);
  if (r.friends) out.push(["Friends", "128"]);
  return out;
}

export const SHOWCASE_IMAGE_SLOTS: Partial<Record<ProfileShowcase["kind"], (tier: number) => string[]>> = {
  workshop: (t) => Array.from({ length: t * 5 }, (_, i) => `row ${Math.floor(i / 5) + 1} · ${(i % 5) + 1}`),
  artwork: () => ["main 506", "side 100"],
  screenshot: () => ["main 506", "side 100"],
  video: () => ["main 506", "side 100"],
  featured: () => ["featured 630"],
  guide: () => ["cover"],
};
