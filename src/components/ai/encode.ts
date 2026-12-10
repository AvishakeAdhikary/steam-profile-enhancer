"use client";
import type { FrameSource } from "@/engine/decode";
import { convertScene, defaultEdit, sceneForEdit, type ConvertFormat } from "@/engine/media-ops";
import { MEDIA, registerMedia } from "@/store/media";
import { useSettings } from "@/store/settings";
import { MB } from "@/lib/steam/specs";
import type { MediaResult } from "@/components/media/source-editor";

export const baseName = (name: string) => name.replace(/\.[a-z0-9]+$/i, "").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "file";

/** Encodes any FrameSource (e.g. AI output) with the normal exporters. */
export async function encodeSource(src: FrameSource, format: ConvertFormat, name: string, onProgress?: (s: string, p: number) => void, background: string | null = null): Promise<MediaResult> {
  const s = useSettings.getState();
  const reg = !MEDIA.has(src.id);
  if (reg) registerMedia(src);
  try {
    const edit = { ...defaultEdit(src), fps: Math.min(30, Math.max(6, Math.round(src.fps || 15))), background };
    const scene = sceneForEdit(src, edit);
    const r = await convertScene(scene, { sources: MEDIA, format, budgetBytes: format === "gif" ? Math.floor(s.budgetMB * MB) : undefined, quality: "max", dither: s.dither, hexFix: s.hexFix, onProgress });
    return { blob: r.blob, name: `${name}.${r.ext}`, frames: r.frames, note: r.note, w: scene.width, h: scene.height };
  } finally {
    if (reg) MEDIA.delete(src.id);
  }
}

export function canvasToPng(c: OffscreenCanvas | HTMLCanvasElement): Promise<Blob> {
  if ("convertToBlob" in c) return c.convertToBlob({ type: "image/png" });
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/png"));
}

