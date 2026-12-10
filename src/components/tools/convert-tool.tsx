"use client";
import { useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, editSize, sceneForEdit, type ConvertFormat, type SourceEdit } from "@/engine/media-ops";
import { Button, Field, NumberInput, PageHeader, Panel, Progress, Segmented, Slider, Tabs, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport } from "@/components/studio/hooks";
import { CropEditor, EditControls, EditPreview, ResultCard, SourceInfo, SourceList, type MediaResult } from "@/components/media/source-editor";
import { MEDIA, removeMedia } from "@/store/media";
import { useSettings } from "@/store/settings";
import { useJobs } from "@/store/jobs";
import { toast } from "@/store/toasts";
import { downloadBlob, zipFiles } from "@/engine/zip";
import { isoDate, slugify } from "@/lib/steam/naming";
import { MB } from "@/lib/steam/specs";

const FORMATS: { value: ConvertFormat; label: string; hint: string }[] = [
  { value: "gif", label: "GIF", hint: "animated, Steam-ready, fit to a size budget" },
  { value: "mp4", label: "MP4", hint: "H.264 video" },
  { value: "webm", label: "WebM", hint: "VP9 video" },
  { value: "apng", label: "APNG", hint: "lossless animated PNG (avatar frames)" },
  { value: "webp", label: "WebP", hint: "animated WebP (uses ffmpeg, first use downloads ~31 MB)" },
  { value: "png", label: "PNG", hint: "single still frame" },
  { value: "jpg", label: "JPG", hint: "single still frame" },
  { value: "frames", label: "frames", hint: "every frame as PNG in a zip" },
  { value: "sprite", label: "sprite", hint: "all frames on one sheet" },
];

export function outName(src: FrameSource, w: number, h: number, ext: string, tag = "") {
  return `${slugify(src.name.replace(/\.[^.]+$/, ""))}${tag ? `_${tag}` : ""}_${w}x${h}.${ext}`;
}

