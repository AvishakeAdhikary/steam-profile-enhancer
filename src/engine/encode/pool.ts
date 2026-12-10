import type { Palette } from "gifenc";
import type { BeginOpts } from "./gif.worker";

/** Pool of GIF encoder workers. Parts are pinned to a worker; frames stream with back-pressure. */
export class GifPool {
  private workers: Worker[] = [];
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private inflight: number[] = [];
  private waiters: (() => void)[][] = [];
  private pin = new Map<string, number>();
  private rid = 1;
  private rr = 0;
  private static MAX_INFLIGHT = 6;

  constructor(size: number) {
    const n = Math.max(1, Math.min(16, size));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./gif.worker.ts", import.meta.url), { type: "module" });
      this.inflight.push(0);
      this.waiters.push([]);
      w.onmessage = (e) => this.onMessage(i, e.data);
      w.onerror = (e) => {
        for (const p of this.pending.values()) p.reject(new Error(e.message || "encoder worker crashed"));
        this.pending.clear();
      };
      this.workers.push(w);
    }
  }

  get size() {
    return this.workers.length;
  }

  private onMessage(wi: number, m: { type: string; rid?: number; id?: string; palette?: Palette; bytes?: Uint8Array; message?: string }) {
    if (m.type === "ack") {
      this.inflight[wi]--;
      const w = this.waiters[wi].shift();
      w?.();
      return;
    }
    const p = m.rid !== undefined ? this.pending.get(m.rid) : undefined;
    if (!p) return;
    this.pending.delete(m.rid!);
    if (m.type === "error") p.reject(new Error(m.message));
    else if (m.type === "palette") p.resolve(m.palette);
    else if (m.type === "done") p.resolve(m.bytes);
  }

  private workerFor(id: string) {
    let i = this.pin.get(id);
    if (i === undefined) {
      i = this.rr++ % this.workers.length;
      this.pin.set(id, i);
    }
    return i;
  }

  private call<T>(wi: number, msg: object, transfer: Transferable[] = []): Promise<T> {
    const rid = this.rid++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(rid, { resolve: resolve as (v: unknown) => void, reject });
      this.workers[wi].postMessage({ ...msg, rid }, transfer);
    });
  }

  palette(id: string, samples: Uint8ClampedArray[], colors: number, hasAlpha: boolean): Promise<Palette> {
    const bufs = samples.map((s) => s.slice().buffer);
    return this.call<Palette>(this.workerFor(id), { type: "palette", samples: bufs, colors, hasAlpha }, bufs);
  }

  begin(id: string, opts: BeginOpts) {
    this.workers[this.workerFor(id)].postMessage({ type: "begin", id, opts });
  }

  /** Sends a frame (buffer is transferred). Resolves when the worker queue has room. */
  async frame(id: string, rgba: Uint8ClampedArray, delay: number) {
    const wi = this.workerFor(id);
    while (this.inflight[wi] >= GifPool.MAX_INFLIGHT) await new Promise<void>((r) => this.waiters[wi].push(r));
    this.inflight[wi]++;
    const buf = rgba.buffer.byteLength === rgba.byteLength ? rgba.buffer : rgba.slice().buffer;
    this.workers[wi].postMessage({ type: "frame", id, rgba: buf, delay }, [buf as ArrayBuffer]);
  }

  end(id: string): Promise<Uint8Array> {
    return this.call<Uint8Array>(this.workerFor(id), { type: "end", id });
  }

  abort(id: string) {
    const i = this.pin.get(id);
    if (i !== undefined) this.workers[i].postMessage({ type: "abort", id });
  }

  terminate() {
    this.workers.forEach((w) => w.terminate());
    this.workers = [];
    for (const p of this.pending.values()) p.reject(new Error("cancelled"));
    this.pending.clear();
  }
}
