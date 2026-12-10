/**
 * Turns any supported file into a FrameSource: a uniform, time-addressable stream of drawable frames.
 * Routing is by sniffed magic bytes. Native browser decoders are preferred; ffmpeg.wasm is the
 * fallback for containers/codecs the browser cannot play.
 */
import { sniffFile, type MediaFormat, type SniffResult } from "../sniff";
import { ffmpegRun, toPlayableMp4 } from "../ffmpeg";
import { snapFps } from "../scene/interp";

/** Decode failures with a user-facing message and a kind for the UI. */
export class DecodeError extends Error {
  constructor(
    message: string,
    public kind: "unsupported" | "decode" | "memory",
  ) {
    super(message);
    this.name = "DecodeError";
  }
}

export type SourceKind = "image" | "animation" | "video";

export interface FrameSource {
  id: string;
  name: string;
  kind: SourceKind;
  format: MediaFormat;
  width: number;
  height: number;
  /** 0 for stills */
  durationMs: number;
  /** native frame rate estimate (animations: from delays; video: 30 default) */
  fps: number;
  frameCount: number;
  bytes: number;
  /** object URL of the (possibly transcoded) original for <img>/<video> previews */
  url: string;
  /** Exact frame at time t (ms, wrapped). For videos this seeks; draw before the next call. */
  getFrame(t: number): Promise<CanvasImageSource>;
  /** Best-effort frame for realtime preview (never awaits). */
  previewFrame(t: number): CanvasImageSource | null;
  dispose(): void;
  notes: string[];
}

export interface DecodeOptions {
  onStatus?: (s: string) => void;
  onProgress?: (p: number) => void;
  /** cap decoded animation memory (bytes of RGBA) */
  maxAnimBytes?: number;
  /** max frames to keep for animations */
  maxFrames?: number;
}

let seq = 0;
const nextId = () => `src_${Date.now().toString(36)}_${(seq++).toString(36)}`;

/* ───────────────────────── stills ───────────────────────── */

async function bitmapFromBlob(blob: Blob, format: MediaFormat): Promise<ImageBitmap> {
  if (format === "svg") {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 1024;
      const h = img.naturalHeight || 1024;
      const c = new OffscreenCanvas(w, h);
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      return await createImageBitmap(c);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (format === "heic") {
    const heic2any = (await import("heic2any")).default;
    const out = await heic2any({ blob, toType: "image/png" });
    return createImageBitmap(Array.isArray(out) ? out[0] : out);
  }
  if (format === "tiff") {
    const UTIF = (await import("utif")).default;
    const buf = await blob.arrayBuffer();
    const ifds = UTIF.decode(buf);
    UTIF.decodeImage(buf, ifds[0]);
    const rgba = UTIF.toRGBA8(ifds[0]);
    const { width, height } = ifds[0] as { width: number; height: number };
    return createImageBitmap(new ImageData(new Uint8ClampedArray(rgba), width, height));
  }
  if (format === "psd") {
    const { readPsd } = await import("ag-psd");
    const psd = readPsd(await blob.arrayBuffer(), { skipLayerImageData: true, skipThumbnail: true, useImageData: true });
    const id = psd.imageData;
    if (!id) throw new Error("PSD has no composite image (save with 'Maximize compatibility')");
    return createImageBitmap(new ImageData(new Uint8ClampedArray(id.data), id.width, id.height));
  }
  return createImageBitmap(blob);
}

function stillSource(file: Blob, name: string, format: MediaFormat, bmp: ImageBitmap): FrameSource {
  const url = URL.createObjectURL(file);
  return {
    id: nextId(),
    name,
    kind: "image",
    format,
    width: bmp.width,
    height: bmp.height,
    durationMs: 0,
    fps: 0,
    frameCount: 1,
    bytes: file.size,
    url,
    getFrame: async () => bmp,
    previewFrame: () => bmp,
    dispose() {
      bmp.close();
      URL.revokeObjectURL(url);
    },
    notes: [],
  };
}

/* ───────────────────────── animations ───────────────────────── */

interface DecodedAnim {
  frames: ImageBitmap[];
  delays: number[];
  width: number;
  height: number;
  notes: string[];
}

function animSource(file: Blob, name: string, format: MediaFormat, a: DecodedAnim): FrameSource {
  const url = URL.createObjectURL(file);
  const starts: number[] = [];
  let total = 0;
  for (const d of a.delays) {
    starts.push(total);
    total += d;
  }
  const at = (t: number) => {
    if (a.frames.length === 1 || total <= 0) return a.frames[0];
    const tt = ((t % total) + total) % total;
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= tt) lo = mid;
      else hi = mid - 1;
    }
    return a.frames[lo];
  };
  return {
    id: nextId(),
    name,
    kind: a.frames.length > 1 ? "animation" : "image",
    format,
    width: a.width,
    height: a.height,
    durationMs: a.frames.length > 1 ? total : 0,
    fps: a.frames.length > 1 ? Math.round((1000 * a.frames.length) / Math.max(1, total)) : 0,
    frameCount: a.frames.length,
    bytes: file.size,
    url,
    getFrame: async (t) => at(t),
    previewFrame: (t) => at(t),
    dispose() {
      a.frames.forEach((f) => f.close());
      URL.revokeObjectURL(url);
    },
    notes: a.notes,
  };
}

