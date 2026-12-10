"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { blobUrl, deleteProject, listProjects, saveProject, type ProjectRecord } from "@/lib/idb";
import { exportSpe, importSpe } from "@/lib/spe-file";
import { TOOL_BY_ID } from "@/lib/tools";
import { downloadBlob } from "@/engine/zip";
import { isoDate, slugify } from "@/lib/steam/naming";
import { Button, Empty, PageHeader, Segmented, TextInput } from "@/components/ui";
import { Dropzone } from "@/components/ui/dropzone";
import { toast } from "@/store/toasts";
import { cn } from "@/lib/cn";

function Thumb({ k }: { k?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (k) void blobUrl(k).then(setUrl);
  }, [k]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <span className="font-hud text-[10px] text-subtle">no preview</span>;
}

export function LibraryTool() {
  const [items, setItems] = useState<ProjectRecord[] | null>(null);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [showAuto, setShowAuto] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => void listProjects().then(setItems), []);
  useEffect(refresh, [refresh]);

  const visible = (items ?? []).filter((p) => (showAuto || !p.id.startsWith("autosave:")) && (filter === "all" || p.tool === filter) && p.name.toLowerCase().includes(q.toLowerCase()));
  const tools = [...new Set((items ?? []).map((p) => p.tool))];

  const importFiles = async (files: File[]) => {
    for (const f of files) {
      try {
        const p = await importSpe(f);
        toast.success(`Imported “${p.name}”`);
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      }
    }
    refresh();
  };

  return (
    <div>
      <PageHeader n="06.1" title="Library" prompt="projects saved in this browser">
        <Button size="sm" onClick={() => fileRef.current?.click()}>
          import .spe
        </Button>
        <input ref={fileRef} type="file" hidden multiple accept=".spe,application/zip" onChange={(e) => (importFiles(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <TextInput className="w-56" placeholder="search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Segmented size="xs" value={filter} onChange={setFilter} options={[{ value: "all", label: "all" }, ...tools.map((t) => ({ value: t, label: TOOL_BY_ID.get(t)?.short ?? t }))]} />
        <label className="ml-auto flex items-center gap-2 text-[11px] text-subtle">
          <input type="checkbox" checked={showAuto} onChange={(e) => setShowAuto(e.target.checked)} /> show autosaves
        </label>
      </div>
      {items === null ? (
        <p className="text-subtle">loading…</p>
      ) : !visible.length ? (
        <Dropzone onFiles={importFiles} multiple global={false} accept=".spe,application/zip" label="drop .spe project files here">
          <Empty title="no projects yet">
            Use “save to library” in any maker, or drop .spe files here. Each tool also autosaves its last session.
          </Empty>
        </Dropzone>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((p) => {
            const tool = TOOL_BY_ID.get(p.tool);
            const href = tool ? `${tool.href}?project=${encodeURIComponent(p.id)}` : "#";
            return (
              <li key={p.id} className={cn("group overflow-hidden rounded-lg border border-border bg-card", p.id.startsWith("autosave:") && "opacity-80")}>
                <Link href={href} className="checker flex h-36 items-center justify-center">
                  <Thumb k={p.thumb} />
                </Link>
                <div className="space-y-1 p-2.5">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                    <span className="font-hud text-[9px] uppercase text-signal-soft">{tool?.short ?? p.tool}</span>
                  </div>
                  <div className="text-[10px] text-subtle">
                    {new Date(p.updatedAt).toLocaleString()} · {Object.keys(p.media).length} media
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Link href={href}>
                      <Button size="xs" variant="primary">
                        open
                      </Button>
                    </Link>
                    <Button
                      size="xs"
                      onClick={async () => {
                        downloadBlob(await exportSpe(p), `${slugify(p.name)}_${p.tool}_${isoDate()}.spe`);
                      }}
                    >
                      ⤓ .spe
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        await saveProject({ ...p, id: `p_${Date.now().toString(36)}`, name: `${p.name} copy`, createdAt: Date.now(), updatedAt: Date.now() });
                        refresh();
                      }}
                    >
                      duplicate
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={async () => {
                        const name = prompt("Rename project", p.name);
                        if (name) {
                          await saveProject({ ...p, name, updatedAt: Date.now() });
                          refresh();
                        }
                      }}
                    >
                      rename
                    </Button>
                    <Button
                      size="xs"
                      variant="danger"
                      onClick={async () => {
                        if (!confirm(`Delete “${p.name}”?`)) return;
                        await deleteProject(p.id);
                        refresh();
                      }}
                    >
                      delete
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
