"use client";
/**
 * Main-thread side of the AI runtime: picks a backend (WebGPU when a real adapter exists,
 * otherwise WASM on the CPU), downloads models on demand and talks to ai.worker.ts.
 */
import { publicUrl } from "@/lib/base-path";
import { fetchModel } from "./cache";
import { DEFAULT_MODEL_HOST, MODEL_BY_ID, modelFile, modelUrl, type AiBackend, type ModelSpec } from "./models";
import type { AiRequest, AiResponse } from "./ai.worker";

export type AiBackendPref = "auto" | AiBackend;

export interface AiSettings {
  host: string;
  pref: AiBackendPref;
  /** the global engine override: "cpu" forces WASM */
  engine: "auto" | "gpu" | "cpu";
}

let worker: Worker | null = null;
let backend: AiBackend | null = null;
let seq = 0;
const pending = new Map<number, { res: (r: AiResponse) => void }>();
const loaded = new Map<string, Promise<void>>();

let webgpuProbe: Promise<boolean> | null = null;
export function hasWebGPU(): Promise<boolean> {
  if (!webgpuProbe) {
    webgpuProbe = (async () => {
      const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ isFallbackAdapter?: boolean; info?: { isFallbackAdapter?: boolean } } | null> } }).gpu;
      if (!gpu) return false;
      try {
        const a = await gpu.requestAdapter();
        return !!a && !(a.isFallbackAdapter || a.info?.isFallbackAdapter);
      } catch {
        return false;
      }
    })();
  }
  return webgpuProbe;
}

export async function chooseBackend(s: Pick<AiSettings, "pref" | "engine">): Promise<AiBackend> {
  if (s.pref === "wasm" || s.engine === "cpu") return "wasm";
  const ok = await hasWebGPU();
  if (s.pref === "webgpu" && !ok) return "wasm";
  return ok ? "webgpu" : "wasm";
}

function call(req: Omit<AiRequest, "id">, transfer: Transferable[] = []): Promise<AiResponse & { ok: true }> {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, {
      res: (r) => (r.ok ? resolve(r) : reject(new Error(r.error))),
    });
    worker!.postMessage({ ...req, id }, transfer);
  });
}

async function ensureWorker(b: AiBackend) {
  if (worker && backend === b) return;
  if (worker) disposeAi();
  worker = new Worker(new URL("./ai.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<AiResponse>) => {
    const p = pending.get(e.data.id);
    if (p) {
      pending.delete(e.data.id);
      p.res(e.data);
    }
  };
  worker.onerror = (e) => {
    const err: AiResponse = { id: 0, ok: false, error: e.message || "AI worker crashed (out of memory?)" };
    pending.forEach((p) => p.res(err));
    pending.clear();
    disposeAi();
  };
  backend = b;
  const threads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  await call({ op: "init", ortUrl: publicUrl(b === "webgpu" ? "/ort/ort.webgpu.min.mjs" : "/ort/ort.wasm.min.mjs"), wasmPaths: publicUrl("/ort/"), backend: b, threads } as Omit<AiRequest, "id">);
}

/** Stops the AI worker (also the way to cancel a long inference); pending calls reject. */
export function disposeAi() {
  worker?.terminate();
  worker = null;
  backend = null;
  loaded.clear();
  const err: AiResponse = { id: 0, ok: false, error: "cancelled" };
  pending.forEach((p) => p.res(err));
  pending.clear();
}

export interface LoadProgress {
  phase: "download" | "load";
  loaded: number;
  total: number;
}

export interface ResolvedModel {
  spec: ModelSpec;
  backend: AiBackend;
  url: string;
  mb: number;
}

/** Which file a model would use under these settings (null if it can't run here). */
export async function resolveModel(id: string, s: AiSettings): Promise<ResolvedModel | null> {
  const spec = MODEL_BY_ID.get(id);
  if (!spec) return null;
  let b = await chooseBackend(s);
  if (!modelFile(spec, b)) {
    if (b === "wasm") return null;
    b = "wasm";
    if (!modelFile(spec, b)) return null;
  }
  return { spec, backend: b, url: modelUrl(s.host || DEFAULT_MODEL_HOST, spec, b)!, mb: modelFile(spec, b)!.mb };
}

/** Downloads (or reads from cache) and loads a model into the worker. */
export async function loadModel(r: ResolvedModel, onProgress?: (p: LoadProgress) => void): Promise<string> {
  await ensureWorker(r.backend);
  const key = `${r.spec.id}@${r.backend}`;
  if (!loaded.has(key)) {
    const p = (async () => {
      const buf = await fetchModel(r.url, (l, t) => onProgress?.({ phase: "download", loaded: l, total: t || r.mb * 1e6 }));
      onProgress?.({ phase: "load", loaded: 1, total: 1 });
      await call({ op: "load", key, model: buf, backend: r.backend } as Omit<AiRequest, "id">, [buf]);
    })();
    loaded.set(key, p);
    p.catch(() => loaded.delete(key));
  }
  await loaded.get(key);
  return key;
}

export async function runModel(key: string, input: Float32Array, dims: number[]): Promise<{ data: Float32Array; dims: number[] }> {
  const r = await call({ op: "run", key, input, dims } as Omit<AiRequest, "id">, [input.buffer]);
  return { data: r.data!, dims: r.dims! };
}

export function currentBackend(): AiBackend | null {
  return backend;
}
