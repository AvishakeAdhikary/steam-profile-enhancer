/**
 * Export pipeline shared by every visual tool:
 *   Scene → render composite per frame → slice by layout → stream to GIF workers → fit budget → hex fix
 * Still scenes produce PNG (or JPG if PNG exceeds the budget).
 */
import type { ShowcaseLayout, Slice } from "@/lib/steam/layout";
import { LIMITS } from "@/lib/steam/specs";
import type { FrameSource } from "./decode";
import { GifPool } from "./encode/pool";
import type { Dither } from "./encode/gif.worker";
import { getFx } from "./gl/fx";
import { getCapabilities } from "./capabilities";
import { hexFix } from "./hexfix";
import { frameIsAnimated } from "./scene/frames";
import { LOOK_BY_ID } from "./scene/looks";
import { SceneRenderer } from "./scene/render";
import { TEXT_STYLES } from "./scene/text";
import type { Scene } from "./scene/types";

export type OutputFormat = "auto" | "gif" | "png" | "jpg";
export type QualityGoal = "max" | "balanced" | "small";

export interface ExportOptions {
  scene: Scene;
  layout: ShowcaseLayout;
  sources: Map<string, FrameSource>;
  masks?: Map<string, CanvasImageSource>;
  format: OutputFormat;
  budgetBytes?: number;
  hexFix?: boolean;
  dither?: Dither;
  quality?: QualityGoal;
  /** keep colours/lossy fixed instead of auto-fitting */
  manual?: { colors: number; lossy: number } | null;
  onProgress?: (stage: string, p: number) => void;
  signal?: AbortSignal;
}

export interface ExportedFile {
  slice: Slice;
  bytes: Uint8Array;
  ext: "gif" | "png" | "jpg";
  width: number;
  height: number;
  frames: number;
  /** colours / lossy used (gif) */
  colors?: number;
  lossy?: number;
  overBudget: boolean;
}

export interface ExportResult {
  files: ExportedFile[];
  fps: number;
  frames: number;
  durationMs: number;
  warnings: string[];
  ms: number;
}

/** Quality ladder: each step trades a little colour fidelity for size. */
export const LADDER: { colors: number; lossy: number }[] = [
  { colors: 256, lossy: 0 },
  { colors: 256, lossy: 0.12 },
  { colors: 224, lossy: 0.22 },
  { colors: 192, lossy: 0.3 },
  { colors: 160, lossy: 0.38 },
  { colors: 128, lossy: 0.46 },
  { colors: 96, lossy: 0.55 },
  { colors: 72, lossy: 0.63 },
  { colors: 56, lossy: 0.72 },
  { colors: 40, lossy: 0.8 },
  { colors: 32, lossy: 0.88 },
  { colors: 24, lossy: 0.95 },
  { colors: 16, lossy: 1 },
];

const START_STEP: Record<QualityGoal, number> = { max: 0, balanced: 2, small: 6 };

export function isSceneAnimated(scene: Scene, sources: Map<string, FrameSource>): boolean {
  if (frameIsAnimated(scene.frame)) return true;
  const look = LOOK_BY_ID.get(scene.post.look)?.fx ?? {};
  if (scene.post.grain > 0 || scene.post.glitch > 0 || (look.grain ?? 0) > 0 || (look.glitch ?? 0) > 0) return true;
  for (const l of scene.layers) {
    if (!l.visible) continue;
    if (l.anim.kind !== "none" && l.anim.strength > 0) return true;
    if (["echo", "light", "aura"].includes(l.effect)) return true;
    if (l.type === "particles") return true;
    if (l.type === "text" && TEXT_STYLES.find((s) => s.id === l.style)?.animated) return true;
    if (l.type === "media" && (sources.get(l.sourceId)?.durationMs ?? 0) > 0) return true;
  }
  return false;
}

/** GIF delays are in centiseconds; distribute rounding so the total duration stays exact. */
export function frameDelays(n: number, durationMs: number): number[] {
  const step = durationMs / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(10 * (Math.round(((i + 1) * step) / 10) - Math.round((i * step) / 10)));
  return out.map((d) => Math.max(20, d));
}

function sceneHasAlpha(scene: Scene) {
  return scene.background === null;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

async function canvasToBlob(c: OffscreenCanvas | HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  if ("convertToBlob" in c) return c.convertToBlob({ type, quality });
  return new Promise((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), type, quality));
}