/** scale so that all frames fit the memory budget */
function budgetScale(w: number, h: number, frames: number, maxBytes: number): number {
  const need = w * h * 4 * frames;
  return need <= maxBytes ? 1 : Math.sqrt(maxBytes / need);
}

async function decodeWithImageDecoder(file: Blob, mime: string, opts: DecodeOptions): Promise<DecodedAnim> {
  type IDCtor = new (init: { data: ReadableStream | ArrayBuffer; type: string }) => {
    tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
    completed: Promise<void>;
    decode(o: { frameIndex: number }): Promise<{ image: VideoFrame }>;
    close(): void;
  };
  const ID = (globalThis as unknown as { ImageDecoder: IDCtor }).ImageDecoder;
  const dec = new ID({ data: await file.arrayBuffer(), type: mime });
  await dec.tracks.ready;
  await dec.completed.catch(() => {});
  const count = Math.min(dec.tracks.selectedTrack?.frameCount ?? 1, opts.maxFrames ?? 1500);
  const first = (await dec.decode({ frameIndex: 0 })).image;
  const w0 = first.displayWidth;
  const h0 = first.displayHeight;
  const s = budgetScale(w0, h0, count, opts.maxAnimBytes ?? 768 * 1024 * 1024);
  const rw = Math.max(1, Math.round(w0 * s));
  const rh = Math.max(1, Math.round(h0 * s));
  const frames: ImageBitmap[] = [];
  const delays: number[] = [];
  const pushFrame = async (vf: VideoFrame) => {
    frames.push(await createImageBitmap(vf, s < 1 ? { resizeWidth: rw, resizeHeight: rh, resizeQuality: "high" } : undefined));
    // duration is in microseconds; GIF delays under 20ms are treated as 100ms by browsers
    const d = (vf.duration ?? 100000) / 1000;
    delays.push(d < 20 ? 100 : d);
    vf.close();
  };
  await pushFrame(first);
  for (let i = 1; i < count; i++) {
    opts.onProgress?.(i / count);
    await pushFrame((await dec.decode({ frameIndex: i })).image);
  }
  dec.close();
  const notes: string[] = [];
  if (s < 1) notes.push(`downscaled to ${rw}×${rh} to fit memory`);
  return { frames, delays, width: rw, height: rh, notes };
}

