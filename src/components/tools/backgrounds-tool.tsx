"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { fetchShop, proxyFile, type ShopItem } from "@/lib/proxy";
import { useSettings } from "@/store/settings";
import { useProfile } from "@/store/profile";
import { putBlob } from "@/lib/idb";
import { Button, PageHeader, Panel, Segmented, TextInput } from "@/components/ui";
import { toast } from "@/store/toasts";
import { cn } from "@/lib/cn";

type TypeFilter = "all" | "static" | "animated";

/** Thumbnails come from the Steam CDN; plain <img> tags need no CORS. */
function Card({ it, proxy }: { it: ShopItem; proxy: string }) {
  const [hover, setHover] = useState(false);
  const [busy, setBusy] = useState(false);
  const full = it.animated ? (it.mp4 ?? it.webm) : it.image;
  const toProfile = async () => {
    if (!full) return;
    setBusy(true);
    try {
      const key = await putBlob(await proxyFile(proxy, full));
      useProfile.getState().set({ background: key, backgroundIsVideo: it.animated });
      toast.success(`“${it.name}” set as preview background`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const q = full ? `?src=${encodeURIComponent(full)}` : "";
  return (
    <li className="group overflow-hidden rounded-lg border border-border bg-card" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="relative aspect-video bg-black">
        {hover && it.animated && it.webm ? (
          <video src={it.webm} muted autoPlay loop playsInline className="h-full w-full object-cover" />
        ) : (
          it.thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.thumb} alt={it.name} loading="lazy" className="h-full w-full object-cover" />
          )
        )}
        {it.animated && <span className="absolute left-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-hud text-[9px] text-signal-pale">ANIMATED</span>}
      </div>
      <div className="space-y-1.5 p-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-xs">{it.name}</span>
          <span className="shrink-0 font-hud text-[10px] text-subtle">{it.cost.toLocaleString()} pts</span>
        </div>
        <div className="flex flex-wrap gap-1">
          <Link href={`/background/${q}`} className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:border-signal">
            cut for showcases
          </Link>
          <Link href={`/designer/${q}`} className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:border-signal">
            designer
          </Link>
          <button disabled={busy} onClick={toProfile} className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:border-signal disabled:opacity-50">
            {busy ? "…" : "→ preview"}
          </button>
          <a href={`https://store.steampowered.com/points/shop/app/${it.appid}`} target="_blank" rel="noreferrer" className="rounded px-1.5 py-0.5 text-[10px] text-subtle hover:text-foreground">
            shop ↗
          </a>
        </div>
      </div>
    </li>
  );
}

export function BackgroundsTool() {
  const proxy = useSettings((s) => s.proxyUrl);
  const [q, setQ] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [sort, setSort] = useState<"popular" | "new">("popular");
  const [items, setItems] = useState<ShopItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (cursor?: string) => {
      if (!proxy) return;
      setBusy(true);
      try {
        const r = await fetchShop(proxy, { q, type, cursor, sort });
        setItems((old) => (cursor ? [...old, ...r.items] : r.items));
        setNext(r.next);
      } catch (e) {
        toast.error((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [proxy, q, type, sort],
  );

  useEffect(() => {
    const t = setTimeout(() => load(), 350);
    return () => clearTimeout(t);
    // search as you type (debounced); filters reload
  }, [load]);

  if (!proxy)
    return (
      <div>
        <PageHeader n="06.3" title="Backgrounds" prompt="browse Points Shop backgrounds" />
        <Panel n="!" title="proxy needed">
          <p className="text-sm text-muted-foreground">
            Steam&apos;s shop data isn&apos;t readable from a static site directly. Deploy the small optional proxy (see <code>proxy/README.md</code>) and paste its URL in{" "}
            <Link href="/settings/" className="text-signal-soft underline">
              settings
            </Link>
            . Everything else in SPE works without it. You can still drop any background file into the{" "}
            <Link href="/background/" className="text-signal-soft underline">
              background cutter
            </Link>
            .
          </p>
        </Panel>
      </div>
    );

  return (
    <div>
      <PageHeader n="06.3" title="Backgrounds" prompt="browse Points Shop backgrounds, then cut or design with them" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <TextInput className="w-72" placeholder="search name or game…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Segmented size="xs" value={type} onChange={setType} options={[{ value: "all", label: "all" }, { value: "static", label: "static" }, { value: "animated", label: "animated" }]} />
        <Segmented size="xs" value={sort} onChange={setSort} options={[{ value: "popular", label: "popular" }, { value: "new", label: "newest" }]} />
        {busy && <span className="font-hud text-[10px] text-subtle">loading…</span>}
      </div>
      <ul className={cn("grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4", busy && !items.length && "opacity-50")}>
        {items.map((it) => (
          <Card key={it.id} it={it} proxy={proxy} />
        ))}
      </ul>
      {!busy && !items.length && <p className="text-sm text-subtle">No backgrounds found.</p>}
      {next && (
        <div className="mt-4 flex justify-center">
          <Button disabled={busy} onClick={() => load(next)}>
            load more
          </Button>
        </div>
      )}
    </div>
  );
}
