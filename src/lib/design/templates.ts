/**
 * Built-in Designer templates. Each builds layers for any canvas size, so a template works on
 * every showcase layout. Media layers are added by the user on top/bottom.
 */
import { NEUTRAL_POST, NO_FRAME, particleLayer, shapeLayer, textLayer, type FrameStyle, type Layer, type ParticlePreset, type Scene, type TextStyleId } from "@/engine/scene/types";

export interface DesignTemplate {
  id: string;
  label: string;
  /** swatch colours for the picker */
  swatch: [string, string];
  build: (W: number, H: number, title: string) => Pick<Scene, "layers" | "background" | "durationMs" | "fps"> & { post: Partial<Scene["post"]>; frame: Partial<FrameStyle> };
}

function bg(W: number, H: number, kind: "linear" | "radial", a: string, b: string): Layer {
  const s = shapeLayer(kind, W, H);
  s.name = "Background";
  s.fill = a;
  s.fill2 = b;
  return s;
}

function title(W: number, H: number, text: string, style: TextStyleId, color: string, color2: string, size = 0.14): Layer {
  const t = textLayer(text, W / 2, H / 2, Math.round(Math.min(W, H * 2.2) * size));
  t.style = style;
  t.color = color;
  t.color2 = color2;
  t.name = "Title";
  return t;
}

function fx(W: number, H: number, preset: ParticlePreset, color: string, density = 0.5): Layer {
  const p = particleLayer(preset, W, H);
  p.color = color;
  p.density = density;
  return p;
}

const T = (id: string, label: string, swatch: [string, string], build: DesignTemplate["build"]): DesignTemplate => ({ id, label, swatch, build });

