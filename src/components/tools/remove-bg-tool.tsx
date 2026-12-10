"use client";
import { useEffect, useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { framesSource, sampleFrames } from "@/engine/decode";
import { disposeAi } from "@/engine/ai/client";
import { composeCutout, DEFAULT_REFINE, matteToMask, predictMatte, type CutoutBg, type Matte, type MatteRefine } from "@/engine/ai/tasks";
import { BeforeAfter, Button, ColorInput, Field, PageHeader, Panel, Progress, Segmented, Slider } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport, useSrcParam } from "@/components/studio/hooks";
import { ResultCard, SourceInfo, useObjectUrl, type MediaResult } from "@/components/media/source-editor";
import { LoadProgressBar, ModelFootnote, ModelPicker, runLabel, useModelLoader, useResolvedModel } from "@/components/ai/model-panel";
import { baseName, canvasToPng, encodeSource } from "@/components/ai/encode";
import { downloadBlob, zipFiles } from "@/engine/zip";
import type { ConvertFormat } from "@/engine/media-ops";
import { removeMedia } from "@/store/media";
import { toast } from "@/store/toasts";

interface Item {
  src: FrameSource;
  /** stills: the raw matte, so refine changes re-compose instantly */
  matte?: Matte;
  result?: MediaResult;
  mask?: Blob;
}

const MAX_FRAMES = 150;

