import type { TextLayer, TextStyleId } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const TEXT_STYLES: { id: TextStyleId; label: string; animated: boolean }[] = [
  { id: "plain", label: "Plain", animated: false },
  { id: "outline", label: "Outline", animated: false },
  { id: "shadow", label: "Drop shadow", animated: false },
  { id: "stroke", label: "Stroke only", animated: false },
  { id: "neon", label: "Neon glow", animated: false },
  { id: "neon-flicker", label: "Neon flicker", animated: true },
  { id: "chrome", label: "Chrome", animated: false },
  { id: "gold", label: "Molten gold", animated: true },
  { id: "holo", label: "Holo foil", animated: true },
  { id: "rainbow", label: "Rainbow", animated: true },
  { id: "gradient", label: "Gradient", animated: false },
  { id: "glitch", label: "Glitch", animated: true },
  { id: "retro", label: "Retro 3D", animated: false },
  { id: "fire", label: "Fire", animated: true },
  { id: "ice", label: "Ice", animated: false },
  { id: "pixel", label: "Pixel", animated: false },
  { id: "scan", label: "Scanline", animated: true },
  { id: "typewriter", label: "Typewriter", animated: true },
  { id: "wave", label: "Wave", animated: true },
  { id: "bounce", label: "Bounce", animated: true },
  { id: "pulse", label: "Pulse", animated: true },
  { id: "marquee", label: "Marquee", animated: true },
];

export const FONT_CHOICES = [
  "JetBrains Mono",
  "Geist Mono",
  "Arial",
  "Arial Black",
  "Impact",
  "Georgia",
  "Times New Roman",
  "Trebuchet MS",
  "Verdana",
  "Courier New",
  "Comic Sans MS",
  "Segoe UI",
  "system-ui",
  "serif",
  "cursive",
  "fantasy",
];

let monoFamily: string | null = null;
/**
 * next/font serves JetBrains Mono under a generated family name exposed as a CSS variable.
 * Canvas `font` can't use var(): an invalid value is silently ignored (text falls back to 10px),
 * so resolve the variable to its real family list once.
 */
function jetbrainsFamily(): string {
  if (monoFamily !== null) return monoFamily;
  let v = "";
  if (typeof document !== "undefined") {
    v = getComputedStyle(document.documentElement).getPropertyValue("--font-jetbrains-mono").trim();
    if (!v && document.body) v = getComputedStyle(document.body).getPropertyValue("--font-jetbrains-mono").trim();
  }
  monoFamily = v ? `${v}, "JetBrains Mono"` : `"JetBrains Mono"`;
  return monoFamily;
}

export function fontString(l: Pick<TextLayer, "fontFamily" | "italic" | "fontWeight" | "fontSize">): string {
  const fam = l.fontFamily === "JetBrains Mono" ? jetbrainsFamily() : /\s/.test(l.fontFamily) && !l.fontFamily.includes(",") ? `"${l.fontFamily}"` : l.fontFamily;
  const generic = l.fontFamily === "JetBrains Mono" ? "monospace" : "sans-serif";
  return `${l.italic ? "italic " : ""}${l.fontWeight} ${l.fontSize}px ${fam}, ${generic}`;
}

/** Measures one line including letter spacing. */
function lineWidth(ctx: Ctx, s: string, spacing: number) {
  return ctx.measureText(s).width + Math.max(0, [...s].length - 1) * spacing;
}

/** Draws a string char by char so we can animate per character / apply letter spacing. */
function drawChars(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  spacing: number,
  op: (ch: string, cx: number, cy: number, i: number) => void,
) {
  let cx = x;
  [...s].forEach((ch, i) => {
    op(ch, cx, y, i);
    cx += ctx.measureText(ch).width + spacing;
  });
}

/**
 * Draws a text layer centred at (0,0) in the current transform. `p` is the loop phase 0..1.
 * Animated styles are periodic in p so loops are seamless.
 */
