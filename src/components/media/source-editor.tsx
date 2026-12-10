"use client";
import { SEND_TARGETS, sendFile } from "@/lib/handoff";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { editDuration, editSize, sceneForEdit, type SourceEdit } from "@/engine/media-ops";
import { SceneRenderer } from "@/engine/scene/render";
import { getFx } from "@/engine/gl/fx";
import { MEDIA } from "@/store/media";
import { useCaps } from "@/store/caps";
import { Button, Field, NumberInput, Segmented, Slider, Toggle, ColorInput } from "@/components/ui";
import { cn, fmtBytes, fmtMs } from "@/lib/cn";
import type { PostFx } from "@/engine/scene/types";

/* ───────────────────────── live preview of the edited output ───────────────────────── */

export function EditPreview({ src, edit, post, className, maxH = "60vh" }: { src: FrameSource; edit: SourceEdit; post?: Partial<PostFx>; className?: string; maxH?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const caps = useCaps((c) => c.caps);
  const scene = useMemo(() => {
    const s = sceneForEdit(src, edit);
    if (post) s.post = { ...s.post, ...post };
    return s;
  }, [src, edit, post]);
  const sref = useRef(scene);
  sref.current = scene;
  useEffect(() => {
    const r = new SceneRenderer(ref.current!);
    const fx = getFx(caps?.engine ?? "cpu");
    let raf = 0, busy = false, last = 0;
    const t0 = performance.now();
    const loop = async (now: number) => {
      raf = requestAnimationFrame(loop);
      const sc = sref.current;
      if (busy || now - last < 1000 / Math.min(30, sc.fps)) return;
      last = now;
      busy = true;
      try {
        const k = Math.min(1, 900 / Math.max(sc.width, sc.height));
        await r.render(sc, (now - t0) % Math.max(1, sc.durationMs), { sources: MEDIA, fx, exact: false, scale: k });
      } finally {
        busy = false;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [caps?.engine]);
  return (
    <div className={cn("checker flex items-center justify-center rounded-lg border border-border p-2", className)}>
      <canvas ref={ref} className="block h-auto max-w-full" style={{ maxHeight: maxH, aspectRatio: `${scene.width}/${scene.height}` }} />
    </div>
  );
}

/* ───────────────────────── crop ───────────────────────── */

const ASPECTS: { value: string; label: string; r: number | null }[] = [
  { value: "free", label: "free", r: null },
  { value: "1:1", label: "1:1", r: 1 },
  { value: "16:9", label: "16:9", r: 16 / 9 },
  { value: "4:3", label: "4:3", r: 4 / 3 },
  { value: "9:16", label: "9:16", r: 9 / 16 },
  { value: "630", label: "630 wide", r: null },
];

export function CropEditor({ src, crop, onChange }: { src: FrameSource; crop: SourceEdit["crop"]; onChange: (c: SourceEdit["crop"]) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState("free");
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const cv = ref.current;
      if (!cv) return;
      const f = src.previewFrame(src.durationMs ? (now - t0) % src.durationMs : 0);
      if (!f) return;
      const k = Math.min(1, 720 / Math.max(src.width, src.height));
      const w = Math.round(src.width * k), h = Math.round(src.height * k);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
      cv.getContext("2d")!.drawImage(f, 0, 0, w, h);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [src]);

  const ratio = ASPECTS.find((a) => a.value === aspect)?.r ?? null;
  const applyAspect = (r: number | null, base = c) => {
    if (!r) return base;
    // r is output w/h → in normalised units: w*srcW / (h*srcH) = r
    let w = base.w, h = (w * src.width) / (r * src.height);
    if (h > 1) {
      h = 1;
      w = (h * r * src.height) / src.width;
    }
    const x = Math.min(1 - w, Math.max(0, base.x + (base.w - w) / 2));
    const y = Math.min(1 - h, Math.max(0, base.y + (base.h - h) / 2));
    return { x, y, w, h };
  };

  const drag = useRef<{ mode: string; sx: number; sy: number; c0: typeof c } | null>(null);
  const norm = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const down = (mode: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = norm(e);
    drag.current = { mode, sx: p.x, sy: p.y, c0: { ...c } };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = norm(e);
    const dx = p.x - d.sx, dy = p.y - d.sy;
    let { x, y, w, h } = d.c0;
    if (d.mode === "move") {
      x = Math.min(1 - w, Math.max(0, x + dx));
      y = Math.min(1 - h, Math.max(0, y + dy));
    } else {
      if (d.mode.includes("e")) w = Math.max(0.02, Math.min(1 - x, w + dx));
      if (d.mode.includes("s")) h = Math.max(0.02, Math.min(1 - y, h + dy));
      if (d.mode.includes("w")) {
        const nx = Math.max(0, Math.min(x + w - 0.02, x + dx));
        w += x - nx;
        x = nx;
      }
      if (d.mode.includes("n")) {
        const ny = Math.max(0, Math.min(y + h - 0.02, y + dy));
        h += y - ny;
        y = ny;
      }
      if (ratio) {
        h = Math.min(1 - y, (w * src.width) / (ratio * src.height));
        w = (h * ratio * src.height) / src.width;
      }
    }
    onChange({ x, y, w, h });
  };
  const px = (v: number, of: number) => Math.round(v * of);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          size="xs"
          value={aspect}
          onChange={(a) => {
            setAspect(a);
            const r = ASPECTS.find((x) => x.value === a)?.r ?? null;
            if (r) onChange(applyAspect(r));
          }}
          options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))}
        />
        <Button size="xs" variant="ghost" onClick={() => onChange(null)}>
          reset
        </Button>
        <span className="ml-auto font-hud text-[10px] text-subtle">
          {px(c.w, src.width)}×{px(c.h, src.height)} at {px(c.x, src.width)},{px(c.y, src.height)}
        </span>
      </div>
      <div className="checker flex justify-center rounded-lg border border-border p-2">
        <div ref={wrap} className="relative touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)}>
          <canvas ref={ref} className="block h-auto max-h-[50vh] max-w-full" />
          <div className="pointer-events-none absolute inset-0 bg-black/55" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 ${c.y * 100}%,${c.x * 100}% ${c.y * 100}%,${c.x * 100}% ${(c.y + c.h) * 100}%,${(c.x + c.w) * 100}% ${(c.y + c.h) * 100}%,${(c.x + c.w) * 100}% ${c.y * 100}%,0 ${c.y * 100}%)` }} />
          <div onPointerDown={down("move")} className="absolute cursor-move border border-signal" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}>
            {["nw", "ne", "sw", "se", "n", "s", "e", "w"].map((m) => (
              <span
                key={m}
                onPointerDown={down(m)}
                className="absolute h-2.5 w-2.5 border border-signal bg-background"
                style={{
                  left: m.includes("w") ? -5 : m.includes("e") ? undefined : "calc(50% - 5px)",
                  right: m.includes("e") ? -5 : undefined,
                  top: m.includes("n") ? -5 : m.includes("s") ? undefined : "calc(50% - 5px)",
                  bottom: m.includes("s") ? -5 : undefined,
                  cursor: `${m}-resize`,
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── controls ───────────────────────── */

export function EditControls({ src, edit, set, widthPresets = [630, 506, 480, 320, 150], showLoop = true }: { src: FrameSource; edit: SourceEdit; set: (p: Partial<SourceEdit>) => void; widthPresets?: number[]; showLoop?: boolean }) {
  const size = editSize(src, edit);
  const dur = src.durationMs;
  const end = edit.trimEnd || dur;
  return (
    <div className="space-y-3">
      <Field label="output width" hint={`${size.w}×${size.h}`}>
        <div className="flex items-center gap-2">
          <NumberInput className="flex-1" value={edit.width} min={8} max={8000} suffix="px" onChange={(width) => set({ width: Math.round(width), height: undefined })} />
          <Button size="xs" variant="ghost" onClick={() => set({ width: Math.round((edit.crop?.w ?? 1) * src.width), height: undefined })}>
            original
          </Button>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {widthPresets.map((w) => (
            <button key={w} onClick={() => set({ width: w, height: undefined })} className={cn("rounded border px-2 py-0.5 text-[11px]", edit.width === w ? "border-signal text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
              {w}
            </button>
          ))}
        </div>
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented size="xs" value={edit.rotate} onChange={(rotate) => set({ rotate })} options={[0, 90, 180, 270].map((r) => ({ value: r as SourceEdit["rotate"], label: `${r}°` }))} />
        <Button size="xs" active={edit.flipX} onClick={() => set({ flipX: !edit.flipX })}>
          ⇋
        </Button>
        <Button size="xs" active={edit.flipY} onClick={() => set({ flipY: !edit.flipY })}>
          ⇵
        </Button>
      </div>
      {dur > 0 && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="start">
              <NumberInput value={Math.round(edit.trimStart)} min={0} max={end - 50} step={10} suffix="ms" onChange={(v) => set({ trimStart: Math.max(0, Math.min(v, end - 50)) })} />
            </Field>
            <Field label="end">
              <NumberInput value={Math.round(end)} min={edit.trimStart + 50} max={dur} step={10} suffix="ms" onChange={(v) => set({ trimEnd: Math.min(dur, Math.max(v, edit.trimStart + 50)) })} />
            </Field>
          </div>
          <Slider label="speed" value={edit.speed} min={0.25} max={4} step={0.05} onChange={(speed) => set({ speed })} format={(v) => `${v.toFixed(2)}×`} />
          <div className="grid grid-cols-2 items-end gap-2">
            <Field label="fps">
              <Segmented size="xs" value={edit.fps} onChange={(fps) => set({ fps })} options={[10, 12, 15, 20, 24, 30].map((f) => ({ value: f, label: String(f) }))} />
            </Field>
            <div className="space-y-1">
              <Toggle label="reverse" checked={edit.reverse} onChange={(reverse) => set({ reverse })} />
              {showLoop && <Toggle label="ping-pong" checked={!!edit.pingpong} onChange={(pingpong) => set({ pingpong })} />}
            </div>
          </div>
          <p className="text-[11px] text-subtle">
            output: {fmtMs(editDuration(src, edit))} · {Math.round((editDuration(src, edit) / 1000) * edit.fps)} frames
          </p>
        </>
      )}
      <div className="flex items-center gap-3">
        <Toggle label="transparent background" checked={edit.background === null} onChange={(t) => set({ background: t ? null : "#000000" })} />
        {edit.background !== null && <ColorInput value={edit.background} onChange={(background) => set({ background })} />}
      </div>
    </div>
  );
}

/* ───────────────────────── source list ───────────────────────── */

export function SourceList({ items, active, onPick, onRemove }: { items: FrameSource[]; active: string | null; onPick: (id: string) => void; onRemove: (id: string) => void }) {
  if (items.length < 2) return null;
  return (
    <ul className="flex gap-2 overflow-x-auto pb-1">
      {items.map((s) => (
        <li key={s.id} className={cn("group relative w-28 shrink-0 overflow-hidden rounded-md border", active === s.id ? "border-signal" : "border-border")}>
          <button type="button" className="block w-full text-left" aria-pressed={active === s.id} onClick={() => onPick(s.id)}>
            {s.kind === "video" ? <video src={s.url} muted className="checker h-16 w-full object-cover" aria-hidden /> : <img src={s.url} alt="" className="checker h-16 w-full object-cover" /> /* eslint-disable-line @next/next/no-img-element */}
            <span className="block truncate px-1.5 py-0.5 text-[10px]">{s.name}</span>
          </button>
          <button type="button" aria-label={`remove ${s.name}`} onClick={() => onRemove(s.id)} className="absolute right-1 top-1 hidden min-h-6 min-w-6 rounded bg-black/70 px-1 text-[10px] group-focus-within:block group-hover:block">
            ✕
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SourceInfo({ src }: { src: FrameSource }) {
  return (
    <p className="font-hud text-[10px] uppercase tracking-wider text-subtle">
      {src.name} · {src.width}×{src.height} · {src.format} · {src.kind}
      {src.durationMs ? ` · ${fmtMs(src.durationMs)} · ~${Math.round(src.fps)} fps` : ""} · {fmtBytes(src.bytes)}
    </p>
  );
}

/* ───────────────────────── result ───────────────────────── */

/** object URL tied to the component's lifetime (safe under strict-mode double mounting) */
export function useObjectUrl(blob: Blob | null): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) return setUrl("");
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export interface MediaResult {
  blob: Blob;
  name: string;
  frames: number;
  note?: string;
  w: number;
  h: number;
}

export function ResultCard({ r, budget, compareWith, send = true }: { r: MediaResult; budget?: number; compareWith?: number; send?: boolean }) {
  const url = useObjectUrl(r.blob);
  const isVideo = r.blob.type.startsWith("video/");
  const isZip = r.blob.type === "application/zip";
  const over = budget && r.blob.size > budget;
  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      {!isZip && url && (
        <div className="checker flex max-h-80 justify-center overflow-hidden rounded">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {isVideo ? <video src={url} controls loop autoPlay muted className="max-h-80" /> : <img src={url} alt={r.name} className="max-h-80 object-contain" />}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <a href={url || undefined} download={r.name} className="min-w-0 flex-1 truncate font-mono text-[12px] hover:text-signal">
          ⤓ {r.name}
        </a>
        <span className={cn("text-[11px]", over ? "text-destructive" : "text-subtle")}>
          {fmtBytes(r.blob.size)}
          {compareWith ? ` (${Math.round((r.blob.size / compareWith) * 100)}% of original)` : ""}
        </span>
      </div>
      <p className="font-hud text-[10px] uppercase tracking-wider text-subtle">
        {r.w}×{r.h} · {r.frames} frame{r.frames === 1 ? "" : "s"}
        {r.note ? ` · ${r.note}` : ""}
      </p>
      {send && !isZip && <SendTo blob={r.blob} name={r.name} />}
    </div>
  );
}

/** "send to → tool" buttons: hands the file to another tool without downloading it. */
export function SendTo({ blob, name, exclude }: { blob: Blob; name: string; exclude?: string }) {
  const here = typeof window !== "undefined" ? window.location.pathname : "";
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="send the result to another tool">
      <span className="font-hud text-[10px] uppercase tracking-wider text-subtle">send to →</span>
      {SEND_TARGETS.filter((t) => t.href !== exclude && !here.endsWith(t.href)).map((t) => (
        <button key={t.href} type="button" onClick={() => sendFile(blob, name, t.href)} className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:border-signal hover:text-foreground">
          {t.label}
        </button>
      ))}
    </div>
  );
}