async function decodeGifFallback(file: Blob, opts: DecodeOptions): Promise<DecodedAnim> {
  const { parseGIF, decompressFrames } = await import("gifuct-js");
  const gif = parseGIF(await file.arrayBuffer());
  const raw = decompressFrames(gif, true).slice(0, opts.maxFrames ?? 1500);
  const { width, height } = gif.lsd;
  const s = budgetScale(width, height, raw.length, opts.maxAnimBytes ?? 768 * 1024 * 1024);
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const patchCanvas = new OffscreenCanvas(1, 1);
  const pctx = patchCanvas.getContext("2d")!;
  const frames: ImageBitmap[] = [];
  const delays: number[] = [];
  let restore: ImageData | null = null;
  for (let i = 0; i < raw.length; i++) {
    const f = raw[i];
    const { width: pw, height: ph, left, top } = f.dims;
    if (f.disposalType === 3) restore = ctx.getImageData(0, 0, width, height);
    patchCanvas.width = pw;
    patchCanvas.height = ph;
    pctx.putImageData(new ImageData(new Uint8ClampedArray(f.patch), pw, ph), 0, 0);
    ctx.drawImage(patchCanvas, left, top);
    frames.push(await createImageBitmap(canvas, s < 1 ? { resizeWidth: Math.round(width * s), resizeHeight: Math.round(height * s) } : undefined));
    delays.push(f.delay < 20 ? 100 : f.delay);
    if (f.disposalType === 2) ctx.clearRect(left, top, pw, ph);
    else if (f.disposalType === 3 && restore) ctx.putImageData(restore, 0, 0);
    opts.onProgress?.(i / raw.length);
  }
  return { frames, delays, width: Math.round(width * s), height: Math.round(height * s), notes: [] };
}

async function decodeApngFallback(file: Blob, opts: DecodeOptions): Promise<DecodedAnim> {
  const UPNG = (await import("upng-js")).default;
  const img = UPNG.decode(await file.arrayBuffer());
  const rgba = UPNG.toRGBA8(img).slice(0, opts.maxFrames ?? 1500);
  const frames: ImageBitmap[] = [];
  for (const buf of rgba) frames.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(buf), img.width, img.height)));
  const delays = img.frames.slice(0, frames.length).map((f) => (f.delay < 20 ? 100 : f.delay));
  return { frames, delays: delays.length ? delays : [100], width: img.width, height: img.height, notes: [] };
}

/* ───────────────────────── video ───────────────────────── */

function waitEvent(el: HTMLMediaElement, ev: string, timeout = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      cleanup();
      reject(new Error(`timeout waiting for ${ev}`));
    }, timeout);
    const ok = () => {
      cleanup();
      resolve();
    };
    const bad = () => {
      cleanup();
      reject(new Error(el.error?.message || "media error"));
    };
    const cleanup = () => {
      clearTimeout(t);
      el.removeEventListener(ev, ok);
      el.removeEventListener("error", bad);
    };
    el.addEventListener(ev, ok, { once: true });
    el.addEventListener("error", bad, { once: true });
  });
}

async function loadVideo(url: string): Promise<HTMLVideoElement> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.loop = true;
  v.preload = "auto";
  v.crossOrigin = "anonymous";
  v.src = url;
  await waitEvent(v, "loadeddata");
  if (!v.videoWidth || !v.videoHeight) throw new Error("video has no decodable picture");
  return v;
}

type RVFC = (cb: (now: number, meta: { mediaTime: number; presentedFrames: number }) => void) => number;

/**
 * The browser doesn't expose a video's frame rate, so play ~0.6 s muted and time the frames it presents.
 * Falls back to decoded-frame counts, then to 30.
 */
export async function measureVideoFps(v: HTMLVideoElement): Promise<number> {
  const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: RVFC }).requestVideoFrameCallback?.bind(v);
  // frames are only presented for elements in the document; park it out of sight while measuring
  const parked = !v.isConnected && typeof document !== "undefined";
  if (parked) {
    v.style.cssText = "position:fixed;left:-9999px;top:0;width:16px;height:16px;opacity:0;pointer-events:none";
    v.setAttribute("aria-hidden", "true");
    document.body.appendChild(v);
  }
  const times: number[] = [];
  const startFrames = v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0;
  const t0 = performance.now();
  try {
    await new Promise<void>((resolve) => {
      const stop = setTimeout(resolve, 900);
      if (rvfc) {
        const cb: Parameters<RVFC>[0] = (_now, meta) => {
          times.push(meta.mediaTime);
          if (times.length >= 16) {
            clearTimeout(stop);
            resolve();
          } else rvfc(cb);
        };
        rvfc(cb);
      }
      v.play().catch(() => {
        clearTimeout(stop);
        resolve();
      });
    });
  } finally {
    v.pause();
  }
  const played = v.currentTime;
  const frames = (v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0) - startFrames;
  v.currentTime = 0;
  if (parked) v.remove();
  const deltas = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((d) => d > 0.002)
    .sort((a, b) => a - b);
  // a slow machine drops frames, which only makes gaps longer: the short ones are the real frame time
  if (deltas.length >= 4) return snapFps(1 / deltas[Math.floor(deltas.length * 0.25)]);
  if (frames > 5 && played > 0.2 && performance.now() - t0 > 200) return snapFps(frames / played);
  return 30;
}

