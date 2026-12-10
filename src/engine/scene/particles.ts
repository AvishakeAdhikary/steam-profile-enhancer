import type { ParticleLayer, ParticlePreset } from "./types";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const PARTICLE_PRESETS: { id: ParticlePreset; label: string; color: string }[] = [
  { id: "snow", label: "Snow", color: "#ffffff" },
  { id: "rain", label: "Rain", color: "#9ec9ff" },
  { id: "sakura", label: "Sakura", color: "#ffb7d5" },
  { id: "embers", label: "Embers", color: "#ff7a1a" },
  { id: "sparks", label: "Sparks", color: "#ffd36b" },
  { id: "fireflies", label: "Fireflies", color: "#d8ff6b" },
  { id: "bubbles", label: "Bubbles", color: "#bfe9ff" },
  { id: "leaves", label: "Leaves", color: "#e08a2c" },
  { id: "stars", label: "Twinkling stars", color: "#ffffff" },
  { id: "lightning", label: "Lightning", color: "#cfe3ff" },
  { id: "comets", label: "Comets", color: "#9ad7ff" },
  { id: "rays", label: "Light rays", color: "#fff2c4" },
  { id: "confetti", label: "Confetti", color: "#fb2c36" },
  { id: "dust", label: "Dust motes", color: "#f3efef" },
  { id: "hearts", label: "Hearts", color: "#ff4d7a" },
  { id: "matrix", label: "Matrix rain", color: "#58e666" },
];

/** Mulberry32 seeded RNG — deterministic per layer so exports match previews exactly. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const wrap = (v: number) => v - Math.floor(v);

function heart(ctx: Ctx, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.3);
  ctx.bezierCurveTo(-s, -s * 0.4, -s * 0.4, -s, 0, -s * 0.4);
  ctx.bezierCurveTo(s * 0.4, -s, s, -s * 0.4, 0, s * 0.3);
  ctx.fill();
}

function petal(ctx: Ctx, s: number) {
  ctx.beginPath();
  ctx.ellipse(0, 0, s, s * 0.55, 0, 0, TAU);
  ctx.fill();
}

/**
 * Draws a particle field over the full canvas (W×H). `p` = loop phase 0..1.
 * Every motion is an integer number of cycles per loop → seamless GIF loops.
 */
