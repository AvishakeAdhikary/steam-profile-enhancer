"use client";
import { useEffect, useRef } from "react";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { FEATURED, GUIDE, PROFILE, SPLIT, WORKSHOP } from "@/lib/steam/specs";
import type { FrameBus } from "@/components/studio/frame-bus";
import { cn } from "@/lib/cn";

type Kind = "workshop" | "squares" | "artwork" | "screenshot" | "video" | "featured" | "guide" | "custom";

/** Display rect (profile px) of every slice for a showcase kind, inside the 632px block content. */
export function displayRects(layout: ShowcaseLayout): { id: string; x: number; y: number; w: number; h: number }[] {
  const k = layout.kind as Kind;
  if (k === "workshop" || k === "squares") {
    const s = WORKSHOP.scale;
    return layout.slices.map((sl) => ({
      id: sl.id,
      x: WORKSHOP.margin + (sl.col - 1) * WORKSHOP.slotDisplay,
      y: WORKSHOP.margin + (sl.row - 1) * (sl.h * s + WORKSHOP.gapDisplay),
      w: WORKSHOP.itemDisplay,
      h: sl.h * s,
    }));
  }
  if (k === "artwork" || k === "screenshot" || k === "video") {
    return layout.slices.map((sl) => ({ id: sl.id, x: sl.id === "main" ? 1 : 1 + SPLIT.mainWidth + SPLIT.gap, y: 1, w: sl.w, h: sl.h }));
  }
  if (k === "guide") {
    const sl = layout.slices[0];
    return [{ id: sl.id, x: 0, y: 0, w: GUIDE.displayWidth, h: (sl.h / sl.w) * GUIDE.displayWidth }];
  }
  const sl = layout.slices[0];
  return [{ id: sl.id, x: 1, y: 1, w: FEATURED.width, h: (sl.h / sl.w) * FEATURED.width }];
}

const TITLES: Record<Kind, string> = {
  workshop: "Workshop Showcase",
  squares: "Workshop Showcase",
  artwork: "Artwork Showcase",
  screenshot: "Screenshot Showcase",
  video: "Video Showcase",
  featured: "",
  guide: "Favorite Guide",
  custom: "Showcase",
};

/**
 * Steam-styled showcase block at true profile scale (632px content), mirroring the studio canvas
 * live (via the frame bus) or showing exported files (`images`).
 */
export function ShowcaseMini({ layout, bus, images, name = "your_name", title, className, maxWidth = 652 }: { layout: ShowcaseLayout; bus?: FrameBus; images?: (string | null)[]; name?: string; title?: string; className?: string; maxWidth?: number }) {
  const rects = displayRects(layout);
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  const kind = layout.kind as Kind;

  useEffect(() => {
    if (!bus || images) return;
    return bus.subscribe((src, k) => {
      layout.slices.forEach((sl, i) => {
        const c = refs.current[i];
        if (!c) return;
        const r = rects[i];
        const w = Math.max(1, Math.round(r.w)), h = Math.max(1, Math.round(r.h));
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
        }
        const ctx = c.getContext("2d")!;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(src, sl.x * k, sl.y * k, sl.w * k, sl.h * k, 0, 0, w, h);
      });
    });
  }, [bus, layout, rects, images]);

  const contentH = Math.max(...rects.map((r) => r.y + r.h)) + (kind === "workshop" || kind === "squares" ? WORKSHOP.margin : 2);
  const isWorkshop = kind === "workshop" || kind === "squares";
  const blockW = PROFILE.leftColWidth;
  const scale = Math.min(1, maxWidth / blockW);
  const header = TITLES[kind];
  const headerH = header ? PROFILE.titleBarHeight : 0;
  const totalH = headerH + PROFILE.blockPadTop - (kind === "featured" ? 5 : 0) + (isWorkshop ? WORKSHOP.headerHeight : 0) + contentH + PROFILE.blockPadBottom;

  return (
    <div className={cn("overflow-hidden", className)} style={{ height: totalH * scale + 2 }}>
      <div style={{ width: blockW, transform: `scale(${scale})`, transformOrigin: "top left", fontFamily: '"Motiva Sans", Arial, Helvetica, sans-serif' }} className="rounded-[5px] bg-[rgba(0,0,0,.55)] text-[13px] text-[#c4c4c4]">
        {header && (
          <div className="flex h-10 items-center rounded-t-[5px] px-2.5 text-[16px] font-light text-white" style={{ background: "linear-gradient(90deg, rgba(85,40,60,.7) 0%, rgba(40,30,40,.55) 90%)" }}>
            {title ?? header}
          </div>
        )}
        <div style={{ padding: `${kind === "featured" ? 15 : 20}px 10px 11px 10px` }}>
          {isWorkshop && (
            <div className="flex h-[58px] items-center gap-2.5 px-2.5" style={{ marginBottom: 20 }}>
              <div className="h-8 w-8 rounded-sm bg-gradient-to-br from-[#5a6a7a] to-[#2a3340]" />
              <span className="text-[24px] font-extralight text-white">{name}</span>
            </div>
          )}
          <div className="relative" style={{ width: kind === "guide" ? undefined : PROFILE.blockInner, height: contentH }}>
            {rects.map((r, i) => (
              <div key={r.id} className={cn("absolute overflow-hidden", kind !== "featured" && !isWorkshop && "outline outline-1 outline-black")} style={{ left: r.x, top: r.y, width: r.w, height: r.h }}>
                {images ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  images[i] ? <img src={images[i]!} alt={`part ${i + 1}`} className="block h-full w-full" /> : <div className="h-full w-full bg-[#1b1b1f]" />
                ) : (
                  <canvas ref={(el) => void (refs.current[i] = el)} className="block h-full w-full" />
                )}
              </div>
            ))}
            {kind === "guide" && (
              <div className="absolute" style={{ left: GUIDE.displayWidth + 8, top: 0, right: 0 }}>
                <div className="text-[15px] text-white">Your guide title</div>
                <div className="mt-1 text-[12px] text-[#8f98a0]">Guide description lines appear here, next to the preview image.</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
