/**
 * Virtual FrameSources: sources whose frames are computed from another source on demand.
 * Used by Seamless Loop (crossfade) and Upscale (EPX / smooth), so every exporter just works.
 */
import type { FrameSource } from "./decode";

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function canvas(w: number, h: number): OffscreenCanvas {
  return new OffscreenCanvas(Math.max(1, w), Math.max(1, h));
}

let vseq = 0;

function virtualSource(base: FrameSource, o: { name: string; width: number; height: number; durationMs: number; render: (t: number, exact: boolean) => Promise<AnyCanvas | null> | AnyCanvas | null }): FrameSource {
  let last: AnyCanvas | null = null;
  let pending = false;
  const out: FrameSource = {
    ...base,
    id: `v_${Date.now().toString(36)}_${vseq++}`,
    name: o.name,
    width: o.width,
    height: o.height,
    durationMs: o.durationMs,
    frameCount: base.durationMs ? Math.max(1, Math.round((o.durationMs / 1000) * base.fps)) : 1,
    notes: [],
    async getFrame(t) {
      const c = await o.render(t, true);
      if (c) last = c;
      return (c ?? last ?? new OffscreenCanvas(1, 1)) as CanvasImageSource;
    },
    previewFrame(t) {
      if (!pending) {
        pending = true;
        Promise.resolve(o.render(t, false))
          .then((c) => {
            if (c) last = c;
          })
          .finally(() => (pending = false));
      }
      return last as CanvasImageSource | null;
    },
    dispose() {
      last = null;
    },
  };
  return out;
}

/* ───────────────────────── seamless loop ───────────────────────── */

/** small grayscale thumbnails for frame matching */
async function signature(src: FrameSource, t: number, size = 48): Promise<Float32Array> {
  const c = canvas(size, size);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(await src.getFrame(t), 0, 0, size, size);
  const d = ctx.getImageData(0, 0, size, size).data;
  const out = new Float32Array(size * size);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
  return out;
}

const diff = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
  return s / a.length;
};

export interface LoopCandidate {
  start: number;
  end: number;
  score: number;
}

/**
 * Finds (start, end) pairs whose frames look most alike: cutting there loops with the smallest jump.
 * Samples at `step` ms inside [from, to]; loop length between minLen and maxLen.
 */
export async function findLoopPoints(src: FrameSource, o: { from?: number; to?: number; minLen?: number; maxLen?: number; step?: number; onProgress?: (p: number) => void; signal?: AbortSignal }): Promise<LoopCandidate[]> {
  const from = o.from ?? 0, to = o.to ?? src.durationMs;
  const step = o.step ?? Math.max(33, (to - from) / 240);
  const minLen = o.minLen ?? 800, maxLen = o.maxLen ?? 8000;
  const times: number[] = [];
  for (let t = from; t <= to; t += step) times.push(t);
  const sigs: Float32Array[] = [];
  for (let i = 0; i < times.length; i++) {
    if (o.signal?.aborted) throw new DOMException("cancelled", "AbortError");
    sigs.push(await signature(src, times[i]));
    o.onProgress?.((i + 1) / times.length);
  }
  const cands: LoopCandidate[] = [];
  for (let i = 0; i < times.length; i++) {
    for (let j = i + 1; j < times.length; j++) {
      const len = times[j] - times[i];
      if (len < minLen || len > maxLen) continue;
      // compare the frame after the cut with the start (end frame ≈ start frame)
      const score = diff(sigs[i], sigs[j]) - Math.min(0.004, len / 1e7); // tiny bias to longer loops
      cands.push({ start: times[i], end: times[j], score });
    }
  }
  cands.sort((a, b) => a.score - b.score);
  // keep distinct suggestions
  const picked: LoopCandidate[] = [];
  for (const c of cands) {
    if (picked.every((p) => Math.abs(p.start - c.start) > 300 || Math.abs(p.end - c.end) > 300)) picked.push(c);
    if (picked.length >= 6) break;
  }
  return picked;
}

