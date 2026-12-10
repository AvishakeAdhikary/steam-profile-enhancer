"use client";
import { useRef, useState } from "react";
import type { FrameSource } from "@/engine/decode";
import { featuredLayout, guideLayout, splitLayout, squaresLayout, workshopAutoPartHeight, workshopLayout, autoHeightForWidth, type ShowcaseLayout } from "@/lib/steam/layout";
import { MB, type ShowcaseKind, type WorkshopTier } from "@/lib/steam/specs";
import { emptyScene, mediaLayer, NO_FRAME, type FrameKind, type Scene } from "@/engine/scene/types";
import { LOOKS } from "@/engine/scene/looks";
import { FRAME_KINDS } from "@/engine/scene/frames";
import { runExport, sendResultToProfile } from "@/components/studio/export-panel";
import { UploaderButton } from "@/components/studio/uploader-button";
import { buildZip, downloadBlob, type ZipShowcase, type ZipExtra } from "@/engine/zip";
import { Button, ColorInput, Field, PageHeader, Panel, Progress, Segmented, Select, Slider, TextInput, Toggle } from "@/components/ui";
import { useImport } from "@/components/studio/hooks";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import { ACCEPT_ALL } from "@/engine/sniff";
import { cn } from "@/lib/cn";

type Kind = "workshop" | "squares" | "artwork" | "featured" | "screenshot" | "video" | "guide";

interface Item {
  id: string;
  kind: Kind;
  tier: WorkshopTier;
  src: FrameSource | null;
  /** per-showcase style override */
  look: string | null;
}

const KINDS: { value: Kind; label: string }[] = [
  { value: "workshop", label: "Workshop" },
  { value: "squares", label: "Workshop squares" },
  { value: "artwork", label: "Artwork" },
  { value: "featured", label: "Featured artwork" },
  { value: "screenshot", label: "Screenshot" },
  { value: "video", label: "Video showcase" },
  { value: "guide", label: "Guide cover" },
];

const PROFILE_KIND: Record<Kind, ShowcaseKind> = { workshop: "workshop", squares: "workshop", artwork: "artwork", featured: "featured", screenshot: "screenshot", video: "video", guide: "guide" };

function layoutFor(it: Item, src: FrameSource, gap: boolean): ShowcaseLayout {
  switch (it.kind) {
    case "workshop":
      return workshopLayout({ tier: it.tier, partHeight: Math.min(2000, workshopAutoPartHeight(src.width, src.height, it.tier, gap)), gapAware: gap });
    case "squares":
      return squaresLayout(it.tier, gap);
    case "featured":
      return featuredLayout(Math.min(4000, autoHeightForWidth(src.width, src.height, 630)));
    case "guide":
      return guideLayout("square");
    default:
      return splitLayout({ kind: it.kind, height: Math.min(4000, autoHeightForWidth(src.width, src.height, 615)), gapAware: gap });
  }
}

let n = 0;
const newItem = (kind: Kind): Item => ({ id: `k${n++}`, kind, tier: 1, src: null, look: null });

