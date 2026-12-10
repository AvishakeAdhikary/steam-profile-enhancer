"use client";
import { useMemo, useState } from "react";
import { featuredLayout, guideLayout, singleLayout, splitLayout, squaresLayout, workshopLayout, type ShowcaseLayout } from "@/lib/steam/layout";
import { MB, type ShowcaseKind, type WorkshopTier } from "@/lib/steam/specs";
import { emptyScene, type MediaLayer, type Scene } from "@/engine/scene/types";
import { Button, Field, NumberInput, Select, TextInput } from "@/components/ui";
import { createStudioStore, relayoutScene } from "@/components/studio/store";
import { addSourceLayers, useAutosave, useImport, useLayoutSync, useProjectParam, useSrcParam } from "@/components/studio/hooks";
import { StudioShell } from "@/components/studio/studio-shell";
import { runExport } from "@/components/studio/export-panel";
import { DESIGN_TEMPLATES, applyTemplate } from "@/lib/design/templates";
import { buildZip, downloadBlob, type ZipShowcase } from "@/engine/zip";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import type { ShowcaseNameParts } from "@/lib/steam/naming";
import { cn } from "@/lib/cn";

type TargetKind = "workshop" | "squares" | "artwork" | "featured" | "screenshot" | "guide" | "custom";

interface Target {
  kind: TargetKind;
  tier: WorkshopTier;
  height: number;
  w: number;
  h: number;
}

interface Extra {
  target: Target;
  template: string | null;
  title: string;
}

const TARGETS: { value: TargetKind; label: string }[] = [
  { value: "workshop", label: "Workshop showcase" },
  { value: "squares", label: "Workshop squares" },
  { value: "artwork", label: "Artwork showcase" },
  { value: "featured", label: "Featured artwork" },
  { value: "screenshot", label: "Screenshot showcase" },
  { value: "guide", label: "Guide cover" },
  { value: "custom", label: "Custom size" },
];

function layoutFor(t: Target, gapAware: boolean): ShowcaseLayout {
  switch (t.kind) {
    case "workshop":
      return workshopLayout({ tier: t.tier, partHeight: t.height, gapAware });
    case "squares":
      return squaresLayout(t.tier, gapAware);
    case "artwork":
    case "screenshot":
      return splitLayout({ kind: t.kind, height: t.height, gapAware });
    case "featured":
      return featuredLayout(t.height);
    case "guide":
      return guideLayout("square");
    default:
      return singleLayout(t.w, t.h);
  }
}

const PARTS: Record<TargetKind, ShowcaseNameParts["showcase"]> = { workshop: "workshop", squares: "workshop-squares", artwork: "artwork", featured: "featured", screenshot: "screenshot", guide: "guide-cover", custom: "design" };
const PROFILE_KIND: Partial<Record<TargetKind, ShowcaseKind>> = { workshop: "workshop", squares: "workshop", artwork: "artwork", featured: "featured", screenshot: "screenshot", guide: "guide" };

