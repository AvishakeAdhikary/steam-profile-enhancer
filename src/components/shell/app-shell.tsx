"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { GROUPS, TOOLS, type ToolDef } from "@/lib/tools";
import { cn } from "@/lib/cn";
import { useSettings } from "@/store/settings";
import { useCaps } from "@/store/caps";
import { useJobs } from "@/store/jobs";
import { toast, useToasts } from "@/store/toasts";
import { Dot, Kbd, Modal, useDialog } from "@/components/ui";
import { Terminal } from "./terminal";
import { BootSequence } from "./boot";

export function AppShell({ children }: { children: ReactNode }) {
  const theme = useSettings((s) => s.theme);
  const enginePref = useSettings((s) => s.engine);
  const init = useCaps((s) => s.init);
  const [palette, setPalette] = useState(false);
  const [term, setTerm] = useState(false);
  const [keys, setKeys] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme === "phosphor" ? "phosphor" : "";
  }, [theme]);

  useEffect(() => {
    init(enginePref);
    // register the offline service worker (static export only)
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sw.js`).catch(() => {});
    }
  }, [init, enginePref]);

  // last line of defence: explain out-of-memory crashes instead of failing silently
  useEffect(() => {
    const oom = (reason: unknown) => {
      const m = reason instanceof Error ? reason.message : String(reason ?? "");
      if (reason instanceof RangeError || /allocation failed|out of memory|bad_alloc/i.test(m)) {
        toast.error("Ran out of memory. Try a shorter clip, a smaller output size, or close other tabs, then try again.");
        return true;
      }
      return false;
    };
    const onRej = (e: PromiseRejectionEvent) => void (oom(e.reason) && e.preventDefault());
    const onErr = (e: ErrorEvent) => void oom(e.error ?? e.message);
    window.addEventListener("unhandledrejection", onRej);
    window.addEventListener("error", onErr);
    return () => {
      window.removeEventListener("unhandledrejection", onRej);
      window.removeEventListener("error", onErr);
    };
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      } else if (!typing && (e.key === "`" || e.key === "~")) {
        e.preventDefault();
        setTerm((p) => !p);
      } else if (!typing && e.key === "?") {
        e.preventDefault();
        setKeys((p) => !p);
      } else if (!typing && e.key === "/") {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  return (
    <div className="bg-grid flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-[90] rounded-md bg-signal-solid px-3 py-2 text-sm text-on-signal focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        skip to content
      </a>
      <BootSequence />
      <Header onSearch={() => setPalette(true)} onTerminal={() => setTerm((t) => !t)} onKeys={() => setKeys(true)} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1600px] flex-1 px-4 pb-16 pt-6 outline-none md:px-6">
        {children}
      </main>
      <Ticker />
      <KeyboardHelp open={keys} onClose={() => setKeys(false)} />
      {palette && <CommandPalette onClose={() => setPalette(false)} onTerminal={() => (setPalette(false), setTerm(true))} />}
      {term && <Terminal onClose={() => setTerm(false)} />}
      <Toasts />
    </div>
  );
}

