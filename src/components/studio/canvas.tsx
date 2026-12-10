"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { SceneRenderer, layerBounds } from "@/engine/scene/render";
import { getFx } from "@/engine/gl/fx";
import { MASKS, MEDIA, useMediaVersion } from "@/store/media";
import { useCaps } from "@/store/caps";
import { useSettings } from "@/store/settings";
import { cn } from "@/lib/cn";
import type { StudioStore } from "./store";

/** Shared preview clock: preview components can subscribe to every rendered frame. */
export type FrameListener = (canvas: HTMLCanvasElement, scaleK: number) => void;

let exporting = false;
export function setExporting(v: boolean) {
  exporting = v;
}

export function StudioCanvas({
  store,
  layout,
  onFrame,
  showSlices = true,
  className,
  maxHeight = "72vh",
  checker = true,
}: {
  store: StudioStore;
  layout: ShowcaseLayout | null;
  onFrame?: FrameListener;
  showSlices?: boolean;
  className?: string;
  maxHeight?: string;
  checker?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const scene = useStore(store, (s) => s.scene);
  const selectedId = useStore(store, (s) => s.selectedId);
  const playing = useStore(store, (s) => s.playing);
  const caps = useCaps((s) => s.caps);
  const quality = useSettings((s) => s.previewQuality);
  useMediaVersion((s) => s.version);
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [dispScale, setDispScale] = useState(1);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  // render loop
  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new SceneRenderer(canvas);
    const fx = getFx(caps?.engine ?? "cpu");
    let raf = 0;
    let busy = false;
    let last = 0;
    let t0 = performance.now() - store.getState().time;
    let alive = true;
    const loop = async (now: number) => {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      const st = store.getState();
      const sc = sceneRef.current;
      const interval = 1000 / Math.min(30, Math.max(8, sc.fps));
      if (busy || exporting || now - last < interval) return;
      last = now;
      let t = st.time;
      if (st.playing) {
        t = (now - t0) % Math.max(1, sc.durationMs);
        st.setTime(t);
      } else t0 = now - t;
      busy = true;
      try {
        const k = Math.min(1, quality) * (sc.width * sc.height > 2_500_000 ? 0.6 : 1);
        await renderer.render(sc, t, { sources: MEDIA, masks: MASKS, fx, exact: false, layout: layoutRef.current, scale: k });
        onFrameRef.current?.(canvas, k);
      } catch (e) {
        console.warn(e);
      } finally {
        busy = false;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [store, caps?.engine, quality]);

  // track displayed scale (CSS px per scene px)
  useEffect(() => {
    const el = canvasRef.current!;
    const ro = new ResizeObserver(() => setDispScale(el.clientWidth / Math.max(1, sceneRef.current.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setDispScale((canvasRef.current?.clientWidth ?? 1) / Math.max(1, scene.width)), [scene.width, zoom]);

  // keyboard shortcuts
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable) return;
      const st = store.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        st.redo();
      } else if (e.key === " ") {
        e.preventDefault();
        st.setPlaying(!st.playing);
      } else if (st.selectedId) {
        const l = st.scene.layers.find((x) => x.id === st.selectedId);
        if (!l || l.locked) return;
        const step = e.shiftKey ? 10 : 1;
        if (e.key === "Delete" || e.key === "Backspace") st.removeLayer(l.id);
        else if (mod && e.key.toLowerCase() === "d") (e.preventDefault(), st.duplicateLayer(l.id));
        else if (e.key === "ArrowLeft") (e.preventDefault(), st.updateLayer(l.id, { x: l.x - step }));
        else if (e.key === "ArrowRight") (e.preventDefault(), st.updateLayer(l.id, { x: l.x + step }));
        else if (e.key === "ArrowUp") (e.preventDefault(), st.updateLayer(l.id, { y: l.y - step }));
        else if (e.key === "ArrowDown") (e.preventDefault(), st.updateLayer(l.id, { y: l.y + step }));
        else if (e.key === "Escape") st.select(null);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [store]);

  // pointer interaction
  const drag = useRef<{ id: string; sx: number; sy: number; lx: number; ly: number; mode: "move" | "scale"; s0: number; d0: number } | null>(null);
  const toScene = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * scene.width, y: ((e.clientY - r.top) / r.height) * scene.height };
  };
  const hit = (x: number, y: number) => {
    const ctx = canvasRef.current?.getContext("2d") ?? undefined;
    for (let i = scene.layers.length - 1; i >= 0; i--) {
      const l = scene.layers[i];
      if (!l.visible || l.locked) continue;
      const b = layerBounds(l, MEDIA, ctx);
      if (b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return l;
    }
    return null;
  };
  const sel = scene.layers.find((l) => l.id === selectedId);
  const selB = sel ? layerBounds(sel, MEDIA, canvasRef.current?.getContext("2d") ?? undefined) : null;

  const onDown = (e: React.PointerEvent) => {
    const p = toScene(e);
    const st = store.getState();
    const handle = (e.target as HTMLElement).dataset.handle;
    let l = handle && sel ? sel : hit(p.x, p.y);
    if (!l) {
      st.select(null);
      return;
    }
    if (!handle && l.id !== st.selectedId) st.select(l.id);
    l = st.scene.layers.find((x) => x.id === l!.id)!;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: l.id, sx: p.x, sy: p.y, lx: l.x, ly: l.y, mode: handle ? "scale" : "move", s0: l.scale, d0: Math.hypot(p.x - l.x, p.y - l.y) || 1 };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toScene(e);
    const st = store.getState();
    if (d.mode === "move") {
      let nx = d.lx + (p.x - d.sx), ny = d.ly + (p.y - d.sy);
      // snap to canvas centre
      const snap = 6 / Math.max(0.1, dispScale);
      if (!e.altKey) {
        if (Math.abs(nx - scene.width / 2) < snap) nx = scene.width / 2;
        if (Math.abs(ny - scene.height / 2) < snap) ny = scene.height / 2;
      }
      st.updateLayer(d.id, { x: nx, y: ny });
    } else {
      const dist = Math.hypot(p.x - d.lx, p.y - d.ly);
      st.updateLayer(d.id, { scale: Math.max(0.02, (d.s0 * dist) / d.d0) });
    }
  };
  const onUp = () => (drag.current = null);
  const onWheel = (e: React.WheelEvent) => {
    if (!sel || !(e.ctrlKey || e.altKey || e.shiftKey)) return;
    e.preventDefault();
    const f = Math.exp(-e.deltaY * 0.0015);
    store.getState().updateLayer(sel.id, { scale: Math.max(0.02, sel.scale * f) });
  };

  const cssW = zoom === "fit" ? undefined : scene.width * zoom;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div ref={wrapRef} className={cn("relative flex items-start justify-center overflow-auto rounded-lg border border-border p-3", checker ? "checker" : "bg-black/40")} style={{ maxHeight }}>
        <div className="relative" style={{ width: cssW, maxWidth: zoom === "fit" ? "100%" : undefined }}>
          <canvas
            ref={canvasRef}
            className="block h-auto touch-none"
            style={{ width: cssW ?? "100%", maxHeight: zoom === "fit" ? `calc(${maxHeight} - 1.5rem)` : undefined, objectFit: "contain", aspectRatio: `${scene.width} / ${scene.height}` }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onWheel={onWheel}
          />
          {/* overlay: slices, gaps, selection */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${scene.width} ${scene.height}`} preserveAspectRatio="none">
            {showSlices && layout && layout.slices.length > 1 && (
              <>
                <defs>
                  <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(251,44,54,.55)" strokeWidth="2" />
                  </pattern>
                  <mask id="gapmask">
                    <rect width={scene.width} height={scene.height} fill="white" />
                    {layout.slices.map((s) => (
                      <rect key={s.id} x={s.x} y={s.y} width={s.w} height={s.h} fill="black" />
                    ))}
                  </mask>
                </defs>
                <rect width={scene.width} height={scene.height} fill="url(#hatch)" mask="url(#gapmask)" opacity={0.8} />
                {layout.slices.map((s) => (
                  <g key={s.id}>
                    <rect x={s.x + 0.5} y={s.y + 0.5} width={s.w - 1} height={s.h - 1} fill="none" stroke="rgba(255,255,255,.35)" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
                    <text x={s.x + 4} y={s.y + 12} fontSize={Math.max(9, 11 / Math.max(0.2, dispScale))} fill="rgba(255,255,255,.75)" fontFamily="monospace">
                      {String(s.order).padStart(2, "0")}
                    </text>
                  </g>
                ))}
              </>
            )}
          </svg>
          {selB && (
            <div
              className="absolute border border-signal"
              style={{ left: `${(selB.x / scene.width) * 100}%`, top: `${(selB.y / scene.height) * 100}%`, width: `${(selB.w / scene.width) * 100}%`, height: `${(selB.h / scene.height) * 100}%`, pointerEvents: "none" }}
            >
              {(["nw", "ne", "sw", "se"] as const).map((c) => (
                <span
                  key={c}
                  data-handle={c}
                  onPointerDown={onDown}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  className="pointer-events-auto absolute h-3 w-3 border border-signal bg-background [cursor:nwse-resize]"
                  style={{ left: c.includes("w") ? -6 : undefined, right: c.includes("e") ? -6 : undefined, top: c.includes("n") ? -6 : undefined, bottom: c.includes("s") ? -6 : undefined }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 font-hud text-[10px] uppercase tracking-wider text-subtle">
        <span>
          {scene.width}×{scene.height}px
        </span>
        <span>·</span>
        <span>{caps?.engine ?? "…"} render</span>
        {layout && layout.slices.length > 1 && (
          <>
            <span>·</span>
            <span className="text-signal-soft">hatched = hidden behind steam&apos;s gaps</span>
          </>
        )}
        <span className="ml-auto flex items-center gap-1 normal-case">
          {(["fit", 0.5, 1, 2] as const).map((z) => (
            <button key={String(z)} onClick={() => setZoom(z)} className={cn("rounded px-1.5 py-0.5", zoom === z ? "bg-signal-solid text-on-signal" : "hover:text-foreground")}>
              {z === "fit" ? "fit" : `${z * 100}%`}
            </button>
          ))}
        </span>
      </div>
      <p className="font-hud text-[10px] tracking-wide text-subtle">
        drag to move · corner handles or shift+wheel to scale · arrows nudge · del removes · ctrl+z / ctrl+y · space plays/pauses · alt disables snapping
      </p>
    </div>
  );
}
