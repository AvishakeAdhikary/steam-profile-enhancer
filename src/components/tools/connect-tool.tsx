"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Button, PageHeader, Panel, TextInput } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";
import { extensionCanFetch, UPLOADER_PAGE, useUploader } from "@/lib/extension";
import { useSettings } from "@/store/settings";
import { toast } from "@/store/toasts";
import { cn } from "@/lib/cn";

const PROXY_JS = `${BASE_PATH}/downloads/spe-proxy.js`;

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-signal font-hud text-[11px] text-signal">{n}</span>
      <div className="min-w-0 flex-1 space-y-1.5 text-sm text-muted-foreground">{children}</div>
    </li>
  );
}

const K = ({ children }: { children: ReactNode }) => <kbd className="rounded border border-border-strong bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">{children}</kbd>;
const B = ({ children }: { children: ReactNode }) => <b className="text-foreground">{children}</b>;

function ProxyBox() {
  const s = useSettings();
  const [url, setUrl] = useState(s.proxyUrl);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const test = async () => {
    const u = url.trim().replace(/\/+$/, "");
    if (!/^https:\/\/[^/]+/.test(u)) return setState({ ok: false, text: "That should be an https:// address, like https://spe-proxy.yourname.workers.dev" });
    setState({ ok: true, text: "testing…" });
    try {
      const r = await fetch(`${u}/health`);
      const j = (await r.json().catch(() => null)) as { ok?: boolean; version?: string; features?: { steamApi?: boolean } } | null;
      if (!r.ok || !j?.ok) throw new Error(`the Worker answered HTTP ${r.status}. Did you paste SPE's code and press Deploy?`);
      s.set({ proxyUrl: u });
      setState({ ok: true, text: `✓ connected (proxy ${j.version ?? "?"}${j.features?.steamApi ? ", achievement planner on" : ""}). Saved in Settings.` });
      toast.success("Proxy connected");
    } catch (e) {
      const m = (e as Error).message;
      setState({
        ok: false,
        text: /Failed to fetch|NetworkError|Load failed/i.test(m)
          ? "Couldn't reach it. Check the address; if it's right, the Worker is blocking this site: in Cloudflare open the Worker → Settings → Variables and add ALLOWED_ORIGINS = " + window.location.origin
          : m,
      });
    }
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <TextInput className="min-w-64 flex-1" placeholder="https://spe-proxy.yourname.workers.dev" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && test()} aria-label="your Worker address" />
        <Button onClick={test} disabled={!url.trim()}>
          test &amp; save
        </Button>
        {s.proxyUrl && (
          <Button variant="ghost" onClick={() => (s.set({ proxyUrl: "" }), setUrl(""), setState(null))}>
            disconnect
          </Button>
        )}
      </div>
      {state && (
        <p role="status" className={cn("text-[12px]", state.ok ? "text-success" : "text-destructive")}>
          {state.text}
        </p>
      )}
    </div>
  );
}

function CopyCode() {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    fetch(PROXY_JS)
      .then((r) => (r.ok ? r.text() : null))
      .then(setCode)
      .catch(() => setCode(null));
  }, []);
  const copy = async () => {
    if (!code) return;
    await navigator.clipboard.writeText(code);
    toast.success("Proxy code copied. Paste it into the Cloudflare editor.");
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={copy} disabled={!code}>
        ⧉ copy SPE&apos;s proxy code
      </Button>
      <a href={PROXY_JS} download className="text-[12px] text-signal-soft underline">
        or download spe-proxy.js
      </a>
      {code && <span className="text-[11px] text-subtle">{(code.length / 1024).toFixed(1)} KB of plain JavaScript; you can read it first</span>}
    </div>
  );
}

