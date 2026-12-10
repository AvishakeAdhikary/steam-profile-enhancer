import type { Metadata } from "next";
import Link from "next/link";
import { readFileSync } from "node:fs";
import path from "node:path";
import { GROUPS, TOOLS, TOOL_BY_ID } from "@/lib/tools";
import { homeOg, REPO_URL, SITE_NAME, SITE_URL } from "@/lib/seo";
import { HeroDemo, StepDemo, ToolDemo } from "@/components/home/demos";
import { JsonLd } from "@/components/seo/tool-about";

const DESCRIPTION =
  "Free Steam profile showcase maker. Turn videos, GIFs and images into animated workshop, artwork, featured and guide showcases, cut backgrounds, design with layers and preview your profile. No sign-up, no watermark, nothing uploaded.";

export const metadata: Metadata = {
  title: { absolute: "Steam Profile Enhancer: free animated Steam showcase maker" },
  description: DESCRIPTION,
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: SITE_NAME, url: "./", title: "Steam Profile Enhancer: free animated Steam showcase maker", description: DESCRIPTION, images: [homeOg] },
  twitter: { card: "summary_large_image", title: "Steam Profile Enhancer", description: DESCRIPTION, images: [homeOg.url] },
};

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const FEATURED = ["workshop", "designer", "background", "preview"];

const FAQ: [string, string][] = [
  ["How do I make an animated workshop showcase on Steam?", "Open the Workshop Showcase Studio, drop a video, GIF or image and pick a tier (1, 2 or 3 rows of five). The studio cuts it into 150 px-wide parts with Steam's real gaps, fits each part under 5 MB and hex fixes it. Download the ZIP and upload the files in the numbered order, or let the uploader extension do it for you."],
  ["Why does my GIF stop animating after I upload it to Steam?", "Steam can flatten animated artwork into a single frame. Changing the last byte of the GIF from 0x3B to 0x21 (the \"hex fix\") keeps it animated. Every exporter here does it automatically, and the Hex Fix tool fixes any number of existing files."],
  ["What size should Steam artwork and showcase images be?", "The artwork showcase uses a 506 px main image next to a 100 px side image. Featured artwork is 630 px wide. Each workshop part is 150 px wide. Files must be under 5 MB, and Favorite Guide covers under 2 MB. The tools use these sizes for you."],
  ["Is Steam Profile Enhancer free?", "Yes. There are no daily limits, tokens, sign-ups or watermarks, and the source code is open on GitHub."],
  ["Are my files uploaded anywhere?", "No. Decoding, effects, AI models and encoding all run in your browser, on your GPU when one is available. Projects are saved in your browser's storage. Nothing is sent to a server unless you set up the optional proxy yourself."],
  ["How many showcases can my Steam profile have?", "You get your first showcase slot at level 10 and one more every 10 levels after that, and you can buy extra slots in the Points Shop. The Level & Points planner shows what your level unlocks and the XP to the next slot."],
  ["Can I use a video as a Steam showcase?", "Steam showcases need GIF, PNG or JPG files. Drop an MP4, MOV, WebM or 30+ other formats and the app converts it to GIFs that loop and fit Steam's limits."],
];

function galleryEntries(): { slug: string; title: string; tags: string[] }[] {
  try {
    const idx = JSON.parse(readFileSync(path.join(process.cwd(), "public/gallery/index.json"), "utf8"));
    return idx.entries.slice(0, 5);
  } catch {
    return [];
  }
}

