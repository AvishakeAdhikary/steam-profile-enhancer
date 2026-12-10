"use client";
import { useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { squaresLayout, workshopAutoPartHeight, workshopLayout, type ShowcaseLayout } from "@/lib/steam/layout";
import { WORKSHOP, MB, type WorkshopTier } from "@/lib/steam/specs";
import { emptyScene, type MediaLayer } from "@/engine/scene/types";
import type { FrameSource } from "@/engine/decode";
import { Button, Field, NumberInput, Segmented, Slider, Toggle, ColorInput } from "@/components/ui";
import { createStudioStore, type StudioStore } from "@/components/studio/store";
import { addSourceLayers, useAutosave, useImport, useLayoutSync, useProjectParam } from "@/components/studio/hooks";
import { StudioShell } from "@/components/studio/studio-shell";
import { runExport, sendResultToProfile } from "@/components/studio/export-panel";
import { buildZip, downloadBlob, type ZipShowcase } from "@/engine/zip";
import { useSettings } from "@/store/settings";
import { MEDIA } from "@/store/media";
import { toast } from "@/store/toasts";
import { ACCEPT_ALL } from "@/engine/sniff";
import { cn } from "@/lib/cn";

type Mode = "span" | "rows" | "cells" | "long" | "squares" | "strip";
type HeightMode = "auto" | "custom";

interface Cfg {
  tier: WorkshopTier;
  mode: Mode;
  partHeight: number;
  heightMode: HeightMode;
  gapAware: boolean;
  /** strip mode */
  stripGap: number;
  stripBg: string | null;
}

interface Extra {
  active: "A" | "B";
  useB: boolean;
  A: Cfg;
  B: Cfg;
}

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "span", label: "one picture", hint: "one source spans every row: the classic workshop showcase" },
  { value: "rows", label: "per row", hint: "a different source for each row" },
  { value: "cells", label: "per file", hint: "a different source in every one of the 5×tier files" },
  { value: "long", label: "long", hint: "tall columns: heights up to the 5 MB budget allow" },
  { value: "squares", label: "squares", hint: "150×150 tiles" },
  { value: "strip", label: "strip / manga", hint: "stack many pictures (animated kept) into one long strip" },
];

const defCfg = (gapAware: boolean): Cfg => ({ tier: 1, mode: "span", partHeight: 430, heightMode: "auto", gapAware, stripGap: 0, stripBg: "#000000" });

function layoutFor(c: Cfg): ShowcaseLayout {
  if (c.mode === "squares") return squaresLayout(c.tier, c.gapAware);
  return workshopLayout({ tier: c.tier, partHeight: c.partHeight, gapAware: c.gapAware });
}

/** Re-stacks strip-mode media layers top-to-bottom at full width and returns the total height. */
function restack(store: StudioStore, layout: ShowcaseLayout, gap: number): number {
  const st = store.getState();
  const W = layout.width;
  let y = 0;
  const layers = st.scene.layers.map((l) => {
    if (l.type !== "media") return l;
    const src = MEDIA.get(l.sourceId);
    if (!src) return l;
    const s = W / src.width;
    const h = src.height * s;
    const nl: MediaLayer = { ...l, fit: "width", baseScale: s, scale: 1, rotation: 0, x: W / 2, y: y + h / 2, clipRow: null, clipSlice: null };
    y += h + gap;
    return nl;
  });
  st.setScene((sc) => ({ ...sc, layers }));
  return Math.max(16, Math.round(y - gap));
}

