"use client";
import { useEffect, useMemo, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, editSize, sceneForEdit, type ConvertFormat } from "@/engine/media-ops";
import { makeUpscaledSource, type UpscaleMethod } from "@/engine/virtual-source";
import { BeforeAfter, Button, PageHeader, Panel, Progress, Segmented, Slider } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport } from "@/components/studio/hooks";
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
            {up && (
              <p className="text-[12px]">
                {src!.width}×{src!.height} → <b>{up.width}×{up.height}</b>
              </p>
            )}
            {big && <p className="text-[11px] text-warning">Very large output: rendering may be slow and use a lot of memory.</p>}
            <Segmented size="xs" value={format} onChange={setFormat} options={[{ value: "png", label: "png" }, { value: "jpg", label: "jpg" }, { value: "gif", label: "gif" }, { value: "mp4", label: "mp4" }, { value: "webm", label: "webm" }]} />
            <Button variant="primary" className="w-full" disabled={!up || !!prog} onClick={go}>
              upscale
            </Button>
            {prog && <Progress value={prog.p} label={prog.s} />}
            <p className="text-[11px] leading-relaxed text-subtle">
              These are classic, non-AI methods that run instantly and offline. On-device AI upscaling (anime and photo models) is coming as an optional download.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
