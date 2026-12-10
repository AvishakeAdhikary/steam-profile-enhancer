import type { FrameKind, FrameStyle } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const FRAME_KINDS: { id: FrameKind; label: string; animated: boolean }[] = [
  { id: "none", label: "None", animated: false },
  { id: "line", label: "Line", animated: false },
  { id: "double", label: "Double", animated: false },
  { id: "corners", label: "Corners", animated: false },
  { id: "glow", label: "Soft glow", animated: false },
  { id: "gradient", label: "Gradient", animated: false },
  { id: "pixel", label: "Pixel", animated: false },
  { id: "neon", label: "Neon", animated: true },
  { id: "dashed", label: "Marching ants", animated: true },
  { id: "rgb", label: "RGB cycle", animated: true },
  { id: "comet", label: "Comet", animated: true },
  { id: "pulse", label: "Pulse", animated: true },
];

export function frameIsAnimated(f: FrameStyle) {
  return FRAME_KINDS.find((k) => k.id === f.kind)?.animated ?? false;
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (r > 0 && "roundRect" in ctx) (ctx as CanvasRenderingContext2D).roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** Point at fraction `t` (0..1) along the rectangle perimeter, clockwise from top-left. */
function perimeterPoint(x: number, y: number, w: number, h: number, t: number): [number, number] {
  const P = 2 * (w + h);
  let d = ((t % 1) + 1) % 1 * P;
  if (d < w) return [x + d, y];
  d -= w;
  if (d < h) return [x + w, y + d];
  d -= h;
  if (d < w) return [x + w - d, y + h];
  d -= w;
  return [x, y + h - d];
}

/** Draws a border inside the rect. `p` = loop phase 0..1 (animations complete whole cycles). */
export function drawFrame(ctx: Ctx, f: FrameStyle, x: number, y: number, w: number, h: number, p: number) {
  if (f.kind === "none" || f.width <= 0) return;
  const lw = f.width;
  const hx = x + lw / 2, hy = y + lw / 2, hw = w - lw, hh = h - lw;
  ctx.save();
  ctx.lineWidth = lw;
  ctx.strokeStyle = f.color;
  ctx.lineJoin = "miter";
  switch (f.kind) {
    case "line":
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    case "double": {
      const t = Math.max(1, lw / 3);
      ctx.lineWidth = t;
      roundRect(ctx, x + t / 2, y + t / 2, w - t, h - t, f.radius);
      ctx.stroke();
      roundRect(ctx, x + t * 2.5, y + t * 2.5, w - t * 5, h - t * 5, Math.max(0, f.radius - t * 2));
      ctx.stroke();
      break;
    }
    case "corners": {
      const L = Math.min(w, h) * 0.22;
      ctx.lineCap = "square";
      ctx.beginPath();
      ctx.moveTo(hx, hy + L); ctx.lineTo(hx, hy); ctx.lineTo(hx + L, hy);
      ctx.moveTo(hx + hw - L, hy); ctx.lineTo(hx + hw, hy); ctx.lineTo(hx + hw, hy + L);
      ctx.moveTo(hx + hw, hy + hh - L); ctx.lineTo(hx + hw, hy + hh); ctx.lineTo(hx + hw - L, hy + hh);
      ctx.moveTo(hx + L, hy + hh); ctx.lineTo(hx, hy + hh); ctx.lineTo(hx, hy + hh - L);
      ctx.stroke();
      break;
    }
    case "glow":
      ctx.shadowColor = f.color;
      ctx.shadowBlur = lw * 4;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    case "neon": {
      const flick = 0.75 + 0.25 * Math.sin(p * Math.PI * 2 * 3);
      ctx.globalAlpha = flick;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = lw * 5;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, lw / 3);
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      break;
    }
    case "gradient": {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, f.color);
      g.addColorStop(1, f.color2);
      ctx.strokeStyle = g;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    }
    case "pixel": {
      ctx.fillStyle = f.color;
      const s = Math.max(2, lw);
      for (let i = 0; i < w; i += s * 2) {
        ctx.fillRect(x + i, y, s, s);
        ctx.fillRect(x + i + s, y + h - s, s, s);
      }
      for (let j = 0; j < h; j += s * 2) {
        ctx.fillRect(x, y + j + s, s, s);
        ctx.fillRect(x + w - s, y + j, s, s);
      }
      break;
    }
    case "dashed": {
      const dash = Math.max(4, lw * 3);
      ctx.setLineDash([dash, dash]);
      ctx.lineDashOffset = -p * dash * 2 * 4; // 4 dash periods per loop
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    }
    case "rgb": {
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(p * 360 + i * 60) % 360} 100% 60%)`);
      ctx.strokeStyle = g;
      ctx.shadowColor = `hsl(${(p * 360) % 360} 100% 60%)`;
      ctx.shadowBlur = lw * 2;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    }
    case "comet": {
      ctx.globalAlpha = 0.25;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineCap = "round";
      const N = 28;
      for (let i = 0; i < N; i++) {
        const a = perimeterPoint(hx, hy, hw, hh, p - i * 0.006);
        const b = perimeterPoint(hx, hy, hw, hh, p - (i + 1) * 0.006);
        ctx.globalAlpha = 1 - i / N;
        ctx.strokeStyle = i < 3 ? "#ffffff" : f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = lw * 3;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
      break;
    }
    case "pulse": {
      ctx.globalAlpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(p * Math.PI * 2 * 2));
      ctx.shadowColor = f.color;
      ctx.shadowBlur = lw * 3;
      roundRect(ctx, hx, hy, hw, hh, f.radius);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}
