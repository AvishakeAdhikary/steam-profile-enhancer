"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Field, Modal, PageHeader, Panel, Select, TextArea, TextInput } from "@/components/ui";
import { fmtBytes } from "@/lib/cn";
import { buildSubmission, cleanTags, fetchGallery, galleryUrl, importEntry, issueUrl, LICENSES, matchEntry, PROJECT_TOOLS, submissionProblems, type GalleryEntry } from "@/lib/gallery";
import { listProjects, type ProjectRecord } from "@/lib/idb";
import { TOOL_BY_ID } from "@/lib/tools";
import { downloadBlob } from "@/engine/zip";
import { toast } from "@/store/toasts";

const toolTitle = (id: string) => TOOL_BY_ID.get(id)?.short ?? id;

export function GalleryTool() {
  const router = useRouter();
  const [entries, setEntries] = useState<GalleryEntry[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [tool, setTool] = useState("all");
  const [tag, setTag] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [submit, setSubmit] = useState(false);

  useEffect(() => {
    // links from the homepage pre-fill the search (?q=)
    const pre = new URLSearchParams(window.location.search).get("q");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL after hydration
    if (pre) setQ(pre.slice(0, 60));
    fetchGallery()
      .then(setEntries)
      .catch((e) => setFailed((e as Error).message));
  }, []);

  const tags = useMemo(() => {
    const c = new Map<string, number>();
    entries?.forEach((e) => e.tags.forEach((t) => c.set(t, (c.get(t) ?? 0) + 1)));
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24);
  }, [entries]);
  const tools = useMemo(() => [...new Set(entries?.map((e) => e.tool) ?? [])], [entries]);
  const shown = (entries ?? []).filter((e) => (tool === "all" || e.tool === tool) && (!tag || e.tags.includes(tag)) && matchEntry(e, q));

  const open = async (e: GalleryEntry) => {
    setBusy(e.slug);
    try {
      const p = await importEntry(e);
      const t = TOOL_BY_ID.get(e.tool);
      toast.success(`“${e.title}” added to your library`);
      router.push(`${t?.href ?? "/library/"}?project=${encodeURIComponent(p.id)}`);
    } catch (err) {
      toast.error(`${e.title}: ${(err as Error).message}`);
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader n="06.7" title="Community Gallery" prompt="designs shared by other people, free to remix">
        <Button variant="primary" onClick={() => setSubmit(true)}>
          + share yours
        </Button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="w-72">
          <TextInput type="search" aria-label="search the gallery" placeholder="search: neon, anime, winter…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="w-40">
          <Select label="made with" value={tool} onChange={setTool} options={[{ value: "all", label: "all tools" }, ...tools.map((t) => ({ value: t, label: toolTitle(t) }))]} />
        </div>
        <div role="group" aria-label="filter by tag" className="flex flex-wrap gap-1">
          {tags.map(([t, n]) => (
            <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? null : t)} className={tag === t ? "min-h-6 rounded border border-signal bg-signal-faint px-2 text-[11px] text-foreground" : "min-h-6 rounded border border-border px-2 text-[11px] text-muted-foreground hover:text-foreground"}>
              #{t} <span className="text-subtle">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {failed && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">Couldn&apos;t load the gallery: {failed}</p>}
      {!entries && !failed && <p className="text-sm text-subtle">loading…</p>}
      {entries && (
        <p className="mb-3 font-hud text-[10px] uppercase tracking-wider text-subtle" role="status">
          {shown.length} of {entries.length} designs
        </p>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((e) => (
          <li key={e.slug} className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={galleryUrl(e.preview)} alt={`preview of ${e.title}`} loading="lazy" className="checker aspect-[16/9] w-full object-cover" />
            <div className="flex flex-1 flex-col space-y-2 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="truncate font-semibold">{e.title}</h2>
                <span className="shrink-0 font-hud text-[10px] uppercase text-signal">{toolTitle(e.tool)}</span>
              </div>
              <p className="text-[11px] text-subtle">
                by {e.author} · {e.license === "CC0-1.0" ? "CC0" : "CC BY 4.0"} · {fmtBytes(e.bytes)}
              </p>
              {e.description && <p className="line-clamp-2 text-xs text-muted-foreground">{e.description}</p>}
              <div className="flex flex-wrap gap-1">
                {e.tags.map((t) => (
                  <span key={t} className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">
                    #{t}
                  </span>
                ))}
              </div>
              <div className="mt-auto flex gap-2 pt-1">
                <Button size="sm" variant="primary" disabled={!!busy} onClick={() => open(e)}>
                  {busy === e.slug ? "opening…" : `open in ${toolTitle(e.tool)}`}
                </Button>
                <a href={galleryUrl(e.spe)} download={`${e.slug}.spe`} className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs text-muted-foreground hover:text-foreground">
                  ⤓ .spe
                </a>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {entries && !shown.length && <p className="py-10 text-center text-sm text-subtle">Nothing matches. Try another word or clear the filters.</p>}

      <SubmitDialog open={submit} onClose={() => setSubmit(false)} />
    </div>
  );
}

function SubmitDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [pid, setPid] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [tags, setTags] = useState("");
  const [description, setDescription] = useState("");
  const [license, setLicense] = useState<string>("CC0-1.0");
  const [made, setMade] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    listProjects().then((all) => {
      const ok = all.filter((p) => !p.id.startsWith("autosave:") && (PROJECT_TOOLS as readonly string[]).includes(p.tool));
      setProjects(ok);
      setPid((cur) => cur || ok[0]?.id || "");
    });
  }, [open]);

  const project = projects.find((p) => p.id === pid) ?? null;
  const meta = { title, author, tags: cleanTags(tags), description, license };
  const problems = submissionProblems(meta, project);

  const download = async () => {
    if (!project) return;
    const s = await buildSubmission(meta, project);
    downloadBlob(s.blob, s.name);
    setMade(s.name);
  };

  return (
    <Modal open={open} onClose={onClose} title="share a design" wide>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Field label="project">
            <Select label="project" value={pid} onChange={setPid} options={projects.length ? projects.map((p) => ({ value: p.id, label: `${p.name} · ${toolTitle(p.tool)}` })) : [{ value: "", label: "no projects yet: use “save to library” in a maker" }]} />
          </Field>
          <Field label="title">
            <TextInput value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Neon night" />
          </Field>
          <Field label="your name (shown on the card)">
            <TextInput value={author} maxLength={39} onChange={(e) => setAuthor(e.target.value)} placeholder="a nickname is fine" />
          </Field>
          <Field label="tags" hint={meta.tags.length ? meta.tags.map((t) => `#${t}`).join(" ") : "up to 6"}>
            <TextInput value={tags} onChange={(e) => setTags(e.target.value)} placeholder="anime, purple, rain" />
          </Field>
          <Field label="description">
            <TextArea value={description} maxLength={280} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
          </Field>
          <Field label="licence">
            <Select label="licence" value={license} onChange={setLicense} options={LICENSES} />
          </Field>
        </div>
        <Panel title="how sharing works">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
            <li>Only share work you made, or images you have the right to share. Everything in the project (including your media) becomes public.</li>
            <li>
              <Button size="sm" variant="primary" disabled={problems.length > 0} onClick={download}>
                ⤓ download submission zip
              </Button>
              {made && <span className="ml-2 text-[11px] text-success">✓ {made}</span>}
            </li>
            <li>
              <a href={issueUrl(meta, project?.tool ?? "designer")} target="_blank" rel="noopener noreferrer" className="text-signal-soft hover:underline" aria-disabled={!made}>
                Open the submission form on GitHub ↗
              </a>{" "}
              and drag the zip into it. You need a free GitHub account.
            </li>
            <li>A maintainer checks it. Once approved, it appears here after the next deploy.</li>
          </ol>
          {problems.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-[11px] text-warning">
              {problems.map((p) => (
                <li key={p}>• {p}</li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Modal>
  );
}