/** Loop [a,b] with an X ms crossfade so out(D) == out(0). Output length D = (b-a) - X. */
export function makeCrossfadeSource(src: FrameSource, a: number, b: number, fadeMs: number): FrameSource {
  const X = Math.max(0, Math.min(fadeMs, (b - a) / 2));
  const D = Math.max(50, b - a - X);
  const c = canvas(src.width, src.height);
  const ctx = c.getContext("2d")!;
  return virtualSource(src, {
    name: `${src.name} (loop)`,
    width: src.width,
    height: src.height,
    durationMs: D,
    render: async (t, exact) => {
      const u = ((t % D) + D) % D;
      const main = a + X + u;
      const getter = exact ? (tt: number) => src.getFrame(tt) : (tt: number) => src.previewFrame(tt);
      const f1 = await getter(Math.min(b, main));
      if (!f1) return null;
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(f1, 0, 0, c.width, c.height);
      if (X > 0 && u >= D - X) {
        const w = (u - (D - X)) / X;
        const f2 = await getter(a + (u - (D - X)));
        if (f2) {
          ctx.globalAlpha = w;
          ctx.drawImage(f2, 0, 0, c.width, c.height);
          ctx.globalAlpha = 1;
        }
      }
      return c;
    },
  });
}

/* ───────────────────────── upscale ───────────────────────── */

export type UpscaleMethod = "smooth" | "pixel" | "epx";

/** EPX / Scale2x: doubles pixel art while rounding diagonal edges. */
function scale2x(src: ImageData): ImageData {
  const w = src.width, h = src.height;
  const out = new ImageData(w * 2, h * 2);
  const s = new Uint32Array(src.data.buffer);
  const d = new Uint32Array(out.data.buffer);
  const W2 = w * 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const P = s[y * w + x];
      const A = y > 0 ? s[(y - 1) * w + x] : P;
      const B = x < w - 1 ? s[y * w + x + 1] : P;
      const C = x > 0 ? s[y * w + x - 1] : P;
      const D = y < h - 1 ? s[(y + 1) * w + x] : P;
      let e0 = P, e1 = P, e2 = P, e3 = P;
      if (A !== D && C !== B) {
        if (C === A) e0 = A;
        if (A === B) e1 = B;
        if (D === C) e2 = C;
        if (B === D) e3 = D;
      }
      const o = y * 2 * W2 + x * 2;
      d[o] = e0;
      d[o + 1] = e1;
      d[o + W2] = e2;
      d[o + W2 + 1] = e3;
    }
  }
  return out;
}

function upscaleFrame(frame: CanvasImageSource, sw: number, sh: number, factor: number, method: UpscaleMethod): OffscreenCanvas {
  const W = Math.round(sw * factor), H = Math.round(sh * factor);
  if (method === "epx") {
    let c = canvas(sw, sh);
    let ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(frame, 0, 0);
    let img = ctx.getImageData(0, 0, sw, sh);
    let f = 1;
    while (f * 2 <= factor) {
      img = scale2x(img);
      f *= 2;
    }
    c = canvas(img.width, img.height);
    ctx = c.getContext("2d")!;
    ctx.putImageData(img, 0, 0);
    if (img.width === W && img.height === H) return c;
    const out = canvas(W, H);
    const octx = out.getContext("2d")!;
    octx.imageSmoothingEnabled = false;
    octx.drawImage(c, 0, 0, W, H);
    return out;
  }
  if (method === "pixel") {
    const out = canvas(W, H);
    const ctx = out.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frame, 0, 0, W, H);
    return out;
  }
  // smooth: step up ≤2× at a time with high-quality resampling (sharper than one big jump)
  let cur: CanvasImageSource = frame;
  let cw = sw, ch = sh;
  while (cw < W || ch < H) {
    const nw = Math.min(W, Math.round(cw * 2)), nh = Math.min(H, Math.round(ch * 2));
    const c = canvas(nw, nh);
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(cur, 0, 0, nw, nh);
    cur = c;
    cw = nw;
    ch = nh;
  }
  return cur as OffscreenCanvas;
}

export function makeUpscaledSource(src: FrameSource, factor: number, method: UpscaleMethod): FrameSource {
  return virtualSource(src, {
    name: `${src.name} (${factor}× ${method})`,
    width: Math.round(src.width * factor),
    height: Math.round(src.height * factor),
    durationMs: src.durationMs,
    render: async (t, exact) => {
      const f = exact ? await src.getFrame(t) : src.previewFrame(t);
      return f ? upscaleFrame(f, src.width, src.height, factor, method) : null;
    },
  });
}
