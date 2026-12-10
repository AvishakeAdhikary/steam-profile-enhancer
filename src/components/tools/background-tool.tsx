"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { featuredLayout, splitLayout, squaresLayout, workshopLayout, type ShowcaseLayout } from "@/lib/steam/layout";
import { AVATAR, MB, PROFILE, WORKSHOP, type ShowcaseKind, type WorkshopTier } from "@/lib/steam/specs";
import { emptyScene, mediaLayer, type Scene } from "@/engine/scene/types";
import { displayRects } from "@/components/steam/showcase-mini";
import { runExport, sendResultToProfile } from "@/components/studio/export-panel";
import { convertScene } from "@/engine/media-ops";
import { UploaderButton } from "@/components/studio/uploader-button";
import { buildZip, downloadBlob, type ZipShowcase } from "@/engine/zip";
import { Button, Field, NumberInput, PageHeader, Panel, Progress, Segmented, Select, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { useImport, useSrcParam } from "@/components/studio/hooks";
import { SourceInfo } from "@/components/media/source-editor";
import { MEDIA } from "@/store/media";
import { useSettings } from "@/store/settings";
import { useProfile } from "@/store/profile";
import { putBlob } from "@/lib/idb";
import { toast } from "@/store/toasts";
import { cn } from "@/lib/cn";
import { slugify } from "@/lib/steam/naming";

type Kind = "workshop" | "squares" | "artwork" | "featured" | "screenshot";

interface Block {
  id: string;
  kind: Kind;
  tier: WorkshopTier;
  /** workshop: part height (source px); split/featured: height */
  height: number;
  nudgeX: number;
  nudgeY: number;
}

const KINDS: { value: Kind; label: string }[] = [
  { value: "workshop", label: "Workshop" },
  { value: "squares", label: "Workshop squares" },
  { value: "artwork", label: "Artwork" },
  { value: "featured", label: "Featured artwork" },
  { value: "screenshot", label: "Screenshot" },
];

function blockLayout(b: Block): ShowcaseLayout {
  switch (b.kind) {
    case "workshop":
      return workshopLayout({ tier: b.tier, partHeight: b.height, gapAware: true });
    case "squares":
      return squaresLayout(b.tier, true);
    case "featured":
      return featuredLayout(b.height);
    default:
      return splitLayout({ kind: b.kind, height: b.height, gapAware: true });
  }
}

interface Placed {
  b: Block;
  layout: ShowcaseLayout;
  /** block rect on the background */
  x: number;
  y: number;
  w: number;
  h: number;
  /** background point that maps to the layout canvas origin, and bg px per canvas px */
  ox: number;
  oy: number;
  s: number;
  rects: { x: number; y: number; w: number; h: number }[];
}

/** Lays the blocks down the left column exactly like the profile does. */
function place(blocks: Block[]): Placed[] {
  const out: Placed[] = [];
  let y = PROFILE.leftColTop;
  const x = PROFILE.contentX + PROFILE.leftColX;
  for (const b of blocks) {
    const layout = blockLayout(b);
    const rects = displayRects(layout);
    const isW = b.kind === "workshop" || b.kind === "squares";
    const bar = b.kind === "featured" ? 0 : PROFILE.titleBarHeight;
    const padTop = b.kind === "featured" ? 15 : PROFILE.blockPadTop;
    const head = isW ? WORKSHOP.headerHeight : 0;
    const contentH = Math.max(...rects.map((r) => r.y + r.h)) + (isW ? WORKSHOP.margin : 2);
    const h = bar + padTop + head + contentH + PROFILE.blockPadBottom;
    const bx = x + PROFILE.blockPadX, by = y + bar + padTop + head;
    // workshop canvas origin sits at the inner content corner; split/featured have a 1px border
    const off = isW ? 0 : 1;
    const s = layout.displayScale;
    out.push({ b, layout, x, y, w: PROFILE.leftColWidth, h, ox: bx + off + b.nudgeX, oy: by + off + b.nudgeY, s, rects: rects.map((r) => ({ x: bx + r.x + b.nudgeX, y: by + r.y + b.nudgeY, w: r.w, h: r.h })) });
    y += h + PROFILE.blockGap;
  }
  return out;
}

/** Scene that places the background so each slice shows exactly its part of the profile. */
function cutScene(src: FrameSource, p: Placed, bgScale: number): Scene {
  const L = p.layout;
  const sc = emptyScene(L.width, L.height);
  sc.background = "#000000";
  sc.durationMs = src.durationMs || 1000;
  sc.fps = Math.min(30, Math.max(10, Math.round(src.fps || 15)));
  const l = mediaLayer(src.id, src.name, L.width, L.height, src.width, src.height, "cover", src.durationMs);
  l.fit = "free";
  l.baseScale = bgScale / p.s;
  const cxBg = (src.width * bgScale) / 2, cyBg = (src.height * bgScale) / 2;
  l.x = (cxBg - p.ox) / p.s;
  l.y = (cyBg - p.oy) / p.s;
  sc.layers = [l];
  return sc;
}

let nid = 0;
const newBlock = (kind: Kind = "workshop"): Block => ({ id: `b${Date.now().toString(36)}${nid++}`, kind, tier: 1, height: kind === "featured" ? 630 : kind === "workshop" ? 430 : 506, nudgeX: 0, nudgeY: 0 });

const PROFILE_KIND: Record<Kind, ShowcaseKind> = { workshop: "workshop", squares: "workshop", artwork: "artwork", featured: "featured", screenshot: "screenshot" };

export function BackgroundTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [src, setSrc] = useState<FrameSource | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([newBlock("workshop"), newBlock("artwork")]);
  const [sel, setSel] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.5);
  const [avatar, setAvatar] = useState(true);
  const [prog, setProg] = useState<string | null>(null);
  const [lastShows, setLastShows] = useState<ZipShowcase[] | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const placed = useMemo(() => place(blocks), [blocks]);
  const bgScale = src ? PROFILE.backgroundWidth / src.width : 1;
  const H = Math.max(PROFILE.backgroundHeight, ...(placed.length ? [placed.at(-1)!.y + placed.at(-1)!.h + 40] : []));

  // preview
  const pRef = useRef(placed);
  pRef.current = placed;
  const selRef = useRef(sel);
  selRef.current = sel;
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const c = ref.current;
      if (!c) return;
      const k = 0.5;
      const W = PROFILE.backgroundWidth * k, HH = H * k;
      if (c.width !== W || c.height !== HH) {
        c.width = W;
        c.height = HH;
      }
      const ctx = c.getContext("2d")!;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.fillStyle = "#0e141b";
      ctx.fillRect(0, 0, PROFILE.backgroundWidth, H);
      const f = src?.previewFrame(src.durationMs ? (now - t0) % src.durationMs : 0);
      if (f && src) ctx.drawImage(f, 0, 0, src.width * bgScale, src.height * bgScale);
      // content column + header
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(PROFILE.contentX, 0, PROFILE.contentWidth, PROFILE.headerHeight);
      if (avatar) {
        ctx.strokeStyle = "#fb2c36";
        ctx.lineWidth = 2;
        ctx.strokeRect(PROFILE.contentX + PROFILE.avatar.x, PROFILE.avatar.y, PROFILE.avatar.size, PROFILE.avatar.size);
      }
      for (const p of pRef.current) {
        // dim the block chrome, keep the media slots clear
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, p.w, p.h);
        p.rects.forEach((r) => ctx.rect(r.x, r.y, r.w, r.h));
        ctx.fillStyle = "rgba(0,0,0,.6)";
        ctx.fill("evenodd");
        ctx.restore();
        ctx.strokeStyle = p.b.id === selRef.current ? "#fb2c36" : "rgba(255,255,255,.35)";
        ctx.lineWidth = p.b.id === selRef.current ? 3 : 1;
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "rgba(255,255,255,.5)";
        ctx.lineWidth = 1;
        p.rects.forEach((r) => ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1));
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [src, bgScale, H, avatar]);

  const upd = (id: string, p: Partial<Block>) => setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...p } : b)));

  const onFiles = async (files: File[]) => {
    const [s] = await importFiles(files.slice(0, 1));
    if (!s) return;
    setSrc(s);
    if (Math.abs(s.width / s.height - 16 / 9) > 0.05) toast.info("Steam backgrounds are 1920×1080. This one is scaled to 1920px wide.");
  };

  useSrcParam(onFiles);

  const exportAll = async (send: boolean) => {
    if (!src) return;
    const shows: ZipShowcase[] = [];
    try {
      for (const [i, p] of placed.entries()) {
        setProg(`cutting ${i + 1}/${placed.length} · ${p.b.kind}`);
        const r = await runExport(cutScene(src, p, bgScale), p.layout, `cut ${p.b.kind}`, { format: "auto", quality: "max", budget: Math.floor(settings.budgetMB * MB), manual: null, dither: settings.dither, hexFix: settings.hexFix });
        r.warnings.forEach((w) => toast.warn(w));
        const isW = p.b.kind === "workshop" || p.b.kind === "squares";
        shows.push({ parts: { showcase: p.b.kind === "squares" ? "workshop" : p.b.kind, variant: isW ? String.fromCharCode(65 + placed.slice(0, i).filter((x) => x.b.kind === "workshop" || x.b.kind === "squares").length) : undefined, tier: isW ? p.b.tier : undefined }, files: r.files, rows: isW ? p.b.tier : undefined });
        if (send) await sendResultToProfile(r, PROFILE_KIND[p.b.kind], { tier: p.b.tier, label: isW ? shows.at(-1)!.parts.variant : undefined });
      }
      const extras: { path: string; data: Uint8Array }[] = [];
      if (avatar) {
        setProg("avatar");
        const S = PROFILE.avatar.size;
        const p: Placed = { b: newBlock(), layout: { kind: "custom", width: S, height: S, displayScale: 1, slices: [] }, x: 0, y: 0, w: S, h: S, ox: PROFILE.contentX + PROFILE.avatar.x, oy: PROFILE.avatar.y, s: 1, rects: [] };
        const sc = cutScene(src, p, bgScale);
        // render the avatar region at 184px
        sc.width = sc.height = AVATAR.full;
        const k = AVATAR.full / S;
        const l = sc.layers[0] as ReturnType<typeof mediaLayer>;
        l.baseScale *= k;
        l.x *= k;
        l.y *= k;
        const a = await convertScene(sc, { sources: MEDIA, format: "png" });
        const bytes = new Uint8Array(await a.blob.arrayBuffer());
        extras.push({ path: "avatar/avatar_184.png", data: bytes });
        if (send) useProfile.getState().set({ avatar: await putBlob(a.blob) });
      }
      if (send) {
        const blob = await fetch(src.url).then((r) => r.blob());
        useProfile.getState().set({ background: await putBlob(blob) });
      }
      setLastShows(shows);
      const { blob, name } = await buildZip(slugify(src.name.replace(/\.[^.]+$/, "")) || "background", shows, extras, { kind: "background-cut" });
      downloadBlob(blob, name);
      toast.success(send ? "Exported and sent to Profile Preview" : "Exported");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  return (
    <div>
      <PageHeader n="02.3" title="Background Cutter" prompt="cut your background into showcases that line up" />
      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Dropzone onFiles={onFiles} compact={!!src} label="drop a background (image, gif or video), or paste a link" />
          {importing && <Progress value={0.5} label="decoding…" />}
          {src && <SourceInfo src={src} />}
          <Panel
            n="S"
            title={`showcases (${blocks.length}/6)`}
            right={
              <Button size="xs" disabled={blocks.length >= 6} onClick={() => setBlocks((b) => [...b, newBlock("artwork")])}>
                + add
              </Button>
            }
          >
            <ul className="space-y-2">
              {blocks.map((b, i) => (
                <li key={b.id} onClick={() => setSel(b.id)} onFocus={() => setSel(b.id)} className={cn("space-y-2 rounded-md border p-2", sel === b.id ? "border-signal" : "border-border")}>
                  <div className="flex items-center gap-2">
                    <span className="font-hud text-[10px] text-signal">{String(i + 1).padStart(2, "0")}</span>
                    <Select label="showcase type" className="flex-1" value={b.kind} onChange={(kind) => upd(b.id, { kind, height: kind === "featured" ? 630 : kind === "workshop" ? 430 : 506 })} options={KINDS} />
                    <button aria-label="move up" className="min-h-6 min-w-6 text-subtle hover:text-foreground" onClick={() => setBlocks((bs) => (i > 0 ? [...bs.slice(0, i - 1), bs[i], bs[i - 1], ...bs.slice(i + 1)] : bs))}>
                      ↑
                    </button>
                    <button aria-label="remove showcase" className="min-h-6 min-w-6 text-subtle hover:text-destructive" onClick={() => setBlocks((bs) => bs.filter((x) => x.id !== b.id))}>
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(b.kind === "workshop" || b.kind === "squares") && (
                      <Field label="tier">
                        <Segmented size="xs" value={b.tier} onChange={(tier) => upd(b.id, { tier })} options={[1, 2, 3].map((t) => ({ value: t as WorkshopTier, label: String(t) }))} />
                      </Field>
                    )}
                    {b.kind !== "squares" && (
                      <Field label={b.kind === "workshop" ? "file height" : "height"}>
                        <NumberInput value={b.height} min={30} max={3000} suffix="px" onChange={(height) => upd(b.id, { height: Math.round(height) })} />
                      </Field>
                    )}
                  </div>
                  {sel === b.id && (
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="nudge x">
                        <NumberInput value={b.nudgeX} min={-50} max={50} suffix="px" onChange={(nudgeX) => upd(b.id, { nudgeX })} />
                      </Field>
                      <Field label="nudge y">
                        <NumberInput value={b.nudgeY} min={-50} max={50} suffix="px" onChange={(nudgeY) => upd(b.id, { nudgeY })} />
                      </Field>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel n="E" title="export">
            <div className="space-y-3">
              <Toggle label="also cut the avatar (184px)" checked={avatar} onChange={setAvatar} />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" disabled={!src || !!prog} onClick={() => exportAll(false)}>
                  ⤓ cut & zip
                </Button>
                <Button disabled={!src || !!prog} onClick={() => exportAll(true)}>
                  ⤓ + send to preview
                </Button>
                {lastShows && !prog && src && <UploaderButton project={slugify(src.name.replace(/\.[^.]+$/, "")) || "background"} shows={() => lastShows} />}
              </div>
              {prog && <Progress value={0.5} label={prog} />}
              <p className="text-[11px] leading-relaxed text-subtle">Pieces line up with the background at 1920px wide (the size Steam shows it). Animated backgrounds export as frame-synced GIFs, so every piece moves together. Use the nudge controls if your layout differs.</p>
            </div>
          </Panel>
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2">
            <Segmented size="xs" value={zoom} onChange={setZoom} options={[0.5, 0.75, 1, 1.25].map((z) => ({ value: z, label: `${z * 100}%` }))} />
            <span className="font-hud text-[10px] text-subtle">1920 × {Math.round(H)} profile · red = avatar</span>
          </div>
          <div className="max-h-[80vh] overflow-auto rounded-lg border border-border bg-black">
            <canvas ref={ref} style={{ width: PROFILE.backgroundWidth * zoom, height: H * zoom }} />
          </div>
        </div>
      </div>
    </div>
  );
}
