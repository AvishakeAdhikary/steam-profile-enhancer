"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useProfile, type ProfileData, type ProfileShowcase } from "@/store/profile";
import { SHOWCASES, POINTS, showcaseSlotsForLevel, showcasePointCost, type ShowcaseKind, type WorkshopTier } from "@/lib/steam/specs";
import { paintProfile, THEMES, SHOWCASE_IMAGE_SLOTS, type Hit, type ProfileView } from "@/lib/steam/profile-paint";
import { exactAssets, getSource, useLiveAssets, useProfileSources } from "@/components/steam/profile-assets";
import { Button, Field, NumberInput, PageHeader, Panel, Progress, Segmented, Select, Slider, TextArea, TextInput, Toggle } from "@/components/ui";
import { putBlob } from "@/lib/idb";
import { proxyFile } from "@/lib/proxy";
import { CONNECT_PAGE, loadProfile, NotConnectedError, profileFromSavedPage } from "@/lib/steam-net";
import { parseProfileHtml, type ImportedProfile } from "@/lib/steam/profile-parse";
import { extensionCanFetch, UPLOADER_PAGE, useUploader } from "@/lib/extension";
import { useSettings } from "@/store/settings";
import { ACCEPT_ALL } from "@/engine/sniff";
import { encodeCanvasVideo, type VideoFormat } from "@/engine/encode/video";
import { downloadBlob } from "@/engine/zip";
import { isoDate, slugify } from "@/lib/steam/naming";
import { toast } from "@/store/toasts";
import { useJobs } from "@/store/jobs";
import { cn, fmtBytes } from "@/lib/cn";

const KIND_OPTIONS = (Object.keys(SHOWCASES) as ShowcaseKind[]).map((k) => ({ value: k, label: SHOWCASES[k].label }));
const MAKER_FOR: Partial<Record<ShowcaseKind, string>> = { workshop: "/workshop/", artwork: "/artwork/", featured: "/featured/", screenshot: "/screenshot/", video: "/video-showcase/", guide: "/guide-cover/", infobox: "/text/info-box/" };

