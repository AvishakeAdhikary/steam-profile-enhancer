import type { Adjust, PostFx } from "./types";

/** 3×4 affine colour matrix (row-major: r,g,b rows × [r g b offset]) operating on 0..1 values. */
export type ColorMatrix = number[]; // length 12

export const IDENTITY: ColorMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function mul(a: ColorMatrix, b: ColorMatrix): ColorMatrix {
  // a ∘ b  (apply b first, then a)
  const o = new Array(12).fill(0);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c];
    o[r * 4 + 3] = a[r * 4] * b[3] + a[r * 4 + 1] * b[7] + a[r * 4 + 2] * b[11] + a[r * 4 + 3];
  }
  return o;
}

const LR = 0.2126, LG = 0.7152, LB = 0.0722;

function saturationM(s: number): ColorMatrix {
  const a = (1 - s) * LR, b = (1 - s) * LG, c = (1 - s) * LB;
  return [a + s, b, c, 0, a, b + s, c, 0, a, b, c + s, 0];
}

function hueM(deg: number): ColorMatrix {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r), sin = Math.sin(r);
  return [
    LR + cos * (1 - LR) + sin * -LR, LG + cos * -LG + sin * -LG, LB + cos * -LB + sin * (1 - LB), 0,
    LR + cos * -LR + sin * 0.143, LG + cos * (1 - LG) + sin * 0.14, LB + cos * -LB + sin * -0.283, 0,
    LR + cos * -LR + sin * -(1 - LR), LG + cos * -LG + sin * LG, LB + cos * (1 - LB) + sin * LB, 0,
  ];
}

function contrastM(c: number): ColorMatrix {
  const o = 0.5 * (1 - c);
  return [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o];
}

function brightnessM(b: number): ColorMatrix {
  return [1, 0, 0, b, 0, 1, 0, b, 0, 0, 1, b];
}

function gainsM(t: number, g: number): ColorMatrix {
  return [1 + 0.18 * t, 0, 0, 0, 0, 1 + 0.12 * g, 0, 0, 0, 0, 1 - 0.18 * t, 0];
}

export function adjustMatrix(a: Adjust): ColorMatrix {
  let m = IDENTITY;
  m = mul(gainsM(a.temperature, a.tint), m);
  m = mul(hueM(a.hue), m);
  m = mul(saturationM(a.saturation), m);
  m = mul(contrastM(a.contrast), m);
  m = mul(brightnessM(a.brightness), m);
  return m;
}

export function isNeutral(a: Adjust): boolean {
  return a.brightness === 0 && a.contrast === 1 && a.saturation === 1 && a.hue === 0 && a.temperature === 0 && a.tint === 0 && a.gamma === 1;
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "").trim();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}

/** Blend a look's adjust over the user's adjust by `amount`. */
export function mixAdjust(base: Adjust, look: Partial<Adjust>, amount: number): Adjust {
  const lerp = (a: number, b: number) => a + (b - a) * amount;
  return {
    brightness: base.brightness + lerp(0, look.brightness ?? 0),
    contrast: base.contrast * lerp(1, look.contrast ?? 1),
    saturation: base.saturation * lerp(1, look.saturation ?? 1),
    hue: base.hue + lerp(0, look.hue ?? 0),
    temperature: base.temperature + lerp(0, look.temperature ?? 0),
    tint: base.tint + lerp(0, look.tint ?? 0),
    gamma: base.gamma * lerp(1, look.gamma ?? 1),
  };
}

/** Flattened post parameters consumed by both the GPU and CPU fx processors. */
export interface FxParams {
  matrix: ColorMatrix;
  gamma: number;
  vignette: number;
  grain: number;
  scanlines: number;
  glitch: number;
  rgbSplit: number;
  pixelate: number;
  bloom: number;
  posterize: number;
  sharpen: number;
  duoA: [number, number, number];
  duoB: [number, number, number];
  duoMix: number;
}

export function fxIsIdentity(p: FxParams): boolean {
  return (
    p.matrix.every((v, i) => Math.abs(v - IDENTITY[i]) < 1e-6) &&
    p.gamma === 1 && !p.vignette && !p.grain && !p.scanlines && !p.glitch && !p.rgbSplit && !p.pixelate && !p.bloom && !p.posterize && !p.sharpen && !p.duoMix
  );
}

export type LookFx = Partial<Omit<PostFx, "adjust">> & { adjust?: Partial<Adjust> };

export function postToFx(post: PostFx, lookFx: LookFx): FxParams {
  const k = post.lookAmount;
  const adj = mixAdjust(post.adjust, lookFx.adjust ?? {}, k);
  const n = (key: keyof PostFx) => Math.max(post[key] as number, ((lookFx[key] as number) ?? 0) * k);
  const duoMix = Math.max(post.duoMix, (lookFx.duoMix ?? 0) * k);
  const useLookDuo = (lookFx.duoMix ?? 0) * k > post.duoMix;
  return {
    matrix: adjustMatrix(adj),
    gamma: adj.gamma,
    vignette: n("vignette"),
    grain: n("grain"),
    scanlines: n("scanlines"),
    glitch: n("glitch"),
    rgbSplit: n("rgbSplit"),
    pixelate: n("pixelate"),
    bloom: n("bloom"),
    posterize: n("posterize"),
    sharpen: n("sharpen"),
    duoA: hexToRgb(useLookDuo ? lookFx.duoA ?? post.duoA : post.duoA),
    duoB: hexToRgb(useLookDuo ? lookFx.duoB ?? post.duoB : post.duoB),
    duoMix,
  };
}