export default function Home() {
  const gallery = galleryEntries();
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description: DESCRIPTION,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Any (runs in a web browser)",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      image: `${SITE_URL}/og/home.jpg`,
      featureList: TOOLS.map((t) => t.title),
      sameAs: [REPO_URL],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];

  return (
    <div className="space-y-20">
      <JsonLd data={ld} />

      {/* ───────── hero ───────── */}
      <section className="grid items-center gap-10 pt-6 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="font-mono text-sm text-signal">&gt; what can i make my steam profile do?</p>
          <h1 className="mt-3 font-extrabold tracking-tight">
            <span className="scanline block text-4xl leading-[1.05] text-glow sm:text-6xl">Steam Profile Enhancer</span>
            <span className="mt-3 block text-xl text-signal-soft sm:text-2xl">The free, animated Steam showcase maker</span>
          </h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Drop a video, GIF or image. It gets sliced for your showcase, fitted under Steam&apos;s 5 MB limit, hex fixed so it stays animated, and previewed on a real profile layout. You download one ZIP with every file named in upload order.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/workshop/" className="glow inline-flex h-11 items-center gap-2 rounded-md border border-signal-solid bg-signal-solid px-5 font-semibold text-on-signal hover:brightness-110">
              Make a workshop showcase →
            </Link>
            <Link href="/preview/" className="inline-flex h-11 items-center rounded-md border border-border-strong px-5 font-semibold hover:bg-muted">
              Preview my profile
            </Link>
            <Link href="/gallery/" className="inline-flex h-11 items-center px-3 text-sm text-muted-foreground underline decoration-dotted underline-offset-4 hover:text-foreground">
              start from a design
            </Link>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-hud text-[11px] uppercase tracking-wider text-subtle">
            <li><span className="text-success">●</span> 100% in your browser</li>
            <li><span className="text-signal">●</span> {TOOLS.length} free tools</li>
            <li><span className="text-signal">●</span> 30+ input formats</li>
            <li><span className="text-signal">●</span> no sign-up · no watermark</li>
          </ul>
        </div>
        <HeroDemo />
      </section>

      {/* ───────── how it works ───────── */}
      <section aria-labelledby="how">
        <SectionTitle id="how" n="00" label="How it works" />
        <ol className="grid gap-4 md:grid-cols-3">
          {([
            [1, "Drop anything", "MP4, MOV, WebM, GIF, PNG, HEIC, PSD and more. Animated stays animated."],
            [2, "Style and slice", "Pick a showcase and tier, add effects or text. Each part is fitted under 5 MB as you go."],
            [3, "Download, upload", "One ZIP in upload order, or send it to the uploader extension to fill Steam's form for you."],
          ] as const).map(([n, t, d]) => (
            <li key={n} className="overflow-hidden rounded-lg border border-border bg-card">
              <StepDemo step={n} />
              <div className="p-4">
                <p className="font-hud text-[10px] uppercase tracking-widest text-signal">step {n}</p>
                <h3 className="mt-1 font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ───────── start here ───────── */}
      <section aria-labelledby="popular">
        <SectionTitle id="popular" n="★" label="Most popular" />
        <div className="grid gap-4 md:grid-cols-2">
          {FEATURED.map((id) => {
            const t = TOOL_BY_ID.get(id)!;
            return (
              <Link key={id} href={t.href} className="group overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-signal/60">
                <ToolDemo id={id} />
                <div className="flex items-start gap-3 p-5">
                  <div className="flex-1">
                    <h3 className="text-lg font-bold group-hover:text-signal">{t.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.desc}</p>
                  </div>
                  <span className="mt-1 text-signal transition-transform group-hover:translate-x-1">→</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ───────── every tool ───────── */}
      {GROUPS.map((g) => (
        <section key={g.id} aria-labelledby={`g-${g.id}`}>
          <SectionTitle id={`g-${g.id}`} n={g.n} label={g.label} />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {TOOLS.filter((t) => t.group === g.id).map((t) => (
              <li key={t.id} className="[content-visibility:auto] [contain-intrinsic-size:auto_300px]">
                <Link href={t.href} className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-signal/60 hover:bg-signal-faint">
                  <ToolDemo id={t.id} />
                  <div className="flex-1 p-4">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold group-hover:text-signal">{t.title}</h3>
                      {t.badge && <span className="ml-auto rounded border border-signal/40 px-1 font-hud text-[9px] uppercase text-signal">{t.badge}</span>}
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t.desc}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* ───────── gallery ───────── */}
      {gallery.length > 0 && (
        <section aria-labelledby="made">
          <SectionTitle id="made" n="✦" label="Made with SPE" />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {gallery.map((e) => (
              <li key={e.slug}>
                <Link href={`/gallery/?q=${encodeURIComponent(e.title)}`} className="group block overflow-hidden rounded-lg border border-border bg-card hover:border-signal/60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${BASE}/home/${e.slug}.webp`} alt={`${e.title}: a Steam showcase design`} width={480} height={269} loading="lazy" className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  <span className="block truncate px-3 py-2 text-sm font-semibold">{e.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">
            Open any design, swap in your picture or name, and export. <Link href="/gallery/" className="text-signal underline-offset-4 hover:underline">Browse the gallery or share yours →</Link>
          </p>
        </section>
      )}

      {/* ───────── why ───────── */}
      <section aria-labelledby="why">
        <SectionTitle id="why" n="✓" label="Why use it" />
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[34rem] text-sm">
            <caption className="sr-only">Steam Profile Enhancer compared with typical showcase sites</caption>
            <thead className="bg-muted/60 font-hud text-[11px] uppercase tracking-wider text-subtle">
              <tr><th scope="col" className="px-4 py-2.5 text-left font-normal"><span className="sr-only">Feature</span></th><th scope="col" className="px-4 py-2.5 text-left font-normal text-signal">Steam Profile Enhancer</th><th scope="col" className="px-4 py-2.5 text-left font-normal">Typical showcase sites</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {[
                ["Price and limits", "Free, unlimited", "Daily limits or paid tokens"],
                ["Watermark or sign-in", "Neither", "Often one or both"],
                ["Fit under 5 MB", "Built into every export", "A separate step"],
                ["Hex fix", "Automatic, any number of files", "Manual, a few at a time"],
                ["Animated sources", "Stay animated everywhere", "Sometimes flattened"],
                ["Your files", "Never leave your device", "Uploaded to a server"],
              ].map(([k, a, b]) => (
                <tr key={k}>
                  <th scope="row" className="px-4 py-2.5 text-left font-semibold">{k}</th>
                  <td className="px-4 py-2.5"><span className="text-success">✓</span> {a}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ───────── faq ───────── */}
      <section aria-labelledby="faq">
        <SectionTitle id="faq" n="?" label="Questions" />
        <div className="grid gap-3 lg:grid-cols-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-lg border border-border bg-card p-4 open:border-signal/40">
              <summary className="flex list-none items-start gap-3 font-semibold [&::-webkit-details-marker]:hidden">
                <span className="mt-0.5 font-hud text-signal transition-transform group-open:rotate-90">›</span>
                <h3 className="flex-1">{q}</h3>
              </summary>
              <p className="mt-2 pl-6 text-sm leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

function SectionTitle({ id, n, label }: { id: string; n: string; label: string }) {
  return (
    <h2 id={id} className="mb-4 flex items-baseline gap-3">
      <span className="font-hud text-xs text-signal" aria-hidden="true">{n}</span>
      <span className="font-hud text-xs uppercase tracking-widest text-subtle">
        <span aria-hidden="true">{"// "}</span>
        {label}
      </span>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </h2>
  );
}