export function KitTool() {
  const settings = useSettings();
  const { importFiles, importing } = useImport();
  const [items, setItems] = useState<Item[]>([newItem("workshop"), newItem("artwork"), newItem("featured")]);
  const [look, setLook] = useState("original");
  const [amount, setAmount] = useState(0.8);
  const [frame, setFrame] = useState<FrameKind>("none");
  const [frameColor, setFrameColor] = useState("#fb2c36");
  const [name, setName] = useState("my-profile");
  const [texts, setTexts] = useState(true);
  const [send, setSend] = useState(true);
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [lastShows, setLastShows] = useState<ZipShowcase[] | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const pending = useRef<string | null>(null);
  const many = useRef<HTMLInputElement>(null);

  const upd = (id: string, p: Partial<Item>) => setItems((it) => it.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const assign = async (files: File[], id: string | null) => {
    const srcs = await importFiles(files);
    if (!srcs.length) return;
    if (id) return upd(id, { src: srcs[0] });
    // fill empty slots in order, then add new artwork showcases for the rest (max 30)
    setItems((its) => {
      const out = [...its];
      let k = 0;
      for (const x of out) if (!x.src && k < srcs.length) x.src = srcs[k++];
      while (k < srcs.length && out.length < 30) out.push({ ...newItem("artwork"), src: srcs[k++] });
      return out;
    });
  };

  const sceneFor = (it: Item, L: ShowcaseLayout): Scene => {
    const src = it.src!;
    const sc = emptyScene(L.width, L.height);
    sc.durationMs = src.durationMs || 1000;
    sc.fps = Math.min(20, Math.max(10, Math.round(src.fps || 15)));
    sc.layers = [mediaLayer(src.id, src.name, L.width, L.height, src.width, src.height, "cover", src.durationMs)];
    sc.post = { ...sc.post, look: it.look ?? look, lookAmount: amount };
    sc.frame = { ...NO_FRAME, kind: frame, color: frameColor, scope: "whole" };
    return sc;
  };

  const exportAll = async () => {
    const ready = items.filter((i) => i.src);
    if (!ready.length) return toast.warn("Assign at least one file.");
    const shows: ZipShowcase[] = [];
    const letters: Record<string, number> = {};
    try {
      for (const [i, it] of ready.entries()) {
        const L = layoutFor(it, it.src!, settings.gapAware);
        const label = `${i + 1}/${ready.length} · ${it.kind}`;
        const budget = it.kind === "guide" ? 1.95 * MB : settings.budgetMB * MB;
        const r = await runExport(sceneFor(it, L), L, `kit ${label}`, { format: "auto", quality: "max", budget: Math.floor(budget), manual: null, dither: settings.dither, hexFix: settings.hexFix, onProgress: (s, p) => setProg({ s: `${label} · ${s}`, p }) });
        r.warnings.forEach((w) => toast.warn(w));
        const isW = it.kind === "workshop" || it.kind === "squares";
        const base = it.kind === "squares" ? "workshop" : it.kind === "guide" ? "guide-cover" : it.kind === "video" ? "video-showcase" : it.kind;
        letters[base] = (letters[base] ?? 0) + 1;
        const variant = isW || letters[base] > 1 ? (isW ? String.fromCharCode(64 + letters[base]) : String(letters[base])) : undefined;
        shows.push({ parts: { showcase: base, variant, tier: isW ? it.tier : undefined }, files: r.files, rows: isW ? it.tier : undefined });
        if (send) await sendResultToProfile(r, PROFILE_KIND[it.kind], { tier: it.tier, label: isW ? variant : undefined });
      }
      const extras: ZipExtra[] = [];
      if (texts) {
        const read = (k: string) => {
          try {
            return JSON.parse(localStorage.getItem(`spe:text:${k}`) ?? "null");
          } catch {
            return null;
          }
        };
        const ib = read("infobox"), ab = read("about"), nm = read("name");
        if (ib?.body) extras.push({ path: "text/info-box.txt", data: `${ib.title ?? ""}\n\n${ib.body}` });
        if (ab?.body) extras.push({ path: "text/about.txt", data: ab.body });
        if (nm?.text) extras.push({ path: "text/name.txt", data: nm.text });
      }
      setLastShows(shows);
      const { blob, name: zipName } = await buildZip(name, shows, extras, { kind: "steam-kit" });
      downloadBlob(blob, zipName);
      toast.success(`Kit ready: ${shows.length} showcases`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  return (
    <div>
      <PageHeader n="06.2" title="Profile Kit" prompt="the whole profile in one zip">
        <Button size="sm" onClick={() => many.current?.click()}>
          + files
        </Button>
        <input ref={many} type="file" multiple hidden accept={ACCEPT_ALL} onChange={(e) => (assign(Array.from(e.target.files ?? []), null), (e.target.value = ""))} />
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel
          n="S"
          title={`showcases (${items.length}/30)`}
          right={
            <Button size="xs" onClick={() => setItems((it) => (it.length < 30 ? [...it, newItem("artwork")] : it))}>
              + showcase
            </Button>
          }
        >
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              assign(Array.from(e.dataTransfer.files), null);
            }}
          >
            <ul className="grid gap-2 md:grid-cols-2">
              {items.map((it, i) => (
                <li
                  key={it.id}
                  className="flex gap-2 rounded-md border border-border p-2"
                  onDragOver={(e) => (e.preventDefault(), e.stopPropagation())}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    assign(Array.from(e.dataTransfer.files).slice(0, 1), it.id);
                  }}
                >
                  <button onClick={() => ((pending.current = it.id), pick.current?.click())} className={cn("checker flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded border border-dashed", it.src ? "border-transparent" : "border-border")}>
                    {it.src ? (it.src.kind === "video" ? <video src={it.src.url} muted autoPlay loop className="h-full w-full object-cover" /> : <img src={it.src.url} alt="" className="h-full w-full object-cover" /> /* eslint-disable-line @next/next/no-img-element */) : <span className="text-subtle">+</span>}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-1">
                      <span className="font-hud text-[10px] text-signal">{String(i + 1).padStart(2, "0")}</span>
                      <Select label="showcase type" className="flex-1" value={it.kind} onChange={(kind) => upd(it.id, { kind })} options={KINDS} />
                      <button className="px-1 text-subtle hover:text-destructive" onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))}>
                        ✕
                      </button>
                    </div>
                    {(it.kind === "workshop" || it.kind === "squares") && <Segmented size="xs" value={it.tier} onChange={(tier) => upd(it.id, { tier })} options={[1, 2, 3].map((t) => ({ value: t as WorkshopTier, label: `tier ${t}` }))} />}
                    <Select label="style for this file" value={it.look ?? ""} onChange={(v) => upd(it.id, { look: v || null })} options={[{ value: "", label: "style: same as all" }, ...LOOKS.map((l) => ({ value: l.id, label: l.label }))]} />
                    <div className="truncate text-[10px] text-subtle">{it.src ? `${it.src.name} · ${it.src.width}×${it.src.height}` : "drop or click to assign"}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <input
            ref={pick}
            type="file"
            hidden
            accept={ACCEPT_ALL}
            onChange={(e) => {
              assign(Array.from(e.target.files ?? []).slice(0, 1), pending.current);
              e.target.value = "";
            }}
          />
          {importing && <Progress value={0.5} label="decoding…" />}
        </Panel>
        <div className="space-y-4">
          <Panel n="Y" title="style for all">
            <div className="space-y-3">
              <Field label="look">
                <Select label="style for all" value={look} onChange={setLook} options={LOOKS.map((l) => ({ value: l.id, label: l.label }))} />
              </Field>
              {look !== "original" && <Slider label="amount" value={amount} onChange={setAmount} format={(v) => `${Math.round(v * 100)}%`} />}
              <Field label="border">
                <div className="flex items-center gap-2">
                  <Select label="border" className="flex-1" value={frame} onChange={setFrame} options={FRAME_KINDS.map((f) => ({ value: f.id, label: f.label }))} />
                  {frame !== "none" && <ColorInput value={frameColor} onChange={setFrameColor} />}
                </div>
              </Field>
            </div>
          </Panel>
          <Panel n="E" title="export">
            <div className="space-y-3">
              <Field label="kit name">
                <TextInput value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Toggle label="include text from text tools" checked={texts} onChange={setTexts} />
              <Toggle label="also send to profile preview" checked={send} onChange={setSend} />
              <Button variant="primary" className="w-full" disabled={!!prog} onClick={exportAll}>
                ⤓ build kit zip
              </Button>
              {prog && <Progress value={prog.p} label={prog.s} />}
              {lastShows && !prog && (
                <div className="flex items-center gap-2">
                  <UploaderButton project={name} shows={() => lastShows} />
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-subtle">Each file fills its showcase (cover fit, auto height). For per-file control open the individual makers; the kit is the fast path. Folders are numbered in profile order with a README.</p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