async function videoSource(file: Blob, name: string, format: MediaFormat, url: string, v: HTMLVideoElement, notes: string[]): Promise<FrameSource> {
  const durationMs = Number.isFinite(v.duration) ? v.duration * 1000 : 10000;
  const fps = await measureVideoFps(v).catch(() => 30);
  let seeking: Promise<void> = Promise.resolve();
  const seek = (t: number) => {
    seeking = seeking.then(async () => {
      const target = Math.min(Math.max(0, t / 1000), Math.max(0, v.duration - 0.001));
      if (Math.abs(v.currentTime - target) < 0.0005 && v.readyState >= 2) return;
      v.pause();
      v.currentTime = target;
      await waitEvent(v, "seeked");
      // make sure the decoded frame is presented
      const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
      if (rvfc) await Promise.race([new Promise<void>((r) => rvfc.call(v, () => r())), new Promise<void>((r) => setTimeout(r, 50))]);
    });
    return seeking;
  };
  return {
    id: nextId(),
    name,
    kind: "video",
    format,
    width: v.videoWidth,
    height: v.videoHeight,
    durationMs,
    fps,
    frameCount: Math.round((durationMs / 1000) * fps),
    bytes: file.size,
    url,
    async getFrame(t) {
      const tt = durationMs > 0 ? ((t % durationMs) + durationMs) % durationMs : 0;
      await seek(tt);
      return v;
    },
    previewFrame(t) {
      const tt = durationMs > 0 ? ((t % durationMs) + durationMs) % durationMs : 0;
      if (Math.abs(v.currentTime * 1000 - tt) > 180 && !v.seeking) v.currentTime = tt / 1000;
      if (v.paused) v.play().catch(() => {});
      return v.readyState >= 2 ? v : null;
    },
    dispose() {
      v.pause();
      v.removeAttribute("src");
      v.load();
      URL.revokeObjectURL(url);
    },
    notes,
  };
}

const NATIVE_VIDEO: MediaFormat[] = ["mp4", "m4v", "mov", "webm", "ogv", "3gp"];

/* ───────────────────────── router ───────────────────────── */

