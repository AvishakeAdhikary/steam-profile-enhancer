"use client";
import { useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, editSize, sceneForEdit } from "@/engine/media-ops";
import type { Dither } from "@/engine/encode/gif.worker";
import { BeforeAfter, Button, Field, NumberInput, PageHeader, Panel, Progress, Segmented, Slider } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport } from "@/components/studio/hooks";
import { ResultCard, SourceInfo, SourceList, useObjectUrl, type MediaResult } from "@/components/media/source-editor";
import { MEDIA, removeMedia } from "@/store/media";
import { useSettings } from "@/store/settings";
import { useJobs } from "@/store/jobs";
import { toast } from "@/store/toasts";
import { downloadBlob, zipFiles } from "@/engine/zip";
import { isoDate } from "@/lib/steam/naming";
import { MB } from "@/lib/steam/specs";
import { fmtBytes } from "@/lib/cn";
import { outName } from "./convert-tool";

type Goal = "fit" | "balanced" | "small" | "custom";

export function OptimizerTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [items, setItems] = useState<FrameSource[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [goal, setGoal] = useState<Goal>("fit");
  const [budgetMB, setBudgetMB] = useState(settings.budgetMB);
  const [colors, setColors] = useState(128);
  const [lossy, setLossy] = useState(0.3);
  const [scale, setScale] = useState(1);
  const [fps, setFps] = useState<number>(0);
  const [dither, setDither] = useState<Dither>(settings.dither);
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [results, setResults] = useState<Record<string, MediaResult>>({});
  const src = items.find((s) => s.id === active) ?? null;
  const res = src ? results[src.id] : null;
  const afterUrl = useObjectUrl(res?.blob ?? null);

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    setItems((it) => [...it, ...srcs]);
    setActive(srcs[0].id);
  };

  const run = async (list: FrameSource[]) => {
    const jobs = useJobs.getState();
    const id = jobs.start("optimize gif");
    try {
      for (const s of list) {
        const e = defaultEdit(s);
        e.width = Math.max(8, Math.round(s.width * scale));
        if (fps) e.fps = fps;
        else e.fps = Math.min(50, Math.max(5, Math.round(s.fps || 15)));
        const r = await convertScene(sceneForEdit(s, e), {
          sources: MEDIA,
          format: "gif",
          budgetBytes: goal === "custom" ? undefined : Math.floor(budgetMB * MB),
          quality: goal === "balanced" ? "balanced" : goal === "small" ? "small" : "max",
          manual: goal === "custom" ? { colors, lossy } : null,
          dither,
          hexFix: settings.hexFix,
          onProgress: (st, p) => setProg({ s: `${s.name.slice(0, 20)} · ${st}`, p }),
        });
        const { w, h } = editSize(s, e);
        setResults((rr) => ({ ...rr, [s.id]: { blob: r.blob, name: outName(s, w, h, "gif", "opt"), frames: r.frames, note: r.note, w, h } }));
        jobs.update(id, "optimizing", (list.indexOf(s) + 1) / list.length);
      }
    } catch (err) {
      toast.error(`Optimize failed: ${(err as Error).message}`);
    } finally {
      jobs.finish(id);
      setProg(null);
    }
  };

  const done = items.filter((s) => results[s.id]);
  return (
    <div>
      <PageHeader n="05.2" title="GIF Optimizer" prompt="smaller gifs, same look">
        {done.length > 1 && (
          <Button
            size="sm"
            variant="primary"
            onClick={async () => {
              const z = await zipFiles(await Promise.all(done.map(async (s) => ({ name: results[s.id].name, data: new Uint8Array(await results[s.id].blob.arrayBuffer()) }))), `optimized_${done.length}-gifs_${isoDate()}.zip`);
              downloadBlob(z.blob, z.name);
            }}
          >
            ⤓ zip {done.length}
          </Button>
        )}
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} multiple compact={!!src} label="drop gifs (or any animation / video)" />
          {importing && <Progress value={0.5} label="decoding…" />}
          <SourceList items={items} active={active} onPick={setActive} onRemove={(id) => (setItems((it) => it.filter((s) => s.id !== id)), removeMedia(id))} />
          {src && <SourceInfo src={src} />}
          {src && res && afterUrl && src.kind !== "video" ? (
            <div className="space-y-2">
              <BeforeAfter before={src.url} after={afterUrl} className="max-h-[60vh]" />
              <div className="flex justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
                <span>before · {fmtBytes(src.bytes)}</span>
                <span>after · {fmtBytes(res.blob.size)} ({Math.round((res.blob.size / src.bytes) * 100)}%)</span>
              </div>
            </div>
          ) : (
            src && (
              <div className="checker flex justify-center rounded-lg border border-border p-2">
                {src.kind === "video" ? <video src={src.url} autoPlay loop muted className="max-h-[60vh]" /> : <img src={src.url} alt="" className="max-h-[60vh]" /> /* eslint-disable-line @next/next/no-img-element */}
              </div>
            )
          )}
          {res && <ResultCard r={res} budget={goal === "custom" ? undefined : budgetMB * MB} compareWith={src?.bytes} />}
        </div>
        <Panel n="G" title="goal">
          <div className="space-y-3">
            <Segmented value={goal} onChange={setGoal} size="xs" options={[{ value: "fit", label: "fit ≤ size" }, { value: "balanced", label: "balanced" }, { value: "small", label: "smallest" }, { value: "custom", label: "custom" }]} />
            {goal !== "custom" ? (
              <Field label="max size">
                <NumberInput value={budgetMB} min={0.1} max={50} step={0.05} suffix="MB" onChange={setBudgetMB} />
              </Field>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Slider label="colours" value={colors} min={2} max={256} step={1} onChange={setColors} />
                <Slider label="lossy" value={lossy} onChange={setLossy} />
              </div>
            )}
            <Slider label="scale" value={scale} min={0.1} max={1} step={0.01} onChange={setScale} format={(v) => `${Math.round(v * 100)}%${src ? ` · ${Math.round(src.width * v)}px` : ""}`} />
            <Field label="frame rate">
              <Segmented size="xs" value={fps} onChange={setFps} options={[{ value: 0, label: "keep" }, ...[10, 12, 15, 20, 24].map((f) => ({ value: f, label: String(f) }))]} />
            </Field>
            <Field label="dithering">
              <Segmented size="xs" value={dither} onChange={setDither} options={[{ value: "bayer", label: "ordered" }, { value: "fs", label: "floyd–st." }, { value: "none", label: "none" }]} />
            </Field>
            <div className="flex gap-2">
              <Button variant="primary" className="flex-1" disabled={!src || !!prog} onClick={() => src && run([src])}>
                optimize
              </Button>
              {items.length > 1 && (
                <Button disabled={!!prog} onClick={() => run(items)}>
                  all {items.length}
                </Button>
              )}
            </div>
            {prog && <Progress value={prog.p} label={prog.s} />}
            <p className="text-[11px] leading-relaxed text-subtle">
              “Fit” trial-encodes sample frames and picks the most colours and the least lossy compression that still fit. Lossy here means pixels that barely change are left out of the next frame, which GIF compresses very well.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