export function PreviewTool() {
  const p = useProfile();
  const [view, setView] = useState<ProfileView>("full");
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [selected, setSelected] = useState<string | null>(null);
  const [playing, setPlaying] = useState(true);
  const { loading, duration } = useProfileSources(p);

  return (
    <div>
      <PageHeader n="03.1" title="Profile Preview" prompt="your whole profile, before you spend a point">
        <span className="font-hud text-[10px] uppercase tracking-wider text-subtle">{loading ? `loading ${loading} file${loading > 1 ? "s" : ""}…` : "all media loaded"}</span>
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-4">
          <ProfileFields />
          <ShowcaseEditor selected={selected} setSelected={setSelected} />
          <RightColumn />
        </div>
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented value={view} onChange={setView} options={[{ value: "full", label: "full 1920" }, { value: "content", label: "content only" }]} size="xs" />
            <Segmented value={zoom} onChange={setZoom} options={[{ value: "fit", label: "fit" }, { value: 0.5, label: "50%" }, { value: 0.75, label: "75%" }, { value: 1, label: "100%" }]} size="xs" />
            <Button size="xs" variant="ghost" onClick={() => setPlaying((v) => !v)}>
              {playing ? "❚❚ pause" : "▶ play"}
            </Button>
          </div>
          <ProfileCanvas profile={p} view={view} zoom={zoom} selected={selected} onSelect={setSelected} playing={playing} />
          <ExportProfile profile={p} view={view} duration={duration} />
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── canvas ───────────────────────── */

function ProfileCanvas({ profile, view, zoom, selected, onSelect, playing }: { profile: ProfileData; view: ProfileView; zoom: "fit" | number; selected: string | null; onSelect: (id: string | null) => void; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const t = useRef(0);
  const assets = useLiveAssets(t);
  const hits = useRef<Hit[]>([]);
  const pref = useRef(profile);
  pref.current = profile;
  const sel = useRef(selected);
  sel.current = selected;
  const playRef = useRef(playing);
  playRef.current = playing;

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    let raf = 0;
    let last = 0;
    let base = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 1000 / 24) return;
      last = now;
      if (playRef.current) t.current = now - base;
      else base = now - t.current;
      const m = paintProfile(null, pref.current, assets, { view });
      if (c.width !== m.width || c.height !== m.height) {
        c.width = m.width;
        c.height = m.height;
      }
      hits.current = paintProfile(ctx, pref.current, assets, { view, selectedId: sel.current }).hits;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [assets, view]);

  const onClick = (e: React.MouseEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * c.width, y = ((e.clientY - r.top) / r.height) * c.height;
    const h = hits.current.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
    onSelect(h?.id ?? null);
  };

  return (
    <div className="max-h-[80vh] overflow-auto rounded-lg border border-border bg-black">
      <canvas ref={ref} onClick={onClick} className="block cursor-pointer" style={zoom === "fit" ? { width: "100%", height: "auto" } : { width: (ref.current?.width ?? 1920) * zoom }} />
    </div>
  );
}

/* ───────────────────────── fields ───────────────────────── */

function MediaSlot({ label, value, onChange, small }: { label: string; value: string | null | undefined; onChange: (key: string | null) => void; small?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const src = getSource(value);
  useProfileSources(useProfile.getState()); // re-render as sources load
  const take = async (files: FileList | File[]) => {
    const f = Array.from(files)[0];
    if (!f) return;
    const key = await putBlob(f);
    onChange(key);
  };
  return (
    <div
      onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => (e.preventDefault(), e.stopPropagation(), setOver(false), take(e.dataTransfer.files))}
      className={cn("group relative flex items-center gap-2 rounded-md border border-dashed p-1.5", over ? "border-signal bg-signal-faint" : "border-border")}
    >
      <button onClick={() => input.current?.click()} className={cn("checker shrink-0 overflow-hidden rounded", small ? "h-9 w-9" : "h-12 w-12")} title="drop or click">
        {src ? (
          src.kind === "video" ? (
            <video src={src.url} muted autoPlay loop playsInline className="h-full w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src.url} alt={label} className="h-full w-full object-cover" />
          )
        ) : (
          <span className="text-lg text-subtle">+</span>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11px] text-muted-foreground">{label}</div>
        {src && <div className="truncate text-[10px] text-subtle">{src.width}×{src.height} · {src.kind} · {fmtBytes(src.bytes)}</div>}
      </div>
      {value && (
        <button onClick={() => onChange(null)} className="px-1 text-subtle hover:text-destructive" title="clear">
          ✕
        </button>
      )}
      <input ref={input} type="file" hidden accept={ACCEPT_ALL} onChange={(e) => (take(e.target.files ?? []), (e.target.value = ""))} />
    </div>
  );
}

function SteamImport() {
  const proxy = useSettings((s) => s.proxyUrl);
  const ext = useUploader();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [source, setSource] = useState("");
  const route = proxy ? "proxy" : extensionCanFetch(ext) ? "extension" : null;

  const apply = async (d: ImportedProfile) => {
    const set = useProfile.getState().set;
    const patch: Partial<ProfileData> = { realName: d.realName, level: d.level, summary: d.summary || "No information given." };
    if (d.name) patch.name = d.name;
    if (d.badgeCount) patch.badgeCount = d.badgeCount;
    if (d.gameCount) patch.gameCount = d.gameCount;
    set(patch);
    // Steam's image CDNs allow cross-site reads, so these load straight from Steam (or via the proxy when set)
    const grab = async (u: string | null | undefined) => (u ? putBlob(await proxyFile(proxy, u)) : null);
    setBusy("downloading avatar…");
    const avatar = await grab(d.avatar).catch(() => null);
    setBusy("downloading frame…");
    const frame = await grab(d.frame).catch(() => null);
    setBusy("downloading background…");
    const background = await grab(d.background?.kind === "video" ? (d.background.mp4 ?? d.background.url) : d.background?.url).catch(() => null);
    set({ avatar, frame, background, backgroundIsVideo: d.background?.kind === "video" });
    const missing = [!d.avatar && "avatar", !d.background && "background"].filter(Boolean);
    toast.success(`Imported ${d.name || "profile"}${missing.length ? ` (no ${missing.join(" or ")} in that page: save it as “HTML only” or paste the source instead)` : ""}`);
  };
  const guard = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      if (e instanceof NotConnectedError) setManual(true);
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const run = () =>
    guard(async () => {
      setBusy(route === "extension" ? "reading profile through the SPE extension…" : "reading profile…");
      const { profile } = await loadProfile(url, proxy);
      await apply(profile);
    });
  const fromSource = (html: string) =>
    guard(async () => {
      setBusy("reading page…");
      await apply(parseProfileHtml(html));
      setSource("");
    });
  const fromFile = (f: File) =>
    guard(async () => {
      setBusy("reading saved page…");
      await apply(await profileFromSavedPage(f));
    });

  return (
    <div className="space-y-2 rounded-md border border-border p-2">
      <div className="flex items-center justify-between font-hud text-[10px] uppercase tracking-wider text-subtle">
        <span>import from Steam</span>
        <span className={route ? "text-success" : "text-subtle"}>{route === "proxy" ? "● via your proxy" : route === "extension" ? "● via SPE extension" : "○ not connected"}</span>
      </div>
      <div className="flex gap-2">
        <TextInput className="flex-1" placeholder="steamcommunity.com/id/… or name or SteamID64" aria-label="Steam profile link" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && url && run()} />
        <Button size="sm" disabled={!url || !!busy} onClick={run}>
          import
        </Button>
      </div>
      {!route && (
        <p className="text-[11px] text-subtle">
          Importing by link needs the free{" "}
          <Link href={UPLOADER_PAGE} className="text-signal-soft underline">
            SPE extension
          </Link>{" "}
          (one-minute install). No install?{" "}
          <button type="button" className="text-signal-soft underline" onClick={() => setManual((m) => !m)}>
            paste your page instead
          </button>
          . All options:{" "}
          <Link href={CONNECT_PAGE} className="text-signal-soft underline">
            connect to Steam
          </Link>
          .
        </p>
      )}
      {(manual || (!route && source)) && (
        <div className="space-y-1.5 rounded border border-dashed border-border-strong p-2 text-[11px] text-muted-foreground">
          <ol className="list-decimal space-y-0.5 pl-4">
            <li>Open your Steam profile in this browser (it must be public).</li>
            <li>
              Press <kbd className="rounded border border-border px-1">Ctrl</kbd>+<kbd className="rounded border border-border px-1">U</kbd> (Mac: <kbd className="rounded border border-border px-1">⌥⌘U</kbd>) to view the page source.
            </li>
            <li>
              Press <kbd className="rounded border border-border px-1">Ctrl</kbd>+<kbd className="rounded border border-border px-1">A</kbd>, then <kbd className="rounded border border-border px-1">Ctrl</kbd>+<kbd className="rounded border border-border px-1">C</kbd>, and paste it below.
            </li>
          </ol>
          <TextArea rows={3} aria-label="profile page source" placeholder="paste the page source here (it starts with <!DOCTYPE html>)" value={source} onChange={(e) => setSource(e.target.value)} onPaste={(e) => {
            const t = e.clipboardData.getData("text");
            if (t.length > 200) {
              e.preventDefault();
              fromSource(t);
            }
          }} className="font-mono text-[10px]" />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="xs" disabled={!source || !!busy} onClick={() => fromSource(source)}>
              read pasted source
            </Button>
            <label className="cursor-pointer text-signal-soft underline">
              or pick a saved page (.html)
              <input type="file" hidden accept=".html,.htm,text/html" onChange={(e) => (e.target.files?.[0] && fromFile(e.target.files[0]), (e.target.value = ""))} />
            </label>
          </div>
        </div>
      )}
      {busy && <Progress value={0.5} label={busy} />}
    </div>
  );
}

function ProfileFields() {
  const p = useProfile();
  return (
    <Panel n="01" title="profile" collapsible>
      <div className="space-y-3">
        <SteamImport />
        <div className="grid grid-cols-2 gap-2">
          <Field label="name" hint={`${p.name.length}/32`}>
            <TextInput value={p.name} maxLength={32} onChange={(e) => p.set({ name: e.target.value })} />
          </Field>
          <Field label="level">
            <NumberInput value={p.level} min={0} max={5000} onChange={(level) => p.set({ level: Math.round(level) })} />
          </Field>
          <Field label="real name">
            <TextInput value={p.realName} onChange={(e) => p.set({ realName: e.target.value })} />
          </Field>
          <Field label="country">
            <TextInput value={p.country} onChange={(e) => p.set({ country: e.target.value })} />
          </Field>
        </div>
        <Field label="status">
          <Segmented size="xs" value={p.status} onChange={(status) => p.set({ status })} options={[{ value: "online", label: "online" }, { value: "ingame", label: "in-game" }, { value: "offline", label: "offline" }]} />
        </Field>
        {p.status === "ingame" && (
          <Field label="game">
            <TextInput value={p.game} onChange={(e) => p.set({ game: e.target.value })} />
          </Field>
        )}
        <Field label="summary" hint="BBCode">
          <TextArea rows={3} value={p.summary} onChange={(e) => p.set({ summary: e.target.value })} />
        </Field>
        <div className="grid grid-cols-1 gap-1.5">
          <MediaSlot label="avatar (square)" value={p.avatar} onChange={(avatar) => p.set({ avatar })} />
          <MediaSlot label="avatar frame (APNG / GIF)" value={p.frame} onChange={(frame) => p.set({ frame })} />
          <MediaSlot label="background (image or video)" value={p.background} onChange={(background) => p.set({ background })} />
        </div>
        <Toggle label="full-width background" checked={p.fullWidthBg} onChange={(fullWidthBg) => p.set({ fullWidthBg })} />
        <Field label="profile theme">
          <Select label="profile theme" value={p.theme} onChange={(theme) => p.set({ theme })} options={Object.entries(THEMES).map(([value, t]) => ({ value: value as ProfileData["theme"], label: t.label }))} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="badges">
            <NumberInput value={p.badgeCount} min={0} onChange={(badgeCount) => p.set({ badgeCount: Math.round(badgeCount) })} />
          </Field>
          <Field label="games">
            <NumberInput value={p.gameCount} min={0} onChange={(gameCount) => p.set({ gameCount: Math.round(gameCount) })} />
          </Field>
        </div>
      </div>
    </Panel>
  );
}

function ShowcaseEditor({ selected, setSelected }: { selected: string | null; setSelected: (id: string | null) => void }) {
  const p = useProfile();
  const [kind, setKind] = useState<ShowcaseKind>("workshop");
  const slots = showcaseSlotsForLevel(p.level);
  const used = p.showcases.length;
  const levelSlots = p.showcases.filter((s) => !s.extraSlot).length;
  const cost = p.showcases.reduce((n, s) => n + showcasePointCost(s.tier, s.extraSlot), 0);
  const sel = p.showcases.find((s) => s.id === selected);
  return (
    <Panel n="02" title="showcases" right={<span className={cn("text-[10px]", levelSlots > slots ? "text-warning" : "text-subtle")}>{used} used · {slots} from level</span>}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <Select label="showcase to add" className="flex-1" value={kind} onChange={setKind} options={KIND_OPTIONS} />
          <Button size="sm" onClick={() => setSelected(p.addShowcase({ kind, tier: 1, extraSlot: levelSlots >= slots, images: [], label: kind === "workshop" ? (p.showcases.some((s) => s.kind === "workshop" && s.label === "A") ? "B" : "A") : undefined }))}>
            + add
          </Button>
        </div>
        <ul className="space-y-1">
          {p.showcases.map((s, i) => (
            <li key={s.id} onClick={() => setSelected(s.id)} className={cn("group flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs", selected === s.id ? "border-signal bg-signal-faint" : "border-transparent hover:bg-muted")}>
              <span className="font-hud text-[10px] text-signal">{String(i + 1).padStart(2, "0")}</span>
              <button type="button" aria-pressed={selected === s.id} onClick={(e) => (e.stopPropagation(), setSelected(s.id))} className="min-w-0 flex-1 truncate text-left">
                {SHOWCASES[s.kind].label}
                {s.label ? ` ${s.label}` : ""}
                {SHOWCASES[s.kind].upgradable && s.tier > 1 ? ` · tier ${s.tier}` : ""}
              </button>
              {s.extraSlot && <span className="rounded bg-warning/15 px-1 text-[9px] text-warning">+slot</span>}
              <span className="hidden gap-1 group-focus-within:flex group-hover:flex">
                <button aria-label="move up" onClick={(e) => (e.stopPropagation(), p.moveShowcase(s.id, -1))} className="min-h-6 min-w-6 text-subtle hover:text-foreground">↑</button>
                <button aria-label="move down" onClick={(e) => (e.stopPropagation(), p.moveShowcase(s.id, 1))} className="min-h-6 min-w-6 text-subtle hover:text-foreground">↓</button>
                <button aria-label="remove showcase" onClick={(e) => (e.stopPropagation(), p.removeShowcase(s.id), selected === s.id && setSelected(null))} className="min-h-6 min-w-6 text-subtle hover:text-destructive">✕</button>
              </span>
            </li>
          ))}
        </ul>
        {sel && <ShowcaseDetail s={sel} />}
        <div className="rounded-md border border-border bg-background/50 p-2 text-[11px] text-subtle">
          <div>
            level {p.level} unlocks <b className="text-foreground">{slots}</b> showcase slot{slots === 1 ? "" : "s"} (one per 10 levels)
          </div>
          <div>
            points for this layout: <b className="text-foreground">{cost.toLocaleString()}</b> (upgrades {POINTS.showcaseUpgrade.toLocaleString()}/level, extra slot {POINTS.extraShowcaseSlot.toLocaleString()})
          </div>
          <Link href="/planner/" className="underline decoration-dotted">
            open the planner →
          </Link>
        </div>
      </div>
    </Panel>
  );
}

function ShowcaseDetail({ s }: { s: ProfileShowcase }) {
  const p = useProfile();
  const meta = SHOWCASES[s.kind];
  const labels = SHOWCASE_IMAGE_SLOTS[s.kind]?.(s.tier) ?? [];
  const many = useRef<HTMLInputElement>(null);
  const setImg = (i: number, key: string | null) => {
    const images = [...s.images];
    while (images.length < labels.length) images.push("");
    images[i] = key ?? "";
    p.setShowcase(s.id, { images });
  };
  const fillMany = async (files: FileList | File[]) => {
    const arr = Array.from(files).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const keys: string[] = [];
    for (const f of arr.slice(0, labels.length)) keys.push(await putBlob(f));
    p.setShowcase(s.id, { images: keys });
    toast.success(`Filled ${keys.length} slot${keys.length > 1 ? "s" : ""} (sorted by file name)`);
  };
  return (
    <div className="space-y-2 rounded-md border border-border-strong p-2">
      <div className="flex items-center justify-between">
        <span className="font-hud text-[10px] uppercase tracking-widest text-subtle">{meta.label}</span>
        {MAKER_FOR[s.kind] && (
          <Link href={MAKER_FOR[s.kind]!} className="text-[11px] text-signal-soft hover:underline">
            open maker →
          </Link>
        )}
      </div>
      <p className="text-[11px] text-subtle">{meta.description}</p>
      {meta.upgradable && (
        <Field label="tier" hint={`+${((s.tier - 1) * POINTS.showcaseUpgrade).toLocaleString()} pts`}>
          <Segmented size="xs" value={s.tier} onChange={(tier) => p.setShowcase(s.id, { tier })} options={[1, 2, 3].map((t) => ({ value: t as WorkshopTier, label: String(t) }))} />
        </Field>
      )}
      <Toggle label="bought as extra slot (6,000 pts)" checked={s.extraSlot} onChange={(extraSlot) => p.setShowcase(s.id, { extraSlot })} />
      {(s.kind === "infobox" || s.kind === "guide" || s.kind === "favgame" || s.kind === "group") && (
        <Field label={s.kind === "infobox" ? "box title" : "title"}>
          <TextInput value={s.title ?? ""} onChange={(e) => p.setShowcase(s.id, { title: e.target.value })} />
        </Field>
      )}
      {(s.kind === "infobox" || s.kind === "guide" || s.kind === "trade" || s.kind === "review") && (
        <Field label="text" hint="BBCode">
          <TextArea rows={s.kind === "infobox" ? 6 : 3} value={s.text ?? ""} onChange={(e) => p.setShowcase(s.id, { text: e.target.value })} />
        </Field>
      )}
      {labels.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-subtle">images ({s.images.filter(Boolean).length}/{labels.length})</span>
            <Button size="xs" variant="ghost" onClick={() => many.current?.click()}>
              fill from files…
            </Button>
            <input ref={many} type="file" multiple hidden accept={ACCEPT_ALL} onChange={(e) => (fillMany(e.target.files ?? []), (e.target.value = ""))} />
          </div>
          <div className={cn("grid gap-1", labels.length > 2 ? "grid-cols-1" : "grid-cols-1")}>
            {labels.map((l, i) => (
              <MediaSlot key={l} small label={l} value={s.images[i] || null} onChange={(k) => setImg(i, k)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function RightColumn() {
  const p = useProfile();
  const keys = Object.keys(p.rightCol) as (keyof ProfileData["rightCol"])[];
  return (
    <Panel n="03" title="right column" collapsible defaultOpen={false}>
      <div className="grid grid-cols-2 gap-x-4">
        {keys.map((k) => (
          <Toggle key={k} label={k} checked={p.rightCol[k]} onChange={(v) => p.set({ rightCol: { ...p.rightCol, [k]: v } })} />
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="xs" variant="danger" onClick={() => confirm("Reset the whole profile mock-up?") && p.reset()}>
          reset profile
        </Button>
      </div>
    </Panel>
  );
}

/* ───────────────────────── export ───────────────────────── */

function ExportProfile({ profile, view, duration }: { profile: ProfileData; view: ProfileView; duration: number }) {
  const [secs, setSecs] = useState(8);
  const [fps, setFps] = useState(30);
  const [motion, setMotion] = useState<"still" | "scroll">("scroll");
  const [format, setFormat] = useState<VideoFormat>("mp4");
  const [res, setRes] = useState<"1080" | "720">("1080");
  const [overlay, setOverlay] = useState("");
  const [badge, setBadge] = useState(false);
  const [prog, setProg] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const base = `${slugify(profile.name || "profile")}_profile-preview_${isoDate()}`;

  const png = async () => {
    const m = paintProfile(null, profile, { frame: () => null, size: (k) => (getSource(k) ? { w: getSource(k)!.width, h: getSource(k)!.height } : null) }, { view });
    const c = document.createElement("canvas");
    c.width = m.width;
    c.height = m.height;
    paintProfile(c.getContext("2d")!, profile, await exactAssets(profile, 0), { view });
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    downloadBlob(blob, `${base}.png`);
  };

  const video = async () => {
    const outW = res === "1080" ? 1920 : 1280, outH = res === "1080" ? 1080 : 720;
    const frames = Math.round(secs * fps);
    const page = document.createElement("canvas");
    const m = paintProfile(null, profile, { frame: () => null, size: (k) => (getSource(k) ? { w: getSource(k)!.width, h: getSource(k)!.height } : null) }, { view });
    page.width = m.width;
    page.height = m.height;
    const pctx = page.getContext("2d")!;
    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const octx = out.getContext("2d")!;
    const s = outW / m.width;
    const viewH = outH / s;
    const maxScroll = Math.max(0, m.height - viewH);
    const ac = new AbortController();
    abort.current = ac;
    const jobs = useJobs.getState();
    const id = jobs.start("record profile video");
    setProg(0);
    try {
      const blob = await encodeCanvasVideo({
        canvas: out,
        width: outW,
        height: outH,
        fps,
        frames,
        format,
        signal: ac.signal,
        draw: async (i) => {
          const t = (i / fps) * 1000;
          paintProfile(pctx, profile, await exactAssets(profile, duration ? t % duration : 0), { view, overlay: overlay || badge ? { text: overlay, badge } : null });
          const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
          const k = motion === "scroll" ? ease(Math.min(1, Math.max(0, (i / frames - 0.1) / 0.8))) : 0;
          octx.fillStyle = "#000";
          octx.fillRect(0, 0, outW, outH);
          octx.drawImage(page, 0, k * maxScroll, m.width, Math.min(viewH, m.height), 0, 0, outW, Math.min(viewH, m.height) * s);
        },
        onProgress: (p) => (setProg(p), jobs.update(id, "encoding", p)),
      });
      downloadBlob(blob, `${base}.${format}`);
      toast.success(`Video ready · ${fmtBytes(blob.size)}`);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error(`Recording failed: ${(e as Error).message}`);
    } finally {
      jobs.finish(id);
      setProg(null);
    }
  };

  return (
    <Panel n="04" title="export preview">
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <div className="space-y-2">
          <Button variant="primary" onClick={png}>
            ⤓ png (full page)
          </Button>
          <p className="max-w-48 text-[11px] text-subtle">A full-length screenshot of the mock-up at 1:1.</p>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="motion">
              <Segmented size="xs" value={motion} onChange={setMotion} options={[{ value: "scroll", label: "scroll" }, { value: "still", label: "still" }]} />
            </Field>
            <Field label="format">
              <Segmented size="xs" value={format} onChange={setFormat} options={[{ value: "mp4", label: "mp4" }, { value: "webm", label: "webm" }]} />
            </Field>
            <Field label="size">
              <Segmented size="xs" value={res} onChange={setRes} options={[{ value: "1080", label: "1080p" }, { value: "720", label: "720p" }]} />
            </Field>
            <Field label="fps">
              <Segmented size="xs" value={fps} onChange={setFps} options={[24, 30, 60].map((f) => ({ value: f, label: String(f) }))} />
            </Field>
          </div>
          <Slider label="length" value={secs} min={5} max={20} step={1} onChange={setSecs} format={(v) => `${v}s`} />
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <Field label="overlay text (optional)">
              <TextInput value={overlay} onChange={(e) => setOverlay(e.target.value)} placeholder="e.g. my new profile" />
            </Field>
            <Toggle label="corner badge" checked={badge} onChange={setBadge} />
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={video} disabled={prog !== null}>
              ● record video
            </Button>
            {prog !== null && (
              <>
                <Progress value={prog} className="flex-1" />
                <Button size="xs" variant="danger" onClick={() => abort.current?.abort()}>
                  cancel
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