export function drawParticles(ctx: Ctx, l: ParticleLayer, W: number, H: number, p: number) {
  const r = rng(l.seed);
  const area = (W * H) / (600 * 400);
  const base = { snow: 90, rain: 140, sakura: 40, embers: 60, sparks: 50, fireflies: 30, bubbles: 30, leaves: 25, stars: 80, lightning: 1, comets: 4, rays: 6, confetti: 70, dust: 70, hearts: 20, matrix: 40 }[l.preset];
  const n = Math.max(1, Math.round(base * area * (0.2 + l.density * 1.6)));
  const sp = l.speed;
  const sz = l.size;
  // cycles per loop: at least 1, scaled with speed
  const cyc = (k: number) => Math.max(1, Math.round(k * sp));
  ctx.save();
  ctx.fillStyle = l.color;
  ctx.strokeStyle = l.color;

  switch (l.preset) {
    case "snow":
    case "dust":
    case "embers":
    case "sparks":
    case "sakura":
    case "leaves":
    case "hearts":
    case "confetti":
    case "bubbles": {
      const rising = l.preset === "embers" || l.preset === "sparks" || l.preset === "bubbles";
      for (let i = 0; i < n; i++) {
        const x0 = r(), y0 = r(), s = (0.4 + r() * 1.2) * sz, ph = r() * TAU, c = cyc(1 + Math.floor(r() * 2));
        const sway = cyc(1 + Math.floor(r() * 3));
        let y = wrap(y0 + (rising ? -1 : 1) * p * c);
        const x = wrap(x0 + Math.sin(p * TAU * sway + ph) * 0.03 * (l.preset === "dust" ? 0.5 : 1));
        if (l.preset === "dust") y = wrap(y0 + Math.sin(p * TAU + ph) * 0.03);
        const px = x * W, py = y * (H + 40) - 20;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p * TAU * sway + ph);
        ctx.globalAlpha = l.preset === "dust" ? 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(p * TAU * 2 + ph)) : l.preset === "embers" || l.preset === "sparks" ? Math.min(1, 1.2 - y) : 0.85;
        if (l.preset === "snow" || l.preset === "dust") {
          ctx.beginPath();
          ctx.arc(0, 0, 1.6 * s, 0, TAU);
          ctx.fill();
        } else if (l.preset === "embers" || l.preset === "sparks") {
          ctx.shadowColor = l.color;
          ctx.shadowBlur = 8 * s;
          ctx.fillRect(-s, -s * (l.preset === "sparks" ? 3 : 1), 2 * s, 2 * s * (l.preset === "sparks" ? 3 : 1));
        } else if (l.preset === "sakura" || l.preset === "leaves") {
          ctx.fillStyle = l.preset === "leaves" ? `hsl(${20 + r() * 30} 80% ${45 + r() * 15}%)` : l.color;
          petal(ctx, 5 * s);
        } else if (l.preset === "hearts") heart(ctx, 7 * s);
        else if (l.preset === "confetti") {
          ctx.fillStyle = `hsl(${Math.floor(r() * 360)} 90% 60%)`;
          ctx.fillRect(-3 * s, -1.5 * s, 6 * s, 3 * s);
        } else {
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = 0.6;
          ctx.beginPath();
          ctx.arc(0, 0, 5 * s, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
      break;
    }
    case "rain": {
      ctx.lineWidth = Math.max(1, sz);
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < n; i++) {
        const x0 = r(), y0 = r(), len = (10 + r() * 18) * sz, c = cyc(3 + Math.floor(r() * 3));
        const y = wrap(y0 + p * c) * (H + len) - len;
        const x = x0 * W + y * 0.12;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * 0.12, y + len);
        ctx.stroke();
      }
      break;
    }
    case "fireflies":
    case "stars": {
      for (let i = 0; i < n; i++) {
        const x0 = r(), y0 = r(), ph = r() * TAU, s = (0.6 + r()) * sz, c = cyc(1 + Math.floor(r() * 2));
        const tw = 0.5 + 0.5 * Math.sin(p * TAU * c * 2 + ph);
        const x = (x0 + (l.preset === "fireflies" ? Math.sin(p * TAU * c + ph) * 0.03 : 0)) * W;
        const y = (y0 + (l.preset === "fireflies" ? Math.cos(p * TAU * c + ph) * 0.03 : 0)) * H;
        ctx.globalAlpha = l.preset === "stars" ? 0.2 + tw * 0.8 : tw;
        ctx.shadowColor = l.color;
        ctx.shadowBlur = 10 * s;
        ctx.beginPath();
        if (l.preset === "stars") {
          const k = 2.2 * s;
          ctx.moveTo(x - k * 2, y);
          ctx.lineTo(x + k * 2, y);
          ctx.moveTo(x, y - k * 2);
          ctx.lineTo(x, y + k * 2);
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
        ctx.arc(x, y, 1.6 * s, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case "comets": {
      for (let i = 0; i < n; i++) {
        const y0 = r() * 0.6, ph = r(), len = (80 + r() * 120) * sz;
        const t = wrap(p * cyc(1) + ph);
        if (t > 0.6) continue;
        const x = -len + (t / 0.6) * (W + len * 2);
        const y = y0 * H + (t / 0.6) * H * 0.35;
        const g = ctx.createLinearGradient(x - len, y - len * 0.35, x, y);
        g.addColorStop(0, "transparent");
        g.addColorStop(1, l.color);
        ctx.strokeStyle = g;
        ctx.lineWidth = 2 * sz;
        ctx.beginPath();
        ctx.moveTo(x - len, y - len * 0.35);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      break;
    }
    case "rays": {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < n; i++) {
        const x0 = r() * W, wdt = (30 + r() * 80) * sz, ph = r() * TAU;
        ctx.globalAlpha = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(p * TAU * cyc(1) + ph));
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, l.color);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0, -10);
        ctx.lineTo(x0 + wdt, -10);
        ctx.lineTo(x0 + wdt * 2.2 - W * 0.15, H);
        ctx.lineTo(x0 + wdt * 0.6 - W * 0.15, H);
        ctx.fill();
      }
      break;
    }
    case "lightning": {
      // two strikes per loop at fixed phases
      const strikes = [0.12, 0.58];
      for (const s0 of strikes) {
        const d = p - s0;
        if (d < 0 || d > 0.06) continue;
        const a = 1 - d / 0.06;
        ctx.globalAlpha = 0.35 * a;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = a;
        ctx.lineWidth = 2.5 * sz;
        ctx.shadowColor = l.color;
        ctx.shadowBlur = 18;
        const rr = rng(l.seed + Math.round(s0 * 1000));
        let x = W * (0.2 + rr() * 0.6), y = 0;
        ctx.beginPath();
        ctx.moveTo(x, y);
        while (y < H * 0.85) {
          x += (rr() - 0.5) * 60;
          y += 20 + rr() * 30;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }
    case "matrix": {
      const col = Math.max(8, 14 * sz);
      ctx.font = `${col}px monospace`;
      const cols = Math.ceil(W / col);
      const glyphs = "ｱｲｳｴｵｶｷｸｹｺ0123456789ABCDEF";
      for (let c = 0; c < cols; c++) {
        if (r() > 0.35 + l.density * 0.6) continue;
        const ph = r(), len = 6 + Math.floor(r() * 14), cy = cyc(1 + Math.floor(r() * 2));
        const head = wrap(p * cy + ph) * (H / col + len);
        for (let k = 0; k < len; k++) {
          const row = Math.floor(head) - k;
          if (row < 0 || row * col > H) continue;
          ctx.globalAlpha = k === 0 ? 1 : 0.8 * (1 - k / len);
          ctx.fillStyle = k === 0 ? "#d9ffd9" : l.color;
          ctx.fillText(glyphs[(row * 7 + c * 13) % glyphs.length], c * col, row * col);
        }
      }
      break;
    }
  }
  ctx.restore();
}
