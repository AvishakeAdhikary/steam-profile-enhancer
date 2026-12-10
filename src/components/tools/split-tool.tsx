"use client";
import { useMemo, useState } from "react";
import { autoHeightForWidth, splitLayout, featuredLayout } from "@/lib/steam/layout";
import { emptyScene } from "@/engine/scene/types";
import { Field, NumberInput, Segmented, Slider, Toggle } from "@/components/ui";
import { createStudioStore } from "@/components/studio/store";
import { addSourceLayers, useAutosave, useImport, useLayoutSync, useProjectParam } from "@/components/studio/hooks";
import { StudioShell } from "@/components/studio/studio-shell";
import { useSettings } from "@/store/settings";
import { MEDIA } from "@/store/media";
import type { ShowcaseKind } from "@/lib/steam/specs";

type SplitKind = "artwork" | "screenshot" | "video" | "featured";

interface Extra {
  height: number;
  auto: boolean;
  gapAware: boolean;
  sideRatio: number;
}

const META: Record<SplitKind, { n: string; title: string; prompt: string; profile: ShowcaseKind; folder: string }> = {
  artwork: { n: "01.2", title: "Artwork Showcase", prompt: "split one picture into 506 + 100", profile: "artwork", folder: "artwork" },
  screenshot: { n: "01.4", title: "Screenshot Showcase", prompt: "screenshot showcase, main + side column", profile: "screenshot", folder: "screenshot" },
  video: { n: "01.5", title: "Video Showcase", prompt: "gif pair for the video showcase slot", profile: "video", folder: "video-showcase" },
  featured: { n: "01.3", title: "Featured Artwork", prompt: "one 630px-wide piece, any height", profile: "featured", folder: "featured" },
};

export function SplitTool({ kind }: { kind: SplitKind }) {
  const meta = META[kind];
  const gapDefault = useSettings((s) => s.gapAware);
  const [extra, setExtra] = useState<Extra>({ height: kind === "featured" ? 630 : 500, auto: true, gapAware: gapDefault, sideRatio: 1 });
  const layout = useMemo(
    () => (kind === "featured" ? featuredLayout(extra.height) : splitLayout({ kind, height: extra.height, gapAware: extra.gapAware, sideHeightRatio: extra.sideRatio })),
    [kind, extra.height, extra.gapAware, extra.sideRatio],
  );
  const [store] = useState(() => createStudioStore(emptyScene(layout.width, layout.height)));
  useLayoutSync(store, layout);
  const { importFiles, importing } = useImport();
  const toolId = kind === "video" ? "video-showcase" : kind;
  const auto = useAutosave(toolId, [store], extra, setExtra);
  useProjectParam(toolId, [store], setExtra);

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    if (extra.auto) {
      const s = srcs[0];
      const h = Math.max(50, Math.min(4000, autoHeightForWidth(s.width, s.height, layout.width)));
      setExtra((e) => ({ ...e, height: h }));
      // let the layout update first, then add the layer sized to the new canvas
      setTimeout(() => addSourceLayers(store, srcs, { replace: store.getState().scene.layers.some((l) => l.type === "media"), layout }), 0);
    } else addSourceLayers(store, srcs, { layout });
  };

  const options = (
    <>
      <Field label="height" hint={extra.auto ? "auto from source" : "custom"}>
        <div className="flex items-center gap-2">
          <NumberInput className="flex-1" value={extra.height} min={20} max={8000} suffix="px" onChange={(height) => setExtra((e) => ({ ...e, height: Math.round(height), auto: false }))} />
          <Segmented
            size="xs"
            value={extra.auto ? "auto" : "custom"}
            onChange={(v) => {
              if (v === "auto") {
                const first = store.getState().scene.layers.find((l) => l.type === "media");
                const src = first && first.type === "media" ? MEDIA.get(first.sourceId) : null;
                setExtra((e) => ({ ...e, auto: true, height: src ? autoHeightForWidth(src.width, src.height, layout.width) : e.height }));
              } else setExtra((e) => ({ ...e, auto: false }));
            }}
            options={[{ value: "auto", label: "auto" }, { value: "custom", label: "custom" }]}
          />
        </div>
      </Field>
      <div className="flex flex-wrap gap-1">
        {(kind === "featured" ? [300, 630, 900, 1200, 2000] : [250, 400, 506, 700, 1000]).map((h) => (
          <button key={h} onClick={() => setExtra((e) => ({ ...e, height: h, auto: false }))} className="rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
            {h}
          </button>
        ))}
      </div>
      {kind !== "featured" && (
        <>
          <Toggle label="gap-aware (continuous across the 9px gap)" checked={extra.gapAware} onChange={(gapAware) => setExtra((e) => ({ ...e, gapAware }))} />
          <Slider label="side column height" value={extra.sideRatio} min={0.1} max={1} onChange={(sideRatio) => setExtra((e) => ({ ...e, sideRatio }))} format={(v) => `${Math.round(v * 100)}%`} />
        </>
      )}
      <p className="text-[11px] leading-relaxed text-subtle">
        {kind === "featured"
          ? "Featured Artwork shows one file at 630px wide with no title bar. Tall heights give you a 'long artwork'."
          : "Files: 01 main (506px) and 02 side (100px), same height. Gap-aware mode leaves out the 9px Steam puts between them, so the picture reads as one."}
      </p>
    </>
  );

  return (
    <StudioShell
      n={meta.n}
      title={meta.title}
      prompt={meta.prompt}
      store={store}
      layout={layout}
      options={options}
      onFiles={onFiles}
      importing={importing}
      target={{ parts: { showcase: meta.folder }, profileKind: meta.profile }}
      onSaveAs={(name) => auto.saveAs(name, layout)}
      onNew={() => {
        auto.clear();
        store.getState().replaceScene(emptyScene(layout.width, layout.height));
      }}
    />
  );
}
