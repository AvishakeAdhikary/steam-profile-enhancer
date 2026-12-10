"use client";
import { useState } from "react";
import Link from "next/link";
import { CopyButton, PageHeader, Panel, Tabs } from "@/components/ui";

type Topic = "basics" | "artwork" | "featured" | "workshop" | "screenshot" | "video" | "guide" | "trouble";

const SNIPPETS = {
  artworkLong: `document.getElementsByName("image_width")[0].value = 1000;\ndocument.getElementsByName("image_height")[0].value = 1;`,
  workshop: `$J('[name=consumer_app_id]').val(480);\n$J('[name=file_type]').val(0);\n$J('[name=visibility]').val(0);`,
  screenshot: `$J('[name=file_type]').val(5);\n$J('[name=image_width]').val(1000);\n$J('[name=image_height]').val(1);`,
};

function Code({ code }: { code: string }) {
  return (
    <div className="relative rounded-md border border-border bg-background/70">
      <pre className="overflow-x-auto p-3 pr-20 font-mono text-[12px] text-signal-pale">{code}</pre>
      <div className="absolute right-2 top-2">
        <CopyButton text={code} size="xs" />
      </div>
    </div>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-2">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3 text-[13px] leading-relaxed">
          <span className="font-hud text-[11px] text-signal">{String(i + 1).padStart(2, "0")}</span>
          <div className="min-w-0 flex-1">{it}</div>
        </li>
      ))}
    </ol>
  );
}

const Legacy = () => <p className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">Legacy console snippet: Steam changes its upload pages from time to time, so this may no longer work. Paste it in the browser console (F12) on the upload page before submitting. Only run code you understand.</p>;

