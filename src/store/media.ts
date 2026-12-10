"use client";
/**
 * Global registry of decoded media. FrameSources are live objects (bitmaps, <video>), so they
 * live outside React state; components subscribe to the version counter.
 * Original blobs are kept so projects can be persisted to IndexedDB.
 */
import { create } from "zustand";
import { decodeFile, type FrameSource } from "@/engine/decode";

interface MediaState {
  version: number;
  bump: () => void;
}

export const useMediaVersion = create<MediaState>((set, get) => ({ version: 0, bump: () => set({ version: get().version + 1 }) }));

export const MEDIA = new Map<string, FrameSource>();
export const BLOBS = new Map<string, Blob>();

export async function addMedia(file: File | Blob, opts?: { onStatus?: (s: string) => void; onProgress?: (p: number) => void; id?: string }): Promise<FrameSource> {
  const src = await decodeFile(file, { onStatus: opts?.onStatus, onProgress: opts?.onProgress });
  if (opts?.id) (src as { id: string }).id = opts.id;
  MEDIA.set(src.id, src);
  BLOBS.set(src.id, file);
  useMediaVersion.getState().bump();
  return src;
}

export function getMedia(id: string | null | undefined): FrameSource | undefined {
  return id ? MEDIA.get(id) : undefined;
}

export function removeMedia(id: string) {
  const s = MEDIA.get(id);
  s?.dispose();
  MEDIA.delete(id);
  BLOBS.delete(id);
  useMediaVersion.getState().bump();
}

export function sourceDuration(id: string) {
  return MEDIA.get(id)?.durationMs ?? 0;
}

/** Registers an in-memory (virtual) source, e.g. a loop or upscale wrapper. Not persisted. */
export function registerMedia(src: FrameSource): FrameSource {
  MEDIA.set(src.id, src);
  useMediaVersion.getState().bump();
  return src;
}

/** Layer masks (alpha = keep), keyed by blob key so they persist with projects. */
export const MASKS = new Map<string, HTMLCanvasElement | ImageBitmap>();

/** Loads any masks a scene references from IndexedDB. */
export async function ensureMasks(layers: { type: string; maskId?: string | null }[]) {
  const { getBlob } = await import("@/lib/idb");
  for (const l of layers) {
    if (l.type !== "media" || !l.maskId || MASKS.has(l.maskId)) continue;
    const b = await getBlob(l.maskId);
    if (b) MASKS.set(l.maskId, await createImageBitmap(b));
  }
  useMediaVersion.getState().bump();
}
