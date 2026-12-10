/**
 * Pure pre/post-processing helpers for the AI models (no DOM, unit-tested).
 */

const roundTo = (n: number, m: number) => Math.max(m, Math.round(n / m) * m);

/** MODNet: shortest edge 512, both sides a multiple of 32; long side capped. */
export function matteInputSize(w: number, h: number, short = 512, mult = 32, maxLong = 1024): { w: number; h: number } {
  let s = short / Math.min(w, h);
  if (Math.max(w, h) * s > maxLong) s = maxLong / Math.max(w, h);
  return { w: roundTo(w * s, mult), h: roundTo(h * s, mult) };
}

/**
 * DPT / Depth Anything: keep aspect, scale so the side whose scale is closest to 1 hits 518,
 * then round each side to a multiple of 14. Long side capped to keep memory sane.
 */
export function depthInputSize(w: number, h: number, target = 518, mult = 14, maxLong = 1036): { w: number; h: number } {
  const sh = target / h, sw = target / w;
  let s = Math.abs(1 - sw) < Math.abs(1 - sh) ? sw : sh;
  if (Math.max(w, h) * s > maxLong) s = maxLong / Math.max(w, h);
  return { w: roundTo(w * s, mult), h: roundTo(h * s, mult) };
}

export const padUp = (n: number, m: number) => Math.ceil(n / m) * m;

/** RGBA bytes → planar CHW float32 with (v/255 - mean) / std. */
export function rgbaToCHW(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, mean = [0, 0, 0], std = [1, 1, 1]): Float32Array {
  const n = w * h;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    out[i] = (rgba[i * 4] / 255 - mean[0]) / std[0];
    out[n + i] = (rgba[i * 4 + 1] / 255 - mean[1]) / std[1];
    out[2 * n + i] = (rgba[i * 4 + 2] / 255 - mean[2]) / std[2];
  }
  return out;
}

/** RGBA bytes → CHW float32 in 0..1, padded to (pw, ph) by mirroring the edges (like Swin2SR's processor). */
export function rgbaToCHWPadded(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, pw: number, ph: number): Float32Array {
  const n = pw * ph;
  const out = new Float32Array(3 * n);
  // symmetric padding: w, w+1, … read w-1, w-2, …
  const mirror = (v: number, max: number) => (v < max ? v : Math.max(0, 2 * max - v - 1));
  for (let y = 0; y < ph; y++) {
    const sy = mirror(y, h);
    for (let x = 0; x < pw; x++) {
      const sx = mirror(x, w);
      const si = (sy * w + sx) * 4;
      const di = y * pw + x;
      out[di] = rgba[si] / 255;
      out[n + di] = rgba[si + 1] / 255;
      out[2 * n + di] = rgba[si + 2] / 255;
    }
  }
  return out;
}

/** CHW float (0..1) → RGBA bytes, cropping a (cw × ch) window at (ox, oy) out of a (w × h) plane. */
export function chwToRGBA(chw: Float32Array, w: number, h: number, ox = 0, oy = 0, cw = w, ch = h): Uint8ClampedArray {
  const n = w * h;
  const out = new Uint8ClampedArray(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = (y + oy) * w + (x + ox);
      const di = (y * cw + x) * 4;
      out[di] = chw[si] * 255 + 0.5;
      out[di + 1] = chw[n + si] * 255 + 0.5;
      out[di + 2] = chw[2 * n + si] * 255 + 0.5;
      out[di + 3] = 255;
    }
  }
  return out;
}

export function normalizeMinMax(a: Float32Array): Float32Array {
  let lo = Infinity, hi = -Infinity;
  for (const v of a) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const out = new Float32Array(a.length);
  const r = hi - lo || 1;
  for (let i = 0; i < a.length; i++) out[i] = (a[i] - lo) / r;
  return out;
}

export function sigmoidInPlace(a: Float32Array): Float32Array {
  for (let i = 0; i < a.length; i++) a[i] = 1 / (1 + Math.exp(-a[i]));
  return a;
}

export interface Tile {
  /** input rect read from the source (includes overlap) */
  x: number;
  y: number;
  w: number;
  h: number;
  /** the part of this tile that is kept, relative to the tile */
  kx: number;
  ky: number;
  kw: number;
  kh: number;
}

/**
 * Splits a w×h image into tiles of at most `size` px of kept area, each read with `overlap` px
 * of context on every side (clamped to the image). Kept areas cover the image exactly once.
 */
export function tilePlan(w: number, h: number, size: number, overlap: number): Tile[] {
  const tiles: Tile[] = [];
  for (let y0 = 0; y0 < h; y0 += size) {
    for (let x0 = 0; x0 < w; x0 += size) {
      const kw = Math.min(size, w - x0), kh = Math.min(size, h - y0);
      const x = Math.max(0, x0 - overlap), y = Math.max(0, y0 - overlap);
      const x1 = Math.min(w, x0 + kw + overlap), y1 = Math.min(h, y0 + kh + overlap);
      tiles.push({ x, y, w: x1 - x, h: y1 - y, kx: x0 - x, ky: y0 - y, kw, kh });
    }
  }
  return tiles;
}

/** float16 bits → float32 (for runtimes without Float16Array). */
export function halfToFloat(h: number): number {
  const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff;
  if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
  if (e === 0x1f) return f ? NaN : (s ? -1 : 1) * Infinity;
  return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
}

/** float32 → float16 bits (round to nearest). */
export function floatToHalf(v: number): number {
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  f32[0] = v;
  const x = u32[0];
  const sign = (x >> 16) & 0x8000;
  let e = ((x >> 23) & 0xff) - 127 + 15;
  let m = x & 0x7fffff;
  if (e <= 0) {
    if (e < -10) return sign;
    m = (m | 0x800000) >> (1 - e);
    return sign | ((m + 0x1000) >> 13);
  }
  if (e >= 0x1f) return sign | 0x7c00;
  m += 0x1000;
  if (m & 0x800000) {
    m = 0;
    e += 1;
    if (e >= 0x1f) return sign | 0x7c00;
  }
  return sign | (e << 10) | (m >> 13);
}

/** Binary little-endian PLY point cloud. */
export function writePly(points: { x: Float32Array; y: Float32Array; z: Float32Array; rgb: Uint8Array }): Uint8Array {
  const n = points.x.length;
  const header =
    "ply\nformat binary_little_endian 1.0\ncomment made with Steam Profile Enhancer\n" +
    `element vertex ${n}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`;
  const head = new TextEncoder().encode(header);
  const out = new Uint8Array(head.length + n * 15);
  out.set(head, 0);
  const dv = new DataView(out.buffer, head.length);
  for (let i = 0; i < n; i++) {
    const o = i * 15;
    dv.setFloat32(o, points.x[i], true);
    dv.setFloat32(o + 4, points.y[i], true);
    dv.setFloat32(o + 8, points.z[i], true);
    dv.setUint8(o + 12, points.rgb[i * 3]);
    dv.setUint8(o + 13, points.rgb[i * 3 + 1]);
    dv.setUint8(o + 14, points.rgb[i * 3 + 2]);
  }
  return out;
}

/** Remaps alpha with levels (low..high → 0..1). Used to tighten or soften a matte. */
export function levels(a: number, low: number, high: number): number {
  if (high <= low) return a >= low ? 1 : 0;
  return Math.min(1, Math.max(0, (a - low) / (high - low)));
}