function Header({ onSearch, onTerminal, onKeys }: { onSearch: () => void; onTerminal: () => void; onKeys: () => void }) {
  const path = usePathname();
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const caps = useCaps((s) => s.caps);
  const [open, setOpen] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    setOpen(null);
    setMobile(false);
  }, [path]);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-1 font-mono text-[15px] font-extrabold tracking-tight">
          <span className="text-signal">~/</span>
          <span>spe</span>
          <span className="ml-1 hidden font-hud text-[10px] font-normal text-subtle sm:inline">steam profile enhancer</span>
        </Link>
        <nav className="ml-4 hidden items-center gap-0.5 lg:flex" onMouseLeave={() => setOpen(null)}>
          {GROUPS.map((g) => {
            const tools = TOOLS.filter((t) => t.group === g.id);
            const active = tools.some((t) => path?.startsWith(t.href.replace(/\/$/, "")));
            return (
              <div key={g.id} className="relative" onMouseEnter={() => setOpen(g.id)}>
                <button onClick={() => setOpen(open === g.id ? null : g.id)} className={cn("rounded-md px-2.5 py-1.5 font-mono text-[13px] transition-colors", active ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {active && <span className="text-signal">&gt; </span>}
                  {g.label.split(" ")[0]}
                </button>
                {open === g.id && (
                  <div className="absolute left-0 top-full z-50 w-80 pt-2">
                    <div className="rounded-lg border border-border-strong bg-popover p-1.5 shadow-2xl [animation:modal-in_.12s_ease-out]">
                      <p className="px-2 py-1 font-hud text-[10px] uppercase tracking-widest text-subtle">
                        {g.n} {"//"} {g.label}
                      </p>
                      {tools.map((t) => (
                        <Link key={t.id} href={t.href} className={cn("block rounded-md px-2 py-1.5 hover:bg-muted", path?.startsWith(t.href.replace(/\/$/, "")) && "bg-signal-faint")}>
                          <span className="flex items-center gap-2 text-sm">
                            {t.title}
                            {t.badge && <span className="rounded border border-signal/40 px-1 font-hud text-[9px] uppercase text-signal">{t.badge}</span>}
                          </span>
                          <span className="line-clamp-1 text-xs text-subtle">{t.desc}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={onSearch} className="hidden h-9 items-center gap-2 rounded-md border border-border px-2.5 text-xs text-subtle hover:text-foreground sm:flex" title="search tools (Ctrl+K)">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            search <Kbd>⌘K</Kbd>
          </button>
          <button onClick={onKeys} title="keyboard shortcuts (?)" aria-label="keyboard shortcuts" className="hidden h-9 w-9 items-center justify-center rounded-md border border-border font-mono text-xs text-subtle hover:text-foreground sm:flex">
            ?
          </button>
          <button onClick={onTerminal} title="terminal (~)" aria-label="open terminal" className="hidden h-9 w-9 items-center justify-center rounded-md border border-border font-mono text-xs text-subtle hover:text-foreground sm:flex">
            &gt;_
          </button>
          <Link href="/settings/" title={caps ? `${caps.engine.toUpperCase()} · ${caps.reason}` : "probing…"} className="flex h-9 items-center gap-1.5 rounded-md border border-border px-2.5 font-hud text-[10px] uppercase tracking-wider text-muted-foreground hover:text-foreground">
            <Dot color={caps?.engine === "gpu" ? "var(--success)" : caps ? "var(--warning)" : "var(--subtle-foreground)"} />
            {caps ? caps.engine : "…"}
          </Link>
          <button
            onClick={() => set({ theme: theme === "signal" ? "phosphor" : "signal" })}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-border"
            title="toggle theme (signal / phosphor)"
            aria-label="toggle theme"
          >
            <span className="h-3 w-3 rounded-full bg-signal shadow-[0_0_10px_var(--signal)]" />
          </button>
          <button className="flex h-9 w-9 items-center justify-center rounded-md border border-border lg:hidden" onClick={() => setMobile((m) => !m)} aria-label="menu">
            ☰
          </button>
        </div>
      </div>
      {mobile && (
        <div className="max-h-[75vh] overflow-auto border-t border-border bg-popover p-3 lg:hidden">
          {GROUPS.map((g) => (
            <div key={g.id} className="mb-3">
              <p className="mb-1 font-hud text-[10px] uppercase tracking-widest text-subtle">
                {g.n} {"//"} {g.label}
              </p>
              <div className="grid grid-cols-2 gap-1">
                {TOOLS.filter((t) => t.group === g.id).map((t) => (
                  <Link key={t.id} href={t.href} className="rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                    {t.short}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </header>
  );
}

function score(t: ToolDef, q: string): number {
  if (!q) return 1;
  const hay = `${t.title} ${t.short} ${t.keywords} ${t.desc}`.toLowerCase();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  let s = 0;
  for (const w of words) {
    if (t.title.toLowerCase().startsWith(w)) s += 5;
    else if (t.title.toLowerCase().includes(w)) s += 3;
    else if (hay.includes(w)) s += 1;
    else return 0;
  }
  return s;
}

function CommandPalette({ onClose, onTerminal }: { onClose: () => void; onTerminal: () => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const router = useRouter();
  const set = useSettings((s) => s.set);
  const theme = useSettings((s) => s.theme);
  const inp = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useDialog(box, true, onClose);
  type Item = { key: string; label: string; sub: string; run: () => void };
  const items: Item[] = useMemo(() => {
    const tools = TOOLS.map((t) => ({ t, s: score(t, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map(({ t }) => ({ key: t.id, label: t.title, sub: t.desc, run: () => router.push(t.href) }));
    const actions: Item[] = [
      { key: "theme", label: `Theme → ${theme === "signal" ? "phosphor" : "signal"}`, sub: "toggle accent colour", run: () => set({ theme: theme === "signal" ? "phosphor" : "signal" }) },
      { key: "engine-gpu", label: "Engine → GPU", sub: "force WebGL2 shaders", run: () => set({ engine: "gpu" }) },
      { key: "engine-cpu", label: "Engine → CPU", sub: "force CPU processing", run: () => set({ engine: "cpu" }) },
      { key: "engine-auto", label: "Engine → auto", sub: "detect from device", run: () => set({ engine: "auto" }) },
      { key: "terminal", label: "Open terminal", sub: "power commands (~)", run: onTerminal },
    ].filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase()));
    return [...tools, ...actions];
  }, [q, router, set, theme, onTerminal]);
  const pick = (it?: Item) => {
    if (!it) return;
    it.run();
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="command palette" onMouseDown={(e) => e.stopPropagation()} className="w-full max-w-xl overflow-hidden rounded-lg border border-border-strong bg-popover shadow-2xl [animation:modal-in_.15s_ease-out]">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <span className="text-signal" aria-hidden>
            &gt;
          </span>
          <input
            ref={inp}
            role="combobox"
            aria-label="search tools and actions"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={items[i] ? `palette-${items[i].key}` : undefined}
            aria-autocomplete="list"
            value={q}
            onChange={(e) => (setQ(e.target.value), setI(0))}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") (e.preventDefault(), setI((x) => Math.min(items.length - 1, x + 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setI((x) => Math.max(0, x - 1)));
              else if (e.key === "Enter") pick(items[i]);
            }}
            placeholder="search tools & actions…"
            className="h-12 flex-1 bg-transparent font-mono text-sm outline-none placeholder:text-subtle"
          />
          <Kbd>esc</Kbd>
        </div>
        <ul id="palette-list" role="listbox" aria-label="results" className="max-h-[50vh] overflow-auto p-1.5">
          {items.map((it, k) => (
            <li key={it.key} id={`palette-${it.key}`} role="option" aria-selected={k === i} onMouseEnter={() => setI(k)} onClick={() => pick(it)} className={cn("w-full cursor-pointer rounded-md px-3 py-2 text-left", k === i ? "bg-signal-faint" : "")}>
              <div className="flex items-center gap-2 text-sm">
                {k === i && (
                  <span className="text-signal" aria-hidden>
                    &gt;
                  </span>
                )}
                {it.label}
              </div>
              <div className="line-clamp-1 text-xs text-subtle">{it.sub}</div>
            </li>
          ))}
          {!items.length && (
            <li className="p-4 text-center text-sm text-subtle" role="option" aria-selected="false" aria-disabled="true">
              no match
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function Ticker() {
  const caps = useCaps((s) => s.caps);
  const jobs = useJobs((s) => s.jobs);
  const items = [
    caps ? `engine: ${caps.engine} (${caps.reason})` : "engine: probing…",
    caps ? `gpu: ${caps.gpuName.slice(0, 48)}` : "",
    caps ? `workers: ${caps.workers} · cores: ${caps.cores}${caps.memoryGB ? ` · ram ≥ ${caps.memoryGB} GB` : ""}` : "",
    caps ? `webcodecs: ${caps.webcodecs ? "✓" : "✗"} · imagedecoder: ${caps.imageDecoder ? "✓" : "✗"}` : "",
    "100% local — your files never leave this browser",
    "press ⌘K to jump to any tool · press ~ for the terminal",
    "steam limit: 5 MB per file · gifs end in 0x21 automatically",
  ].filter(Boolean);
  return (
    <footer className="fixed inset-x-0 bottom-0 z-30 h-8 overflow-hidden border-t border-border bg-background/90 backdrop-blur">
      <div className="flex h-full items-center">
        {jobs.length > 0 && (
          <div className="z-10 flex h-full shrink-0 items-center gap-2 border-r border-border bg-background px-3 font-hud text-[10px] uppercase tracking-wider text-signal-pale">
            <Dot pulse />
            {jobs[0].label} · {jobs[0].stage} {Math.round(jobs[0].progress * 100)}%{jobs.length > 1 ? ` (+${jobs.length - 1})` : ""}
          </div>
        )}
        <div className="flex min-w-max animate-ticker gap-10 whitespace-nowrap pl-4 font-hud text-[10px] tracking-wider text-subtle hover:[animation-play-state:paused]">
          {[...items, ...items].map((t, i) => (
            <span key={i} className="flex items-center gap-2" aria-hidden={i >= items.length || undefined}>
              <span className="text-signal" aria-hidden>
                ●
              </span>
              {t}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}

function Toasts() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="fixed bottom-12 right-4 z-[70] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={cn(
            "rounded-lg border bg-popover px-3 py-2 text-left font-mono text-xs shadow-xl [animation:toast-in_.2s_ease-out]",
            t.kind === "error" && "border-destructive/60 text-signal-pale",
            t.kind === "success" && "border-success/50",
            t.kind === "warn" && "border-warning/50",
            t.kind === "info" && "border-border-strong",
          )}
        >
          <span className="sr-only">{t.kind === "error" ? "Error: " : t.kind === "warn" ? "Warning: " : ""}</span>
          <span aria-hidden className={cn("mr-1", t.kind === "error" ? "text-destructive" : t.kind === "success" ? "text-success" : t.kind === "warn" ? "text-warning" : "text-signal")}>●</span>
          {t.text}
        </button>
      ))}
    </div>
  );
}

const SHORTCUTS: { group: string; keys: [string, string][] }[] = [
  {
    group: "anywhere",
    keys: [
      ["Ctrl+K  or  /", "search tools and actions"],
      ["?", "this list"],
      ["~", "terminal (engine, budget, dither, hex fix…)"],
      ["Tab", "first press: skip to content"],
      ["Ctrl+V", "paste an image or file into the open tool"],
    ],
  },
  {
    group: "editors (canvas focused)",
    keys: [
      ["Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y", "undo / redo"],
      ["Space", "play / pause"],
      ["Arrow keys (Shift = 10 px)", "nudge the selected layer"],
      ["Ctrl / Alt / Shift + wheel", "scale the selected layer"],
      ["Ctrl+D", "duplicate layer"],
      ["Delete", "remove layer"],
    ],
  },
  {
    group: "dialogs",
    keys: [
      ["Esc", "close"],
      ["↑ ↓ Enter", "move and pick in the search list"],
    ],
  },
];

function KeyboardHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="keyboard shortcuts">
      <div className="space-y-4">
        {SHORTCUTS.map((g) => (
          <section key={g.group}>
            <h3 className="mb-1.5 font-hud text-[10px] uppercase tracking-wider text-subtle">{g.group}</h3>
            <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3 gap-y-1.5 text-[12px]">
              {g.keys.map(([k, d]) => (
                <div key={k} className="contents">
                  <dt>
                    <Kbd>{k}</Kbd>
                  </dt>
                  <dd className="text-muted-foreground">{d}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
