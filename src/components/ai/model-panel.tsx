"use client";
/**
 * Shared UI for on-device AI: a model picker that states size, licence, source and whether it is
 * already downloaded, plus a hook that downloads + loads a model with progress. Nothing is
 * downloaded until the user presses a run button that shows the size.
 */
import { useCallback, useEffect, useState } from "react";
import { isModelCached } from "@/engine/ai/cache";
import { loadModel, resolveModel, type AiSettings, type LoadProgress, type ResolvedModel } from "@/engine/ai/client";
import { MODEL_BY_ID, modelsFor, type AiTask } from "@/engine/ai/models";
import { useSettings } from "@/store/settings";
import { Progress } from "@/components/ui";
import { cn } from "@/lib/cn";

export function useAiSettings(): AiSettings {
  const s = useSettings();
  return { host: s.aiHost, pref: s.aiBackend, engine: s.engine };
}

/** Resolved file + cached state for a model under the current settings. */
export function useResolvedModel(id: string) {
  const ai = useAiSettings();
  const [r, setR] = useState<{ model: ResolvedModel | null; cached: boolean; ready: boolean }>({ model: null, cached: false, ready: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      const model = await resolveModel(id, ai);
      const cached = model ? await isModelCached(model.url) : false;
      if (live) setR({ model, cached, ready: true });
    })();
    return () => {
      live = false;
    };
  }, [id, ai.host, ai.pref, ai.engine, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...r, refresh: () => setTick((t) => t + 1) };
}

export function ModelPicker({ task, value, onChange }: { task: AiTask; value: string; onChange: (id: string) => void }) {
  const models = modelsFor(task);
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label="AI model">
      {models.map((m) => (
        <ModelRow key={m.id} id={m.id} active={m.id === value} onPick={() => onChange(m.id)} />
      ))}
    </div>
  );
}

function ModelRow({ id, active, onPick }: { id: string; active: boolean; onPick: () => void }) {
  const { model, cached, ready } = useResolvedModel(id);
  const spec = MODEL_BY_ID.get(id)!;
  const unavailable = ready && !model;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={unavailable}
      onClick={onPick}
      className={cn(
        "w-full rounded-md border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-signal bg-signal-faint" : "border-border hover:border-border-strong",
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold">{spec.label}</span>
        <span className="font-hud text-[10px] uppercase tracking-wider text-subtle">
          {unavailable ? "needs WebGPU" : model ? (cached ? "✓ downloaded" : `${model.mb} MB`) : "…"}
        </span>
      </span>
      <span className="block text-[11px] text-muted-foreground">{spec.blurb}</span>
    </button>
  );
}

export function ModelFootnote({ id }: { id: string }) {
  const { model } = useResolvedModel(id);
  if (!model) return null;
  const host = new URL(model.url).host;
  return (
    <p className="text-[11px] leading-relaxed text-subtle">
      Runs on this device ({model.backend === "webgpu" ? "WebGPU" : "CPU · WASM"}). The model is downloaded once from {host} and cached; your files are never uploaded.{" "}
      <a href={model.spec.card} target="_blank" rel="noreferrer" className="underline hover:text-foreground">
        {model.spec.license}
      </a>
    </p>
  );
}

export function runLabel(verb: string, m: { model: ResolvedModel | null; cached: boolean }) {
  if (!m.model) return verb;
  return m.cached ? verb : `download ${m.model.mb} MB & ${verb}`;
}

/** Download + load with progress; falls back from WebGPU to the CPU build if the GPU session fails. */
export function useModelLoader() {
  const ai = useAiSettings();
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const load = useCallback(
    async (id: string): Promise<{ key: string; model: ResolvedModel }> => {
      const model = await resolveModel(id, ai);
      if (!model) throw new Error("This model needs WebGPU, which isn't available here. Pick another model.");
      try {
        const key = await loadModel(model, setProgress);
        return { key, model };
      } catch (e) {
        if (model.backend !== "webgpu") throw e;
        const cpu = await resolveModel(id, { ...ai, pref: "wasm" });
        if (!cpu) throw e;
        const key = await loadModel(cpu, setProgress);
        return { key, model: cpu };
      } finally {
        setProgress(null);
      }
    },
    [ai],
  );
  return { load, progress };
}

export function LoadProgressBar({ p }: { p: LoadProgress | null }) {
  if (!p) return null;
  return p.phase === "download" ? (
    <Progress value={p.total ? p.loaded / p.total : 0} label={`downloading model ${(p.loaded / 1e6).toFixed(1)} / ${(p.total / 1e6).toFixed(1)} MB`} />
  ) : (
    <Progress value={1} label="loading model…" />
  );
}
