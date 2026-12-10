import Link from "next/link";
import { GROUPS, TOOLS } from "@/lib/tools";

export default function Home() {
  return (
    <div className="space-y-12">
      <section className="pt-6">
        <p className="font-mono text-sm text-signal">&gt; what can i make my steam profile do?</p>
        <h1 className="scanline mt-3 text-4xl font-extrabold leading-[1.05] tracking-tight text-glow sm:text-6xl">
          Steam Profile
          <br />
          Enhancer
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-signal-soft">Every showcase tool in one place. Free, unlimited, no watermark.</p>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Drop a video, GIF or image. The app slices it, styles it and fits it under Steam&apos;s 5 MB limit, then previews it on a real profile layout. You get a ZIP with every file named in upload order. Everything runs locally, on your GPU when one is available and on the CPU when it isn&apos;t.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/workshop/" className="glow inline-flex h-11 items-center gap-2 rounded-md border border-signal-solid bg-signal px-5 font-semibold text-on-signal hover:bg-signal-soft">
            Make a workshop showcase →
          </Link>
          <Link href="/preview/" className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 font-semibold hover:bg-muted">
            Preview my profile
          </Link>
          <Link href="/designer/" className="inline-flex h-11 items-center px-3 text-sm text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground">
            open the designer
          </Link>
        </div>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-hud text-[11px] uppercase tracking-wider text-subtle">
          <span><span className="text-success">●</span> 100% local</span>
          <span><span className="text-signal">●</span> {TOOLS.length} tools</span>
          <span><span className="text-signal">●</span> 30+ input formats</span>
          <span><span className="text-signal">●</span> tiers 1–3 · 2 workshop showcases</span>
          <span><span className="text-signal">●</span> auto-fit ≤ 5 MB + hex fix</span>
        </div>
      </section>

      {GROUPS.map((g) => (
        <section key={g.id}>
          <h2 className="mb-4 flex items-baseline gap-3">
            <span className="font-hud text-xs text-signal">{g.n}</span>
            <span className="font-hud text-xs uppercase tracking-widest text-subtle">{"// "}{g.label}</span>
            <span className="h-px flex-1 bg-border" />
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {TOOLS.filter((t) => t.group === g.id).map((t) => (
              <Link key={t.id} href={t.href} className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-signal/60 hover:bg-signal-faint">
                <div className="flex items-center gap-2">
                  <span className="text-signal opacity-0 transition-opacity group-hover:opacity-100">&gt;</span>
                  <h3 className="font-semibold">{t.title}</h3>
                  {t.badge && <span className="ml-auto rounded border border-signal/40 px-1 font-hud text-[9px] uppercase text-signal">{t.badge}</span>}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.desc}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["Better than the rest", "There are no daily limits, tokens, sign-ups or watermarks. Auto-fit to 5 MB is built into every exporter. Batch hex fix has no cap, and animated sources stay animated everywhere."],
          ["Built on real Steam measurements", "Slices follow Steam's own CSS: 632 px containers, 122.4 px workshop cells and 4 px gaps. Images flow cleanly across the gaps, and the preview matches the live profile."],
          ["Your files stay yours", "Decoding, effects and encoding all run in your browser. Projects are saved locally in IndexedDB. Export a .spe file to back them up or share them."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-lg border border-border bg-card p-4">
            <p className="font-hud text-[10px] uppercase tracking-widest text-signal">{"// "}{t}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
