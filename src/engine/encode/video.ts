/**
 * Canvas → MP4 (H.264) / WebM (VP9/VP8) via WebCodecs + muxers; realtime MediaRecorder fallback.
 * `draw(i)` must render frame i onto `canvas` before resolving.
 */
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from "mp4-muxer";
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from "webm-muxer";

export type VideoFormat = "mp4" | "webm";

export interface VideoEncodeOptions {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  fps: number;
  frames: number;
  format: VideoFormat;
  /** bits per second; default scales with resolution */
  bitrate?: number;
  draw: (i: number) => Promise<void> | void;
  onProgress?: (p: number) => void;
  signal?: AbortSignal;
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

async function pickCodec(format: VideoFormat, width: number, height: number, bitrate: number, fps: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const candidates = format === "mp4" ? ["avc1.640034", "avc1.640028", "avc1.4d0028", "avc1.42003e", "avc1.42001f"] : ["vp09.00.41.08", "vp09.00.40.08", "vp09.00.31.08", "vp8"];
  for (const codec of candidates) {
    const cfg: VideoEncoderConfig = { codec, width, height, bitrate, framerate: fps, latencyMode: "quality" };
    if (format === "mp4") (cfg as VideoEncoderConfig & { avc?: { format: string } }).avc = { format: "avc" };
    try {
      const s = await VideoEncoder.isConfigSupported(cfg);
      if (s.supported) return s.config ?? cfg;
    } catch {
      /* next */
    }
  }
  return null;
}

export async function canEncodeVideo(format: VideoFormat): Promise<"webcodecs" | "recorder" | false> {
  if (await pickCodec(format, 1280, 720, 4e6, 30)) return "webcodecs";
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(format === "mp4" ? "video/mp4" : "video/webm")) return "recorder";
  return false;
}

export async function encodeCanvasVideo(o: VideoEncodeOptions): Promise<Blob> {
  const width = even(o.width), height = even(o.height);
  const bitrate = o.bitrate ?? Math.round(Math.min(20e6, Math.max(2e6, width * height * o.fps * 0.12)));
  const cfg = await pickCodec(o.format, width, height, bitrate, o.fps);
  if (!cfg) return recordRealtime(o);

  let muxer: Mp4Muxer<Mp4Target> | WebmMuxer<WebmTarget>;
  if (o.format === "mp4") muxer = new Mp4Muxer({ target: new Mp4Target(), video: { codec: "avc", width, height, frameRate: o.fps }, fastStart: "in-memory" });
  else muxer = new WebmMuxer({ target: new WebmTarget(), video: { codec: cfg.codec.startsWith("vp8") ? "V_VP8" : "V_VP9", width, height, frameRate: o.fps } });

  let err: Error | null = null;
  const enc = new VideoEncoder({
    output: (chunk, meta) => (muxer as Mp4Muxer<Mp4Target>).addVideoChunk(chunk, meta),
    error: (e) => (err = e as Error),
  });
  enc.configure(cfg);
  const frameUs = 1e6 / o.fps;
  for (let i = 0; i < o.frames; i++) {
    if (o.signal?.aborted) {
      enc.close();
      throw new DOMException("aborted", "AbortError");
    }
    if (err) throw err;
    await o.draw(i);
    const vf = new VideoFrame(o.canvas as HTMLCanvasElement, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
    enc.encode(vf, { keyFrame: i % Math.max(1, Math.round(o.fps * 2)) === 0 });
    vf.close();
    while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
    o.onProgress?.((i + 1) / o.frames);
  }
  await enc.flush();
  enc.close();
  if (err) throw err;
  muxer.finalize();
  const buf = (muxer.target as Mp4Target | WebmTarget).buffer;
  return new Blob([buf], { type: o.format === "mp4" ? "video/mp4" : "video/webm" });
}

/** Fallback: plays frames in real time into MediaRecorder (slower, browser-chosen codec). */
async function recordRealtime(o: VideoEncodeOptions): Promise<Blob> {
  const c = o.canvas as HTMLCanvasElement;
  if (typeof c.captureStream !== "function" || typeof MediaRecorder === "undefined") throw new Error("This browser cannot encode video (no WebCodecs or MediaRecorder).");
  const mime = MediaRecorder.isTypeSupported(o.format === "mp4" ? "video/mp4" : "video/webm;codecs=vp9") ? (o.format === "mp4" ? "video/mp4" : "video/webm;codecs=vp9") : "video/webm";
  const stream = c.captureStream(o.fps);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: o.bitrate ?? 8e6 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start();
  const t0 = performance.now();
  for (let i = 0; i < o.frames; i++) {
    if (o.signal?.aborted) break;
    await o.draw(i);
    const due = t0 + ((i + 1) * 1000) / o.fps;
    const wait = due - performance.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    o.onProgress?.((i + 1) / o.frames);
  }
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  if (o.signal?.aborted) throw new DOMException("aborted", "AbortError");
  return new Blob(chunks, { type: mime.split(";")[0] });
}
