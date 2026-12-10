/// <reference lib="webworker" />
/**
 * Runs ONNX models off the main thread. ONNX Runtime Web is imported at runtime from /ort
 * (copied by scripts/copy-ort.mjs) so it never enters the app bundle.
 */
import { floatToHalf, halfToFloat } from "./prep";

type Ort = typeof import("onnxruntime-web");
type Session = import("onnxruntime-web").InferenceSession;

export type AiRequest =
  | { id: number; op: "init"; ortUrl: string; wasmPaths: string; backend: "webgpu" | "wasm"; threads: number }
  | { id: number; op: "load"; key: string; model: ArrayBuffer; backend: "webgpu" | "wasm" }
  | { id: number; op: "run"; key: string; input: Float32Array; dims: number[] }
  | { id: number; op: "unload"; key: string };

export type AiResponse = { id: number; ok: true; data?: Float32Array; dims?: number[]; info?: string } | { id: number; ok: false; error: string };

let ort: Ort | null = null;
const sessions = new Map<string, Session>();

const post = (r: AiResponse, transfer: Transferable[] = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(r, transfer);

function toFloat32(data: unknown): Float32Array {
  if (data instanceof Float32Array) return data;
  const F16 = (globalThis as { Float16Array?: { new (n: number): ArrayLike<number> } }).Float16Array;
  if (F16 && data instanceof (F16 as unknown as typeof Float32Array)) return Float32Array.from(data as ArrayLike<number>);
  if (data instanceof Uint16Array) {
    const out = new Float32Array(data.length);
    for (let i = 0; i < data.length; i++) out[i] = halfToFloat(data[i]);
    return out;
  }
  return Float32Array.from(data as ArrayLike<number>);
}

function toHalf(a: Float32Array): Uint16Array {
  const out = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = floatToHalf(a[i]);
  return out;
}

self.onmessage = async (e: MessageEvent<AiRequest>) => {
  const m = e.data;
  try {
    if (m.op === "init") {
      if (!ort) {
        ort = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ m.ortUrl)) as Ort;
        ort.env.wasm.wasmPaths = m.wasmPaths;
        ort.env.wasm.numThreads = m.threads;
        ort.env.logLevel = "error";
      }
      return post({ id: m.id, ok: true, info: ort.env.versions?.web ?? "" });
    }
    if (!ort) throw new Error("AI runtime not initialised");
    if (m.op === "load") {
      sessions.get(m.key)?.release();
      const eps = m.backend === "webgpu" ? ["webgpu", "wasm"] : ["wasm"];
      const s = await ort.InferenceSession.create(new Uint8Array(m.model), { executionProviders: eps, graphOptimizationLevel: "all", logSeverityLevel: 3 });
      sessions.set(m.key, s);
      return post({ id: m.id, ok: true });
    }
    if (m.op === "unload") {
      await sessions.get(m.key)?.release();
      sessions.delete(m.key);
      return post({ id: m.id, ok: true });
    }
    if (m.op === "run") {
      const s = sessions.get(m.key);
      if (!s) throw new Error("model not loaded");
      const name = s.inputNames[0];
      const meta = (s as unknown as { inputMetadata?: { type?: string }[] }).inputMetadata?.[0];
      const tensor = meta?.type === "float16" ? new ort.Tensor("float16", toHalf(m.input), m.dims) : new ort.Tensor("float32", m.input, m.dims);
      const out = await s.run({ [name]: tensor });
      const t = out[s.outputNames[0]];
      const data = toFloat32(t.data);
      const dims = [...t.dims];
      tensor.dispose?.();
      t.dispose?.();
      return post({ id: m.id, ok: true, data, dims }, [data.buffer]);
    }
  } catch (err) {
    post({ id: m.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