export function ConnectTool() {
  const ext = useUploader();
  const proxy = useSettings((s) => s.proxyUrl);
  const extOk = extensionCanFetch(ext);
  const status = proxy ? `● connected through your proxy (${proxy.replace(/^https:\/\//, "")})` : extOk ? `● connected through the SPE extension ${ext}` : ext ? "◐ the SPE extension is installed but out of date: get the new version (option A)" : "○ not connected yet";
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader n="06.7" title="Connect to Steam" prompt="import your profile and browse the Points Shop" />

      <div role="status" className={cn("mb-5 rounded-md border p-3 text-sm", proxy || extOk ? "border-success/40 bg-success/10 text-success" : "border-border text-muted-foreground")}>
        {status}
      </div>

      <p className="mb-5 text-sm text-muted-foreground">
        Steam doesn&apos;t let other websites read its pages, so SPE needs a helper for three things only: <B>importing your profile by link</B>, the <B>Backgrounds</B> browser, and the <B>achievement word planner</B>. Every maker, editor and exporter works
        without any of this. Pick one:
      </p>

      <div className="space-y-5">
        <Panel n="A" title="the SPE extension · easiest · about a minute">
          <ol className="space-y-3">
            <Step n={1}>
              Open the{" "}
              <Link href={UPLOADER_PAGE} className="text-signal-soft underline">
                Uploader Extension
              </Link>{" "}
              page and download the zip for your browser (Chrome, Edge, Brave, Opera or Firefox).
            </Step>
            <Step n={2}>Follow the five install steps there. They are the same steps for any extension you install from a file.</Step>
            <Step n={3}>Come back and reload this page. The box at the top turns green.</Step>
          </ol>
          <p className="mt-3 text-[12px] text-subtle">The extension reads public Steam pages the way a logged-out visitor sees them, so it never shares your Steam login with this site. The same extension also uploads your showcase files to Steam in order.</p>
        </Panel>

        <Panel n="B" title="no install · paste your profile page · profile import only">
          <ol className="space-y-3">
            <Step n={1}>
              Make sure your profile is public: Steam → your name → <B>Edit Profile</B> → <B>Privacy Settings</B> → My profile: <B>Public</B>.
            </Step>
            <Step n={2}>Open your profile on steamcommunity.com in this browser.</Step>
            <Step n={3}>
              Press <K>Ctrl</K> + <K>U</K> (Mac: <K>⌥</K> <K>⌘</K> <K>U</K>). A tab full of code opens. That&apos;s the page source.
            </Step>
            <Step n={4}>
              Press <K>Ctrl</K> + <K>A</K>, then <K>Ctrl</K> + <K>C</K> to copy all of it.
            </Step>
            <Step n={5}>
              In{" "}
              <Link href="/preview/" className="text-signal-soft underline">
                Profile Preview
              </Link>
              , panel 01, press <B>paste your page instead</B> and paste. Name, level, avatar, frame, background and summary fill in.
            </Step>
          </ol>
        </Panel>

        <Panel n="C" title="your own free Cloudflare proxy · about 5 minutes · no command line">
          <p className="mb-3 text-sm text-muted-foreground">
            A <i>Worker</i> is a small program Cloudflare runs for free (100,000 requests a day, far more than you&apos;ll use). Yours reads Steam for SPE and nothing else. Use this if you can&apos;t install extensions, or you want the achievement word planner.
          </p>
          <ol className="space-y-4">
            <Step n={1}>
              Make a free Cloudflare account at{" "}
              <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noopener noreferrer" className="text-signal-soft underline">
                dash.cloudflare.com/sign-up
              </a>{" "}
              (email and password; no card needed) and confirm your email.
            </Step>
            <Step n={2}>
              In the dashboard menu on the left open <B>Compute (Workers)</B> → <B>Workers &amp; Pages</B>, press <B>Create</B>, then <B>Start with Hello World!</B> (Cloudflare sometimes words it <i>Create Worker</i>).
            </Step>
            <Step n={3}>
              Name it <code className="text-foreground">spe-proxy</code> and press <B>Deploy</B>. Cloudflare shows a page saying it&apos;s live.
            </Step>
            <Step n={4}>
              Press <B>Edit code</B>. In the editor, click into the code on the left, press <K>Ctrl</K> + <K>A</K> and <K>Delete</K> so it&apos;s empty.
            </Step>
            <Step n={5}>
              <span>Copy SPE&apos;s proxy code with this button and paste it into the empty editor:</span>
              <CopyCode />
            </Step>
            <Step n={6}>
              Press <B>Deploy</B> (top right), then copy your Worker&apos;s address. It looks like <code className="text-foreground">https://spe-proxy.yourname.workers.dev</code> and is shown above the editor and on the Worker&apos;s overview page.
            </Step>
            <Step n={7}>
              <span>Paste it here and press test &amp; save:</span>
              <ProxyBox />
            </Step>
          </ol>
          <details className="mt-4 text-sm text-muted-foreground">
            <summary className="cursor-pointer text-foreground">optional: turn on the achievement word planner</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Get a free Steam Web API key at{" "}
                <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener noreferrer" className="text-signal-soft underline">
                  steamcommunity.com/dev/apikey
                </a>{" "}
                (any domain name works, for example <code>localhost</code>).
              </li>
              <li>
                In Cloudflare open your Worker → <B>Settings</B> → <B>Variables and Secrets</B> → <B>Add</B>. Type: <B>Secret</B>, name <code className="text-foreground">STEAM_API_KEY</code>, value: your key. Save and deploy.
              </li>
              <li>Press test &amp; save above again; it says “achievement planner on”.</li>
            </ol>
            <p className="mt-2 text-[12px] text-subtle">The key stays inside your Worker. SPE never sees it.</p>
          </details>
          <details className="mt-3 text-sm text-muted-foreground">
            <summary className="cursor-pointer text-foreground">if something goes wrong</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <B>“Couldn&apos;t reach it”</B>: check the address has no typo and starts with https://. The pasted code only answers this site by default; if you use SPE from another address, add a variable <code>ALLOWED_ORIGINS</code> with that address.
              </li>
              <li>
                <B>The test shows “Hello World”</B> or HTTP 404: the editor still had Cloudflare&apos;s sample code. Repeat steps 4 to 6.
              </li>
              <li>
                <B>“profile is private”</B> when importing: set your Steam profile to Public (option B, step 1). Steam needs a few minutes to apply it.
              </li>
            </ul>
          </details>
          <details className="mt-3 text-sm text-muted-foreground">
            <summary className="cursor-pointer text-foreground">for developers: deploy with wrangler instead</summary>
            <pre className="mt-2 overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[12px] text-foreground">{`git clone https://github.com/AvishakeAdhikary/steam-profile-enhancer
cd steam-profile-enhancer/proxy
npx wrangler login
npx wrangler deploy
npx wrangler secret put STEAM_API_KEY   # optional`}</pre>
          </details>
        </Panel>
      </div>
    </div>
  );
}
