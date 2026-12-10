"use client";
import { useEffect, useState } from "react";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import type { ShowcaseNameParts } from "@/lib/steam/naming";
import { sliceFileName } from "@/lib/steam/naming";
import { LIMITS, MB, type ShowcaseKind, type WorkshopTier } from "@/lib/steam/specs";
import { exportShowcase, isSceneAnimated, type ExportResult, type OutputFormat, type QualityGoal } from "@/engine/export";
import { buildZip, downloadBlob, type ZipShowcase } from "@/engine/zip";
import type { Scene } from "@/engine/scene/types";
import { Button, Field, NumberInput, Panel, Progress, Segmented, SizeMeter, Slider, Toggle } from "@/components/ui";
import { fmtBytes, fmtMs } from "@/lib/cn";
import { MASKS, MEDIA } from "@/store/media";
import { useSettings } from "@/store/settings";
import { useJobs } from "@/store/jobs";
import { useProfile } from "@/store/profile";
import { toast } from "@/store/toasts";
import { putBlob } from "@/lib/idb";
import { setExporting } from "./canvas";
import { ShowcaseMini } from "@/components/steam/showcase-mini";
import type { StudioStore } from "./store";
import { useStore } from "zustand";
import Link from "next/link";
import { UploaderButton } from "./uploader-button";

export interface ExportTarget {
  parts: ShowcaseNameParts;
  /** showcase kind for "send to profile preview" */
  profileKind?: ShowcaseKind;
  tier?: WorkshopTier;
  profileLabel?: string;
  budgetBytes?: number;
}

export interface RunExportOptions {
  format: OutputFormat;
  quality: QualityGoal;
  budget: number;
  manual: { colors: number; lossy: number } | null;
}

/** Runs an export with job tracking (ticker) and returns the result. */
export async function runExport(scene: Scene, layout: ShowcaseLayout, label: string, o: RunExportOptions & { dither: "none" | "bayer" | "fs"; hexFix: boolean; signal?: AbortSignal; onProgress?: (s: string, p: number) => void }): Promise<ExportResult> {
  const jobs = useJobs.getState();
  const id = jobs.start(label);
  setExporting(true);
  try {
    return await exportShowcase({
      scene,
      layout,
      sources: MEDIA,
      masks: MASKS as Map<string, CanvasImageSource>,
      format: o.format,
      budgetBytes: o.budget,
      quality: o.quality,
      manual: o.manual,
      dither: o.dither,
      hexFix: o.hexFix,
      signal: o.signal,
      onProgress: (s, p) => {
        jobs.update(id, s, p);
        o.onProgress?.(s, p);
      },
    });
  } finally {
    setExporting(false);
    jobs.finish(id);
  }
}

export async function sendResultToProfile(res: ExportResult, kind: ShowcaseKind, opts: { tier?: WorkshopTier; label?: string }) {
  const keys: string[] = [];
  for (const f of res.files) keys.push(await putBlob(new Blob([f.bytes as BlobPart], { type: f.ext === "gif" ? "image/gif" : f.ext === "png" ? "image/png" : "image/jpeg" })));
  useProfile.getState().sendToShowcase(kind, keys, opts);
}