export function WorkshopTool() {
  const gapDefault = useSettings((s) => s.gapAware);
  const [extra, setExtra] = useState<Extra>(() => ({ active: "A", useB: false, A: defCfg(gapDefault), B: defCfg(gapDefault) }));
  const [stores] = useState(() => ({ A: createStudioStore(emptyScene(775, 549)), B: createStudioStore(emptyScene(775, 549)) }));
  const key = extra.active;
  const cfg = extra[key];
  const store = stores[key];
  const layoutA = useMemo(() => layoutFor(extra.A), [extra.A]);
  const layoutB = useMemo(() => layoutFor(extra.B), [extra.B]);
  const layout = key === "A" ? layoutA : layoutB;
  useLayoutSync(stores.A, layoutA);
  useLayoutSync(stores.B, layoutB);
  const { importFiles, importing } = useImport();
  const auto = useAutosave("workshop", [stores.A, stores.B], extra, setExtra);
  useProjectParam("workshop", [stores.A, stores.B], setExtra);
  const [bothBusy, setBothBusy] = useState(false);

  const setCfg = (p: Partial<Cfg>) => setExtra((e) => ({ ...e, [e.active]: { ...e[e.active], ...p } }));

  /** total part-height that keeps a source's aspect when spanning all rows */
  const autoHeightFrom = (src: FrameSource, c: Cfg) => {
    if (c.mode === "squares") return WORKSHOP.partWidth;
    if (c.mode === "rows" || c.mode === "cells") {
      // per row: each row is one source, full width / per file: each file is one source, 150 wide
      return c.mode === "rows" ? Math.round((src.height / src.width) * layout.width) : Math.round((src.height / src.width) * WORKSHOP.partWidth);
    }
    return workshopAutoPartHeight(src.width, src.height, c.tier, c.gapAware);
  };

  const nextLayout = (c: Cfg) => layoutFor(c);

  const onFiles = async (files: File[], target?: { row?: number; slice?: string }) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    const c = { ...cfg };
    if (c.heightMode === "auto" && c.mode !== "strip" && c.mode !== "squares") c.partHeight = Math.min(c.mode === "long" ? 8000 : 2000, autoHeightFrom(srcs[0], c));
    if (c.mode !== cfg.mode || c.partHeight !== cfg.partHeight) setCfg({ partHeight: c.partHeight });
    const lay = nextLayout(c);
    // layout sync runs after render; place layers on the next tick against the new layout
    setTimeout(() => {
      if (c.mode === "strip") {
        addSourceLayers(store, srcs, { layout: lay, fit: "width" });
        const h = restack(store, lay, c.stripGap);
        const ph = Math.max(16, Math.round((h - (c.gapAware ? 4.9 : 0) * (c.tier - 1)) / c.tier));
        setCfg({ partHeight: ph, heightMode: "custom" });
        setTimeout(() => restack(store, layoutFor({ ...c, partHeight: ph }), c.stripGap), 0);
        return;
      }
      if (target?.row || target?.slice) {
        addSourceLayers(store, srcs.slice(0, 1), { layout: lay, clipRow: target.row ?? null, clipSlice: target.slice ?? null, replace: true });
        return;
      }
      if (c.mode === "rows") {
        srcs.forEach((s, i) => addSourceLayers(store, [s], { layout: lay, clipRow: (i % c.tier) + 1, replace: true }));
        return;
      }
      if (c.mode === "cells") {
        const used = new Set(store.getState().scene.layers.filter((l) => l.type === "media" && l.clipSlice).map((l) => l.clipSlice));
        const free = lay.slices.filter((s) => !used.has(s.id));
        srcs.forEach((s, i) => {
          const sl = free[i] ?? lay.slices[i % lay.slices.length];
          addSourceLayers(store, [s], { layout: lay, clipSlice: sl.id, replace: true });
        });
        return;
      }
      const hasMedia = store.getState().scene.layers.some((l) => l.type === "media" && !l.clipRow && !l.clipSlice);
      addSourceLayers(store, srcs.slice(0, 1), { layout: lay, replace: hasMedia, bottom: true });
      if (srcs.length > 1) toast.info("Extra files added as layers. Use 'per row', 'per file' or 'strip' to place several sources.");
      srcs.slice(1).forEach((s) => addSourceLayers(store, [s], { layout: lay }));
    }, 0);
  };

  const exportBoth = async () => {
    setBothBusy(true);
    try {
      const st = useSettings.getState();
      const shows: ZipShowcase[] = [];
      for (const k of ["A", "B"] as const) {
        if (k === "B" && !extra.useB) continue;
        const sc = stores[k].getState().scene;
        if (!sc.layers.length) continue;
        const lay = k === "A" ? layoutA : layoutB;
        const r = await runExport(sc, lay, `export workshop-${k}`, { format: "auto", quality: "max", budget: Math.floor(st.budgetMB * MB), manual: null, dither: st.dither, hexFix: st.hexFix });
        r.warnings.forEach((w) => toast.warn(`${k}: ${w}`));
        shows.push({ parts: { showcase: "workshop", variant: k, tier: extra[k].tier }, files: r.files, rows: extra[k].tier });
        await sendResultToProfile(r, "workshop", { tier: extra[k].tier, label: k });
      }
      if (!shows.length) return toast.warn("Nothing to export yet.");
      const { blob, name } = await buildZip("workshop", shows, [], { single: shows.length === 1, kind: shows.length > 1 ? "workshop-AB" : "workshop" });
      downloadBlob(blob, name);
      toast.success(`Exported ${shows.length} showcase${shows.length > 1 ? "s" : ""}, also sent to Profile Preview`);
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`);
    } finally {
      setBothBusy(false);
    }
  };

  const options = (
    <>
      <Field label="showcase">
        <div className="flex items-center gap-2">
          <Segmented
            value={key}
            onChange={(active) => setExtra((e) => ({ ...e, active, useB: e.useB || active === "B" }))}
            options={[
              { value: "A", label: "A" },
              { value: "B", label: "B" },
            ]}
          />
          <Toggle label="use second showcase" checked={extra.useB} onChange={(useB) => setExtra((e) => ({ ...e, useB, active: useB ? e.active : "A" }))} />
        </div>
      </Field>
      <Field label="tier" hint={`${cfg.tier * 5} files · ${cfg.tier === 1 ? "base" : `+${(cfg.tier - 1) * 3000} pts`}`}>
        <Segmented value={cfg.tier} onChange={(tier) => setCfg({ tier })} options={[1, 2, 3].map((t) => ({ value: t as WorkshopTier, label: `${t} row${t > 1 ? "s" : ""}` }))} />
      </Field>
      <Field label="mode" hint={MODES.find((m) => m.value === cfg.mode)?.hint}>
        <div className="grid grid-cols-3 gap-1">
          {MODES.map((m) => (
            <button
              key={m.value}
              onClick={() => setCfg({ mode: m.value, ...(m.value === "long" ? { partHeight: Math.max(cfg.partHeight, 1000), heightMode: "custom" } : {}) })}
              className={cn("rounded border px-1.5 py-1 text-[11px]", cfg.mode === m.value ? "border-signal bg-signal-faint" : "border-border text-muted-foreground hover:text-foreground")}
            >
              {m.label}
            </button>
          ))}
        </div>
      </Field>
      {cfg.mode !== "squares" && (
        <Field label="height of each file" hint={cfg.heightMode === "auto" ? "auto from source" : "custom"}>
          <div className="flex items-center gap-2">
            <NumberInput className="flex-1" value={cfg.partHeight} min={16} max={8000} suffix="px" onChange={(v) => setCfg({ partHeight: Math.round(v), heightMode: "custom" })} />
            <Segmented size="xs" value={cfg.heightMode} onChange={(heightMode) => setCfg({ heightMode })} options={[{ value: "auto", label: "auto" }, { value: "custom", label: "custom" }]} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(cfg.mode === "long" ? [1000, 1500, 2000, 3000] : [150, 300, 430, 600]).map((h) => (
              <button key={h} onClick={() => setCfg({ partHeight: h, heightMode: "custom" })} className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
                {h}
              </button>
            ))}
          </div>
        </Field>
      )}
      <Toggle label="gap-aware (skip Steam's 4px gaps)" checked={cfg.gapAware} onChange={(gapAware) => setCfg({ gapAware })} />
      {(cfg.mode === "rows" || cfg.mode === "cells") && <SlotGrid store={store} layout={layout} mode={cfg.mode} onFiles={onFiles} />}
      {cfg.mode === "strip" && (
        <div className="space-y-2">
          <Slider label="gap between pictures" value={cfg.stripGap} min={0} max={60} step={1} onChange={(stripGap) => setCfg({ stripGap })} format={(v) => `${v}px`} />
          <div className="flex items-center gap-2">
            <Segmented
              size="xs"
              value={cfg.stripBg === null ? "none" : cfg.stripBg === "#ffffff" ? "white" : cfg.stripBg === "#000000" ? "black" : "custom"}
              onChange={(v) => {
                const bg = v === "none" ? null : v === "white" ? "#ffffff" : v === "black" ? "#000000" : cfg.stripBg ?? "#202020";
                setCfg({ stripBg: bg });
                store.getState().setScene((s) => ({ ...s, background: bg }));
              }}
              options={[{ value: "black", label: "black" }, { value: "white", label: "white" }, { value: "none", label: "transparent" }, { value: "custom", label: "custom" }]}
            />
            {cfg.stripBg && <ColorInput value={cfg.stripBg} onChange={(stripBg) => (setCfg({ stripBg }), store.getState().setScene((s) => ({ ...s, background: stripBg })))} />}
          </div>
          <Button
            size="xs"
            onClick={() => {
              const h = restack(store, layout, cfg.stripGap);
              const ph = Math.max(16, Math.round((h - (cfg.gapAware ? 4.9 : 0) * (cfg.tier - 1)) / cfg.tier));
              setCfg({ partHeight: ph, heightMode: "custom" });
              setTimeout(() => restack(store, layoutFor({ ...cfg, partHeight: ph }), cfg.stripGap), 0);
            }}
          >
            ↻ restack in layer order
          </Button>
          <p className="text-[11px] text-subtle">Reorder pictures in the Layers panel (top = last), then restack. Animated pictures stay animated.</p>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-subtle">
        Each file is 150px wide and shows at 122px on the profile. Files are numbered in upload order: row by row, left to right. {cfg.tier > 1 && "Rows 2–3 need the showcase upgraded in the Points Shop."}
      </p>
    </>
  );

  return (
    <StudioShell
      key={key}
      n="01.1"
      title="Workshop Showcase"
      prompt={`workshop ${key} · tier ${cfg.tier} · ${cfg.tier * 5} files`}
      store={store}
      layout={layout}
      options={options}
      onFiles={(f) => onFiles(f)}
      importing={importing}
      multiple
      target={{ parts: { showcase: "workshop", variant: key, tier: cfg.tier }, profileKind: "workshop", tier: cfg.tier, profileLabel: key }}
      previewTitle={`workshop ${key} on your profile (true scale)`}
      headerActions={
        extra.useB && (
          <Button size="sm" variant="primary" onClick={exportBoth} disabled={bothBusy}>
            {bothBusy ? "exporting A + B…" : "⤓ export A + B zip"}
          </Button>
        )
      }
      onSaveAs={(name) => auto.saveAs(name, layout)}
      onNew={() => {
        auto.clear();
        store.getState().replaceScene(emptyScene(layout.width, layout.height));
      }}
    />
  );
}

/** Per-row / per-file drop targets. */
function SlotGrid({ store, layout, mode, onFiles }: { store: StudioStore; layout: ShowcaseLayout; mode: "rows" | "cells"; onFiles: (f: File[], t: { row?: number; slice?: string }) => void }) {
  const layers = useStore(store, (s) => s.scene.layers);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<{ row?: number; slice?: string }>({});
  const [over, setOver] = useState<string | null>(null);
  const rows = [...new Set(layout.slices.map((s) => s.row))];
  const targets = mode === "rows" ? rows.map((r) => ({ id: `r${r}`, label: `row ${r}`, t: { row: r } })) : layout.slices.map((s) => ({ id: s.id, label: String(s.order).padStart(2, "0"), t: { slice: s.id } }));
  const nameFor = (t: { row?: number; slice?: string }) => {
    const l = layers.find((x) => x.type === "media" && (t.row ? x.clipRow === t.row : x.clipSlice === t.slice));
    return l?.name;
  };
  return (
    <div>
      <div className={cn("grid gap-1", mode === "cells" ? "grid-cols-5" : "grid-cols-1")}>
        {targets.map((tg) => {
          const nm = nameFor(tg.t);
          return (
            <button
              key={tg.id}
              onClick={() => ((pending.current = tg.t), input.current?.click())}
              onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setOver(tg.id))}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOver(null);
                const f = Array.from(e.dataTransfer.files);
                if (f.length) onFiles(f, tg.t);
              }}
              title={nm ?? "drop or click"}
              className={cn(
                "flex min-h-9 items-center gap-1 truncate rounded border border-dashed px-1.5 py-1 text-left text-[10px]",
                over === tg.id ? "border-signal bg-signal-faint" : nm ? "border-border-strong text-foreground" : "border-border text-subtle hover:text-foreground",
              )}
            >
              <span className="font-hud text-signal">{tg.label}</span>
              {mode === "rows" && <span className="truncate">{nm ?? "drop / click"}</span>}
              {mode === "cells" && nm && <span className="ml-auto text-success">●</span>}
            </button>
          );
        })}
      </div>
      <input ref={input} type="file" hidden accept={ACCEPT_ALL} onChange={(e) => (onFiles(Array.from(e.target.files ?? []), pending.current), (e.target.value = ""))} />
    </div>
  );
}