export const DESIGN_TEMPLATES: DesignTemplate[] = [
  T("neon-night", "Neon night", ["#ff2bd6", "#1a0630"], (W, H, s) => ({
    background: "#07020f",
    layers: [bg(W, H, "radial", "#2a0a4a", "#07020f"), fx(W, H, "fireflies", "#ff6ef0", 0.45), title(W, H, s, "neon-flicker", "#ffe9ff", "#ff2bd6")],
    post: { look: "neon", lookAmount: 0.5, bloom: 0.35 },
    frame: { kind: "neon", color: "#ff2bd6", color2: "#40d1f7" },
    durationMs: 3000,
    fps: 15,
  })),
  T("snowfall", "Snowfall", ["#cfe8ff", "#0b1a2e"], (W, H, s) => ({
    background: "#0b1a2e",
    layers: [bg(W, H, "linear", "#1d3557", "#05101c"), fx(W, H, "snow", "#ffffff", 0.6), title(W, H, s, "chrome", "#ffffff", "#9fd3ff")],
    post: { look: "cool", lookAmount: 0.6, vignette: 0.35 },
    frame: { kind: "none" },
    durationMs: 4000,
    fps: 15,
  })),
  T("sakura", "Sakura", ["#ffb7d5", "#3a1027"], (W, H, s) => ({
    background: "#2b0d1e",
    layers: [bg(W, H, "linear", "#ffb7d5", "#5a1d3d"), fx(W, H, "sakura", "#ffc6dd", 0.55), title(W, H, s, "holo", "#ffffff", "#ff7eb6")],
    post: { look: "dreamy", lookAmount: 0.5 },
    frame: { kind: "line", color: "#ffd6e7" },
    durationMs: 4000,
    fps: 15,
  })),
  T("glitch", "Glitch", ["#fb2c36", "#000000"], (W, H, s) => ({
    background: "#000000",
    layers: [title(W, H, s, "glitch", "#ffffff", "#fb2c36", 0.16)],
    post: { look: "glitch", lookAmount: 0.7, scanlines: 0.4, rgbSplit: 0.4 },
    frame: { kind: "corners", color: "#fb2c36" },
    durationMs: 2000,
    fps: 20,
  })),
  T("crt", "Retro CRT", ["#58e666", "#041004"], (W, H, s) => ({
    background: "#030a03",
    layers: [bg(W, H, "radial", "#0d2a0d", "#020602"), title(W, H, s, "scan", "#58e666", "#b8ffbf")],
    post: { look: "crt", lookAmount: 0.8, scanlines: 0.5, vignette: 0.5 },
    frame: { kind: "pixel", color: "#58e666" },
    durationMs: 2000,
    fps: 15,
  })),
  T("embers", "Embers", ["#ff7a1a", "#1a0500"], (W, H, s) => ({
    background: "#120400",
    layers: [bg(W, H, "linear", "#000000", "#3a0d00"), fx(W, H, "embers", "#ff8a2a", 0.6), title(W, H, s, "fire", "#fff1d6", "#ff5a00")],
    post: { look: "dramatic", lookAmount: 0.4, bloom: 0.3 },
    frame: { kind: "glow", color: "#ff5a00" },
    durationMs: 3000,
    fps: 15,
  })),
  T("rain", "Rainy noir", ["#9aa5b1", "#0a0d10"], (W, H, s) => ({
    background: "#0a0d10",
    layers: [bg(W, H, "linear", "#1f2933", "#05070a"), fx(W, H, "rain", "#b8c4cf", 0.6), title(W, H, s, "shadow", "#e5e7eb", "#000000")],
    post: { look: "noir", lookAmount: 0.8, grain: 0.25 },
    frame: { kind: "none" },
    durationMs: 2000,
    fps: 20,
  })),
  T("matrix", "Matrix", ["#22ff66", "#000000"], (W, H, s) => ({
    background: "#000000",
    layers: [fx(W, H, "matrix", "#22ff66", 0.7), title(W, H, s, "typewriter", "#b9ffcf", "#22ff66")],
    post: { look: "matrix", lookAmount: 0.7 },
    frame: { kind: "line", color: "#22ff66" },
    durationMs: 3000,
    fps: 15,
  })),
  T("vapor", "Vaporwave", ["#ff71ce", "#01cdfe"], (W, H, s) => ({
    background: "#1b0638",
    layers: [bg(W, H, "linear", "#ff71ce", "#01cdfe"), fx(W, H, "stars", "#ffffff", 0.4), title(W, H, s, "retro", "#fffb96", "#b967ff")],
    post: { look: "vaporwave", lookAmount: 0.6, scanlines: 0.2 },
    frame: { kind: "gradient", color: "#ff71ce", color2: "#01cdfe" },
    durationMs: 3000,
    fps: 15,
  })),
  T("storm", "Lightning", ["#c7d2fe", "#0b1026"], (W, H, s) => ({
    background: "#050816",
    layers: [bg(W, H, "radial", "#1e1b4b", "#020314"), fx(W, H, "rain", "#a5b4fc", 0.4), fx(W, H, "lightning", "#e0e7ff", 0.5), title(W, H, s, "ice", "#eef2ff", "#818cf8")],
    post: { look: "night", lookAmount: 0.6 },
    frame: { kind: "none" },
    durationMs: 3000,
    fps: 20,
  })),
  T("fireflies", "Forest glow", ["#d9f99d", "#052e16"], (W, H, s) => ({
    background: "#021a0c",
    layers: [bg(W, H, "radial", "#14532d", "#021a0c"), fx(W, H, "fireflies", "#ecfccb", 0.55), title(W, H, s, "gradient", "#ecfccb", "#4ade80")],
    post: { look: "moody", lookAmount: 0.4, bloom: 0.3 },
    frame: { kind: "double", color: "#86efac" },
    durationMs: 4000,
    fps: 15,
  })),
  T("rgb", "RGB gamer", ["#ff0000", "#0000ff"], (W, H, s) => ({
    background: "#050505",
    layers: [title(W, H, s, "rainbow", "#ffffff", "#00ffff")],
    post: { look: "vivid", lookAmount: 0.5 },
    frame: { kind: "rgb", width: 4 },
    durationMs: 2000,
    fps: 20,
  })),
  T("comets", "Comets", ["#fde68a", "#0c0a09"], (W, H, s) => ({
    background: "#0c0a09",
    layers: [fx(W, H, "stars", "#ffffff", 0.5), fx(W, H, "comets", "#fde68a", 0.4), title(W, H, s, "gold", "#fff7d6", "#f59e0b")],
    post: { look: "warm", lookAmount: 0.4 },
    frame: { kind: "comet", color: "#fde68a" },
    durationMs: 3000,
    fps: 15,
  })),
  T("rays", "Light rays", ["#fff7ae", "#2b2200"], (W, H, s) => ({
    background: "#1a1400",
    layers: [bg(W, H, "radial", "#5c4500", "#120d00"), fx(W, H, "rays", "#fff7ae", 0.5), fx(W, H, "dust", "#fff7ae", 0.4), title(W, H, s, "outline", "#fffbea", "#facc15")],
    post: { look: "gold", lookAmount: 0.4, bloom: 0.3 },
    frame: { kind: "none" },
    durationMs: 4000,
    fps: 15,
  })),
  T("signal", "Signal (this site)", ["#fb2c36", "#080606"], (W, H, s) => ({
    background: "#080606",
    layers: [bg(W, H, "radial", "#2a0607", "#080606"), fx(W, H, "sparks", "#ff6568", 0.35), title(W, H, s, "pulse", "#f3efef", "#fb2c36")],
    post: { look: "signal", lookAmount: 0.5, scanlines: 0.15 },
    frame: { kind: "pulse", color: "#fb2c36" },
    durationMs: 2000,
    fps: 15,
  })),
  T("cyber", "Cyberpunk", ["#f9f871", "#00d1ff"], (W, H, s) => ({
    background: "#0a0014",
    layers: [bg(W, H, "linear", "#120024", "#001a2c"), fx(W, H, "rain", "#00d1ff", 0.35), title(W, H, s, "neon", "#f9f871", "#00d1ff")],
    post: { look: "cyberpunk", lookAmount: 0.7, rgbSplit: 0.15 },
    frame: { kind: "dashed", color: "#f9f871" },
    durationMs: 2000,
    fps: 20,
  })),
];

export function applyTemplate(scene: Scene, t: DesignTemplate, text: string, keepMedia: boolean): Scene {
  const b = t.build(scene.width, scene.height, text);
  const media = keepMedia ? scene.layers.filter((l) => l.type === "media") : [];
  // template background goes under the user's media, effects + text on top
  const under = b.layers.filter((l) => l.type === "shape");
  const over = b.layers.filter((l) => l.type !== "shape");
  return {
    ...scene,
    background: b.background,
    durationMs: media.length ? scene.durationMs : b.durationMs,
    fps: b.fps,
    layers: [...under, ...media, ...over],
    post: { ...NEUTRAL_POST, adjust: scene.post.adjust, ...b.post },
    frame: { ...NO_FRAME, ...b.frame },
  };
}
