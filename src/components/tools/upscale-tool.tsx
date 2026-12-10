"use client";
import { useEffect, useMemo, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, editSize, sceneForEdit, type ConvertFormat } from "@/engine/media-ops";
import { makeUpscaledSource, type UpscaleMethod } from "@/engine/virtual-source";
import { BeforeAfter, Button, PageHeader, Panel, Progress, Segmented, Slider } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport, useSrcParam } from "@/components/studio/hooks";
import { framesSource, sampleFrames } from "@/engine/decode";
import { upscaleFrameAi } from "@/engine/ai/tasks";
import { MODEL_BY_ID } from "@/engine/ai/models";
import { LoadProgressBar, ModelFootnote, ModelPicker, runLabel, useModelLoader, useResolvedModel } from "@/components/ai/model-panel";
import { baseName, canvasToPng, encodeSource } from "@/components/ai/encode";
import { EditPreview, ResultCard, SourceInfo, useObjectUrl, type MediaResult } from "@/components/media/source-editor";
import { MEDIA, registerMedia, removeMedia } from "@/store/media";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import { MB } from "@/lib/steam/specs";
import { outName } from "./convert-tool";

export function UpscaleTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [src, setSrc] = useState<FrameSource | null>(null);
  const [factor, setFactor] = useState(2);
  const [method, setMethod] = useState<UpscaleMethod>("smooth");
  const [sharpen, setSharpen] = useState(0.35);
  const [format, setFormat] = useState<ConvertFormat>("png");
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [res, setRes] = useState<MediaResult | null>(null);
  const [mode, setMode] = useState<"classic" | "ai">("classic");
  const [aiModel, setAiModel] = useState("apisr-2x");
  const resolved = useResolvedModel(aiModel);
  const { load, progress } = useModelLoader();
  const aiScale = MODEL_BY_ID.get(aiModel)?.scale ?? 2;
  const afterUrl = useObjectUrl(res && !res.blob.type.startsWith("video/") ? res.blob : null);

  const up = useMemo(() => (src ? registerMedia(makeUpscaledSource(src, factor, method)) : null), [src, factor, method]);
  useEffect(() => () => void (up && removeMedia(up.id)), [up]);
  const edit = useMemo(() => (up ? { ...defaultEdit(up), width: up.width } : null), [up]);
  const post = useMemo(() => ({ sharpen: method === "smooth" ? sharpen : 0 }), [sharpen, method]);

  const onFiles = async (files: File[]) => {
    const [s] = await importFiles(files.slice(0, 1));
    if (!s) return;
    setSrc(s);
    setRes(null);
    setFormat(s.durationMs ? "gif" : "png");
    if (Math.max(s.width, s.height) <= 128) setMethod("epx");
  };
  useSrcParam(onFiles);

  const goAi = async () => {
    if (!src) return;
    try {
      setProg({ s: "preparing model…", p: 0 });
      const { key, model } = await load(aiModel);
      const name = `${baseName(src.name)}_${aiScale}x-ai`;
      if (!src.durationMs) {
        const out = await upscaleFrameAi(key, model.spec, model.backend, await src.getFrame(0), src.width, src.height, (d, n) => setProg({ s: `tile ${d} / ${n}`, p: d / n }));
        const fmt = format === "jpg" ? "jpg" : "png";
        const blob = fmt === "png" ? await canvasToPng(out) : await out.convertToBlob({ type: "image/jpeg", quality: 0.92 });
        setRes({ blob, name: `${name}.${fmt}`, frames: 1, w: out.width, h: out.height, note: `${model.spec.label} · ${model.backend}` });
        return;
      }
      const fps = Math.min(20, Math.max(6, Math.round(src.fps || 12)));
      const maxMs = Math.min(src.durationMs, (90 / fps) * 1000);
      if (maxMs < src.durationMs) toast.info(`Only the first ${(maxMs / 1000).toFixed(1)} s are upscaled (90 frames max).`);
      const { frames, delayMs } = await sampleFrames(src, fps, 0, maxMs);
      const out: ImageBitmap[] = [];
      for (let i = 0; i < frames.length; i++) {
        const c = await upscaleFrameAi(key, model.spec, model.backend, frames[i], src.width, src.height);
        out.push(await createImageBitmap(c));
        frames[i].close();
        setProg({ s: `frame ${i + 1} / ${frames.length}`, p: (i + 1) / frames.length });
      }
      const fsrc = framesSource(out, delayMs, `${src.name} (${aiScale}× AI)`);
      const fmt: ConvertFormat = format === "png" || format === "jpg" ? "gif" : format;
      const r = await encodeSource(fsrc, fmt, name, (s, p) => setProg({ s, p }));
      fsrc.dispose();
      setRes({ ...r, note: `${model.spec.label} · ${model.backend}${r.note ? ` · ${r.note}` : ""}` });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
      resolved.refresh();
    }
  };

  const go = async () => {
    if (!up || !edit || !src) return;
    try {
      const scene = sceneForEdit(up, edit);
      scene.post = { ...scene.post, ...post };
      const r = await convertScene(scene, { sources: MEDIA, format, budgetBytes: format === "gif" ? Math.floor(settings.budgetMB * MB) : undefined, quality: "max", dither: settings.dither, hexFix: settings.hexFix, onProgress: (s, p) => setProg({ s, p }) });
      const { w, h } = editSize(up, edit);
      setRes({ blob: r.blob, name: outName(src, w, h, r.ext, `${factor}x`), frames: r.frames, note: r.note, w, h });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  const big = up ? up.width * up.height > 16_000_000 : false;
  return (
    <div>
      <PageHeader n="05.5" title="Upscale" prompt="bigger without the blur" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} compact={!!src} label="drop an image, gif or short video" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {src && <SourceInfo src={src} />}
          {res && afterUrl && !src?.durationMs ? <BeforeAfter before={src!.url} after={afterUrl} className="max-h-[60vh]" /> : up && edit && <EditPreview src={up} edit={edit} post={post} />}
          {res && <ResultCard r={res} budget={format === "gif" ? settings.budgetMB * MB : undefined} />}
        </div>
        <Panel n="U" title="upscale">
          <div className="space-y-3">
            <Segmented value={mode} onChange={setMode} options={[{ value: "classic", label: "classic (instant)" }, { value: "ai", label: "AI (on-device)" }]} />
            {mode === "ai" ? (
              <>
                <ModelPicker task="upscale" value={aiModel} onChange={setAiModel} />
                <ModelFootnote id={aiModel} />
              </>
            ) : (
              <>
                <Segmented value={factor} onChange={setFactor} options={[1.5, 2, 3, 4].map((f) => ({ value: f, label: `${f}×` }))} />
                <Segmented
                  size="xs"
                  value={method}
                  onChange={setMethod}
                  options={[
                    { value: "smooth", label: "smooth (photos, art)" },
                    { value: "epx", label: "pixel art (EPX)" },
                    { value: "pixel", label: "nearest" },
                  ]}
                />
                {method === "smooth" && <Slider label="sharpen" value={sharpen} onChange={setSharpen} />}
              </>
            )}
            {src && (
              <p className="text-[12px]">
                {src.width}×{src.height} → <b>{mode === "ai" ? `${src.width * aiScale}×${src.height * aiScale}` : `${up!.width}×${up!.height}`}</b>
              </p>
            )}
            {big && <p className="text-[11px] text-warning">Very large output: rendering may be slow and use a lot of memory.</p>}
            <Segmented size="xs" value={format} onChange={setFormat} options={[{ value: "png", label: "png" }, { value: "jpg", label: "jpg" }, { value: "gif", label: "gif" }, { value: "mp4", label: "mp4" }, { value: "webm", label: "webm" }]} />
            <Button variant="primary" className="w-full" disabled={!src || !!prog || (mode === "ai" && !resolved.model)} onClick={mode === "ai" ? goAi : go}>
              {mode === "ai" ? runLabel("upscale with AI", resolved) : "upscale"}
            </Button>
            <LoadProgressBar p={progress} />
            {prog && !progress && <Progress value={prog.p} label={prog.s} />}
            <p className="text-[11px] leading-relaxed text-subtle">
              {mode === "ai"
                ? "AI models redraw detail and work best on clean sources. Animations are limited to 90 frames; output is PNG/JPG for stills and GIF, MP4 or WebM for animations."
                : "Classic methods run instantly and offline. Try AI for anime art and photos."}
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
