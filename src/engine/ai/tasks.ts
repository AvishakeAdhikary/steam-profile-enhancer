"use client";
/**
 * AI tasks on top of the runtime: background matting, depth estimation and tiled super-resolution.
 * Pre/post-processing runs on the main thread with canvases; inference runs in the worker.
 */
import { runModel } from "./client";
import type { ModelSpec } from "./models";
import { chwToRGBA, depthInputSize, levels, matteInputSize, normalizeMinMax, padUp, rgbaToCHW, rgbaToCHWPadded, sigmoidInPlace, tilePlan } from "./prep";

type Src = CanvasImageSource;

function canvas(w: number, h: number) {
  return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
}

function pixels(src: Src, sw: number, sh: number, w: number, h: number, sx = 0, sy = 0): Uint8ClampedArray {
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/** Grayscale plane (0..1) at w×h → canvas whose alpha (and RGB) is that plane, scaled to outW×outH. */
export function planeToCanvas(plane: Float32Array, w: number, h: number, outW = w, outH = h, asAlpha = true): OffscreenCanvas {
  const c = canvas(w, h);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < plane.length; i++) {
    const v = Math.max(0, Math.min(255, plane[i] * 255 + 0.5));
    if (asAlpha) {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = v;
    } else {
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (outW === w && outH === h) return c;
  const o = canvas(outW, outH);
  const octx = o.getContext("2d")!;
  octx.imageSmoothingQuality = "high";
  octx.drawImage(c, 0, 0, outW, outH);
  return o;
}

/* ───────────── matting ───────────── */

export interface Matte {
  alpha: Float32Array;
  w: number;
  h: number;
}

export async function predictMatte(key: string, spec: ModelSpec, src: Src, sw: number, sh: number): Promise<Matte> {
  const { w, h } = spec.fixedSize ? { w: spec.fixedSize, h: spec.fixedSize } : matteInputSize(sw, sh);
  const input = rgbaToCHW(pixels(src, sw, sh, w, h), w, h, spec.mean, spec.std);
  const out = await runModel(key, input, [1, 3, h, w]);
  const alpha = spec.sigmoid ? sigmoidInPlace(out.data) : spec.stretch ? normalizeMinMax(out.data) : out.data;
  const oh = out.dims[out.dims.length - 2], ow = out.dims[out.dims.length - 1];
  return { alpha, w: ow, h: oh };
}

export interface MatteRefine {
  /** alpha below → 0 */
  low: number;
  /** alpha above → 1 */
  high: number;
  /** blur radius in source px */
  feather: number;
}

export const DEFAULT_REFINE: MatteRefine = { low: 0.08, high: 0.92, feather: 0 };

/** Matte → source-sized mask canvas (white, alpha = keep). */
export function matteToMask(m: Matte, outW: number, outH: number, r: MatteRefine = DEFAULT_REFINE): OffscreenCanvas {
  const a = new Float32Array(m.alpha.length);
  for (let i = 0; i < a.length; i++) a[i] = levels(m.alpha[i], r.low, r.high);
  const mask = planeToCanvas(a, m.w, m.h, outW, outH, true);
  if (r.feather <= 0) return mask;
  const f = canvas(outW, outH);
  const ctx = f.getContext("2d")!;
  ctx.filter = `blur(${r.feather}px)`;
  ctx.drawImage(mask, 0, 0);
  return f;
}

export type CutoutBg = { kind: "transparent" } | { kind: "color"; color: string } | { kind: "blur"; px: number };

/** Applies a mask to a frame: subject kept, background replaced. */
export function composeCutout(frame: Src, w: number, h: number, mask: CanvasImageSource, bg: CutoutBg = { kind: "transparent" }): OffscreenCanvas {
  const fg = canvas(w, h);
  const fctx = fg.getContext("2d")!;
  fctx.drawImage(frame, 0, 0, w, h);
  fctx.globalCompositeOperation = "destination-in";
  fctx.drawImage(mask, 0, 0, w, h);
  if (bg.kind === "transparent") return fg;
  const out = canvas(w, h);
  const ctx = out.getContext("2d")!;
  if (bg.kind === "color") {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.filter = `blur(${bg.px}px)`;
    ctx.drawImage(frame, -bg.px, -bg.px, w + bg.px * 2, h + bg.px * 2);
    ctx.filter = "none";
  }
  ctx.drawImage(fg, 0, 0);
  return out;
}

/* ───────────── depth ───────────── */

export interface DepthMap {
  /** 0..1, 1 = nearest */
  depth: Float32Array;
  w: number;
  h: number;
}

export async function predictDepth(key: string, spec: ModelSpec, src: Src, sw: number, sh: number): Promise<DepthMap> {
  const { w, h } = depthInputSize(sw, sh);
  const input = rgbaToCHW(pixels(src, sw, sh, w, h), w, h, spec.mean, spec.std);
  const out = await runModel(key, input, [1, 3, h, w]);
  const oh = out.dims[out.dims.length - 2], ow = out.dims[out.dims.length - 1];
  return { depth: normalizeMinMax(out.data), w: ow, h: oh };
}

/* ───────────── super-resolution ───────────── */

/**
 * Upscales one frame tile by tile (bounded memory on any size). Alpha, if any, is resized
 * smoothly and put back, because the models only see RGB.
 */
export async function upscaleFrameAi(
  key: string,
  spec: ModelSpec,
  backend: "webgpu" | "wasm",
  src: Src,
  sw: number,
  sh: number,
  onTile?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<OffscreenCanvas> {
  const S = spec.scale ?? 2, pad = spec.pad ?? 8;
  const tile = spec.tile?.[backend] ?? 128;
  const overlap = 12;
  const full = pixels(src, sw, sh, sw, sh);
  let hasAlpha = false;
  for (let i = 3; i < full.length; i += 4) if (full[i] < 255) { hasAlpha = true; break; }
  const out = canvas(sw * S, sh * S);
  const octx = out.getContext("2d")!;
  const tiles = tilePlan(sw, sh, tile, overlap);
  for (let i = 0; i < tiles.length; i++) {
    if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
    const t = tiles[i];
    const rgba = new Uint8ClampedArray(t.w * t.h * 4);
    for (let y = 0; y < t.h; y++) rgba.set(full.subarray(((t.y + y) * sw + t.x) * 4, ((t.y + y) * sw + t.x + t.w) * 4), y * t.w * 4);
    const pw = padUp(t.w, pad), ph = padUp(t.h, pad);
    const input = rgbaToCHWPadded(rgba, t.w, t.h, pw, ph);
    const r = await runModel(key, input, [1, 3, ph, pw]);
    const ow = r.dims[3], oh = r.dims[2];
    const piece = chwToRGBA(r.data, ow, oh, t.kx * S, t.ky * S, t.kw * S, t.kh * S);
    octx.putImageData(new ImageData(piece as Uint8ClampedArray<ArrayBuffer>, t.kw * S, t.kh * S), (t.x + t.kx) * S, (t.y + t.ky) * S);
    onTile?.(i + 1, tiles.length);
  }
  if (hasAlpha) {
    const a = canvas(sw * S, sh * S);
    const actx = a.getContext("2d")!;
    actx.imageSmoothingQuality = "high";
    actx.drawImage(src, 0, 0, sw, sh, 0, 0, sw * S, sh * S);
    octx.globalCompositeOperation = "destination-in";
    octx.drawImage(a, 0, 0);
    octx.globalCompositeOperation = "source-over";
  }
  return out;
}
