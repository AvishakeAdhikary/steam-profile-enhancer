"use client";
import { useEffect, useRef, useState } from "react";
import type { MediaLayer } from "@/engine/scene/types";
import { MASKS, MEDIA, useMediaVersion } from "@/store/media";
import { blobKey, putBlob } from "@/lib/idb";
import { Button, Modal, Segmented, Slider } from "@/components/ui";

/**
 * Keep / erase brush for a media layer. The mask covers the layer's (cropped) source;
 * opaque = keep, transparent = erase. Saved as PNG in IndexedDB.
 */
export function MaskBrush({ layer, open, onClose, onSave }: { layer: MediaLayer; open: boolean; onClose: () => void; onSave: (maskId: string | null) => void }) {
  const src = MEDIA.get(layer.sourceId);
  const view = useRef<HTMLCanvasElement>(null);
  const mask = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<"erase" | "keep">("erase");
  const [size, setSize] = useState(40);
  const [soft, setSoft] = useState(0.5);
  const painting = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  const c = layer.crop;
  const sw = src ? (c ? c.w : 1) * src.width : 1, sh = src ? (c ? c.h : 1) * src.height : 1;
  const k = Math.min(1, 1024 / Math.max(sw, sh));
  const MW = Math.max(1, Math.round(sw * k)), MH = Math.max(1, Math.round(sh * k));

  // set up the mask canvas from the existing mask (or fully opaque)
  useEffect(() => {
    if (!open || !src) return;
    const m = document.createElement("canvas");
    m.width = MW;
    m.height = MH;
    const ctx = m.getContext("2d")!;
    const existing = layer.maskId ? MASKS.get(layer.maskId) : null;
    if (existing) ctx.drawImage(existing, 0, 0, MW, MH);
    else {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, MW, MH);
    }
    mask.current = m;
  }, [open, src, layer.maskId, MW, MH]);

  // draw loop: source frame + red tint where erased
  useEffect(() => {
    if (!open || !src) return;
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const v = view.current, m = mask.current;
      if (!v || !m) return;
      if (v.width !== MW || v.height !== MH) {
        v.width = MW;
        v.height = MH;
      }
      const ctx = v.getContext("2d")!;
      const f = src.previewFrame(src.durationMs ? (now - t0) % src.durationMs : 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, MW, MH);
      if (f) ctx.drawImage(f, c ? c.x * src.width : 0, c ? c.y * src.height : 0, sw, sh, 0, 0, MW, MH);
      // erased areas: tint red
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.55;
      const tint = document.createElement("canvas");
      tint.width = MW;
      tint.height = MH;
      const tctx = tint.getContext("2d")!;
      tctx.fillStyle = "#fb2c36";
      tctx.fillRect(0, 0, MW, MH);
      tctx.globalCompositeOperation = "destination-out";
      tctx.drawImage(m, 0, 0);
      ctx.drawImage(tint, 0, 0);
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [open, src, MW, MH, c, sw, sh]);

  const pos = (e: React.PointerEvent) => {
    const r = view.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * MW, y: ((e.clientY - r.top) / r.height) * MH };
  };
  const dab = (x: number, y: number) => {
    const ctx = mask.current!.getContext("2d")!;
    const r = size / 2;
    const g = ctx.createRadialGradient(x, y, r * (1 - soft), x, y, r);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalCompositeOperation = mode === "erase" ? "destination-out" : "source-over";
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  };
  const stroke = (p: { x: number; y: number }) => {
    const l = last.current;
    if (l) {
      const d = Math.hypot(p.x - l.x, p.y - l.y);
      const steps = Math.max(1, Math.ceil(d / (size / 6)));
      for (let i = 1; i <= steps; i++) dab(l.x + ((p.x - l.x) * i) / steps, l.y + ((p.y - l.y) * i) / steps);
    } else dab(p.x, p.y);
    last.current = p;
  };

  const fill = (keep: boolean) => {
    const ctx = mask.current!.getContext("2d")!;
    ctx.clearRect(0, 0, MW, MH);
    if (keep) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, MW, MH);
    }
  };
  const invert = () => {
    const m = mask.current!;
    const ctx = m.getContext("2d")!;
    const d = ctx.getImageData(0, 0, MW, MH);
    for (let i = 3; i < d.data.length; i += 4) {
      d.data[i] = 255 - d.data[i];
      d.data[i - 1] = d.data[i - 2] = d.data[i - 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
  };

  const save = async () => {
    const m = mask.current!;
    const blob = await new Promise<Blob>((r) => m.toBlob((b) => r(b!), "image/png"));
    const key = await putBlob(blob, blobKey("mask"));
    MASKS.set(key, m);
    useMediaVersion.getState().bump();
    onSave(key);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={`mask · ${layer.name}`} wide>
      {!src ? (
        <p className="text-destructive">source missing</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented value={mode} onChange={setMode} options={[{ value: "erase", label: "erase" }, { value: "keep", label: "restore" }]} />
            <div className="w-40">
              <Slider label="brush" value={size} min={4} max={300} step={1} onChange={setSize} />
            </div>
            <div className="w-32">
              <Slider label="softness" value={soft} onChange={setSoft} />
            </div>
            <Button size="xs" variant="ghost" onClick={() => fill(true)}>
              keep all
            </Button>
            <Button size="xs" variant="ghost" onClick={() => fill(false)}>
              erase all
            </Button>
            <Button size="xs" variant="ghost" onClick={invert}>
              invert
            </Button>
          </div>
          <div className="checker flex max-h-[65vh] justify-center overflow-auto rounded border border-border p-2">
            <canvas
              ref={view}
              className="h-auto max-h-[62vh] max-w-full cursor-crosshair touch-none"
              onPointerDown={(e) => {
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                painting.current = true;
                last.current = null;
                stroke(pos(e));
              }}
              onPointerMove={(e) => painting.current && stroke(pos(e))}
              onPointerUp={() => {
                painting.current = false;
                last.current = null;
              }}
            />
          </div>
          <div className="flex justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                onSave(null);
                onClose();
              }}
            >
              remove mask
            </Button>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={onClose}>
                cancel
              </Button>
              <Button variant="primary" onClick={save}>
                apply mask
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-subtle">Red = erased. Paint over the parts to hide; switch to restore to bring them back. Combine with chroma key for clean cut-outs.</p>
        </div>
      )}
    </Modal>
  );
}