export function GuideTool() {
  const [t, setT] = useState<Topic>("basics");
  return (
    <div>
      <PageHeader n="06.4" title="Upload Guide" prompt="getting your files onto steam" />
      <Tabs
        value={t}
        onChange={setT}
        tabs={[
          { value: "basics", label: "basics" },
          { value: "artwork", label: "artwork" },
          { value: "featured", label: "featured" },
          { value: "workshop", label: "workshop" },
          { value: "screenshot", label: "screenshot" },
          { value: "video", label: "video" },
          { value: "guide", label: "guide cover" },
          { value: "trouble", label: "troubleshooting" },
        ]}
      />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panel n={t.slice(0, 2).toUpperCase()} title={t}>
          <div className="space-y-4">
            {t === "basics" && (
              <Steps
                items={[
                  <>Showcases unlock with your Steam level: the first at level 10, then one more every 10 levels. Extra slots and showcase upgrades (more rows) are bought in the Points Shop. See the <Link className="underline" href="/planner/">planner</Link>.</>,
                  <>Make the files with a maker tool. Exports are already the right size, under 5 MB, and hex-fixed so GIFs stay animated.</>,
                  <>Unzip the download. File names start with the upload order, for example <code>01_…</code>, <code>02_…</code>. Upload in that order, because Steam shows the newest item first unless you arrange them.</>,
                  <>Wait a minute after uploading. Steam processes images before they show up in the showcase picker.</>,
                  <>Edit Profile → Featured Showcase: add the showcase and pick your uploads in order.</>,
                ]}
              />
            )}
            {t === "artwork" && (
              <>
                <Steps
                  items={[
                    <>Open <b>steamcommunity.com → your profile → Artwork → Upload</b>.</>,
                    <>Upload <code>01_artwork_main-506</code>. Give it any title, tick the agreement and save. Repeat for <code>02_artwork_side-100</code>.</>,
                    <>Edit Profile → Featured Showcase → Artwork Showcase: put main in the big slot and side in the first small slot.</>,
                  ]}
                />
                <p className="text-[12px] text-subtle">“Long” artwork is a tall image that the upload page squashes into a short preview. The trick changes the reported size before uploading:</p>
                <Code code={SNIPPETS.artworkLong} />
                <Legacy />
              </>
            )}
            {t === "featured" && (
              <Steps
                items={[
                  <>Upload <code>01_featured_630</code> as Artwork (same page as above).</>,
                  <>Edit Profile → Featured Showcase → <b>Featured Artwork Showcase</b>, then choose it. It shows 630px wide with no title bar.</>,
                ]}
              />
            )}
            {t === "workshop" && (
              <>
                <p role="note" className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[12px] text-warning">
                  Since 2 December 2026 Steam reportedly decides the item type on its own server, so uploads from its upload page are saved as Artwork whatever the console snippet below sets. Until there&apos;s a working route, these
                  steps (and the SPE extension) make Artwork, not Workshop items. The Artwork and Featured Artwork showcases are not affected.
                </p>
                <Steps
                  items={[
                    <>Open the workshop upload page for any game that accepts uploads from the browser. Many guides use the generic “Steam Workshop” upload page.</>,
                    <>Run the snippet below in the console, then upload part <code>01</code>, add a title, accept the Workshop legal agreement and save. Repeat for every part in order (5, 10 or 15 files).</>,
                    <>Edit Profile → Featured Showcase → <b>Workshop Showcase</b>, then pick the items left to right, row by row.</>,
                    <>Two workshop showcases? Upload set A first, then set B, and add a second Workshop Showcase.</>,
                  ]}
                />
                <Code code={SNIPPETS.workshop} />
                <Legacy />
                <p className="text-[12px] text-subtle">You must accept the Steam Workshop legal agreement once, or uploads stay hidden from others.</p>
              </>
            )}
            {t === "screenshot" && (
              <>
                <Steps
                  items={[
                    <>Screenshots normally come from the Steam client (F12 in game, then upload from the screenshot manager). Browser uploads use the artwork page with a changed file type.</>,
                    <>Upload main and side in order, then pick them in a Screenshot Showcase.</>,
                  ]}
                />
                <Code code={SNIPPETS.screenshot} />
                <Legacy />
              </>
            )}
            {t === "video" && (
              <Steps
                items={[
                  <>The Video Showcase is meant for YouTube links. Animated layouts use the same 506 + 100 GIF pair as artwork. Upload them as artwork and use the Artwork Showcase, or follow your preferred extension&apos;s steps.</>,
                  <>The Video Showcase maker exports the pair with the same sizes and limits.</>,
                ]}
              />
            )}
            {t === "guide" && (
              <Steps
                items={[
                  <>Create a guide (Community Hub of any game you own → Guides → Create).</>,
                  <>In <b>Add/Edit Images</b>, upload <code>01_guide-cover</code> (under 2 MB) and set it as the guide&apos;s preview image.</>,
                  <>Paste the styled title and description from the guide-cover tool, then publish (Friends-only is enough).</>,
                  <>Favorite the guide, then add a <b>Favorite Guide</b> showcase.</>,
                ]}
              />
            )}
            {t === "trouble" && (
              <dl className="space-y-3 text-[13px]">
                {[
                  ["“File too large”", "Steam limits uploads to 5 MB. Re-export with a lower budget or use the GIF Optimizer."],
                  ["GIF shows frozen / as a still", <>The file was not hex-fixed (it must end in byte 21). Use <Link className="underline" href="/hexfix/">Hex Fix</Link>. All exports here are fixed by default.</>],
                  ["“No valid items” in the workshop picker", "Accept the Workshop legal agreement, make the items public or friends-only, and wait a few minutes."],
                  ["Pieces don’t line up", "Turn on gap-aware slicing (default) so the picture skips Steam’s gaps. Make sure items are picked in file order."],
                  ["Uploads end up as Artwork", "Since 2 December 2026 Steam saves everything sent from its upload page as Artwork: the console values for Workshop (app 480) and Screenshot are ignored. Use an Artwork or Featured Artwork layout for now; both still upload normally."],
                  ["Transparent profile", "Transparent GIFs/PNGs show the profile background through them. Turn on “transparent bg” in Look & Colour and avoid JPG."],
                ].map(([q, a]) => (
                  <div key={String(q)}>
                    <dt className="text-foreground">{q}</dt>
                    <dd className="text-muted-foreground">{a}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </Panel>
        <Panel n="↗" title="makers">
          <ul className="space-y-1.5 text-[13px]">
            {[
              ["/workshop/", "Workshop showcase"],
              ["/artwork/", "Artwork showcase"],
              ["/featured/", "Featured artwork"],
              ["/screenshot/", "Screenshot showcase"],
              ["/video-showcase/", "Video showcase"],
              ["/guide-cover/", "Guide cover"],
              ["/preview/", "Preview everything first"],
            ].map(([h, l]) => (
              <li key={h}>
                <Link href={h} className="hover:text-signal">
                  → {l}
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
