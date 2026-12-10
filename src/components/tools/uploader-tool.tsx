"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, Panel } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";
import { useUploader } from "@/lib/extension";
import { fmtBytes } from "@/lib/cn";

const ZIP = `${BASE_PATH}/downloads/spe-uploader.zip`;

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-1.5 text-sm text-muted-foreground">
      {items.map((it, i) => (
        <li key={i} className="flex gap-2">
          <span className="font-hud text-[11px] text-signal">{String(i + 1).padStart(2, "0")}</span>
          <span>{it}</span>
        </li>
      ))}
    </ol>
  );
}

export function UploaderTool() {
  const version = useUploader();
  const [meta, setMeta] = useState<{ version: string; bytes: number } | null>(null);
  useEffect(() => {
    fetch(`${BASE_PATH}/downloads/spe-uploader.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader n="06.6" title="Uploader Extension" prompt="upload every file to Steam, in order">
        <a href={ZIP} download className="inline-flex h-10 items-center rounded-md bg-signal-solid px-4 text-sm font-semibold text-white hover:brightness-110">
          ⤓ download extension{meta ? ` · v${meta.version} · ${fmtBytes(meta.bytes)}` : ""}
        </a>
      </PageHeader>

      <div role="status" className={version ? "mb-5 rounded-md border border-success/40 bg-success/10 p-3 text-sm text-success" : "mb-5 rounded-md border border-border p-3 text-sm text-muted-foreground"}>
        {version ? `● SPE Uploader ${version} is installed and connected to this page.` : "○ The extension isn't installed in this browser (or is turned off for this site)."}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel n="A" title="what it does">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Every exporter gets a <b className="text-foreground">⇪ send to uploader</b> button. It queues the files in upload order.</li>
            <li>On Steam’s upload page it attaches the next file, fills in the title, and applies the right hidden settings for Workshop, long-artwork or screenshot uploads.</li>
            <li>You read and tick Steam’s agreement and press Save yourself. After Steam shows the item, the next file loads.</li>
            <li>Optional: open the next upload automatically, and press Save for you once the agreement is ticked.</li>
            <li>Your files stay on this computer. The extension only talks to this site and steamcommunity.com, with no servers in between.</li>
          </ul>
        </Panel>

        <Panel n="B" title="install: Chrome, Edge, Brave, Opera">
          <Steps
            items={[
              <>Download the zip above and unzip it into a folder you’ll keep.</>,
              <>
                Open <code className="text-foreground">chrome://extensions</code> (or <code className="text-foreground">edge://extensions</code>).
              </>,
              <>Turn on Developer mode (top right).</>,
              <>Press &ldquo;Load unpacked&rdquo; and pick the unzipped folder.</>,
              <>Reload this page. The status above turns green.</>,
            ]}
          />
        </Panel>

        <Panel n="C" title="install: Firefox">
          <Steps
            items={[
              <>Download and unzip the extension.</>,
              <>
                Open <code className="text-foreground">about:debugging#/runtime/this-firefox</code>.
              </>,
              <>Press &ldquo;Load Temporary Add-on…&rdquo; and pick <code className="text-foreground">manifest.json</code>.</>,
              <>In the extensions menu, allow it to run on steamcommunity.com (Firefox asks for site access).</>,
              <>Temporary add-ons are removed when Firefox restarts; load it again next time.</>,
            ]}
          />
        </Panel>

        <Panel n="D" title="uploading a set">
          <Steps
            items={[
              <>
                Make something, for example a tier 3 <Link href="/workshop/" className="text-signal-soft hover:underline">Workshop showcase</Link>, and export it.
              </>,
              <>Press ⇪ send to uploader. Steam’s upload page opens in a new tab.</>,
              <>Check the panel at the bottom right: file, title and settings are filled in.</>,
              <>Tick Steam’s agreement and press Save. Repeat until the panel says you’re done.</>,
              <>Edit Profile → Featured Showcase → pick the items in the same order.</>,
            ]}
          />
        </Panel>
      </div>

      <Panel n="E" title="good to know" className="mt-5">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li>Steam changes its upload pages from time to time. If a field can’t be found, the panel tells you and you can finish that file by hand; see the <Link href="/guide/" className="text-signal-soft hover:underline">upload guide</Link>.</li>
          <li>Guide covers can’t go through the artwork page, so they’re left out of the queue.</li>
          <li>Steam limits how fast you can upload. If it starts refusing, wait a few minutes and press &ldquo;continue uploading&rdquo; in the extension popup.</li>
          <li>
            The source is in the <code className="text-foreground">extension/</code> folder of this site’s repository; it’s small enough to read in a few minutes.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
