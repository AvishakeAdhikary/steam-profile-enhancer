/**
 * Lazy ffmpeg.wasm (single-thread core, served same-origin from /ffmpeg — no COOP/COEP needed).
 * Used only for containers/codecs the browser cannot decode natively (MKV/AVI/WMV/FLV/MPEG/TS/HEVC…)
 * and for the converter's exotic outputs.
 */
import { publicUrl } from "@/lib/base-path";

type FFmpegType = import("@ffmpeg/ffmpeg").FFmpeg;
type FFmpegModule = typeof import("@ffmpeg/ffmpeg");

let instance: Promise<FFmpegType> | null = null;
let progressCb: ((p: number) => void) | null = null;
let logTail: string[] = [];

export function ffmpegLoaded() {
  return instance !== null;
}

export async function getFFmpeg(onStatus?: (s: string) => void): Promise<FFmpegType> {
  if (!instance) {
    instance = (async () => {
      onStatus?.("downloading ffmpeg core (~31 MB, cached after first use)…");
      // loaded from /ffmpeg at runtime (copied by scripts/copy-ffmpeg.mjs) so the bundler never touches it
      const url = publicUrl("/ffmpeg/index.js");
      const { FFmpeg } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as FFmpegModule;
      const ff = new FFmpeg();
      ff.on("progress", ({ progress }) => progressCb?.(Math.max(0, Math.min(1, progress))));
      ff.on("log", ({ message }) => {
        logTail.push(message);
        if (logTail.length > 40) logTail = logTail.slice(-40);
      });
      await ff.load({
        classWorkerURL: publicUrl("/ffmpeg/worker.js"),
        coreURL: publicUrl("/ffmpeg/core/ffmpeg-core.js"),
        wasmURL: publicUrl("/ffmpeg/core/ffmpeg-core.wasm"),
      });
      onStatus?.("ffmpeg ready");
      return ff;
    })();
    instance.catch(() => (instance = null));
  }
  return instance;
}

export interface TranscodeOptions {
  /** output extension, e.g. "mp4", "webm", "gif" */
  ext: string;
  args: string[];
  onProgress?: (p: number) => void;
  onStatus?: (s: string) => void;
}

/** Runs `ffmpeg -i input <args> output.<ext>` and returns the output bytes. */
export async function ffmpegRun(input: Blob, inputExt: string, { ext, args, onProgress, onStatus }: TranscodeOptions): Promise<Uint8Array> {
  const ff = await getFFmpeg(onStatus);
  const inName = `in_${Date.now()}.${inputExt || "bin"}`;
  const outName = `out_${Date.now()}.${ext}`;
  await ff.writeFile(inName, new Uint8Array(await input.arrayBuffer()));
  progressCb = onProgress ?? null;
  onStatus?.("transcoding with ffmpeg…");
  logTail = [];
  const code = await ff.exec(["-i", inName, ...args, outName]);
  progressCb = null;
  await ff.deleteFile(inName).catch(() => {});
  if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${logTail.slice(-4).join(" | ")}`);
  const data = (await ff.readFile(outName)) as Uint8Array;
  await ff.deleteFile(outName).catch(() => {});
  return data;
}

/** Transcode anything to a browser-playable H.264 MP4 (bounded size/length for wasm speed). */
export async function toPlayableMp4(input: Blob, inputExt: string, opts: { maxSeconds?: number; maxWidth?: number; onProgress?: (p: number) => void; onStatus?: (s: string) => void } = {}): Promise<Blob> {
  const { maxSeconds = 60, maxWidth = 1280 } = opts;
  const bytes = await ffmpegRun(input, inputExt, {
    ext: "mp4",
    args: ["-t", String(maxSeconds), "-an", "-vf", `scale='min(${maxWidth},iw)':-2`, "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
    onProgress: opts.onProgress,
    onStatus: opts.onStatus,
  });
  return new Blob([bytes as BlobPart], { type: "video/mp4" });
}
