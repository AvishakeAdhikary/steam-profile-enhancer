import type { InterpMode } from "./interp";
/** Scene model shared by every visual tool. All coordinates are canvas (output) pixels. */

export interface Adjust {
  /** -1..1 */ brightness: number;
  /** 0..3, 1 = neutral */ contrast: number;
  /** 0..3, 1 = neutral */ saturation: number;
  /** degrees -180..180 */ hue: number;
  /** -1..1 warm/cool */ temperature: number;
  /** -1..1 green/magenta */ tint: number;
  /** 0.2..3, 1 = neutral */ gamma: number;
}

export const NEUTRAL_ADJUST: Adjust = { brightness: 0, contrast: 1, saturation: 1, hue: 0, temperature: 0, tint: 0, gamma: 1 };

export interface ChromaKey {
  enabled: boolean;
  /** hex colour or "auto" (sample image corners) */
  color: string;
  /** 0..1 */ similarity: number;
  /** 0..1 */ smoothness: number;
  /** 0..1 */ spill: number;
}

export const NO_CHROMA: ChromaKey = { enabled: false, color: "auto", similarity: 0.32, smoothness: 0.08, spill: 0.4 };

export type StillAnimKind = "none" | "breathing" | "float" | "sway" | "bounce" | "pulse" | "kenburns" | "shake" | "spin" | "wave" | "swing" | "zoom-pulse";

export interface StillAnim {
  kind: StillAnimKind;
  /** 0..1 */ strength: number;
  /** seconds per cycle; snapped so the loop is seamless */ period: number;
}

export type LayerEffectKind = "none" | "glow" | "outline" | "shadow" | "echo" | "light" | "sticker" | "aura";

export interface LayerBase {
  id: string;
  name: string;
  visible: boolean;
  locked?: boolean;
  opacity: number;
  blend: GlobalCompositeOperation;
  /** centre position */
  x: number;
  y: number;
  scale: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  anim: StillAnim;
  effect: LayerEffectKind;
  effectColor: string;
  /** 0..1 */ effectStrength: number;
  /** restrict layer to one workshop row (1-based) — "per-row" sources */
  clipRow?: number | null;
  /** restrict layer to a single slice id — "per-cell" sources */
  clipSlice?: string | null;
}

export interface MediaLayer extends LayerBase {
  type: "media";
  sourceId: string;
  /** base size: the layer is drawn at (srcW*baseScale)*scale */
  baseScale: number;
  trimStart: number;
  trimEnd: number;
  speed: number;
  reverse: boolean;
  /** play forward then backward (doubles the loop length) */
  pingpong?: boolean;
  /** make in-between frames when the output fps is above the source's (export only) */
  interp?: InterpMode;
  adjust: Adjust;
  chroma: ChromaKey;
  /** optional normalized crop of the source (0..1) */
  crop?: { x: number; y: number; w: number; h: number } | null;
  /** optional alpha mask painted by the user (same size as source, white = keep) */
  maskId?: string | null;
  /** how baseScale is derived from the layer's region when the canvas changes */
  fit: "cover" | "contain" | "width" | "height" | "free";
}

export type TextStyleId =
  | "plain" | "outline" | "shadow" | "neon" | "neon-flicker" | "chrome" | "gold" | "holo" | "rainbow" | "glitch"
  | "gradient" | "retro" | "fire" | "ice" | "typewriter" | "wave" | "bounce" | "pulse" | "marquee" | "stroke" | "pixel" | "scan";

export interface TextLayer extends LayerBase {
  type: "text";
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic: boolean;
  color: string;
  color2: string;
  align: CanvasTextAlign;
  letterSpacing: number;
  lineHeight: number;
  style: TextStyleId;
  strokeColor: string;
  strokeWidth: number;
  vertical: boolean;
  /** 0..1 animation intensity */ intensity: number;
}

export type ParticlePreset =
  | "snow" | "rain" | "sakura" | "embers" | "fireflies" | "bubbles" | "leaves" | "stars" | "lightning"
  | "comets" | "rays" | "confetti" | "dust" | "hearts" | "matrix" | "sparks";

export interface ParticleLayer extends LayerBase {
  type: "particles";
  preset: ParticlePreset;
  /** 0..1 */ density: number;
  /** 0..2 */ speed: number;
  /** 0.2..3 */ size: number;
  color: string;
  seed: number;
}

export interface ShapeLayer extends LayerBase {
  type: "shape";
  shape: "rect" | "ellipse" | "linear" | "radial";
  w: number;
  h: number;
  fill: string;
  fill2: string;
  radius: number;
}

export type Layer = MediaLayer | TextLayer | ParticleLayer | ShapeLayer;
export type LayerType = Layer["type"];

export type FrameKind = "none" | "line" | "double" | "corners" | "neon" | "dashed" | "rgb" | "comet" | "pulse" | "glow" | "gradient" | "pixel";