export function RemoveBgTool() {
  const { importFiles, importing } = useImport();
  const [model, setModel] = useState("modnet");
  const resolved = useResolvedModel(model);
  const { load, progress } = useModelLoader();
  const [items, setItems] = useState<Item[]>([]);
  const [active, setActive] = useState(0);
  const [refine, setRefine] = useState<MatteRefine>(DEFAULT_REFINE);
  const [bg, setBg] = useState<"transparent" | "color" | "blur">("transparent");
  const [color, setColor] = useState("#101010");
  const [animFormat, setAnimFormat] = useState<ConvertFormat>("apng");
  const [fps, setFps] = useState(15);
  const [busy, setBusy] = useState<{ s: string; p: number } | null>(null);
  const abort = useRef<AbortController | null>(null);

  const cur = items[active];
  const background: CutoutBg = bg === "color" ? { kind: "color", color } : bg === "blur" ? { kind: "blur", px: 18 } : { kind: "transparent" };

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    setItems((old) => [...old, ...srcs.map((src) => ({ src }))]);
    setActive(items.length);
  };
  useSrcParam(onFiles);

  // stills: re-compose when a matte arrives or the refine / background settings change
  const [matteVersion, setMatteVersion] = useState(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    if (!matteVersion) return;
    let live = true;
    (async () => {
      const updates = new Map<string, Partial<Item>>();
      for (const it of itemsRef.current) {
        if (!it.matte) continue;
        const frame = await it.src.getFrame(0);
        const mask = matteToMask(it.matte, it.src.width, it.src.height, refine);
        const out = composeCutout(frame, it.src.width, it.src.height, mask, background);
        updates.set(it.src.id, { result: { blob: await canvasToPng(out), name: `${baseName(it.src.name)}_cutout.png`, frames: 1, w: out.width, h: out.height }, mask: await canvasToPng(mask) });
      }
      if (live) setItems((old) => old.map((o) => (updates.has(o.src.id) ? { ...o, ...updates.get(o.src.id) } : o)));
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refine, bg, color, matteVersion]);

  const run = async (which: "one" | "all") => {
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      setBusy({ s: "preparing model…", p: 0 });
      const { key, model: m } = await load(model);
      const targets = which === "one" ? [active] : items.map((_, i) => i);
      for (const idx of targets) {
        const it = items[idx];
        if (ctl.signal.aborted) break;
        const { src } = it;
        if (!src.durationMs) {
          setBusy({ s: `cutting out ${src.name}…`, p: 0.5 });
          const frame = await src.getFrame(0);
          const matte = await predictMatte(key, m.spec, frame, src.width, src.height);
          setItems((old) => old.map((o, i) => (i === idx ? { ...o, matte } : o)));
          itemsRef.current = itemsRef.current.map((o, i) => (i === idx ? { ...o, matte } : o));
          setMatteVersion((v) => v + 1);
          continue;
        }
        // animations and video: matte every frame
        const maxMs = Math.min(src.durationMs, (MAX_FRAMES / fps) * 1000);
        if (maxMs < src.durationMs) toast.info(`Only the first ${(maxMs / 1000).toFixed(1)} s are processed (${MAX_FRAMES} frames max).`);
        setBusy({ s: "reading frames…", p: 0 });
        const { frames, delayMs } = await sampleFrames(src, fps, 0, maxMs);
        const outFrames: ImageBitmap[] = [];
        for (let f = 0; f < frames.length; f++) {
          if (ctl.signal.aborted) throw new DOMException("cancelled", "AbortError");
          const matte = await predictMatte(key, m.spec, frames[f], src.width, src.height);
          const mask = matteToMask(matte, src.width, src.height, refine);
          outFrames.push(await createImageBitmap(composeCutout(frames[f], src.width, src.height, mask, background)));
          frames[f].close();
          setBusy({ s: `frame ${f + 1} / ${frames.length}`, p: (f + 1) / frames.length });
        }
        const fsrc = framesSource(outFrames, delayMs, `${src.name} (cutout)`);
        const result = await encodeSource(fsrc, animFormat, `${baseName(src.name)}_cutout`, (s, p) => setBusy({ s, p }));
        fsrc.dispose();
        setItems((old) => old.map((o, i) => (i === idx ? { ...o, result } : o)));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError" && (e as Error).message !== "cancelled") toast.error((e as Error).message);
    } finally {
      setBusy(null);
      resolved.refresh();
    }
  };

  const zipAll = async () => {
    const files = await Promise.all(items.filter((i) => i.result).map(async (i) => ({ name: i.result!.name, data: new Uint8Array(await i.result!.blob.arrayBuffer()) })));
    const z = await zipFiles(files, `cutouts_${new Date().toISOString().slice(0, 10)}.zip`);
    downloadBlob(z.blob, z.name);
  };

  const remove = (i: number) => {
    removeMedia(items[i].src.id);
    setItems((old) => old.filter((_, j) => j !== i));
    setActive(0);
  };

  const animated = !!cur?.src.durationMs;
  return (
    <div>
      <PageHeader n="02.4" title="Remove Background" prompt="on-device AI cut-outs" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <Dropzone onFiles={onFiles} multiple compact={items.length > 0} label="drop images, GIFs or short videos" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {items.length > 1 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="files">
              {items.map((it, i) => (
                <li key={it.src.id} className="flex items-center">
                  <button type="button" onClick={() => setActive(i)} aria-current={i === active} className={`rounded-l border px-2 py-1 text-[11px] ${i === active ? "border-signal bg-signal-faint" : "border-border"}`}>
                    {it.result ? "✓ " : ""}
                    {it.src.name}
                  </button>
                  <button type="button" aria-label={`remove ${it.src.name}`} onClick={() => remove(i)} className="rounded-r border border-l-0 border-border px-1.5 py-1 text-[11px] text-subtle hover:text-destructive">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {cur && <SourceInfo src={cur.src} />}
          {cur && <Compare item={cur} />}
          {cur?.result && <ResultCard r={cur.result} />}
          {cur?.mask && (
            <Button size="xs" variant="ghost" onClick={() => downloadBlob(cur.mask!, `${baseName(cur.src.name)}_mask.png`)}>
              ⤓ mask only (PNG)
            </Button>
          )}
        </div>
        <div className="space-y-3">
          <Panel n="M" title="model">
            <div className="space-y-2">
              <ModelPicker task="matte" value={model} onChange={setModel} />
              <ModelFootnote id={model} />
            </div>
          </Panel>
          <Panel n="R" title="refine">
            <div className="space-y-3">
              <Slider label="remove faint edges" value={refine.low} min={0} max={0.6} onChange={(low) => setRefine({ ...refine, low })} />
              <Slider label="solidify subject" value={refine.high} min={0.4} max={1} onChange={(high) => setRefine({ ...refine, high })} />
              <Slider label="feather (px)" value={refine.feather} min={0} max={12} step={0.5} onChange={(feather) => setRefine({ ...refine, feather })} />
              <Field label="background">
                <Segmented size="xs" value={bg} onChange={setBg} options={[{ value: "transparent", label: "transparent" }, { value: "color", label: "colour" }, { value: "blur", label: "blurred" }]} />
              </Field>
              {bg === "color" && <ColorInput value={color} onChange={setColor} label="background colour" />}
              {animated && (
                <>
                  <Field label="animated output" hint="APNG and WebM keep soft transparent edges; GIF has 1-bit transparency.">
                    <Segmented size="xs" value={animFormat} onChange={setAnimFormat} options={[{ value: "apng", label: "apng" }, { value: "gif", label: "gif" }, { value: "webm", label: "webm" }]} />
                  </Field>
                  <Slider label="frames per second" value={fps} min={6} max={30} step={1} onChange={setFps} />
                </>
              )}
              <p className="text-[11px] text-subtle">Still images update live. For animations, settings apply on the next run.</p>
            </div>
          </Panel>
          <div className="space-y-2">
            <Button variant="primary" className="w-full" disabled={!cur || !!busy || !resolved.model} onClick={() => run("one")}>
              {runLabel(animated ? "cut out every frame" : "remove background", resolved)}
            </Button>
            {items.length > 1 && (
              <Button className="w-full" disabled={!!busy || !resolved.model} onClick={() => run("all")}>
                run on all {items.length} files
              </Button>
            )}
            {items.filter((i) => i.result).length > 1 && (
              <Button className="w-full" onClick={zipAll}>
                ⤓ all results (zip)
              </Button>
            )}
            <LoadProgressBar p={progress} />
            {busy && !progress && (
              <div className="space-y-1">
                <Progress value={busy.p} label={busy.s} />
                <Button size="xs" variant="ghost" onClick={() => (abort.current?.abort(), disposeAi())}>
                  cancel
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Compare({ item }: { item: Item }) {
  const after = useObjectUrl(item.result && !item.src.durationMs ? item.result.blob : null);
  if (after) return <BeforeAfter before={item.src.url} after={after} className="checker max-h-[60vh]" />;
  return (
    <div className="checker flex max-h-[60vh] justify-center overflow-hidden rounded-lg border border-border">
      {item.src.kind === "video" ? (
        <video src={item.src.url} muted loop autoPlay playsInline className="max-h-[60vh]" aria-label={item.src.name} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.src.url} alt={item.src.name} className="max-h-[60vh] object-contain" />
      )}
    </div>
  );
}