export function ConvertTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [items, setItems] = useState<FrameSource[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, SourceEdit>>({});
  const [view, setView] = useState<"output" | "crop">("output");
  const [format, setFormat] = useState<ConvertFormat>("gif");
  const [budgetMB, setBudgetMB] = useState(settings.budgetMB);
  const [fitBudget, setFitBudget] = useState(true);
  const [q, setQ] = useState(0.85);
  const [cols, setCols] = useState(0);
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [results, setResults] = useState<MediaResult[]>([]);

  const src = items.find((s) => s.id === active) ?? null;
  const edit = src ? edits[src.id] ?? defaultEdit(src) : null;
  const set = (p: Partial<SourceEdit>) => src && setEdits((e) => ({ ...e, [src.id]: { ...(e[src.id] ?? defaultEdit(src)), ...p } }));

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    setItems((it) => [...it, ...srcs]);
    setEdits((e) => ({ ...e, ...Object.fromEntries(srcs.map((s) => [s.id, defaultEdit(s)])) }));
    setActive(srcs[0].id);
    setResults([]);
  };

  const runOne = async (s: FrameSource, e: SourceEdit): Promise<MediaResult> => {
    const scene = sceneForEdit(s, e);
    const r = await convertScene(scene, {
      sources: MEDIA,
      format,
      budgetBytes: format === "gif" && fitBudget ? Math.floor(budgetMB * MB) : undefined,
      quality: "max",
      dither: settings.dither,
      hexFix: settings.hexFix,
      q,
      cols: cols || undefined,
      onProgress: (st, p) => setProg({ s: `${s.name.slice(0, 20)} · ${st}`, p }),
    });
    const { w, h } = editSize(s, e);
    return { blob: r.blob, name: outName(s, w, h, r.ext, format === "frames" ? "frames" : format === "sprite" ? "sprite" : ""), frames: r.frames, note: r.note, w, h };
  };

  const go = async (all: boolean) => {
    const list = all ? items : src ? [src] : [];
    if (!list.length) return;
    const jobs = useJobs.getState();
    const id = jobs.start(`convert → ${format}`);
    const out: MediaResult[] = [];
    try {
      for (const s of list) {
        // batch: keep each file's own edits, but apply the active output width as a max
        const e = edits[s.id] ?? defaultEdit(s);
        out.push(await runOne(s, all && s.id !== src?.id ? { ...e, width: Math.min(s.width, edit?.width ?? s.width) } : e));
        jobs.update(id, "converting", out.length / list.length);
      }
      setResults(out);
      toast.success(`Converted ${out.length} file${out.length > 1 ? "s" : ""}`);
    } catch (err) {
      toast.error(`Convert failed: ${(err as Error).message}`);
    } finally {
      jobs.finish(id);
      setProg(null);
    }
  };

  return (
    <div>
      <PageHeader n="05.1" title="Converter" prompt="any video, gif or image → anything" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} multiple compact={!!src} label="drop videos, gifs, images (mp4 · mov · webm · mkv · avi · gif · apng · webp · heic · psd …)" />
          {importing && <Progress value={0.5} label="decoding…" />}
          <SourceList items={items} active={active} onPick={setActive} onRemove={(id) => (setItems((it) => it.filter((s) => s.id !== id)), removeMedia(id), active === id && setActive(null))} />
          {src && edit && (
            <>
              <SourceInfo src={src} />
              <Tabs value={view} onChange={setView} tabs={[{ value: "output", label: "output preview" }, { value: "crop", label: "crop" }]} />
              {view === "output" ? <EditPreview src={src} edit={edit} /> : <CropEditor src={src} crop={edit.crop} onChange={(crop) => set({ crop, width: Math.round((crop?.w ?? 1) * src.width), height: undefined })} />}
            </>
          )}
          {results.length > 0 && (
            <Panel
              n="R"
              title={`results · ${results.length}`}
              right={
                results.length > 1 && (
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={async () => {
                      const z = await zipFiles(
                        await Promise.all(results.map(async (r) => ({ name: r.name, data: new Uint8Array(await r.blob.arrayBuffer()) }))),
                        `converted_${format}_${results.length}-files_${isoDate()}.zip`,
                      );
                      downloadBlob(z.blob, z.name);
                    }}
                  >
                    ⤓ zip all
                  </Button>
                )
              }
            >
              <div className="grid gap-3 md:grid-cols-2">
                {results.map((r) => (
                  <ResultCard key={r.name + r.blob.size} r={r} budget={format === "gif" && fitBudget ? budgetMB * MB : undefined} />
                ))}
              </div>
            </Panel>
          )}
        </div>
        <div className="space-y-4">
          <Panel n="F" title="output format">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-1">
                {FORMATS.map((f) => (
                  <button key={f.value} title={f.hint} onClick={() => setFormat(f.value)} className={`rounded border px-2 py-1.5 text-[12px] ${format === f.value ? "border-signal bg-signal-faint" : "border-border text-muted-foreground hover:text-foreground"}`}>
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-subtle">{FORMATS.find((f) => f.value === format)?.hint}</p>
              {format === "gif" && (
                <>
                  <Toggle label="fit under a size budget" checked={fitBudget} onChange={setFitBudget} />
                  {fitBudget && (
                    <Field label="budget">
                      <NumberInput value={budgetMB} min={0.2} max={50} step={0.05} suffix="MB" onChange={setBudgetMB} />
                    </Field>
                  )}
                </>
              )}
              {(format === "jpg" || format === "webp") && <Slider label="quality" value={q} min={0.3} max={1} onChange={setQ} format={(v) => `${Math.round(v * 100)}`} />}
              {format === "sprite" && (
                <Field label="columns" hint="0 = square-ish">
                  <NumberInput value={cols} min={0} max={100} onChange={(v) => setCols(Math.round(v))} />
                </Field>
              )}
              <div className="flex gap-2">
                <Button variant="primary" className="flex-1" disabled={!src || !!prog} onClick={() => go(false)}>
                  convert
                </Button>
                {items.length > 1 && (
                  <Button disabled={!!prog} onClick={() => go(true)}>
                    all {items.length}
                  </Button>
                )}
              </div>
              {prog && <Progress value={prog.p} label={prog.s} />}
            </div>
          </Panel>
          {src && edit && (
            <Panel n="E" title="edit">
              <EditControls src={src} edit={edit} set={set} />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