export interface FrameStyle {
  kind: FrameKind;
  color: string;
  color2: string;
  width: number;
  /** "each" = around every output file, "whole" = around the composed showcase */
  scope: "each" | "whole";
  radius: number;
}

export const NO_FRAME: FrameStyle = { kind: "none", color: "#fb2c36", color2: "#40d1f7", width: 3, scope: "each", radius: 0 };

export interface PostFx {
  look: string;
  /** 0..1 how strongly the look applies */
  lookAmount: number;
  adjust: Adjust;
  vignette: number;
  grain: number;
  scanlines: number;
  glitch: number;
  rgbSplit: number;
  pixelate: number;
  bloom: number;
  posterize: number;
  sharpen: number;
  /** duotone mapping (mix 0 disables) */
  duoA: string;
  duoB: string;
  duoMix: number;
}

export const NEUTRAL_POST: PostFx = {
  look: "original",
  lookAmount: 1,
  adjust: NEUTRAL_ADJUST,
  vignette: 0,
  grain: 0,
  scanlines: 0,
  glitch: 0,
  rgbSplit: 0,
  pixelate: 0,
  bloom: 0,
  posterize: 0,
  sharpen: 0,
  duoA: "#000000",
  duoB: "#ffffff",
  duoMix: 0,
};

export interface Scene {
  width: number;
  height: number;
  durationMs: number;
  fps: number;
  /** null = transparent */
  background: string | null;
  layers: Layer[];
  post: PostFx;
  frame: FrameStyle;
}

export const uid = (p = "l") => `${p}_${Math.random().toString(36).slice(2, 9)}`;

export function baseLayer(name: string, x: number, y: number): LayerBase {
  return {
    id: uid(),
    name,
    visible: true,
    opacity: 1,
    blend: "source-over",
    x,
    y,
    scale: 1,
    rotation: 0,
    flipX: false,
    flipY: false,
    anim: { kind: "none", strength: 0.5, period: 3 },
    effect: "none",
    effectColor: "#fb2c36",
    effectStrength: 0.5,
    clipRow: null,
    clipSlice: null,
  };
}

export function mediaLayer(sourceId: string, name: string, canvasW: number, canvasH: number, srcW: number, srcH: number, fit: "cover" | "contain" = "cover", durationMs = 0): MediaLayer {
  const s = fit === "cover" ? Math.max(canvasW / srcW, canvasH / srcH) : Math.min(canvasW / srcW, canvasH / srcH);
  return {
    ...baseLayer(name, canvasW / 2, canvasH / 2),
    type: "media",
    sourceId,
    baseScale: s,
    trimStart: 0,
    trimEnd: durationMs,
    speed: 1,
    reverse: false,
    adjust: { ...NEUTRAL_ADJUST },
    chroma: { ...NO_CHROMA },
    crop: null,
    maskId: null,
    fit,
  };
}

export function textLayer(text: string, x: number, y: number, size = 48): TextLayer {
  return {
    ...baseLayer("Text", x, y),
    type: "text",
    text,
    fontFamily: "JetBrains Mono",
    fontSize: size,
    fontWeight: 800,
    italic: false,
    color: "#f3efef",
    color2: "#fb2c36",
    align: "center",
    letterSpacing: 0,
    lineHeight: 1.15,
    style: "neon",
    strokeColor: "#000000",
    strokeWidth: 0,
    vertical: false,
    intensity: 0.6,
    effectColor: "#fb2c36",
  };
}

export function particleLayer(preset: ParticlePreset, w: number, h: number): ParticleLayer {
  return { ...baseLayer(`Particles · ${preset}`, w / 2, h / 2), type: "particles", preset, density: 0.5, speed: 1, size: 1, color: "#ffffff", seed: Math.floor(Math.random() * 1e6) };
}

export function shapeLayer(shape: ShapeLayer["shape"], w: number, h: number): ShapeLayer {
  return { ...baseLayer(`Shape · ${shape}`, w / 2, h / 2), type: "shape", shape, w, h, fill: "#fb2c36", fill2: "#000000", radius: 0 };
}

export function emptyScene(width: number, height: number): Scene {
  return { width, height, durationMs: 3000, fps: 15, background: "#000000", layers: [], post: { ...NEUTRAL_POST, adjust: { ...NEUTRAL_ADJUST } }, frame: { ...NO_FRAME } };
}

/** Duration implied by the scene's animated media layers (stills → keep scene default). */
export function naturalDuration(scene: Scene, sourceDuration: (id: string) => number): number {
  let d = 0;
  for (const l of scene.layers) {
    if (l.type !== "media" || !l.visible) continue;
    const sd = sourceDuration(l.sourceId);
    if (sd > 0) d = Math.max(d, (((l.trimEnd || sd) - l.trimStart) / Math.max(0.05, l.speed)) * (l.pingpong ? 2 : 1));
  }
  return d;
}