export async function decodeFile(file: File | Blob, opts: DecodeOptions = {}): Promise<FrameSource> {
  const name = (file as File).name ?? "media";
  const sniff: SniffResult = await sniffFile(file as File);
  const { format, cls, mime } = sniff;
  if (cls === "unknown") {
    // last resort: ffmpeg reads many containers we don't sniff (old camera formats, odd codecs)
    opts.onStatus?.("unknown format, trying ffmpeg…");
    try {
      const mp4 = await toPlayableMp4(file, (name.split(".").pop() ?? "bin").toLowerCase(), { onProgress: opts.onProgress, onStatus: opts.onStatus });
      const url = URL.createObjectURL(mp4);
      const v = await loadVideo(url);
      return videoSource(mp4, name, "mp4", url, v, ["unrecognised format; converted with ffmpeg"]);
    } catch {
      throw new DecodeError(`"${name}" isn't an image or video this app can read. Supported: MP4, MOV, WebM, MKV, AVI, WMV, FLV, MPEG, TS, 3GP, OGV, GIF, APNG, WebP, AVIF, PNG, JPG, BMP, ICO, SVG, TIFF, HEIC and PSD.`, "unsupported");
    }
  }

  if (cls === "image") {
    opts.onStatus?.(`decoding ${format.toUpperCase()}…`);
    try {
      return stillSource(file, name, format, await bitmapFromBlob(file, format));
    } catch (e) {
      // the browser can't decode it (e.g. AVIF/HEIC/BMP variants): convert one frame with ffmpeg
      if (format === "psd") throw e;
      opts.onStatus?.(`${format.toUpperCase()} not supported by this browser, converting with ffmpeg…`);
      try {
        const png = await ffmpegRun(file, format, { ext: "png", args: ["-frames:v", "1"], onStatus: opts.onStatus });
        const s = stillSource(file, name, format, await createImageBitmap(new Blob([png as BlobPart], { type: "image/png" })));
        s.notes.push("converted with ffmpeg because this browser can't decode it");
        return s;
      } catch {
        throw new DecodeError(`Couldn't decode "${name}" (${format.toUpperCase()}). The file may be damaged, or this browser can't read it. Try converting it to PNG first.`, "decode");
      }
    }
  }

  if (cls === "animation") {
    opts.onStatus?.(`decoding ${format.toUpperCase()} frames…`);
    const hasID = typeof (globalThis as { ImageDecoder?: unknown }).ImageDecoder === "function";
    let anim: DecodedAnim | null = null;
    if (hasID) {
      try {
        anim = await decodeWithImageDecoder(file, mime === "image/apng" ? "image/png" : mime, opts);
      } catch {
        anim = null;
      }
    }
    if (!anim) {
      if (format === "gif") anim = await decodeGifFallback(file, opts);
      else if (format === "apng") anim = await decodeApngFallback(file, opts);
      else {
        // animated webp/avif without ImageDecoder: keep the first frame
        const s = stillSource(file, name, format, await createImageBitmap(file));
        s.notes.push("this browser cannot decode animated WebP/AVIF; using the first frame");
        return s;
      }
    }
    return animSource(file, name, format, anim);
  }

  // video
  const notes: string[] = [];
  if (NATIVE_VIDEO.includes(format)) {
    const url = URL.createObjectURL(file);
    try {
      opts.onStatus?.("loading video…");
      const v = await loadVideo(url);
      return videoSource(file, name, format, url, v, notes);
    } catch {
      URL.revokeObjectURL(url);
      notes.push("browser could not decode this codec natively; transcoded with ffmpeg");
    }
  } else {
    notes.push(`${format.toUpperCase()} is not browser-playable; transcoded with ffmpeg`);
  }
  const mp4 = await toPlayableMp4(file, format, { onProgress: opts.onProgress, onStatus: opts.onStatus });
  const url = URL.createObjectURL(mp4);
  const v = await loadVideo(url);
  return videoSource(mp4, name, format, url, v, notes);
}

/** A source made of already-decoded frames (e.g. frames processed by an AI model). */
export function framesSource(frames: ImageBitmap[], delayMs: number, name: string): FrameSource {
  const delays = frames.map(() => Math.max(10, delayMs));
  const src = animSource(new Blob([], { type: "image/png" }), name, "png", { frames, delays, width: frames[0].width, height: frames[0].height, notes: [] });
  return { ...src, bytes: 0 };
}

/** Read every frame of a source at a fixed fps into ImageBitmaps (used by tools that need random access). */
export async function sampleFrames(src: FrameSource, fps: number, startMs = 0, endMs = src.durationMs, onProgress?: (p: number) => void): Promise<{ frames: ImageBitmap[]; delayMs: number }> {
  if (src.kind === "image") return { frames: [(await src.getFrame(0)) as ImageBitmap], delayMs: 0 };
  const step = 1000 / fps;
  const frames: ImageBitmap[] = [];
  const n = Math.max(1, Math.round((endMs - startMs) / step));
  for (let i = 0; i < n; i++) {
    const f = await src.getFrame(startMs + i * step);
    frames.push(await createImageBitmap(f as ImageBitmapSource));
    onProgress?.((i + 1) / n);
  }
  return { frames, delayMs: step };
}
