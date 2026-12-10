"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSettings } from "@/store/settings";
import { useCaps } from "@/store/caps";
import { Button, Field, NumberInput, PageHeader, Panel, Segmented, Slider, TextInput, Toggle } from "@/components/ui";
import { clearAll, storageEstimate } from "@/lib/idb";
import { toast } from "@/store/toasts";
import { fmtBytes } from "@/lib/cn";
import { deleteCachedModel, listCachedModels, type CachedModel } from "@/engine/ai/cache";
import { disposeAi, hasWebGPU } from "@/engine/ai/client";
import { DEFAULT_MODEL_HOST, MODELS } from "@/engine/ai/models";

export function SettingsTool() {
  const s = useSettings();
  const caps = useCaps((c) => c.caps);
  const setPref = useCaps((c) => c.setPref);
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  const [proxyState, setProxyState] = useState<string | null>(null);
  useEffect(() => void storageEstimate().then(setEst), []);

  const testProxy = async () => {
    setProxyState("testing…");
    try {
      const r = await fetch(s.proxyUrl.replace(/\/$/, "") + "/health");
      setProxyState(r.ok ? `ok · ${await r.text()}` : `error ${r.status}`);
    } catch (e) {
      setProxyState(`unreachable: ${(e as Error).message}`);
    }
  };

  return (
    <div>
      <PageHeader n="06.5" title="Settings" prompt="everything is stored in this browser only" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel n="01" title="rendering engine">
          <div className="space-y-3">
            <Segmented
              value={s.engine}
              onChange={(engine) => {
                s.set({ engine });
                setPref(engine);
              }}
              options={[{ value: "auto", label: "auto" }, { value: "gpu", label: "gpu (webgl2)" }, { value: "cpu", label: "cpu" }]}
            />
            {caps && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
                <dt className="text-subtle">using</dt>
                <dd>
                  {caps.engine} <span className="text-subtle">({caps.reason})</span>
                </dd>
                <dt className="text-subtle">gpu</dt>
                <dd className="truncate">{caps.gpuName ?? "n/a"}</dd>
                <dt className="text-subtle">benchmark</dt>
                <dd>
                  gpu {caps.benchGpuMs ?? "-"} ms · cpu {caps.benchCpuMs} ms
                </dd>
                <dt className="text-subtle">workers</dt>
                <dd>
                  {caps.workers} of {caps.cores} cores · {caps.memoryGB ? `≥ ${caps.memoryGB} GB` : "memory unknown"}
                </dd>
                <dt className="text-subtle">apis</dt>
                <dd>
                  webcodecs {caps.webcodecs ? "✓" : "✗"} · imagedecoder {caps.imageDecoder ? "✓" : "✗"} · offscreen {caps.offscreen ? "✓" : "✗"} · webgpu {caps.webgpu ? "✓" : "✗"}
                </dd>
              </dl>
            )}
            <Slider label="preview quality (lower = smoother on slow machines)" value={s.previewQuality} min={0.4} max={1} onChange={(previewQuality) => s.set({ previewQuality })} format={(v) => `${Math.round(v * 100)}%`} />
            <p className="text-[11px] text-subtle">Tip: add ?engine=cpu or ?engine=gpu to any page URL to force an engine for one visit.</p>
          </div>
        </Panel>
        <Panel n="02" title="export defaults">
          <div className="space-y-3">
            <Field label="budget per file" hint="steam limit is 5 MB">
              <NumberInput value={s.budgetMB} min={0.5} max={5} step={0.05} suffix="MB" onChange={(budgetMB) => s.set({ budgetMB })} />
            </Field>
            <Field label="gif dithering">
              <Segmented value={s.dither} onChange={(dither) => s.set({ dither })} options={[{ value: "bayer", label: "ordered (bayer)" }, { value: "fs", label: "floyd–steinberg" }, { value: "none", label: "none" }]} />
            </Field>
            <Toggle label="hex-fix exported gifs (end in 0x21)" checked={s.hexFix} onChange={(hexFix) => s.set({ hexFix })} />
            <Toggle label="gap-aware slicing by default" checked={s.gapAware} onChange={(gapAware) => s.set({ gapAware })} />
          </div>
        </Panel>
        <Panel n="03" title="appearance">
          <div className="space-y-3">
            <Segmented value={s.theme} onChange={(theme) => s.set({ theme })} options={[{ value: "signal", label: "signal (red)" }, { value: "phosphor", label: "phosphor (green)" }]} />
            <Toggle label="reduce motion" checked={s.reduceMotion} onChange={(reduceMotion) => s.set({ reduceMotion })} />
            <Button size="sm" variant="ghost" onClick={() => (s.set({ bootSeen: false }), sessionStorage.removeItem("spe:boot"), toast.info("Boot sequence will play on next load"))}>
              replay boot sequence
            </Button>
          </div>
        </Panel>
        <Panel n="04" title="optional proxy (cloudflare worker)">
          <div className="space-y-3">
            <Field label="proxy url" hint="leave empty for 100% offline">
              <TextInput value={s.proxyUrl} placeholder="https://spe-proxy.<you>.workers.dev" onChange={(e) => s.set({ proxyUrl: e.target.value.trim() })} />
            </Field>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={testProxy} disabled={!s.proxyUrl}>
                test
              </Button>
              {proxyState && <span className="text-[11px] text-subtle">{proxyState}</span>}
            </div>
            <p className="text-[11px] leading-relaxed text-subtle">
              The proxy is your own free Cloudflare Worker. It enables profile import, Points Shop backgrounds, media by URL and the achievement word planner; the SPE extension covers all of these except the planner with no setup. Step-by-step setup (no command line):{" "}
              <Link href="/connect/" className="text-signal-soft underline">
                connect to Steam
              </Link>
              .
            </p>
          </div>
        </Panel>
        <AiSettingsPanel />
        <Panel n="05" title="storage">
          <div className="space-y-3 text-[12px]">
            <p>
              {est ? (
                <>
                  using <b>{fmtBytes(est.usage)}</b> of {fmtBytes(est.quota)} available to this site
                </>
              ) : (
                "storage estimate unavailable"
              )}
            </p>
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                if (!confirm("Delete all projects, autosaves, media and the profile mock-up from this browser?")) return;
                await clearAll();
                localStorage.removeItem("spe:profile");
                toast.success("All local data cleared");
                setEst(await storageEstimate());
              }}
            >
              clear all local data
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function AiSettingsPanel() {
  const s = useSettings();
  const [models, setModels] = useState<CachedModel[]>([]);
  const [gpu, setGpu] = useState<boolean | null>(null);
  const refresh = () => void listCachedModels().then(setModels);
  useEffect(() => {
    refresh();
    void hasWebGPU().then(setGpu);
  }, []);
  const label = (url: string) => MODELS.find((m) => url.includes(m.repo))?.label ?? url.split("/").slice(3, 5).join("/");
  return (
    <Panel n="06" title="on-device AI">
      <div className="space-y-3 text-[12px]">
        <Field label="run AI models on" hint={gpu === null ? "checking for WebGPU…" : gpu ? "WebGPU is available on this device." : "WebGPU isn't available here, so models run on the CPU."}>
          <Segmented
            size="xs"
            value={s.aiBackend}
            onChange={(aiBackend) => {
              s.set({ aiBackend });
              disposeAi();
            }}
            options={[{ value: "auto", label: "auto" }, { value: "webgpu", label: "gpu (webgpu)" }, { value: "wasm", label: "cpu (wasm)" }]}
          />
        </Field>
        <Field label="model host" hint="Models are downloaded from here the first time you use them. Use a mirror with the same folder layout if Hugging Face is blocked.">
          <TextInput value={s.aiHost} onChange={(e) => s.set({ aiHost: e.target.value.trim() || DEFAULT_MODEL_HOST })} spellCheck={false} />
        </Field>
        <div>
          <p className="mb-1 font-hud text-[10px] uppercase tracking-wider text-subtle">downloaded models</p>
          {models.length ? (
            <ul className="space-y-1">
              {models.map((m) => (
                <li key={m.url} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {label(m.url)} <span className="text-subtle">· {fmtBytes(m.bytes)}</span>
                  </span>
                  <Button size="xs" variant="ghost" onClick={async () => (await deleteCachedModel(m.url), disposeAi(), refresh())} aria-label={`delete ${label(m.url)}`}>
                    delete
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-subtle">None yet. Models download when you first run an AI tool.</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
