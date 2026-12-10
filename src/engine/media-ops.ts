/**
 * Source → output conversions shared by Convert / Optimizer / Loop / Upscale / Avatar.
 * Every path renders through the scene engine, so trim/crop/rotate/speed/looks apply everywhere.
 */
import type { InterpMode } from "./scene/interp";
import UPNG from "upng-js";
import { strToU8, zip, type Zippable } from "fflate";
import type { FrameSource } from "./decode";
import { emptyScene, mediaLayer, type MediaLayer, type Scene } from "./scene/types";
import { SceneRenderer } from "./scene/render";
import { getFx } from "./gl/fx";
import { getCapabilities } from "./capabilities";
import { singleLayout } from "@/lib/steam/layout";
import { exportShowcase, type QualityGoal } from "./export";
import { encodeCanvasVideo } from "./encode/video";
import { ffmpegRun } from "./ffmpeg";
import type { Dither } from "./encode/gif.worker";

export type ConvertFormat = "gif" | "mp4" | "webm" | "apng" | "webp" | "png" | "jpg" | "frames" | "sprite";

export interface SourceEdit {
  /** output width; height follows aspect (after crop/rotate) unless `height` set */
  width: number;
  height?: number;
  /** normalised crop rect 0..1 */
  crop: { x: number; y: number; w: number; h: number } | null;
  rotate: 0 | 90 | 180 | 270;
  flipX: boolean;
  flipY: boolean;
  trimStart: number;
  trimEnd: number;
  speed: number;
  reverse: boolean;
  fps: number;
  background: string | null;
  /** ping-pong: play forward then backward */
  pingpong?: boolean;
  /** make in-between frames when fps is above the source's */
  interp?: InterpMode;
}

export function defaultEdit(src: FrameSource): SourceEdit {
  return {
    width: src.width,
    crop: null,
    rotate: 0,
    flipX: false,
    flipY: false,
    trimStart: 0,
    trimEnd: src.durationMs,
    speed: 1,
    reverse: false,
    fps: Math.min(30, Math.max(8, Math.round(src.fps || 15))),
    background: null,
  };
}

/** output size implied by an edit */
export function editSize(src: FrameSource, e: SourceEdit): { w: number; h: number } {
  const cw = (e.crop?.w ?? 1) * src.width, ch = (e.crop?.h ?? 1) * src.height;
  const rot = e.rotate === 90 || e.rotate === 270;
  const aw = rot ? ch : cw, ah = rot ? cw : ch;
  const w = Math.max(1, Math.round(e.width));
  const h = Math.max(1, Math.round(e.height ?? (ah / aw) * w));
  return { w, h };
}

export function editDuration(src: FrameSource, e: SourceEdit): number {
  if (!src.durationMs) return 0;
  const d = ((e.trimEnd || src.durationMs) - e.trimStart) / Math.max(0.05, e.speed);
  return e.pingpong ? d * 2 : d;
}

export function sceneForEdit(src: FrameSource, e: SourceEdit): Scene {
  const { w, h } = editSize(src, e);
  const sc = emptyScene(w, h);
  sc.background = e.background;
  const dur = editDuration(src, e);
  sc.durationMs = dur || 1000;
  sc.fps = e.fps;
  const l: MediaLayer = mediaLayer(src.id, src.name, w, h, src.width, src.height, "contain", src.durationMs);
  l.crop = e.crop;
  const cw = (e.crop?.w ?? 1) * src.width, ch = (e.crop?.h ?? 1) * src.height;
  const rot = e.rotate === 90 || e.rotate === 270;
  l.baseScale = rot ? Math.min(w / ch, h / cw) : Math.min(w / cw, h / ch);
  l.rotation = e.rotate;
  l.flipX = e.flipX;
  l.flipY = e.flipY;
  l.trimStart = e.trimStart;
  l.trimEnd = e.trimEnd || src.durationMs;
  l.speed = e.speed;
  l.reverse = e.reverse;
  l.pingpong = !!e.pingpong;
  l.interp = e.interp ?? "off";
  sc.layers = [l];
  return sc;
}

/** maps output time → layer time for ping-pong (forward then backward) */
export function pingpongTime(t: number, dur: number): number {
  const half = dur / 2;
  const u = t % dur;
  return u < half ? u : dur - u;
}

export interface RenderCtx {
  sources: Map<string, FrameSource>;
  signal?: AbortSignal;
  onProgress?: (stage: string, p: number) => void;
}

/** Renders every output frame of a scene (exact), calling `each` with the canvas. */
export async function forEachFrame(scene: Scene, rc: RenderCtx, each: (c: OffscreenCanvas | HTMLCanvasElement, i: number, n: number, delayMs: number) => Promise<void> | void) {
  const fx = getFx(getCapabilities()?.engine ?? "cpu");
  const r = new SceneRenderer();
  const animated = scene.layers.some((l) => l.type === "media" && (rc.sources.get(l.sourceId)?.durationMs ?? 0) > 0);
  const n = animated ? Math.max(1, Math.round((scene.durationMs / 1000) * scene.fps)) : 1;
  // whole-millisecond delays that add up to the exact length (APNG/WebP can do 60 fps; GIF never comes here)
  const delays = Array.from({ length: n }, (_, i) => Math.round(((i + 1) * scene.durationMs) / n) - Math.round((i * scene.durationMs) / n));
  for (let i = 0; i < n; i++) {
    if (rc.signal?.aborted) throw new DOMException("cancelled", "AbortError");
    const tt = (i * scene.durationMs) / n;
    const c = await r.render(scene, tt, { sources: rc.sources, fx, exact: true }, i);
    await each(c, i, n, delays[i]);
    rc.onProgress?.("rendering", (i + 1) / n);
  }
}

