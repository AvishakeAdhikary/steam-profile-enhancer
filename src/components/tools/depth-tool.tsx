"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { planeToCanvas, predictDepth, type DepthMap } from "@/engine/ai/tasks";
import { DEFAULT_PARALLAX, makeParallaxSource, type ParallaxMotion, type ParallaxParams } from "@/engine/ai/parallax";
import { writePly } from "@/engine/ai/prep";
import { Button, Field, PageHeader, Panel, Progress, Segmented, Slider, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport, useSrcParam } from "@/components/studio/hooks";
import { ResultCard, SourceInfo, type MediaResult } from "@/components/media/source-editor";
import { LoadProgressBar, ModelFootnote, ModelPicker, runLabel, useModelLoader, useResolvedModel } from "@/components/ai/model-panel";
import { baseName, canvasToPng, encodeSource } from "@/components/ai/encode";
import { downloadBlob } from "@/engine/zip";
import type { ConvertFormat } from "@/engine/media-ops";
import { useCaps } from "@/store/caps";
import { toast } from "@/store/toasts";

const MOTIONS: { value: ParallaxMotion; label: string }[] = [
  { value: "circle", label: "orbit" },
  { value: "sway", label: "sway" },
  { value: "vertical", label: "bob" },
  { value: "figure8", label: "figure 8" },
  { value: "dolly", label: "dolly zoom" },
];

