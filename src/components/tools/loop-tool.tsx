"use client";
import { useEffect, useMemo, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, editSize, sceneForEdit, type ConvertFormat, type SourceEdit } from "@/engine/media-ops";
import { findLoopPoints, makeCrossfadeSource, type LoopCandidate } from "@/engine/virtual-source";
import { Button, Field, NumberInput, PageHeader, Panel, Progress, Segmented, Slider } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport } from "@/components/studio/hooks";
import { EditPreview, ResultCard, SourceInfo, type MediaResult } from "@/components/media/source-editor";
import { MEDIA, registerMedia, removeMedia } from "@/store/media";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import { MB } from "@/lib/steam/specs";
import { cn, fmtMs } from "@/lib/cn";
import { outName } from "./convert-tool";

type Mode = "cut" | "crossfade" | "pingpong";

export function LoopTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [src, setSrc] = useState<FrameSource | null>(null);
  const [cands, setCands] = useState<LoopCandidate[]>([]);
  const [range, setRange] = useState<{ a: number; b: number } | null>(null);
  const [mode, setMode] = useState<Mode>("crossfade");
  const [fade, setFade] = useState(400);
  const [minLen, setMinLen] = useState(1000);
  const [maxLen, setMaxLen] = useState(6000);
  const [width, setWidth] = useState(480);
  const [fps, setFps] = useState(20);
  const [format, setFormat] = useState<ConvertFormat>("gif");
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [res, setRes] = useState<MediaResult | null>(null);

  // the looping source: crossfade wrapper or the original with trims
  const looped = useMemo(() => {
    if (!src || !range) return null;
    if (mode === "crossfade" && fade > 0) return registerMedia(makeCrossfadeSource(src, range.a, range.b, fade));
    return null;
  }, [src, range, mode, fade]);
  useEffect(() => () => void (looped && removeMedia(looped.id)), [looped]);

  const base = looped ?? src;
  const edit: SourceEdit | null = useMemo(() => {
    if (!base || !src) return null;
    const e = defaultEdit(base);
    e.width = Math.min(width, base.width);
    e.fps = fps;
    if (!looped && range) {
      e.trimStart = range.a;
      e.trimEnd = range.b;
    }
    e.pingpong = mode === "pingpong";
    return e;
  }, [base, src, looped, range, width, fps, mode]);

  const onFiles = async (files: File[]) => {
    const [s] = await importFiles(files.slice(0, 1));
    if (!s) return;
    if (!s.durationMs) return toast.warn("That file is a still image. Seamless loops need a video or animation.");
    setSrc(s);
    setCands([]);
    setRes(null);
    setRange({ a: 0, b: Math.min(s.durationMs, 4000) });
    setWidth(Math.min(480, s.width));
  };

  const analyse = async () => {
    if (!src) return;
    setProg({ s: "analysing frames", p: 0 });
    try {
      const c = await findLoopPoints(src, { minLen, maxLen: Math.min(maxLen, src.durationMs), onProgress: (p) => setProg({ s: "analysing frames", p }) });
      setCands(c);
      if (c[0]) setRange({ a: c[0].start, b: c[0].end });
      if (!c.length) toast.warn("No loop found in that length range. Try a wider range.");
    } finally {
      setProg(null);
    }
  };

  const exportIt = async () => {
    if (!base || !edit || !src) return;
    try {
      const r = await convertScene(sceneForEdit(base, edit), { sources: MEDIA, format, budgetBytes: format === "gif" ? Math.floor(settings.budgetMB * MB) : undefined, quality: "max", dither: settings.dither, hexFix: settings.hexFix, onProgress: (s, p) => setProg({ s, p }) });
      const { w, h } = editSize(base, edit);
      setRes({ blob: r.blob, name: outName(src, w, h, r.ext, `loop-${mode}`), frames: r.frames, note: r.note, w, h });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  return (
    <div>
      <PageHeader n="05.3" title="Seamless Loop" prompt="find the cut where the end meets the start" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} compact={!!src} label="drop a video or gif" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {src && <SourceInfo src={src} />}
          {base && edit && <EditPreview src={base} edit={edit} />}
          {src && range && (
            <div className="relative h-8 rounded bg-muted">
              {cands.map((c, i) => (
                <div key={i} className="absolute inset-y-1 rounded-sm bg-white/10" style={{ left: `${(c.start / src.durationMs) * 100}%`, width: `${((c.end - c.start) / src.durationMs) * 100}%` }} />
              ))}
              <div className="absolute inset-y-0 rounded bg-signal-faint ring-1 ring-signal" style={{ left: `${(range.a / src.durationMs) * 100}%`, width: `${((range.b - range.a) / src.durationMs) * 100}%` }} />
            </div>
          )}
          {res && <ResultCard r={res} budget={format === "gif" ? settings.budgetMB * MB : undefined} />}
        </div>
        <div className="space-y-4">
          <Panel n="1" title="find the loop">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="min length">
                  <NumberInput value={minLen} min={200} max={20000} step={100} suffix="ms" onChange={setMinLen} />
                </Field>
                <Field label="max length">
                  <NumberInput value={maxLen} min={500} max={30000} step={100} suffix="ms" onChange={setMaxLen} />
                </Field>
              </div>
              <Button variant="primary" className="w-full" disabled={!src || !!prog} onClick={analyse}>
                analyse
              </Button>
              {cands.length > 0 && (
                <ul className="space-y-1">
                  {cands.map((c, i) => (
                    <li key={i}>
                      <button onClick={() => setRange({ a: c.start, b: c.end })} className={cn("flex w-full justify-between rounded border px-2 py-1 text-[12px]", range?.a === c.start && range?.b === c.end ? "border-signal bg-signal-faint" : "border-border hover:bg-muted")}>
                        <span>
                          {fmtMs(c.start)} → {fmtMs(c.end)}
                        </span>
                        <span className="text-subtle">
                          {fmtMs(c.end - c.start)} · match {Math.max(0, (1 - Math.max(0, c.score)) * 100).toFixed(1)}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {src && range && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="start">
                    <NumberInput value={Math.round(range.a)} min={0} max={range.b - 100} step={10} suffix="ms" onChange={(a) => setRange({ ...range, a })} />
                  </Field>
                  <Field label="end">
                    <NumberInput value={Math.round(range.b)} min={range.a + 100} max={src.durationMs} step={10} suffix="ms" onChange={(b) => setRange({ ...range, b })} />
                  </Field>
                </div>
              )}
            </div>
          </Panel>
          <Panel n="2" title="smooth the seam">
            <div className="space-y-3">
              <Segmented value={mode} onChange={setMode} size="xs" options={[{ value: "crossfade", label: "crossfade" }, { value: "cut", label: "hard cut" }, { value: "pingpong", label: "ping-pong" }]} />
              {mode === "crossfade" && <Slider label="fade length" value={fade} min={50} max={2000} step={10} onChange={setFade} format={(v) => `${v} ms`} />}
              <p className="text-[11px] text-subtle">
                {mode === "crossfade" ? "The last part fades into the first, so the seam disappears. The loop gets shorter by the fade length." : mode === "pingpong" ? "Plays forward then backward: always seamless, best for slow motion." : "Cuts exactly at the matched frames."}
              </p>
            </div>
          </Panel>
          <Panel n="3" title="export">
            <div className="space-y-3">
              <Segmented value={format} onChange={setFormat} size="xs" options={[{ value: "gif", label: "gif" }, { value: "mp4", label: "mp4" }, { value: "webm", label: "webm" }, { value: "apng", label: "apng" }]} />
              <div className="grid grid-cols-2 gap-2">
                <Field label="width">
                  <NumberInput value={width} min={16} max={4000} suffix="px" onChange={(w) => setWidth(Math.round(w))} />
                </Field>
                <Field label="fps">
                  <NumberInput value={fps} min={5} max={50} onChange={(f) => setFps(Math.round(f))} />
                </Field>
              </div>
              <Button variant="primary" className="w-full" disabled={!edit || !!prog} onClick={exportIt}>
                export loop
              </Button>
              {prog && <Progress value={prog.p} label={prog.s} />}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