function sliceCanvas(src: OffscreenCanvas | HTMLCanvasElement, s: Slice) {
  const c = new OffscreenCanvas(s.w, s.h);
  c.getContext("2d")!.drawImage(src, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
  return c;
}

export async function exportShowcase(opts: ExportOptions): Promise<ExportResult> {
  const t0 = performance.now();
  const { scene, layout, sources, onProgress, signal } = opts;
  const budget = opts.budgetBytes ?? LIMITS.defaultBudgetBytes;
  const caps = getCapabilities();
  const fx = getFx(caps?.engine ?? "cpu");
  const renderer = new SceneRenderer();
  const rc = { sources, masks: opts.masks, fx, exact: true, layout };
  const warnings: string[] = [];
  const check = () => {
    if (signal?.aborted) throw new DOMException("Export cancelled", "AbortError");
  };

  const animated = opts.format === "gif" || (opts.format === "auto" && isSceneAnimated(scene, sources));

  /* ───────────── still path ───────────── */
  if (!animated) {
    onProgress?.("rendering", 0.2);
    const comp = await renderer.render(scene, 0, rc, 0);
    const files: ExportedFile[] = [];
    for (const s of layout.slices) {
      check();
      const c = sliceCanvas(comp, s);
      let ext: "png" | "jpg" = opts.format === "jpg" ? "jpg" : "png";
      let blob = await canvasToBlob(c, ext === "png" ? "image/png" : "image/jpeg", 0.95);
      if (blob.size > budget && ext === "png") {
        ext = "jpg";
        warnings.push(`${s.id}: PNG over budget, saved as JPG`);
      }
      if (ext === "jpg") {
        // flatten transparency onto black for JPG
        const flat = new OffscreenCanvas(s.w, s.h);
        const fctx = flat.getContext("2d")!;
        fctx.fillStyle = "#000";
        fctx.fillRect(0, 0, s.w, s.h);
        fctx.drawImage(c, 0, 0);
        let q = 0.95;
        blob = await canvasToBlob(flat, "image/jpeg", q);
        while (blob.size > budget && q > 0.3) {
          q -= 0.1;
          blob = await canvasToBlob(flat, "image/jpeg", q);
        }
      }
      let bytes = new Uint8Array(await blob.arrayBuffer());
      if (opts.hexFix) bytes = new Uint8Array(hexFix(bytes).bytes);
      files.push({ slice: s, bytes, ext, width: s.w, height: s.h, frames: 1, overBudget: bytes.length > LIMITS.uploadBytes });
      onProgress?.("encoding", files.length / layout.slices.length);
    }
    return { files, fps: 0, frames: 1, durationMs: 0, warnings, ms: performance.now() - t0 };
  }

  /* ───────────── animated path ───────────── */
  let fps = Math.max(1, Math.min(50, scene.fps));
  const durationMs = Math.max(200, scene.durationMs);
  const hasAlpha = sceneHasAlpha(scene);
  const dither = opts.dither ?? "bayer";
  const pool = new GifPool(caps?.workers ?? Math.max(1, (navigator.hardwareConcurrency || 4) - 1));
  const slices = layout.slices;
  const FPS_LADDER = [50, 40, 30, 25, 24, 20, 15, 12, 10, 8, 6];

  try {
    for (let fpsAttempt = 0; fpsAttempt < 6; fpsAttempt++) {
      const n = Math.max(2, Math.round((durationMs / 1000) * fps));
      const times = Array.from({ length: n }, (_, i) => (i * durationMs) / n);
      const delays = frameDelays(n, durationMs);

      // 1) sample runs (consecutive frames give realistic diff-compression estimates)
      const runs = Math.min(3, Math.max(1, Math.floor(n / 6)));
      const runLen = Math.min(n, n < 8 ? n : 5);
      const sampleIdx: number[] = [];
      for (let r = 0; r < runs; r++) {
        const start = Math.floor((r * n) / runs);
        for (let k = 0; k < runLen && start + k < n; k++) sampleIdx.push(start + k);
      }
      const uniq = [...new Set(sampleIdx)];
      const samples = new Map<string, Uint8ClampedArray[]>();
      slices.forEach((s) => samples.set(s.id, []));
      for (let i = 0; i < uniq.length; i++) {
        check();
        const comp = await renderer.render(scene, times[uniq[i]], rc, uniq[i]);
        const cctx = comp.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
        for (const s of slices) samples.get(s.id)!.push(cctx.getImageData(s.x, s.y, s.w, s.h).data);
        onProgress?.("sampling", (i + 1) / uniq.length);
        await tick();
      }

      // 2) palette + ladder step per slice
      const plan = new Map<string, { step: number; palette: number[][]; est: number }>();
      let impossible = false;
      for (let si = 0; si < slices.length; si++) {
        check();
        const s = slices[si];
        const smp = samples.get(s.id)!;
        if (opts.manual) {
          const palette = await pool.palette(s.id, smp, opts.manual.colors, hasAlpha);
          plan.set(s.id, { step: -1, palette, est: 0 });
          continue;
        }
        const palettes = new Map<number, number[][]>();
        const pal = async (colors: number) => {
          if (!palettes.has(colors)) palettes.set(colors, await pool.palette(s.id, smp, colors, hasAlpha));
          return palettes.get(colors)!;
        };
        const estimate = async (step: number) => {
          const { colors, lossy } = LADDER[step];
          const palette = await pal(colors);
          const id = `${s.id}__est${step}`;
          pool.begin(id, { w: s.w, h: s.h, palette, dither, lossy, hasAlpha });
          for (let k = 0; k < smp.length; k++) await pool.frame(id, smp[k].slice(), delays[0]);
          const bytes = await pool.end(id);
          // header+palette is paid once; the rest scales with frame count
          const header = 800 + palette.length * 3;
          return { palette, est: header + ((bytes.length - header) * n) / smp.length };
        };
        let lo = START_STEP[opts.quality ?? "max"];
        let hi = LADDER.length - 1;
        let best: { step: number; palette: number[][]; est: number } | null = null;
        // binary search for the highest quality that fits 97% of the budget
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const r = await estimate(mid);
          if (r.est <= budget * 0.97) {
            best = { step: mid, ...r };
            hi = mid - 1;
          } else lo = mid + 1;
        }
        if (!best) {
          impossible = true;
          const r = await estimate(LADDER.length - 1);
          best = { step: LADDER.length - 1, ...r };
        }
        plan.set(s.id, best);
        onProgress?.("fitting", (si + 1) / slices.length);
      }
      if (impossible && !opts.manual) {
        const next = FPS_LADDER.find((f) => f < fps);
        if (next && fpsAttempt < 5) {
          warnings.push(`lowered fps ${fps} → ${next} to fit ${Math.round(budget / 1024 / 1024 * 10) / 10} MB`);
          fps = next;
          continue;
        }
        warnings.push("some parts may exceed the budget even at minimum quality — shorten the clip or reduce height");
      }

      // 3) full pass (re-run only failing slices on retry)
      let todo = slices.map((s) => s.id);
      const results = new Map<string, ExportedFile>();
      for (let attempt = 0; attempt < 3 && todo.length; attempt++) {
        for (const id of todo) {
          const s = slices.find((x) => x.id === id)!;
          const p = plan.get(id)!;
          const lossy = opts.manual ? opts.manual.lossy : LADDER[p.step].lossy;
          pool.begin(`${id}__final`, { w: s.w, h: s.h, palette: p.palette, dither, lossy, hasAlpha });
        }
        for (let i = 0; i < n; i++) {
          check();
          const comp = await renderer.render(scene, times[i], rc, i);
          const cctx = comp.getContext("2d", { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D;
          for (const id of todo) {
            const s = slices.find((x) => x.id === id)!;
            await pool.frame(`${id}__final`, cctx.getImageData(s.x, s.y, s.w, s.h).data, delays[i]);
          }
          onProgress?.(attempt ? `re-encoding (${attempt})` : "encoding", (i + 1) / n);
          if (i % 4 === 0) await tick();
        }
        const failed: string[] = [];
        for (const id of todo) {
          let bytes = await pool.end(`${id}__final`);
          if (opts.hexFix !== false) bytes = new Uint8Array(hexFix(bytes).bytes);
          const s = slices.find((x) => x.id === id)!;
          const p = plan.get(id)!;
          const over = bytes.length > budget;
          results.set(id, { slice: s, bytes, ext: "gif", width: s.w, height: s.h, frames: n, colors: opts.manual?.colors ?? LADDER[Math.max(0, p.step)].colors, lossy: opts.manual?.lossy ?? LADDER[Math.max(0, p.step)].lossy, overBudget: bytes.length > LIMITS.uploadBytes });
          if (over && !opts.manual && p.step < LADDER.length - 1) {
            const ratio = bytes.length / budget;
            const bump = ratio > 1.3 ? 3 : ratio > 1.1 ? 2 : 1;
            const step = Math.min(LADDER.length - 1, p.step + bump);
            p.palette = await pool.palette(id, samples.get(id)!, LADDER[step].colors, hasAlpha);
            p.step = step;
            failed.push(id);
          }
        }
        todo = failed;
      }
      const files = slices.map((s) => results.get(s.id)!);
      if (files.some((f) => f.overBudget)) warnings.push("one or more files exceed Steam's 5 MB limit");
      return { files, fps, frames: n, durationMs, warnings, ms: performance.now() - t0 };
    }
    throw new Error("could not fit the export");
  } finally {
    pool.terminate();
  }
}

/** Convenience: render one still frame of a scene to a PNG blob (thumbnails, previews). */
export async function renderStill(scene: Scene, sources: Map<string, FrameSource>, t = 0, layout?: ShowcaseLayout | null): Promise<Blob> {
  const fx = getFx(getCapabilities()?.engine ?? "cpu");
  const r = new SceneRenderer();
  const c = await r.render(scene, t, { sources, fx, exact: true, layout });
  return canvasToBlob(c, "image/png");
}
