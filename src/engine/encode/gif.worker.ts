/// <reference lib="webworker" />
/**
 * GIF encoder worker. Holds one streaming encoder per part id.
 *  - global palette per part (computed from sampled frames), 1 index reserved for transparency
 *  - dithering: none | bayer (ordered, compresses well) | fs (Floyd–Steinberg)
 *  - "lossy": frame-diff transparency — pixels close to what is already on screen become transparent,
 *    which LZW compresses extremely well (the main lever for fitting under Steam's 5 MB limit)
 */
import { GIFEncoder, quantize, type GIFEncoderInstance, type Palette } from "gifenc";

export type Dither = "none" | "bayer" | "fs";

export interface BeginOpts {
  w: number;
  h: number;
  palette: Palette;
  dither: Dither;
  /** 0..1 */
  lossy: number;
  hasAlpha: boolean;
}

type InMsg =
  | { type: "palette"; rid: number; samples: ArrayBuffer[]; colors: number; hasAlpha: boolean }
  | { type: "begin"; id: string; opts: BeginOpts }
  | { type: "frame"; id: string; rgba: ArrayBuffer; delay: number }
  | { type: "end"; rid: number; id: string }
  | { type: "abort"; id: string };

interface State {
  enc: GIFEncoderInstance;
  opts: BeginOpts;
  first: boolean;
  /** palette index currently displayed at each pixel (for diff transparency) */
  shown: Uint8Array;
  tIndex: number;
  depth: number;
  lut: Map<number, number>;
  /** palette + reserved transparent slot, written with the first frame */
  full: Palette;
}

const states = new Map<string, State>();
const ctx = self as unknown as DedicatedWorkerGlobalScope;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

function nearest(pal: Palette, r: number, g: number, b: number, lut: Map<number, number>): number {
  const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
  const hit = lut.get(key);
  if (hit !== undefined) return hit;
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < pal.length; i++) {
    const p = pal[i];
    const dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
    const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  lut.set(key, best);
  return best;
}

function mapFrame(s: State, rgba: Uint8ClampedArray): Uint8Array {
  const { w, h, palette, dither, lossy, hasAlpha } = s.opts;
  const n = w * h;
  const idx = new Uint8Array(n);
  const amp = dither === "bayer" ? 48 / Math.sqrt(Math.max(1, palette.length) / 16) : 0;
  let err: Float32Array | null = null;
  if (dither === "fs") err = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      if (hasAlpha && rgba[o + 3] < 128) {
        idx[i] = s.tIndex;
        continue;
      }
      let r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
      if (amp) {
        const t = BAYER4[(y & 3) * 4 + (x & 3)] * amp;
        r += t;
        g += t;
        b += t;
      } else if (err) {
        r += err[i * 3];
        g += err[i * 3 + 1];
        b += err[i * 3 + 2];
      }
      r = r < 0 ? 0 : r > 255 ? 255 : r;
      g = g < 0 ? 0 : g > 255 ? 255 : g;
      b = b < 0 ? 0 : b > 255 ? 255 : b;
      const k = nearest(palette, r | 0, g | 0, b | 0, s.lut);
      idx[i] = k;
      if (err) {
        const p = palette[k];
        const er = r - p[0], eg = g - p[1], eb = b - p[2];
        const push = (j: number, f: number) => {
          err![j * 3] += er * f;
          err![j * 3 + 1] += eg * f;
          err![j * 3 + 2] += eb * f;
        };
        if (x + 1 < w) push(i + 1, 7 / 16);
        if (y + 1 < h) {
          if (x > 0) push(i + w - 1, 3 / 16);
          push(i + w, 5 / 16);
          if (x + 1 < w) push(i + w + 1, 1 / 16);
        }
      }
    }
  }
  // frame-diff transparency (not with real alpha: those need dispose=2)
  if (!s.first && !hasAlpha) {
    const thr = lossy * lossy * 2400; // weighted squared distance
    for (let i = 0; i < n; i++) {
      const cur = idx[i];
      const prev = s.shown[i];
      if (cur === prev) {
        idx[i] = s.tIndex;
        continue;
      }
      if (thr > 0) {
        const a = palette[cur], b = palette[prev];
        const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
        if (dr * dr * 2 + dg * dg * 4 + db * db * 3 <= thr) {
          idx[i] = s.tIndex;
          continue;
        }
      }
      s.shown[i] = cur;
    }
  } else if (!hasAlpha) s.shown.set(idx);
  return idx;
}

function buildPalette(samples: ArrayBuffer[], colors: number, hasAlpha: boolean): Palette {
  // gather opaque pixels, subsampled to ≤ ~1.5M px
  let total = 0;
  for (const s of samples) total += s.byteLength / 4;
  const step = Math.max(1, Math.floor(total / 1_500_000));
  const out = new Uint8Array(Math.ceil(total / step) * 4 + 4);
  let o = 0;
  let k = 0;
  for (const s of samples) {
    const v = new Uint8Array(s);
    for (let i = 0; i < v.length; i += 4) {
      if (k++ % step) continue;
      if (hasAlpha && v[i + 3] < 128) continue;
      out[o++] = v[i];
      out[o++] = v[i + 1];
      out[o++] = v[i + 2];
      out[o++] = 255;
    }
  }
  if (o === 0) return [[0, 0, 0]];
  const pal = quantize(out.subarray(0, o), Math.max(2, Math.min(255, colors - 1)), { format: "rgb565" });
  return pal.map((c) => [c[0], c[1], c[2]]);
}

ctx.onmessage = (e: MessageEvent<InMsg>) => {
  const m = e.data;
  try {
    if (m.type === "palette") {
      ctx.postMessage({ type: "palette", rid: m.rid, palette: buildPalette(m.samples, m.colors, m.hasAlpha) });
    } else if (m.type === "begin") {
      const palette = m.opts.palette.slice(0, 255);
      const tIndex = palette.length;
      const full = [...palette, [0, 0, 0]];
      const depth = Math.max(2, Math.ceil(Math.log2(full.length)));
      states.set(m.id, {
        enc: GIFEncoder({ initialCapacity: 1 << 20 }),
        opts: { ...m.opts, palette },
        first: true,
        shown: new Uint8Array(m.opts.w * m.opts.h),
        tIndex,
        depth,
        lut: new Map(),
        full,
      });
    } else if (m.type === "frame") {
      const s = states.get(m.id);
      if (!s) return;
      const idx = mapFrame(s, new Uint8ClampedArray(m.rgba));
      s.enc.writeFrame(idx, s.opts.w, s.opts.h, {
        palette: s.first ? s.full : undefined,
        delay: m.delay,
        transparent: true,
        transparentIndex: s.tIndex,
        dispose: s.opts.hasAlpha ? 2 : 1,
        colorDepth: s.depth,
        repeat: 0,
      });
      s.first = false;
      ctx.postMessage({ type: "ack", id: m.id });
    } else if (m.type === "end") {
      const s = states.get(m.id);
      if (!s) {
        ctx.postMessage({ type: "error", rid: m.rid, message: "unknown part" });
        return;
      }
      s.enc.finish();
      const bytes = s.enc.bytes();
      states.delete(m.id);
      ctx.postMessage({ type: "done", rid: m.rid, bytes }, [bytes.buffer]);
    } else if (m.type === "abort") {
      states.delete(m.id);
    }
  } catch (err) {
    ctx.postMessage({ type: "error", rid: (m as { rid?: number }).rid ?? -1, message: String((err as Error)?.message ?? err) });
  }
};
