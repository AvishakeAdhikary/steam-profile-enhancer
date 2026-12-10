"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, Panel } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";
import { extensionCanFetch, STEAM_TYPE_LOCK, useUploader } from "@/lib/extension";
import { UploadQueuePanel } from "./upload-queue-panel";
import { fmtBytes } from "@/lib/cn";

const ZIP_CHROME = `${BASE_PATH}/downloads/spe-uploader-chrome.zip`;
const ZIP_FIREFOX = `${BASE_PATH}/downloads/spe-uploader-firefox.zip`;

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
  const [meta, setMeta] = useState<{ version: string; chromeBytes?: number; firefoxBytes?: number; bytes: number } | null>(null);
  useEffect(() => {
    fetch(`${BASE_PATH}/downloads/spe-uploader.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setMeta)
      .catch(() => setMeta(null));
  }, []);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader n="06.6" title="Uploader Extension" prompt="upload every file to Steam, in order">
        <div className="flex flex-wrap gap-2">
          <a href={ZIP_CHROME} download className="inline-flex h-10 items-center rounded-md bg-signal-solid px-4 text-sm font-semibold text-white hover:brightness-110">
            ⤓ Chrome · Edge · Brave{meta ? ` · v${meta.version} · ${fmtBytes(meta.chromeBytes ?? meta.bytes)}` : ""}
          </a>
          <a href={ZIP_FIREFOX} download className="inline-flex h-10 items-center rounded-md border border-border-strong px-4 text-sm font-semibold text-foreground hover:border-signal">
            ⤓ Firefox{meta?.firefoxBytes ? ` · ${fmtBytes(meta.firefoxBytes)}` : ""}
          </a>
        </div>
      </PageHeader>

      <div role="status" className={version ? "mb-5 rounded-md border border-success/40 bg-success/10 p-3 text-sm text-success" : "mb-5 rounded-md border border-border p-3 text-sm text-muted-foreground"}>
        {version
          ? extensionCanFetch(version)
            ? `● SPE Uploader ${version} is installed and connected. Profile import and the Backgrounds browser work without a proxy.`
            : `● SPE Uploader ${version} is installed, but it's an older version: download the new one above and reload it to get profile import.`
          : "○ The extension isn't installed in this browser (or is turned off for this site)."}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Panel n="A" title="what it does">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Every exporter gets a <b className="text-foreground">⇪ send to uploader</b> button. It queues the files in upload order.</li>
            <li>On Steam’s upload page it attaches the next file, fills in the title, and applies the right hidden settings for Workshop, long-artwork or screenshot uploads.</li>
            <li>You read and tick Steam’s agreement and press Save yourself. After Steam shows the item, the next file loads.</li>
            <li>Optional: open the next upload automatically, and press Save for you once the agreement is ticked.</li>
            <li>It also lets this site read public Steam profiles and the Points Shop, so profile import and the Backgrounds browser work without setting up a proxy. It reads them logged-out, without your Steam cookies.</li>
            <li>Your files stay on this computer. The extension only talks to this site, steamcommunity.com and Steam&apos;s public API, with no servers in between.</li>
          </ul>
        </Panel>

        <Panel n="B" title="install: Chrome, Edge, Brave, Opera">
          <Steps
            items={[
              <>Download the Chrome zip above and unzip it into a folder you’ll keep (right-click → Extract all).</>,
              <>
                Open <code className="text-foreground">chrome://extensions</code> (or <code className="text-foreground">edge://extensions</code>).
              </>,
              <>Turn on Developer mode (top right).</>,
              <>Press &ldquo;Load unpacked&rdquo; and pick the unzipped folder (the one with manifest.json directly inside).</>,
              <>Reload this page. The status above turns green.</>,
            ]}
          />
        </Panel>

        <Panel n="C" title="install: Firefox">
          <Steps
            items={[
              <>Download the Firefox zip above (no need to unzip it).</>,
              <>
                Open <code className="text-foreground">about:debugging#/runtime/this-firefox</code>.
              </>,
              <>Press &ldquo;Load Temporary Add-on…&rdquo; and pick the downloaded <code className="text-foreground">spe-uploader-firefox.zip</code>.</>,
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

      <UploadQueuePanel installed={!!version} />

      <Panel n="E" title="good to know" className="mt-5">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li className="text-warning">{STEAM_TYPE_LOCK.message(2).replace("these 2 Workshop/screenshot files", "Workshop and screenshot files")}</li>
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