export function DepthTool() {
  const caps = useCaps((s) => s.caps);
  const { importFiles, importing } = useImport();
  const model = "depth-anything-v2-small";
  const resolved = useResolvedModel(model);
  const { load, progress } = useModelLoader();
  const [src, setSrc] = useState<FrameSource | null>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [depth, setDepth] = useState<DepthMap | null>(null);
  const [params, setParams] = useState<ParallaxParams>(DEFAULT_PARALLAX);
  const [maxSide, setMaxSide] = useState(630);
  const [view, setView] = useState<"parallax" | "depth" | "split">("parallax");
  const [format, setFormat] = useState<ConvertFormat>("gif");
  const [busy, setBusy] = useState<{ s: string; p: number } | null>(null);
  const [res, setRes] = useState<MediaResult | null>(null);
  const set = (p: Partial<ParallaxParams>) => setParams((o) => ({ ...o, ...p }));

  const onFiles = async (files: File[]) => {
    const [s] = await importFiles(files.slice(0, 1));
    if (!s) return;
    if (s.durationMs) toast.info("Animated file: the first frame is used for 3D parallax.");
    setSrc(s);
    setImage(await createImageBitmap((await s.getFrame(0)) as ImageBitmapSource));
    setDepth(null);
    setRes(null);
  };
  useSrcParam(onFiles);

  const parallax = useMemo(() => {
    if (!image || !depth) return null;
    return makeParallaxSource({ name: `${src?.name ?? "image"} (3D)`, image, depth: depth.depth, dw: depth.w, dh: depth.h, params, useGpu: caps?.engine !== "cpu", maxSide });
  }, [image, depth, params, caps?.engine, maxSide, src?.name]);
  useEffect(() => () => parallax?.dispose(), [parallax]);

  const depthCanvas = useMemo(() => (depth ? planeToCanvas(params.invert ? depth.depth.map((v) => 1 - v) : depth.depth, depth.w, depth.h, depth.w, depth.h, false) : null), [depth, params.invert]);

  const estimate = async () => {
    if (!src || !image) return;
    try {
      setBusy({ s: "preparing model…", p: 0 });
      const { key, model: m } = await load(model);
      setBusy({ s: "estimating depth…", p: 0.6 });
      setDepth(await predictDepth(key, m.spec, image, image.width, image.height));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      resolved.refresh();
    }
  };

  const exportAnim = async () => {
    if (!parallax || !src) return;
    try {
      setRes(await encodeSource(parallax, format, `${baseName(src.name)}_3d-${params.motion}`, (s, p) => setBusy({ s, p })));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const exportDepth = async () => {
    if (!depthCanvas || !src || !image) return;
    const full = planeToCanvas(params.invert ? depth!.depth.map((v) => 1 - v) : depth!.depth, depth!.w, depth!.h, image.width, image.height, false);
    downloadBlob(await canvasToPng(full), `${baseName(src.name)}_depth.png`);
  };

  const exportPly = () => {
    if (!depth || !image || !src) return;
    const step = Math.max(1, Math.round(Math.sqrt((depth.w * depth.h) / 250_000)));
    const c = new OffscreenCanvas(depth.w, depth.h);
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, depth.w, depth.h);
    const px = ctx.getImageData(0, 0, depth.w, depth.h).data;
    const n = Math.ceil(depth.w / step) * Math.ceil(depth.h / step);
    const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), rgb = new Uint8Array(n * 3);
    const scale = 1 / Math.max(depth.w, depth.h);
    let k = 0;
    for (let j = 0; j < depth.h; j += step) {
      for (let i = 0; i < depth.w; i += step) {
        const d = depth.depth[j * depth.w + i];
        x[k] = (i - depth.w / 2) * scale;
        y[k] = -(j - depth.h / 2) * scale;
        z[k] = (params.invert ? 1 - d : d) * 0.35;
        const p = (j * depth.w + i) * 4;
        rgb.set([px[p], px[p + 1], px[p + 2]], k * 3);
        k++;
      }
    }
    const ply = writePly({ x: x.subarray(0, k), y: y.subarray(0, k), z: z.subarray(0, k), rgb: rgb.subarray(0, k * 3) });
    downloadBlob(new Blob([ply as BlobPart], { type: "application/octet-stream" }), `${baseName(src.name)}_pointcloud.ply`);
  };

  return (
    <div>
      <PageHeader n="02.5" title="3D Parallax" prompt="depth from one picture" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} compact={!!src} label="drop a picture (photo, art or screenshot)" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {src && <SourceInfo src={src} />}
          {depth && (
            <Segmented
              size="xs"
              value={view}
              onChange={setView}
              options={[
                { value: "parallax", label: "3D preview" },
                { value: "depth", label: "depth map" },
                { value: "split", label: "side by side" },
              ]}
            />
          )}
          {src && <Stage parallax={parallax} depthCanvas={depthCanvas} image={image} view={depth ? view : "image"} />}
          {res && <ResultCard r={res} />}
        </div>
        <div className="space-y-3">
          <Panel n="M" title="depth model">
            <div className="space-y-2">
              <ModelPicker task="depth" value={model} onChange={() => {}} />
              <ModelFootnote id={model} />
              <Button variant="primary" className="w-full" disabled={!src || !!busy || !resolved.model} onClick={estimate}>
                {runLabel(depth ? "estimate again" : "estimate depth", resolved)}
              </Button>
              <LoadProgressBar p={progress} />
            </div>
          </Panel>
          <Panel n="P" title="motion">
            <div className="space-y-3">
              <Segmented size="xs" value={params.motion} onChange={(motion) => set({ motion })} options={MOTIONS} />
              <Slider label="strength" value={params.amount} min={0.005} max={0.07} step={0.001} format={(v) => `${(v * 100).toFixed(1)}%`} onChange={(amount) => set({ amount })} />
              <Slider label="focus depth (stays still)" value={params.focus} min={0} max={1} onChange={(focus) => set({ focus })} format={(v) => (v < 0.2 ? "far" : v > 0.8 ? "near" : v.toFixed(2))} />
              <Slider label="loop length (s)" value={params.durationMs / 1000} min={1} max={8} step={0.5} onChange={(s) => set({ durationMs: s * 1000 })} />
              <Slider label="frames per second" value={params.fps} min={8} max={30} step={1} onChange={(fps) => set({ fps })} />
              <Slider label="edge fill" value={params.dilate} min={0} max={6} step={1} onChange={(dilate) => set({ dilate })} />
              <Toggle label="invert depth" checked={params.invert} onChange={(invert) => set({ invert })} hint="if the background moves like the foreground" />
            </div>
          </Panel>
          <Panel n="E" title="export">
            <div className="space-y-3">
              <Field label="width">
                <Segmented size="xs" value={maxSide} onChange={setMaxSide} options={[{ value: 506, label: "506" }, { value: 630, label: "630" }, { value: 960, label: "960" }, { value: 1280, label: "1280" }]} />
              </Field>
              <Segmented size="xs" value={format} onChange={setFormat} options={[{ value: "gif", label: "gif" }, { value: "mp4", label: "mp4" }, { value: "webm", label: "webm" }, { value: "apng", label: "apng" }]} />
              <Button variant="primary" className="w-full" disabled={!parallax || !!busy} onClick={exportAnim}>
                export 3D animation
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" disabled={!depth} onClick={exportDepth}>
                  ⤓ depth map
                </Button>
                <Button size="sm" disabled={!depth} onClick={exportPly}>
                  ⤓ point cloud (.ply)
                </Button>
              </div>
              {busy && !progress && <Progress value={busy.p} label={busy.s} />}
              {parallax && <p className="text-[11px] text-subtle">Renderer: {parallax.engine === "gpu" ? "GPU (WebGL2)" : "CPU"}. GIFs are fitted to your size budget.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Stage({ parallax, depthCanvas, image, view }: { parallax: (FrameSource & { engine: string }) | null; depthCanvas: OffscreenCanvas | null; image: ImageBitmap | null; view: "parallax" | "depth" | "split" | "image" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // respects reduced motion: paused until the user presses play
  const [playing, setPlaying] = useState(() => typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const c = ref.current;
    if (!c || !image) return;
    const ctx = c.getContext("2d")!;
    const w = parallax?.width ?? Math.min(960, image.width);
    const h = parallax?.height ?? Math.round((image.height / image.width) * w);
    const split = view === "split";
    c.width = split ? w * 2 : w;
    c.height = h;
    let raf = 0;
    const t0 = performance.now();
    const reduce = !playing;
    const draw = (now: number) => {
      ctx.clearRect(0, 0, c.width, c.height);
      if (view === "image") ctx.drawImage(image, 0, 0, w, h);
      if (view === "depth" && depthCanvas) ctx.drawImage(depthCanvas, 0, 0, w, h);
      if ((view === "parallax" || split) && parallax) {
        const f = parallax.previewFrame(reduce ? 0 : now - t0);
        if (f) ctx.drawImage(f, 0, 0, w, h);
      }
      if (split && depthCanvas) ctx.drawImage(depthCanvas, w, 0, w, h);
      if (view !== "image" && view !== "depth" && !reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [parallax, depthCanvas, image, view, playing]);
  return (
    <div className="space-y-1.5">
      <div className="checker flex justify-center overflow-hidden rounded-lg border border-border">
        <canvas ref={ref} className="max-h-[60vh] max-w-full" role="img" aria-label={view === "depth" ? "depth map" : "3D parallax preview"} />
      </div>
      {parallax && view !== "depth" && view !== "image" && (
        <Button size="xs" variant="ghost" onClick={() => setPlaying(!playing)} aria-pressed={playing}>
          {playing ? "❚❚ pause preview" : "▶ play preview"}
        </Button>
      )}
    </div>
  );
}