export function DesignerTool({ mode = "designer" }: { mode?: "designer" | "character" }) {
  const gapAware = useSettings((s) => s.gapAware);
  const toolId = mode;
  const [extra, setExtra] = useState<Extra>({ target: { kind: mode === "character" ? "artwork" : "workshop", tier: 1, height: 430, w: 1000, h: 600 }, template: null, title: "YOUR NAME" });
  const layout = useMemo(() => layoutFor(extra.target, gapAware), [extra.target, gapAware]);
  const [store] = useState(() => createStudioStore(emptyScene(layout.width, layout.height)));
  useLayoutSync(store, layout);
  const { importFiles, importing } = useImport();
  const auto = useAutosave(toolId, [store], extra, setExtra);
  useProjectParam(toolId, [store], setExtra);
  const [allBusy, setAllBusy] = useState(false);
  const t = extra.target;
  const setT = (p: Partial<Target>) => setExtra((e) => ({ ...e, target: { ...e.target, ...p } }));

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    const st = store.getState();
    const hasMedia = st.scene.layers.some((l) => l.type === "media");
    if (mode === "character") {
      // first file = background (cover, bottom); next = character (contain, chroma auto, breathing)
      let rest = srcs;
      if (!hasMedia) {
        addSourceLayers(store, [srcs[0]], { layout, bottom: true });
        rest = srcs.slice(1);
      }
      for (const s of rest) {
        addSourceLayers(store, [s], { layout, fit: "height" });
        const l = store.getState().scene.layers.at(-1) as MediaLayer;
        store.getState().updateLayer(l.id, { chroma: { ...l.chroma, enabled: s.format !== "png" && s.format !== "apng" && s.format !== "webp-anim" }, anim: { kind: "breathing", strength: 0.35, period: 3 }, effect: "glow", effectStrength: 0.35, scale: 0.85, y: layout.height * 0.55 } as Partial<MediaLayer>);
      }
      if (!hasMedia && srcs.length === 1) toast.info("Background added. Now drop your character (a transparent PNG, or a green-screen image or video).");
      return;
    }
    addSourceLayers(store, srcs, { layout, bottom: !hasMedia });
  };

  useSrcParam(onFiles);

  const applyTpl = (id: string) => {
    const tpl = DESIGN_TEMPLATES.find((x) => x.id === id)!;
    store.getState().setScene((s) => applyTemplate(s, tpl, extra.title, true));
    setExtra((e) => ({ ...e, template: id }));
  };

  /** exports the design to every showcase layout at once (one zip) */
  const exportAll = async () => {
    setAllBusy(true);
    try {
      const st = useSettings.getState();
      const base = store.getState().scene;
      const kinds: Target[] = [
        { ...t, kind: "workshop", tier: 1, height: 430 },
        { ...t, kind: "artwork", height: 506 },
        { ...t, kind: "featured", height: 630 },
        { ...t, kind: "screenshot", height: 506 },
        { ...t, kind: "guide" },
      ];
      const shows: ZipShowcase[] = [];
      for (const k of kinds) {
        const lay = layoutFor(k, gapAware);
        const sc: Scene = relayoutScene(base, layout, lay, lay.width, lay.height);
        const r = await runExport(sc, lay, `export ${k.kind}`, { format: "auto", quality: "max", budget: Math.floor((k.kind === "guide" ? 1.95 : st.budgetMB) * MB), manual: null, dither: st.dither, hexFix: st.hexFix });
        shows.push({ parts: { showcase: PARTS[k.kind] }, files: r.files, rows: k.kind === "workshop" ? 1 : undefined });
      }
      const { blob, name } = await buildZip(extra.title || "design", shows, [], { kind: "all-layouts" });
      downloadBlob(blob, name);
      toast.success(`Exported ${shows.length} layouts`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAllBusy(false);
    }
  };

  const options = (
    <>
      <Field label="output">
        <Select value={t.kind} onChange={(kind) => setT({ kind, height: kind === "featured" ? 630 : kind === "artwork" || kind === "screenshot" ? 506 : 430 })} options={TARGETS} />
      </Field>
      {(t.kind === "workshop" || t.kind === "squares") && (
        <Field label="tier">
          <div className="flex gap-1">
            {[1, 2, 3].map((n) => (
              <Button key={n} size="xs" active={t.tier === n} onClick={() => setT({ tier: n as WorkshopTier })}>
                {n} row{n > 1 ? "s" : ""}
              </Button>
            ))}
          </div>
        </Field>
      )}
      {(t.kind === "workshop" || t.kind === "artwork" || t.kind === "featured" || t.kind === "screenshot") && (
        <Field label={t.kind === "workshop" ? "height of each file" : "height"}>
          <NumberInput value={t.height} min={50} max={4000} suffix="px" onChange={(height) => setT({ height: Math.round(height) })} />
        </Field>
      )}
      {t.kind === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="width">
            <NumberInput value={t.w} min={16} max={4000} suffix="px" onChange={(w) => setT({ w: Math.round(w) })} />
          </Field>
          <Field label="height">
            <NumberInput value={t.h} min={16} max={4000} suffix="px" onChange={(h) => setT({ h: Math.round(h) })} />
          </Field>
        </div>
      )}
      <Field label="template title text">
        <TextInput value={extra.title} onChange={(e) => setExtra((x) => ({ ...x, title: e.target.value }))} />
      </Field>
      <Field label="templates" hint="keeps your media">
        <div className="grid grid-cols-2 gap-1">
          {DESIGN_TEMPLATES.map((tpl) => (
            <button key={tpl.id} onClick={() => applyTpl(tpl.id)} className={cn("flex items-center gap-1.5 truncate rounded border px-1.5 py-1 text-left text-[11px]", extra.template === tpl.id ? "border-signal bg-signal-faint" : "border-border text-muted-foreground hover:text-foreground")}>
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: `linear-gradient(135deg, ${tpl.swatch[0]}, ${tpl.swatch[1]})` }} />
              {tpl.label}
            </button>
          ))}
        </div>
      </Field>
      {mode === "character" && <p className="text-[11px] leading-relaxed text-subtle">Drop a background, then a character. Green or blue screens are keyed out automatically (fine-tune under chroma key), with gentle breathing and a glow. Use the mask brush to clean edges.</p>}
    </>
  );

  return (
    <StudioShell
      n={mode === "character" ? "02.2" : "02.1"}
      title={mode === "character" ? "Character on Background" : "Profile Designer"}
      prompt={mode === "character" ? "your character, alive on any background" : "layers, effects, text, particles: any layout"}
      store={store}
      layout={layout}
      options={options}
      onFiles={onFiles}
      importing={importing}
      multiple
      target={{ parts: { showcase: PARTS[t.kind], tier: t.kind === "workshop" || t.kind === "squares" ? t.tier : undefined }, profileKind: PROFILE_KIND[t.kind], tier: t.kind === "workshop" || t.kind === "squares" ? t.tier : undefined, budgetBytes: t.kind === "guide" ? Math.floor(1.95 * MB) : undefined }}
      headerActions={
        t.kind !== "custom" && (
          <Button size="sm" onClick={exportAll} disabled={allBusy}>
            {allBusy ? "exporting all…" : "⤓ all layouts zip"}
          </Button>
        )
      }
      onSaveAs={(name) => auto.saveAs(name, layout)}
      onNew={() => {
        auto.clear();
        store.getState().replaceScene(emptyScene(layout.width, layout.height));
        setExtra((e) => ({ ...e, template: null }));
      }}
    />
  );
}
