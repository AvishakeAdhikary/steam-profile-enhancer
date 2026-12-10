"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, Panel, Select, TextInput, Toggle } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { queueUpload, STEAM_TYPE_LOCK, type UploadMode } from "@/lib/extension";
import { readDropped, type QueuedFile } from "@/lib/upload-queue";
import { hexFix, isHexFixed } from "@/engine/hexfix";
import { LIMITS } from "@/lib/steam/specs";
import { cn, fmtBytes } from "@/lib/cn";
import { toast } from "@/store/toasts";

const MODES: { value: UploadMode; label: string }[] = [
  { value: "artwork", label: "Artwork" },
  { value: "artwork-long", label: "Artwork (long)" },
  { value: "workshop", label: "Workshop item" },
  { value: "screenshot", label: "Screenshot" },
];

type Row = QueuedFile & { title: string; on: boolean };

function Thumb({ f }: { f: QueuedFile }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([f.bytes as BlobPart], { type: f.type })), [f]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
  return <img src={url} alt="" className="h-10 w-10 shrink-0 rounded bg-black object-contain" />;
}

/**
 * Queue files you already have: SPE kit zips (opened, kept in upload order) or loose GIF/PNG/JPG.
 * Each file can be reordered, retitled, switched to another upload route or left out.
 */
export function UploadQueuePanel({ installed }: { installed: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [label, setLabel] = useState("my showcase");
  const [fix, setFix] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);

  const add = async (files: File[]) => {
    const { items, skipped } = await readDropped(files);
    setSkipped(skipped);
    if (!items.length) return toast.warn("No GIF, PNG or JPG files found in that drop.");
    const zipName = files.find((f) => /\.zip$/i.test(f.name))?.name.replace(/_steam-kit.*$|\.zip$/i, "");
    if (zipName && !rows.length) setLabel(zipName);
    setRows((old) => {
      const base = old.length;
      return [
        ...old,
        ...items.map((it, i) => ({ ...it, on: it.mode !== null, title: `${zipName || label} · ${it.showcase} ${String(base + i + 1).padStart(2, "0")}`.slice(0, 128) })),
      ];
    });
  };
  const up = (key: string, p: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const n = [...r];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const chosen = rows.filter((r) => r.on && r.mode);
  const problems = chosen.flatMap((r) => [
    r.bytes.length > LIMITS.uploadBytes ? `${r.name} is ${fmtBytes(r.bytes.length)}; Steam refuses files over ${fmtBytes(LIMITS.uploadBytes)}.` : null,
    !r.title.trim() ? `${r.name} needs a title.` : null,
  ]).filter(Boolean) as string[];
  const unfixed = chosen.filter((r) => r.type === "image/gif" && !isHexFixed(r.bytes)).length;
  const locked = chosen.filter((r) => STEAM_TYPE_LOCK.modes.includes(r.mode!)).length;

  const send = async () => {
    try {
      setBusy("sending…");
      const items = chosen.map((r, i) => {
        const bytes = fix && r.type === "image/gif" ? hexFix(r.bytes).bytes : r.bytes;
        return { order: i + 1, name: r.name, title: r.title.trim().slice(0, 128), mode: r.mode!, data: new Blob([bytes as BlobPart], { type: r.type }) };
      });
      const n = await queueUpload({ label: label.trim() || "SPE upload", items }, (d, t) => setBusy(`${d}/${t}`));
      toast.success(`${n} file${n === 1 ? "" : "s"} queued. Steam's upload page is opening in a new tab.`);
    } catch (e) {
      toast.error(`uploader: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel n="F" title="queue files you already have" className="mt-5">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Drop the <b className="text-foreground">.zip</b> an SPE tool gave you (it&apos;s opened and kept in upload order), or any GIF, PNG or JPG files. Check the list, then send it to the extension.
        </p>
        <Dropzone multiple global={false} accept=".zip,application/zip,image/gif,image/png,image/jpeg" onFiles={add} label="drop a kit .zip or images, or click to choose" compact={rows.length > 0} />
        {skipped.length > 0 && (
          <details className="text-[11px] text-subtle">
            <summary>
              {skipped.length} file{skipped.length === 1 ? "" : "s"} left out
            </summary>
            <ul className="list-disc pl-5">
              {skipped.slice(0, 30).map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>
        )}
        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1">
                <span className="block font-hud text-[10px] uppercase tracking-wider text-subtle">queue name</span>
                <TextInput value={label} onChange={(e) => setLabel(e.target.value)} className="w-56" />
              </label>
              <div className="w-64">
                <Toggle label={`hex-fix GIFs so they stay animated${unfixed ? ` (${unfixed} need it)` : ""}`} checked={fix} onChange={setFix} />
              </div>
              <Button size="xs" variant="ghost" onClick={() => (setRows([]), setSkipped([]))}>
                clear list
              </Button>
            </div>
            <ol className="divide-y divide-border rounded-md border border-border" aria-label="files to upload, in order">
              {rows.map((r, i) => (
                <li key={r.key} className={cn("flex flex-wrap items-center gap-2 p-2 text-xs", !r.on && "opacity-50")}>
                  <input type="checkbox" checked={r.on} disabled={!r.mode} onChange={(e) => up(r.key, { on: e.target.checked })} aria-label={`upload ${r.name}`} className="accent-[var(--signal)]" />
                  <span className="w-6 text-right font-hud tabular-nums text-subtle">{String(i + 1).padStart(2, "0")}</span>
                  <Thumb f={r} />
                  <div className="min-w-40 flex-1">
                    <div className="truncate text-foreground" title={r.path}>
                      {r.name}
                    </div>
                    <div className={cn("text-[10px]", r.bytes.length > LIMITS.uploadBytes ? "text-destructive" : "text-subtle")}>
                      {r.width}×{r.height} · {fmtBytes(r.bytes.length)}
                      {!r.mode && " · can't go through Steam's artwork page (guide covers go on the guide's edit page)"}
                    </div>
                  </div>
                  <TextInput aria-label={`title for ${r.name}`} value={r.title} maxLength={128} onChange={(e) => up(r.key, { title: e.target.value })} className="h-8 w-56" />
                  {r.mode && <Select label={`upload as, for ${r.name}`} value={r.mode} onChange={(mode) => up(r.key, { mode })} options={MODES} className="w-40" />}
                  <div className="flex gap-1">
                    <Button size="xs" variant="ghost" aria-label={`move ${r.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑
                    </Button>
                    <Button size="xs" variant="ghost" aria-label={`move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                      ↓
                    </Button>
                    <Button size="xs" variant="ghost" aria-label={`remove ${r.name}`} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}>
                      ✕
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            {locked > 0 && (
              <p role="note" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
                {STEAM_TYPE_LOCK.message(locked)}
              </p>
            )}
            {problems.length > 0 && (
              <ul role="alert" className="list-disc pl-5 text-[11px] text-destructive">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <div className="flex items-center gap-3">
              <Button onClick={send} disabled={!installed || !chosen.length || problems.length > 0 || !!busy}>
                {busy ? `⇪ ${busy}` : `⇪ send ${chosen.length} file${chosen.length === 1 ? "" : "s"} to the uploader`}
              </Button>
              {!installed && <span className="text-[11px] text-subtle">Install the extension first (steps above), then reload this page.</span>}
            </div>
          </>
        )}
      </div>
    </Panel>
  );
}
