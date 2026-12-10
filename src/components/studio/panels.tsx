"use client";
import { useStore } from "zustand";
import { useCallback, useState } from "react";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { cn, fmtMs } from "@/lib/cn";
import { Button, ColorInput, Field, NumberInput, Panel, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "@/components/ui";
import { TrimControl } from "@/components/ui/range";
import { INTERP_LABEL, needsInterp, type InterpMode } from "@/engine/scene/interp";

export const FPS_CHOICES = [8, 10, 12, 15, 20, 24, 25, 30, 40, 50, 60];
import { LOOKS } from "@/engine/scene/looks";
import { TEXT_STYLES, FONT_CHOICES } from "@/engine/scene/text";
import { PARTICLE_PRESETS } from "@/engine/scene/particles";
import { FRAME_KINDS } from "@/engine/scene/frames";
import {
  NEUTRAL_ADJUST,
  particleLayer,
  shapeLayer,
  textLayer,
  type Adjust,
  type Layer,
  type LayerEffectKind,
  type MediaLayer,
  type ParticleLayer,
  type ShapeLayer,
  type StillAnimKind,
  type TextLayer,
} from "@/engine/scene/types";
import { MEDIA, useMediaVersion } from "@/store/media";
import { fitScale, layerRegion, type StudioStore } from "./store";
import { MaskBrush } from "./mask-brush";
import { AiCutoutButton } from "@/components/ai/ai-cutout";

const BLENDS: GlobalCompositeOperation[] = ["source-over", "screen", "lighter", "multiply", "overlay", "soft-light", "hard-light", "color-dodge", "color-burn", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
const ANIMS: { value: StillAnimKind; label: string }[] = [
  { value: "none", label: "None" },
  { value: "breathing", label: "Breathing" },
  { value: "float", label: "Float" },
  { value: "sway", label: "Sway" },
  { value: "swing", label: "Swing" },
  { value: "bounce", label: "Bounce" },
  { value: "pulse", label: "Pulse" },
  { value: "zoom-pulse", label: "Zoom pulse" },
  { value: "kenburns", label: "Ken Burns" },
  { value: "wave", label: "Wave (cloth/hair)" },
  { value: "shake", label: "Shake" },
  { value: "spin", label: "Spin" },
];
const EFFECTS: { value: LayerEffectKind; label: string }[] = [
  { value: "none", label: "None" },
  { value: "glow", label: "Glow" },
  { value: "outline", label: "Outline" },
  { value: "sticker", label: "Sticker" },
  { value: "shadow", label: "Shadow" },
  { value: "aura", label: "Aura (pulsing)" },
  { value: "echo", label: "Echo trail" },
  { value: "light", label: "Light sweep" },
];

/* ───────────────────────── Layers ───────────────────────── */
export function LayersPanel({ store, onAddMedia, extra }: { store: StudioStore; onAddMedia?: () => void; extra?: React.ReactNode }) {
  const layers = useStore(store, (s) => s.scene.layers);
  const sel = useStore(store, (s) => s.selectedId);
  const scene = useStore(store, (s) => s.scene);
  const st = store.getState();
  return (
    <Panel
      n="L"
      title="layers"
      right={
        <div className="flex gap-1">
          {onAddMedia && (
            <Button size="xs" variant="ghost" onClick={onAddMedia} title="add media">
              +media
            </Button>
          )}
          <Button size="xs" variant="ghost" onClick={() => st.addLayer(textLayer("YOUR TEXT", scene.width / 2, scene.height / 2, Math.round(Math.min(scene.width, scene.height) / 8)))}>
            +text
          </Button>
          <Button size="xs" variant="ghost" onClick={() => st.addLayer(particleLayer("snow", scene.width, scene.height))}>
            +fx
          </Button>
          <Button size="xs" variant="ghost" onClick={() => st.addLayer(shapeLayer("linear", scene.width, scene.height), { bottom: true })}>
            +shape
          </Button>
        </div>
      }
    >
      {extra}
      {!layers.length && <p className="py-2 text-center text-xs text-subtle">no layers yet — drop a file</p>}
      <ul className="space-y-1">
        {[...layers].reverse().map((l) => (
          <li
            key={l.id}
            onClick={() => st.select(l.id)}
            className={cn("group flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs", sel === l.id ? "border-signal bg-signal-faint" : "border-transparent hover:bg-muted")}
          >
            <button
              onClick={(e) => (e.stopPropagation(), st.updateLayer(l.id, { visible: !l.visible }))}
              className={cn("w-4 text-center", l.visible ? "text-signal" : "text-subtle")}
              title="toggle visibility"
              aria-label={`${l.name}: visible`}
              aria-pressed={l.visible}
            >
              {l.visible ? "●" : "○"}
            </button>
            <span className="font-hud text-[9px] uppercase text-subtle">{l.type.slice(0, 4)}</span>
            <button type="button" aria-pressed={sel === l.id} onClick={(e) => (e.stopPropagation(), st.select(l.id))} className="min-w-0 flex-1 truncate text-left">
              {l.name}
            </button>
            <span className="hidden gap-1 group-focus-within:flex group-hover:flex">
              <button title="up" aria-label="move layer up" onClick={(e) => (e.stopPropagation(), st.moveLayer(l.id, 1))} className="min-h-6 min-w-6 text-subtle hover:text-foreground">↑</button>
              <button title="down" aria-label="move layer down" onClick={(e) => (e.stopPropagation(), st.moveLayer(l.id, -1))} className="min-h-6 min-w-6 text-subtle hover:text-foreground">↓</button>
              <button title="duplicate" aria-label="duplicate layer" onClick={(e) => (e.stopPropagation(), st.duplicateLayer(l.id))} className="min-h-6 min-w-6 text-subtle hover:text-foreground">⧉</button>
              <button title="delete" aria-label="delete layer" onClick={(e) => (e.stopPropagation(), st.removeLayer(l.id))} className="min-h-6 min-w-6 text-subtle hover:text-destructive">✕</button>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* ───────────────────────── Inspector ───────────────────────── */
export function InspectorPanel({ store, layout }: { store: StudioStore; layout: ShowcaseLayout | null }) {
  const sel = useStore(store, (s) => s.scene.layers.find((l) => l.id === s.selectedId));
  const scene = useStore(store, (s) => s.scene);
  useMediaVersion((s) => s.version);
  if (!sel) return null;
  const up = (p: Partial<Layer>) => store.getState().updateLayer(sel.id, p);
  return (
    <Panel n="I" title={`inspector · ${sel.type}`} right={<span className="max-w-[10rem] truncate text-[10px] text-subtle">{sel.name}</span>}>
      <div className="space-y-4">
        {sel.type === "media" && <MediaInspector l={sel} up={up} layout={layout} W={scene.width} H={scene.height} fps={scene.fps} />}
        {sel.type === "text" && <TextInspector l={sel} up={up} />}
        {sel.type === "particles" && <ParticleInspector l={sel} up={up} />}
        {sel.type === "shape" && <ShapeInspector l={sel} up={up} />}
        <TransformSection l={sel} up={up} layout={layout} />
        {sel.type !== "particles" && <AnimSection l={sel} up={up} />}
      </div>
    </Panel>
  );
}

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="space-y-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between font-hud text-[10px] uppercase tracking-widest text-subtle hover:text-foreground">
        <span>
          <span className="text-signal" aria-hidden>
            {open ? "▾" : "▸"}
          </span>{" "}
          {title}
        </span>
      </button>
      {open && <div className="space-y-2.5">{children}</div>}
    </div>
  );
}

function TransformSection({ l, up, layout }: { l: Layer; up: (p: Partial<Layer>) => void; layout: ShowcaseLayout | null }) {
  const rows = layout ? [...new Set(layout.slices.map((s) => s.row))] : [];
  return (
    <Section title="transform">
      <div className="grid grid-cols-2 gap-2">
        <Field label="x">
          <NumberInput value={Math.round(l.x)} onChange={(x) => up({ x })} />
        </Field>
        <Field label="y">
          <NumberInput value={Math.round(l.y)} onChange={(y) => up({ y })} />
        </Field>
      </div>
      {l.type !== "particles" && (
        <>
          <Slider label="scale" value={l.scale} min={0.05} max={4} step={0.01} onChange={(scale) => up({ scale })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="rotation" value={l.rotation} min={-180} max={180} step={1} onChange={(rotation) => up({ rotation })} format={(v) => `${v}°`} />
        </>
      )}
      <Slider label="opacity" value={l.opacity} min={0} max={1} onChange={(opacity) => up({ opacity })} format={(v) => `${Math.round(v * 100)}%`} />
      <Field label="blend">
        <Select value={l.blend} onChange={(blend) => up({ blend })} options={BLENDS.map((b) => ({ value: b, label: b }))} />
      </Field>
      {l.type !== "particles" && (
        <div className="flex gap-2">
          <Button size="xs" active={l.flipX} onClick={() => up({ flipX: !l.flipX })}>
            ⇋ flip h
          </Button>
          <Button size="xs" active={l.flipY} onClick={() => up({ flipY: !l.flipY })}>
            ⇵ flip v
          </Button>
          <Button size="xs" onClick={() => up({ x: 0, y: 0, rotation: 0, scale: 1 } as Partial<Layer>)} className="hidden">
            reset
          </Button>
        </div>
      )}
      {layout && layout.slices.length > 1 && (
        <Field label="confine to" hint="draw over neighbours = whole">
          <Select
            value={l.clipSlice ? `s:${l.clipSlice}` : l.clipRow ? `r:${l.clipRow}` : "all"}
            onChange={(v) => up(v === "all" ? { clipRow: null, clipSlice: null } : v.startsWith("r:") ? { clipRow: +v.slice(2), clipSlice: null } : { clipSlice: v.slice(2), clipRow: null })}
            options={[
              { value: "all", label: "whole showcase" },
              ...rows.map((r) => ({ value: `r:${r}`, label: `row ${r}` })),
              ...layout.slices.map((s) => ({ value: `s:${s.id}`, label: `file ${String(s.order).padStart(2, "0")} (${s.id})` })),
            ]}
          />
        </Field>
      )}
    </Section>
  );
}

function AnimSection({ l, up }: { l: Layer; up: (p: Partial<Layer>) => void }) {
  return (
    <Section title="animate & effect" defaultOpen={l.anim.kind !== "none" || l.effect !== "none"}>
      <Field label="still animation">
        <Select value={l.anim.kind} onChange={(kind) => up({ anim: { ...l.anim, kind } })} options={ANIMS} />
      </Field>
      {l.anim.kind !== "none" && (
        <div className="grid grid-cols-2 gap-2">
          <Slider label="strength" value={l.anim.strength} onChange={(strength) => up({ anim: { ...l.anim, strength } })} />
          <Slider label="period" value={l.anim.period} min={0.4} max={8} step={0.1} onChange={(period) => up({ anim: { ...l.anim, period } })} format={(v) => `${v.toFixed(1)}s`} />
        </div>
      )}
      <Field label="effect">
        <Select value={l.effect} onChange={(effect) => up({ effect })} options={EFFECTS} />
      </Field>
      {l.effect !== "none" && (
        <div className="grid grid-cols-2 items-end gap-2">
          <Slider label="strength" value={l.effectStrength} onChange={(effectStrength) => up({ effectStrength })} />
          <ColorInput value={l.effectColor} onChange={(effectColor) => up({ effectColor })} />
        </div>
      )}
    </Section>
  );
}

export function AdjustSliders({ a, onChange }: { a: Adjust; onChange: (a: Adjust) => void }) {
  const s = (k: keyof Adjust, label: string, min: number, max: number, step = 0.01, fmt?: (v: number) => string) => (
    <Slider key={k} label={label} value={a[k]} min={min} max={max} step={step} onChange={(v) => onChange({ ...a, [k]: v })} format={fmt} />
  );
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
      {s("brightness", "brightness", -0.5, 0.5)}
      {s("contrast", "contrast", 0.2, 2.5)}
      {s("saturation", "saturation", 0, 3)}
      {s("hue", "hue", -180, 180, 1, (v) => `${v}°`)}
      {s("temperature", "temperature", -1, 1)}
      {s("tint", "tint", -1, 1)}
      {s("gamma", "gamma", 0.3, 2.5)}
      <div className="flex items-end">
        <Button size="xs" variant="ghost" onClick={() => onChange({ ...NEUTRAL_ADJUST })}>
          reset
        </Button>
      </div>
    </div>
  );
}

function MediaInspector({ l, up, layout, W, H, fps }: { l: MediaLayer; up: (p: Partial<MediaLayer>) => void; layout: ShowcaseLayout | null; W: number; H: number; fps: number }) {
  const src = MEDIA.get(l.sourceId);
  const [maskOpen, setMaskOpen] = useState(false);
  if (!src) return <p className="text-xs text-destructive">source missing — re-import the file</p>;
  const region = layerRegion(l, layout, W, H);
  const setFit = (fit: MediaLayer["fit"]) => {
    const sw = (l.crop ? l.crop.w : 1) * src.width, sh = (l.crop ? l.crop.h : 1) * src.height;
    up({ fit, baseScale: fitScale(fit, region, sw, sh, l.baseScale), scale: 1, x: region.x + region.w / 2, y: region.y + region.h / 2 });
  };
  const dur = src.durationMs;
  return (
    <>
      <div className="flex items-center gap-2 text-xs text-subtle">
        <span className="truncate">{src.name}</span>
        <span className="ml-auto shrink-0">
          {src.width}×{src.height} · {src.kind}
          {dur ? ` · ${fmtMs(dur)}` : ""}
        </span>
      </div>
      <Field label="fit">
        <Segmented
          value={l.fit}
          onChange={setFit}
          options={[
            { value: "cover", label: "cover" },
            { value: "contain", label: "contain" },
            { value: "width", label: "width" },
            { value: "height", label: "height" },
          ]}
        />
      </Field>
      {dur > 0 && (
        <Section title="trim & speed">
          <TrimBar l={l} dur={dur} up={up} />
          <div className="grid grid-cols-2 gap-2">
            <Slider label="speed" value={l.speed} min={0.25} max={4} step={0.05} onChange={(speed) => up({ speed })} format={(v) => `${v.toFixed(2)}×`} />
            <div className="flex items-end">
              <Toggle label="reverse" checked={l.reverse} onChange={(reverse) => up({ reverse })} />
            </div>
          </div>
          <FrameGen srcFps={src.fps} outFps={fps} speed={l.speed} value={l.interp ?? "off"} onChange={(interp) => up({ interp })} />
        </Section>
      )}
      <Section title="colour" defaultOpen={false}>
        <AdjustSliders a={l.adjust} onChange={(adjust) => up({ adjust })} />
      </Section>
      <Section title="mask (keep / erase brush)" defaultOpen={!!l.maskId}>
        <AiCutoutButton sourceId={l.sourceId} time={l.trimStart ?? 0} onSave={(maskId) => up({ maskId })} />
        <div className="flex items-center gap-2">
          <Button size="xs" onClick={() => setMaskOpen(true)}>
            {l.maskId ? "edit mask" : "paint mask"}
          </Button>
          {l.maskId && (
            <Button size="xs" variant="ghost" onClick={() => up({ maskId: null })}>
              remove
            </Button>
          )}
        </div>
        <MaskBrush layer={l} open={maskOpen} onClose={() => setMaskOpen(false)} onSave={(maskId) => up({ maskId })} />
      </Section>
      <Section title="chroma key (remove backdrop)" defaultOpen={l.chroma.enabled}>
        <Toggle label="enabled" checked={l.chroma.enabled} onChange={(enabled) => up({ chroma: { ...l.chroma, enabled } })} />
        {l.chroma.enabled && (
          <>
            <Field label="key colour">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  ["auto", "auto"],
                  ["#00ff00", "green"],
                  ["#0047ff", "blue"],
                  ["#ffffff", "white"],
                  ["#000000", "black"],
                ].map(([v, lab]) => (
                  <Button key={v} size="xs" active={l.chroma.color === v} onClick={() => up({ chroma: { ...l.chroma, color: v } })}>
                    {lab}
                  </Button>
                ))}
                {l.chroma.color !== "auto" && <ColorInput value={l.chroma.color} onChange={(color) => up({ chroma: { ...l.chroma, color } })} />}
              </div>
            </Field>
            <Slider label="similarity" value={l.chroma.similarity} onChange={(similarity) => up({ chroma: { ...l.chroma, similarity } })} />
            <Slider label="smoothness" value={l.chroma.smoothness} onChange={(smoothness) => up({ chroma: { ...l.chroma, smoothness } })} />
            <Slider label="spill removal" value={l.chroma.spill} onChange={(spill) => up({ chroma: { ...l.chroma, spill } })} />
          </>
        )}
      </Section>
    </>
  );
}

/** Choice of how to fill in frames the source doesn't have (export only; the live preview plays the source as is). */
export function FrameGen({ srcFps, outFps, speed, value, onChange }: { srcFps: number; outFps: number; speed: number; value: InterpMode; onChange: (v: InterpMode) => void }) {
  const eff = srcFps * speed;
  const needed = needsInterp(srcFps, outFps, speed);
  return (
    <div className={cn("space-y-1.5 rounded-md border p-2", needed ? "border-signal/50 bg-signal-faint" : "border-border")}>
      <div className="flex items-center justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
        <span>frame generation</span>
        <span className="normal-case tabular-nums">
          source ~{Math.round(eff * 10) / 10} fps{speed !== 1 ? ` at ${speed.toFixed(2)}×` : ""} → output {outFps} fps
        </span>
      </div>
      <Segmented size="xs" value={value} onChange={onChange} options={(["off", "blend", "motion"] as InterpMode[]).map((m) => ({ value: m, label: INTERP_LABEL[m] }))} />
      <p className="text-[11px] text-subtle">
        {!needed
          ? "The source already has a frame for every output frame, so nothing is generated."
          : value === "off"
            ? `Each source frame is shown about ${Math.max(2, Math.round(outFps / Math.max(0.1, eff)))}× in a row. Pick blend or motion to make the in-between frames instead.`
            : value === "blend"
              ? "In-between frames cross-fade their neighbours. Smooth for slow scenes; fast motion leaves a ghost. Applied on export."
              : "In-between frames follow the motion between neighbours (like TV motion smoothing). Best for pans and moving characters; slower to export. Applied on export."}
      </p>
    </div>
  );
}

function TrimBar({ l, dur, up }: { l: MediaLayer; dur: number; up: (p: Partial<MediaLayer>) => void }) {
  const change = useCallback((trimStart: number, trimEnd: number) => up({ trimStart, trimEnd: trimEnd >= dur ? 0 : trimEnd }), [up, dur]);
  return <TrimControl start={l.trimStart} end={l.trimEnd || dur} duration={dur} speed={l.speed} onChange={change} />;
}

function TextInspector({ l, up }: { l: TextLayer; up: (p: Partial<TextLayer>) => void }) {
  return (
    <>
      <TextArea value={l.text} onChange={(e) => up({ text: e.target.value, name: e.target.value.split("\n")[0].slice(0, 24) || "Text" })} rows={2} className="min-h-16" />
      <Field label="style">
        <Select value={l.style} onChange={(style) => up({ style })} options={TEXT_STYLES.map((s) => ({ value: s.id, label: `${s.label}${s.animated ? " ✦" : ""}` }))} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="font">
          <Select value={l.fontFamily} onChange={(fontFamily) => up({ fontFamily })} options={FONT_CHOICES.map((f) => ({ value: f, label: f }))} />
        </Field>
        <Field label="size">
          <NumberInput value={l.fontSize} min={6} max={600} onChange={(fontSize) => up({ fontSize })} suffix="px" />
        </Field>
        <Field label="weight">
          <Select value={String(l.fontWeight)} onChange={(v) => up({ fontWeight: +v })} options={[300, 400, 500, 600, 700, 800].map((w) => ({ value: String(w), label: String(w) }))} />
        </Field>
        <Field label="align">
          <Segmented value={l.align as "left" | "center" | "right"} onChange={(align) => up({ align })} size="xs" options={[{ value: "left", label: "L" }, { value: "center", label: "C" }, { value: "right", label: "R" }]} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-3">
        <ColorInput label="fill" value={l.color} onChange={(color) => up({ color })} />
        <ColorInput label="accent" value={l.color2} onChange={(color2) => up({ color2 })} />
        <ColorInput label="stroke" value={l.strokeColor} onChange={(strokeColor) => up({ strokeColor })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Slider label="letter spacing" value={l.letterSpacing} min={-10} max={60} step={0.5} onChange={(letterSpacing) => up({ letterSpacing })} />
        <Slider label="line height" value={l.lineHeight} min={0.7} max={2.5} onChange={(lineHeight) => up({ lineHeight })} />
        <Slider label="stroke width" value={l.strokeWidth} min={0} max={20} step={0.5} onChange={(strokeWidth) => up({ strokeWidth })} />
        <Slider label="anim intensity" value={l.intensity} onChange={(intensity) => up({ intensity })} />
      </div>
      <div className="flex gap-4">
        <Toggle label="italic" checked={l.italic} onChange={(italic) => up({ italic })} />
        <Toggle label="vertical" checked={l.vertical} onChange={(vertical) => up({ vertical })} />
      </div>
    </>
  );
}

function ParticleInspector({ l, up }: { l: ParticleLayer; up: (p: Partial<ParticleLayer>) => void }) {
  return (
    <>
      <Field label="preset">
        <Select
          value={l.preset}
          onChange={(preset) => up({ preset, name: `Particles · ${preset}`, color: PARTICLE_PRESETS.find((p) => p.id === preset)?.color ?? l.color })}
          options={PARTICLE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        />
      </Field>
      <Slider label="density" value={l.density} onChange={(density) => up({ density })} />
      <Slider label="speed" value={l.speed} min={0.25} max={3} onChange={(speed) => up({ speed })} />
      <Slider label="size" value={l.size} min={0.2} max={3} onChange={(size) => up({ size })} />
      <div className="flex items-center justify-between">
        <ColorInput value={l.color} onChange={(color) => up({ color })} />
        <Button size="xs" onClick={() => up({ seed: Math.floor(Math.random() * 1e6) })}>
          reroll
        </Button>
      </div>
    </>
  );
}

function ShapeInspector({ l, up }: { l: ShapeLayer; up: (p: Partial<ShapeLayer>) => void }) {
  return (
    <>
      <Field label="shape">
        <Segmented value={l.shape} onChange={(shape) => up({ shape })} options={[{ value: "rect", label: "rect" }, { value: "ellipse", label: "ellipse" }, { value: "linear", label: "linear grad" }, { value: "radial", label: "radial grad" }]} size="xs" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="w">
          <NumberInput value={Math.round(l.w)} onChange={(w) => up({ w })} />
        </Field>
        <Field label="h">
          <NumberInput value={Math.round(l.h)} onChange={(h) => up({ h })} />
        </Field>
      </div>
      <div className="flex gap-3">
        <ColorInput label="fill" value={l.fill} onChange={(fill) => up({ fill })} />
        <ColorInput label="fill 2" value={l.fill2} onChange={(fill2) => up({ fill2 })} />
      </div>
      <Slider label="corner radius" value={l.radius} min={0} max={200} step={1} onChange={(radius) => up({ radius })} />
    </>
  );
}

/* ───────────────────────── Looks / post ───────────────────────── */
export function LookPanel({ store }: { store: StudioStore }) {
  const post = useStore(store, (s) => s.scene.post);
  const bg = useStore(store, (s) => s.scene.background);
  const set = (p: Partial<typeof post>) => store.getState().setScene((s) => ({ ...s, post: { ...s.post, ...p } }));
  const fxs: [keyof typeof post, string][] = [
    ["vignette", "vignette"],
    ["grain", "grain ✦"],
    ["scanlines", "scanlines"],
    ["glitch", "glitch ✦"],
    ["rgbSplit", "rgb split"],
    ["pixelate", "pixelate"],
    ["bloom", "bloom"],
    ["posterize", "posterize"],
    ["sharpen", "sharpen"],
  ];
  return (
    <Panel n="C" title="look & colour" collapsible>
      <div className="space-y-3">
        <div className="grid max-h-44 grid-cols-3 gap-1 overflow-auto pr-1">
          {LOOKS.map((lk) => (
            <button
              key={lk.id}
              onClick={() => set({ look: lk.id })}
              className={cn("truncate rounded border px-1.5 py-1 text-left text-[11px]", post.look === lk.id ? "border-signal bg-signal-faint text-foreground" : "border-border text-muted-foreground hover:text-foreground")}
            >
              {lk.label}
            </button>
          ))}
        </div>
        {post.look !== "original" && <Slider label="look amount" value={post.lookAmount} onChange={(lookAmount) => set({ lookAmount })} format={(v) => `${Math.round(v * 100)}%`} />}
        <details>
          <summary className="cursor-pointer font-hud text-[10px] uppercase tracking-widest text-subtle">adjust</summary>
          <div className="pt-2">
            <AdjustSliders a={post.adjust} onChange={(adjust) => set({ adjust })} />
          </div>
        </details>
        <details>
          <summary className="cursor-pointer font-hud text-[10px] uppercase tracking-widest text-subtle">effects</summary>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2">
            {fxs.map(([k, label]) => (
              <Slider key={k} label={label} value={post[k] as number} onChange={(v) => set({ [k]: v } as Partial<typeof post>)} />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-[1fr_auto_auto] items-end gap-2">
            <Slider label="duotone" value={post.duoMix} onChange={(duoMix) => set({ duoMix })} />
            <ColorInput value={post.duoA} onChange={(duoA) => set({ duoA })} />
            <ColorInput value={post.duoB} onChange={(duoB) => set({ duoB })} />
          </div>
        </details>
        <div className="flex items-center gap-3 border-t border-border pt-3">
          <Toggle label="transparent bg" checked={bg === null} onChange={(t) => store.getState().setScene((s) => ({ ...s, background: t ? null : "#000000" }))} />
          {bg !== null && <ColorInput value={bg} onChange={(background) => store.getState().setScene((s) => ({ ...s, background }))} />}
        </div>
      </div>
    </Panel>
  );
}

export function FramePanel({ store, hasSlices }: { store: StudioStore; hasSlices: boolean }) {
  const f = useStore(store, (s) => s.scene.frame);
  const set = (p: Partial<typeof f>) => store.getState().setScene((s) => ({ ...s, frame: { ...s.frame, ...p } }));
  return (
    <Panel n="F" title="frame / border" collapsible defaultOpen={f.kind !== "none"}>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-1">
          {FRAME_KINDS.map((k) => (
            <button key={k.id} onClick={() => set({ kind: k.id })} className={cn("truncate rounded border px-1.5 py-1 text-[11px]", f.kind === k.id ? "border-signal bg-signal-faint" : "border-border text-muted-foreground hover:text-foreground")}>
              {k.label}
              {k.animated ? " ✦" : ""}
            </button>
          ))}
        </div>
        {f.kind !== "none" && (
          <>
            {hasSlices && <Segmented value={f.scope} onChange={(scope) => set({ scope })} options={[{ value: "each", label: "around each file" }, { value: "whole", label: "around whole showcase" }]} size="xs" />}
            <div className="flex gap-3">
              <ColorInput value={f.color} onChange={(color) => set({ color })} />
              <ColorInput value={f.color2} onChange={(color2) => set({ color2 })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Slider label="width" value={f.width} min={1} max={24} step={1} onChange={(width) => set({ width })} />
              <Slider label="radius" value={f.radius} min={0} max={40} step={1} onChange={(radius) => set({ radius })} />
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}

/* ───────────────────────── Timeline ───────────────────────── */
export function TimelineBar({ store, autoDuration }: { store: StudioStore; autoDuration: number }) {
  const scene = useStore(store, (s) => s.scene);
  const playing = useStore(store, (s) => s.playing);
  const time = useStore(store, (s) => s.time);
  const st = store.getState();
  const frames = Math.max(1, Math.round((scene.durationMs / 1000) * scene.fps));
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3 py-2">
      <Button size="sm" variant={playing ? "secondary" : "primary"} onClick={() => st.setPlaying(!playing)} aria-label={playing ? "pause" : "play"}>
        {playing ? "❚❚" : "▶"}
      </Button>
      <input
        aria-label="scrub"
        type="range"
        min={0}
        max={scene.durationMs}
        step={1}
        value={time}
        onChange={(e) => {
          st.setPlaying(false);
          st.setTime(+e.target.value);
        }}
        className="min-w-32 flex-1"
      />
      <span className="w-24 text-right font-hud text-[10px] tabular-nums text-subtle">
        {fmtMs(time)} / {fmtMs(scene.durationMs)}
      </span>
      <div className="flex items-center gap-2">
        <span className="font-hud text-[10px] uppercase text-subtle">length</span>
        <NumberInput label="loop length in seconds" className="w-24" value={+(scene.durationMs / 1000).toFixed(2)} min={0.2} max={60} step={0.1} suffix="s" onChange={(v) => st.setScene((s) => ({ ...s, durationMs: Math.round(Math.max(0.2, v) * 1000) }))} />
        {autoDuration > 0 && Math.abs(autoDuration - scene.durationMs) > 20 && (
          <Button size="xs" variant="ghost" onClick={() => st.setScene((s) => ({ ...s, durationMs: Math.round(autoDuration) }))} title="match media length">
            ↺ {fmtMs(autoDuration)}
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-hud text-[10px] uppercase text-subtle">fps</span>
        <Segmented value={scene.fps} onChange={(fps) => st.setScene((s) => ({ ...s, fps }))} size="xs" options={FPS_CHOICES.map((f) => ({ value: f, label: String(f) }))} />
      </div>
      {scene.fps > 50 && <span className="basis-full text-[11px] text-warning">GIFs can’t play faster than 50 fps (they count time in 1/100 s and browsers slow 1/100 s frames down), so GIFs are exported at 50 fps. MP4, WebM and APNG from Convert keep {scene.fps}.</span>}
      <span className="font-hud text-[10px] text-subtle">{frames} frames</span>
    </div>
  );
}