export function ExportPanel({ store, layout, target, project, extraZip }: { store: StudioStore; layout: ShowcaseLayout; target: ExportTarget; project: string; extraZip?: () => Promise<ZipShowcase[]> }) {
  const settings = useSettings();
  const scene = useStore(store, (s) => s.scene);
  const [format, setFormat] = useState<OutputFormat>("auto");
  const [quality, setQuality] = useState<QualityGoal>("max");
  const [budgetMB, setBudgetMB] = useState((target.budgetBytes ?? settings.budgetMB * MB) / MB);
  const [manualOn, setManualOn] = useState(false);
  const [colors, setColors] = useState(128);
  const [lossy, setLossy] = useState(0.3);
  const [busy, setBusy] = useState<AbortController | null>(null);
  // a file still decoding would be missing from the export: wait for it
  const decoding = useJobs((s) => s.jobs.some((j) => j.label.startsWith("import ")));
  const [stage, setStage] = useState<{ s: string; p: number } | null>(null);
  const [res, setRes] = useState<ExportResult | null>(null);
  const [view, setView] = useState<"live" | "exported">("live");
  const animated = isSceneAnimated(scene, MEDIA);

  useEffect(() => setBudgetMB((target.budgetBytes ?? settings.budgetMB * MB) / MB), [target.budgetBytes, settings.budgetMB]);

  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = res?.files.map((f) => URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: f.ext === "gif" ? "image/gif" : `image/${f.ext === "jpg" ? "jpeg" : "png"}` }))) ?? [];
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [res]);
  // results are stale once the layout changes
  useEffect(() => setRes(null), [layout]);

  const go = async () => {
    if (!scene.layers.length) return toast.warn("Add some media or text first.");
    const ac = new AbortController();
    setBusy(ac);
    setRes(null);
    try {
      const r = await runExport(scene, layout, `export ${target.parts.showcase}${target.parts.variant ? "-" + target.parts.variant : ""}`, {
        format,
        quality,
        budget: Math.floor(budgetMB * MB),
        manual: manualOn ? { colors, lossy } : null,
        dither: settings.dither,
        hexFix: settings.hexFix,
        signal: ac.signal,
        onProgress: (s, p) => setStage({ s, p }),
      });
      setRes(r);
      setView("exported");
      r.warnings.forEach((w) => toast.warn(w));
      toast.success(`Exported ${r.files.length} file${r.files.length > 1 ? "s" : ""} in ${fmtMs(r.ms)}`);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(null);
      setStage(null);
    }
  };

  const zip = async () => {
    if (!res) return;
    const sc: ZipShowcase = { parts: target.parts, files: res.files, rows: target.tier };
    const extra = extraZip ? await extraZip() : [];
    const { blob, name } = await buildZip(project, [sc, ...extra], [], { single: !extra.length, kind: extra.length ? "steam-kit" : target.parts.showcase });
    downloadBlob(blob, name);
  };

  const send = async () => {
    if (!res || !target.profileKind) return;
    await sendResultToProfile(res, target.profileKind, { tier: target.tier, label: target.profileLabel });
    toast.success("Sent to Profile Preview");
  };

  const budget = Math.floor(budgetMB * MB);
  return (
    <Panel n="E" title="export">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Field label="format" hint={animated ? "animated" : "still"}>
            <Segmented value={format} onChange={setFormat} size="xs" options={[{ value: "auto", label: "auto" }, { value: "gif", label: "gif" }, { value: "png", label: "png" }, { value: "jpg", label: "jpg" }]} />
          </Field>
          <Field label="budget / file">
            <NumberInput value={budgetMB} min={0.2} max={50} step={0.05} suffix="MB" onChange={setBudgetMB} />
          </Field>
        </div>
        {(animated || format === "gif") && (
          <>
            <Field label="quality goal">
              <Segmented value={quality} onChange={setQuality} size="xs" options={[{ value: "max", label: "best that fits" }, { value: "balanced", label: "balanced" }, { value: "small", label: "smallest" }]} />
            </Field>
            <Toggle label="manual colours / lossy" checked={manualOn} onChange={setManualOn} />
            {manualOn && (
              <div className="grid grid-cols-2 gap-2">
                <Slider label="colours" value={colors} min={4} max={256} step={1} onChange={setColors} />
                <Slider label="lossy" value={lossy} onChange={setLossy} />
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 text-[11px] text-subtle">
              <span>dither: {settings.dither}</span>
              <span>hex fix: {settings.hexFix ? "on" : "off"}</span>
              <Link href="/settings/" className="underline decoration-dotted">change</Link>
            </div>
          </>
        )}
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" onClick={go} disabled={!!busy || decoding}>
            {busy ? "exporting…" : decoding ? "loading media…" : `export ${layout.slices.length} file${layout.slices.length > 1 ? "s" : ""}`}
          </Button>
          {busy && (
            <Button variant="danger" onClick={() => busy.abort()}>
              cancel
            </Button>
          )}
        </div>
        {stage && <Progress value={stage.p} label={stage.s} />}
        {res && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onClick={zip}>
                ⤓ download zip{extraZip ? " (all)" : ""}
              </Button>
              {target.profileKind && (
                <Button size="sm" onClick={send}>
                  → profile preview
                </Button>
              )}
              <UploaderButton project={project} shows={async () => [{ parts: target.parts, files: res.files, rows: target.tier }, ...(extraZip ? await extraZip() : [])]} />
              <Segmented value={view} onChange={setView} size="xs" options={[{ value: "live", label: "live" }, { value: "exported", label: "exported" }]} />
            </div>
            <p className="font-hud text-[10px] uppercase tracking-wider text-subtle">
              {res.frames > 1 ? `${res.frames} frames @ ${res.fps} fps · ` : ""}
              {fmtMs(res.ms)} · total {fmtBytes(res.files.reduce((a, f) => a + f.bytes.length, 0))}
            </p>
            <ul className="max-h-64 space-y-1.5 overflow-auto pr-1">
              {res.files.map((f, i) => {
                const name = sliceFileName(f.slice, target.parts, f.ext, target.tier);
                return (
                  <li key={f.slice.id} className="flex items-center gap-2 rounded-md border border-border p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={urls[i]} alt={name} className="checker h-10 w-10 shrink-0 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <a href={urls[i]} download={name} className="block truncate font-mono text-[11px] hover:text-signal">
                        {name}
                      </a>
                      <SizeMeter bytes={f.bytes.length} budget={LIMITS.uploadBytes} label={`${f.width}×${f.height}${f.colors ? ` · ${f.colors}c` : ""}`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {res && view === "exported" && (
          <div className="border-t border-border pt-3">
            <p className="mb-2 font-hud text-[10px] uppercase tracking-widest text-subtle">{"// "}exported files on profile</p>
            <ShowcaseMini layout={layout} images={urls} maxWidth={340} />
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-subtle">Budget is checked against {fmtBytes(budget)} per file. The app trial-encodes sample frames, picks the best colour/lossy level that fits, and re-encodes if a file still comes out too large.</p>
      </div>
    </Panel>
  );
}