async function toBlob(c: OffscreenCanvas | HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  if ("convertToBlob" in c) return c.convertToBlob({ type, quality: q });
  return new Promise((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), type, q));
}

export interface ConvertOptions extends RenderCtx {
  format: ConvertFormat;
  /** gif */
  budgetBytes?: number;
  quality?: QualityGoal;
  manual?: { colors: number; lossy: number } | null;
  dither?: Dither;
  hexFix?: boolean;
  /** jpg / webp quality 0..1 */
  q?: number;
  /** sprite sheet columns */
  cols?: number;
}

export interface ConvertResult {
  blob: Blob;
  ext: string;
  frames: number;
  note?: string;
}

const zipAsync = (tree: Zippable) => new Promise<Uint8Array>((res, rej) => zip(tree, (e, d) => (e ? rej(e) : res(d))));

export async function convertScene(scene: Scene, o: ConvertOptions): Promise<ConvertResult> {
  switch (o.format) {
    case "gif":
    case "png":
    case "jpg": {
      const res = await exportShowcase({
        scene,
        layout: singleLayout(scene.width, scene.height),
        sources: o.sources,
        format: o.format,
        budgetBytes: o.budgetBytes ?? Number.MAX_SAFE_INTEGER,
        quality: o.quality,
        manual: o.manual,
        dither: o.dither,
        hexFix: o.hexFix ?? false,
        onProgress: o.onProgress,
        signal: o.signal,
      });
      const f = res.files[0];
      return { blob: new Blob([f.bytes as BlobPart], { type: f.ext === "gif" ? "image/gif" : f.ext === "png" ? "image/png" : "image/jpeg" }), ext: f.ext, frames: res.frames, note: res.warnings.join(" ") || undefined };
    }
    case "mp4":
    case "webm": {
      const n = Math.max(1, Math.round((scene.durationMs / 1000) * scene.fps));
      const out = document.createElement("canvas");
      out.width = scene.width + (scene.width % 2);
      out.height = scene.height + (scene.height % 2);
      const ctx = out.getContext("2d")!;
      const fx = getFx(getCapabilities()?.engine ?? "cpu");
      const r = new SceneRenderer();
      const blob = await encodeCanvasVideo({
        canvas: out,
        width: out.width,
        height: out.height,
        fps: scene.fps,
        frames: n,
        format: o.format,
        signal: o.signal,
        onProgress: (p) => o.onProgress?.("encoding", p),
        draw: async (i) => {
          const t = (i / scene.fps) * 1000;
          const c = await r.render({ ...scene, background: scene.background ?? "#000000" }, t, { sources: o.sources, fx, exact: true }, i);
          ctx.drawImage(c, 0, 0, out.width, out.height);
        },
      });
      return { blob, ext: o.format, frames: n };
    }
    case "apng":
    case "webp": {
      const frames: ArrayBuffer[] = [];
      const dels: number[] = [];
      await forEachFrame(scene, o, (c, _i, _n, d) => {
        const ctx = c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
        frames.push(ctx.getImageData(0, 0, c.width, c.height).data.buffer.slice(0));
        dels.push(d);
      });
      const apng = UPNG.encode(frames, scene.width, scene.height, 0, dels);
      if (o.format === "apng") return { blob: new Blob([apng], { type: "image/apng" }), ext: "png", frames: frames.length };
      const q = Math.round((o.q ?? 0.8) * 100);
      const webp = await ffmpegRun(new Blob([apng]), "apng", { ext: "webp", args: ["-c:v", "libwebp", "-loop", "0", "-q:v", String(q), "-pix_fmt", "yuva420p"], onProgress: (p) => o.onProgress?.("ffmpeg webp", p), onStatus: (s) => o.onProgress?.(s, 0) });
      return { blob: new Blob([webp as BlobPart], { type: "image/webp" }), ext: "webp", frames: frames.length };
    }
    case "frames": {
      const tree: Zippable = {};
      let count = 0;
      await forEachFrame(scene, o, async (c, i, n) => {
        const b = await toBlob(c, "image/png");
        tree[`frame_${String(i + 1).padStart(String(n).length, "0")}.png`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
        count++;
      });
      tree["frames.txt"] = strToU8(`${count} frames · ${scene.width}×${scene.height} · ${scene.fps} fps\n`);
      return { blob: new Blob([(await zipAsync(tree)) as BlobPart], { type: "application/zip" }), ext: "zip", frames: count };
    }
    case "sprite": {
      const cells: ImageBitmap[] = [];
      await forEachFrame(scene, o, async (c) => void cells.push(await createImageBitmap(c)));
      const cols = Math.max(1, Math.min(o.cols ?? Math.ceil(Math.sqrt(cells.length)), cells.length));
      const rows = Math.ceil(cells.length / cols);
      const sheet = new OffscreenCanvas(cols * scene.width, rows * scene.height);
      const ctx = sheet.getContext("2d")!;
      cells.forEach((b, i) => {
        ctx.drawImage(b, (i % cols) * scene.width, Math.floor(i / cols) * scene.height);
        b.close();
      });
      return { blob: await sheet.convertToBlob({ type: "image/png" }), ext: "png", frames: cells.length, note: `${cols}×${rows} grid of ${scene.width}×${scene.height}` };
    }
  }
}
