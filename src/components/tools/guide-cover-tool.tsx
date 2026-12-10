"use client";
import { useMemo, useState } from "react";
import { guideLayout } from "@/lib/steam/layout";
import { GUIDE, LIMITS } from "@/lib/steam/specs";
import { emptyScene } from "@/engine/scene/types";
import { CopyButton, Field, NumberInput, Panel, Segmented, Select, Slider, TextArea, TextInput } from "@/components/ui";
import { createStudioStore } from "@/components/studio/store";
import { addSourceLayers, useAutosave, useImport, useLayoutSync, useProjectParam } from "@/components/studio/hooks";
import { StudioShell } from "@/components/studio/studio-shell";
import { BLANKS, DECOR_FRAMES, STYLE_BY_ID, UNICODE_STYLES, decorate } from "@/lib/text/unicode";

interface Extra {
  preset: string;
  w: number;
  h: number;
  title: string;
  style: string;
  frame: string;
  desc: string;
  pad: number;
}

export function GuideCoverTool() {
  const [extra, setExtra] = useState<Extra>({ preset: "square", w: 320, h: 320, title: "My Guide", style: "bold", frame: "{}", desc: "", pad: 0 });
  const layout = useMemo(() => guideLayout(extra.preset, extra.preset === "custom" ? { w: extra.w, h: extra.h } : undefined), [extra.preset, extra.w, extra.h]);
  const [store] = useState(() => createStudioStore(emptyScene(layout.width, layout.height)));
  useLayoutSync(store, layout);
  const { importFiles, importing } = useImport();
  const auto = useAutosave("guide-cover", [store], extra, setExtra);
  useProjectParam("guide-cover", [store], setExtra);
  const set = (p: Partial<Extra>) => setExtra((e) => ({ ...e, ...p }));

  const onFiles = async (files: File[]) => {
    const srcs = await importFiles(files);
    if (srcs.length) addSourceLayers(store, srcs, { layout, replace: store.getState().scene.layers.some((l) => l.type === "media"), bottom: true });
  };

  const styledTitle = decorate((STYLE_BY_ID[extra.style] ?? UNICODE_STYLES[0]).map(extra.title), extra.frame);
  const paddedDesc = extra.desc + (extra.pad ? "\n" + Array(extra.pad).fill(BLANKS.braille).join("\n") : "");

  const options = (
    <>
      <Field label="template">
        <Segmented
          size="xs"
          value={extra.preset}
          onChange={(preset) => {
            const p = GUIDE.presets.find((x) => x.id === preset);
            set({ preset, ...(p ? { w: p.w, h: p.h } : {}) });
          }}
          options={[...GUIDE.presets.map((p) => ({ value: p.id as string, label: p.label })), { value: "custom", label: "custom" }]}
        />
      </Field>
      {extra.preset === "custom" && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="width">
            <NumberInput value={extra.w} min={64} max={2000} suffix="px" onChange={(w) => set({ w: Math.round(w) })} />
          </Field>
          <Field label="height">
            <NumberInput value={extra.h} min={64} max={4000} suffix="px" onChange={(h) => set({ h: Math.round(h) })} />
          </Field>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-subtle">
        The guide preview image is set on the guide&apos;s edit page (“Add/Edit Images”) and must stay under 2 MB. The Favorite Guide showcase shows it about 160px wide; a long strip lets it run down beside the description.
      </p>
    </>
  );

  const below = (
    <Panel n="T" title="title & description">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Field label="guide title">
            <TextInput value={extra.title} onChange={(e) => set({ title: e.target.value })} maxLength={128} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="font">
              <Select value={extra.style} onChange={(style) => set({ style })} options={UNICODE_STYLES.map((s) => ({ value: s.id, label: s.label }))} />
            </Field>
            <Field label="frame">
              <Select value={extra.frame} onChange={(frame) => set({ frame })} options={DECOR_FRAMES.map((f) => ({ value: f, label: decorate("…", f) }))} />
            </Field>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-border bg-background/60 p-2">
            <span className="min-w-0 flex-1 truncate text-sm">{styledTitle}</span>
            <CopyButton text={styledTitle} />
          </div>
        </div>
        <div className="space-y-2">
          <Field label="description" hint={`${paddedDesc.length} chars`}>
            <TextArea rows={4} value={extra.desc} onChange={(e) => set({ desc: e.target.value })} placeholder="Short description shown beside the cover" />
          </Field>
          <Slider label="blank lines after (braille ⠀) to make the block taller" value={extra.pad} min={0} max={40} step={1} onChange={(pad) => set({ pad })} />
          <div className="flex justify-end">
            <CopyButton text={paddedDesc} label="copy description" />
          </div>
        </div>
      </div>
    </Panel>
  );

  return (
    <StudioShell
      n="01.6"
      title="Favorite Guide Cover"
      prompt="animated guide preview under 2 MB"
      store={store}
      layout={layout}
      options={options}
      below={below}
      onFiles={onFiles}
      importing={importing}
      target={{ parts: { showcase: "guide-cover" }, profileKind: "guide", budgetBytes: Math.floor(LIMITS.guideCoverBytes * 0.98) }}
      onSaveAs={(name) => auto.saveAs(name, layout)}
      onNew={() => {
        auto.clear();
        store.getState().replaceScene(emptyScene(layout.width, layout.height));
      }}
    />
  );
}