export function drawText(ctx: Ctx, l: TextLayer, p: number) {
  const lines = l.text.split("\n");
  ctx.font = fontString(l);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const lh = l.fontSize * l.lineHeight;
  const widths = lines.map((s) => lineWidth(ctx, s, l.letterSpacing));
  const maxW = Math.max(1, ...widths);
  const totalH = lh * lines.length;
  const TAU = Math.PI * 2;
  const I = l.intensity;

  const typeCount = l.style === "typewriter" ? Math.floor(((p * 1.25) % 1) * ([...l.text].length + 4)) : Infinity;
  let globalIndex = 0;

  const fillFor = (y0: number, y1: number): string | CanvasGradient => {
    switch (l.style) {
      case "chrome": {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.45, "#9aa4ad");
        g.addColorStop(0.5, "#2c3138");
        g.addColorStop(0.55, "#c9d2da");
        g.addColorStop(1, "#ffffff");
        return g;
      }
      case "gold": {
        const g = ctx.createLinearGradient(-maxW / 2 + Math.sin(p * TAU) * maxW * 0.3, y0, maxW / 2, y1);
        g.addColorStop(0, "#7a4b00");
        g.addColorStop(0.35, "#ffd36b");
        g.addColorStop(0.5, "#fff6d0");
        g.addColorStop(0.65, "#f0a500");
        g.addColorStop(1, "#5a3300");
        return g;
      }
      case "holo": {
        const off = p * maxW * 2;
        const g = ctx.createLinearGradient(-maxW + off - maxW, 0, off, 0);
        ["#ff9ad5", "#9ad7ff", "#b6ffb0", "#fff59a", "#ff9ad5", "#9ad7ff"].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
        return g;
      }
      case "gradient":
      case "retro": {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, l.color);
        g.addColorStop(1, l.color2);
        return g;
      }
      case "fire": {
        const g = ctx.createLinearGradient(0, y1, 0, y0);
        g.addColorStop(0, "#ff2200");
        g.addColorStop(0.5 + 0.1 * Math.sin(p * TAU * 3), "#ff9a00");
        g.addColorStop(1, "#fff3a0");
        return g;
      }
      case "ice": {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#5fc8ff");
        return g;
      }
      default:
        return l.color;
    }
  };

  lines.forEach((line, li) => {
    const w = widths[li];
    const x0 = l.align === "left" ? -maxW / 2 : l.align === "right" ? maxW / 2 - w : -w / 2;
    const y = -totalH / 2 + lh * (li + 0.5);
    const fill = fillFor(y - l.fontSize / 2, y + l.fontSize / 2);
    let mx = 0;
    if (l.style === "marquee") mx = maxW - ((p * 2 * maxW) % (2 * maxW));

    drawChars(ctx, line, x0 + mx, y, l.letterSpacing, (ch, cx, cy, i) => {
      const gi = globalIndex + i;
      if (gi >= typeCount) return;
      let dy = 0;
      let sc = 1;
      let alpha = 1;
      let color: string | CanvasGradient = fill;
      if (l.style === "wave") dy = Math.sin(p * TAU * 2 + gi * 0.6) * l.fontSize * 0.18 * I;
      if (l.style === "bounce") dy = -Math.abs(Math.sin(p * TAU * 2 + gi * 0.45)) * l.fontSize * 0.3 * I;
      if (l.style === "pulse") sc = 1 + Math.sin(p * TAU * 2) * 0.08 * I;
      if (l.style === "rainbow") color = `hsl(${(p * 360 + gi * 24) % 360} 95% 62%)`;
      if (l.style === "neon-flicker") {
        const f = Math.sin(p * TAU * 7 + gi) * Math.sin(p * TAU * 3.0);
        alpha = f > 0.85 - 0.3 * I ? 0.35 : 1;
      }
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.translate(cx, cy + dy);
      if (sc !== 1) ctx.scale(sc, sc);

      const glow = (c: string, blur: number) => {
        ctx.shadowColor = c;
        ctx.shadowBlur = blur;
      };
      switch (l.style) {
        case "neon":
        case "neon-flicker":
          glow(l.effectColor || l.color2, l.fontSize * (0.25 + 0.5 * I));
          ctx.fillStyle = l.color;
          ctx.fillText(ch, 0, 0);
          ctx.fillText(ch, 0, 0);
          glow("transparent", 0);
          break;
        case "outline":
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(2, l.strokeWidth || l.fontSize * 0.12);
          ctx.strokeStyle = l.strokeColor;
          ctx.strokeText(ch, 0, 0);
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
          break;
        case "stroke":
          ctx.lineWidth = Math.max(1, l.strokeWidth || l.fontSize * 0.05);
          ctx.strokeStyle = l.color;
          ctx.strokeText(ch, 0, 0);
          break;
        case "shadow":
          ctx.fillStyle = "rgba(0,0,0,.65)";
          ctx.fillText(ch, l.fontSize * 0.06, l.fontSize * 0.08);
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
          break;
        case "retro": {
          const depth = Math.max(2, Math.round(l.fontSize * 0.08));
          ctx.fillStyle = l.strokeColor || "#000";
          for (let k = depth; k > 0; k--) ctx.fillText(ch, k, k);
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
          break;
        }
        case "glitch": {
          const j = Math.sin(p * TAU * 11 + gi * 3.1) > 0.7 - 0.5 * I ? l.fontSize * 0.06 * I : 0;
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = "#ff0040";
          ctx.fillText(ch, -j - 1, 0);
          ctx.fillStyle = "#00e5ff";
          ctx.fillText(ch, j + 1, 0);
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = l.color;
          ctx.fillText(ch, 0, 0);
          break;
        }
        case "pixel":
          ctx.imageSmoothingEnabled = false;
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
          break;
        case "scan": {
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
          ctx.globalCompositeOperation = "destination-out";
          const off = (p * l.fontSize) % 4;
          for (let yy = -l.fontSize / 2 + off; yy < l.fontSize / 2; yy += 4) ctx.fillRect(-2, yy, l.fontSize * 2, 1.2);
          ctx.globalCompositeOperation = "source-over";
          break;
        }
        default:
          if (l.strokeWidth > 0) {
            ctx.lineWidth = l.strokeWidth;
            ctx.strokeStyle = l.strokeColor;
            ctx.lineJoin = "round";
            ctx.strokeText(ch, 0, 0);
          }
          if (l.style === "gold" || l.style === "chrome" || l.style === "holo" || l.style === "fire") glow(l.style === "fire" ? "#ff5a00" : "rgba(255,255,255,.25)", l.fontSize * 0.15 * I);
          ctx.fillStyle = color;
          ctx.fillText(ch, 0, 0);
      }
      ctx.restore();
    });
    globalIndex += [...line].length + 1;
  });

  if (l.style === "typewriter" && typeCount < [...l.text].length + 1 && Math.floor(p * 8) % 2 === 0) {
    ctx.fillStyle = l.color2;
    ctx.fillRect(maxW / 2 + 4, -l.fontSize / 2, l.fontSize * 0.08, l.fontSize);
  }
  return { width: maxW, height: totalH };
}

export function measureText(ctx: Ctx, l: TextLayer) {
  ctx.font = fontString(l);
  const lines = l.text.split("\n");
  return { width: Math.max(1, ...lines.map((s) => lineWidth(ctx, s, l.letterSpacing))), height: l.fontSize * l.lineHeight * lines.length };
}
