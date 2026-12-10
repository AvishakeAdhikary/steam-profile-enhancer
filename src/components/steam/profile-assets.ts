"use client";
import { useEffect, useMemo, useState } from "react";
import { decodeFile, type FrameSource } from "@/engine/decode";
import { getBlob } from "@/lib/idb";
import type { ProfileData } from "@/store/profile";
import type { PaintAssets } from "@/lib/steam/profile-paint";

/** blob key → decoded source (shared across the app session) */
const CACHE = new Map<string, FrameSource | "loading" | "error">();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

async function load(key: string) {
  if (CACHE.has(key)) return;
  CACHE.set(key, "loading");
  try {
    const blob = await getBlob(key);
    if (!blob) throw new Error("missing");
    const src = await decodeFile(new File([blob], key, { type: blob.type }), { maxFrames: 600 });
    CACHE.set(key, src);
  } catch {
    CACHE.set(key, "error");
  }
  notify();
}

export function profileKeys(p: ProfileData): string[] {
  const keys = [p.avatar, p.frame, p.background, ...p.showcases.flatMap((s) => s.images)].filter((k): k is string => !!k);
  return [...new Set(keys)];
}

export function getSource(key: string | null | undefined): FrameSource | null {
  if (!key) return null;
  const v = CACHE.get(key);
  return v && v !== "loading" && v !== "error" ? v : null;
}

export function forgetSource(key: string) {
  const v = CACHE.get(key);
  if (v && typeof v === "object") v.dispose();
  CACHE.delete(key);
}

/** Loads every image the profile references; re-renders when any finishes. */
export function useProfileSources(p: ProfileData) {
  const [version, setVersion] = useState(0);
  const keys = profileKeys(p);
  const sig = keys.join("|");
  useEffect(() => {
    const f = () => setVersion((v) => v + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  useEffect(() => {
    sig.split("|").filter(Boolean).forEach((k) => void load(k));
  }, [sig]);
  const loading = keys.filter((k) => CACHE.get(k) === "loading").length;
  const duration = Math.max(0, ...keys.map((k) => getSource(k)?.durationMs ?? 0));
  return { version, loading, duration };
}

/** Realtime assets (best-effort frames). */
export function useLiveAssets(t: { current: number }): PaintAssets {
  return useMemo(
    () => ({
      frame: (k) => getSource(k)?.previewFrame(t.current) ?? null,
      size: (k) => {
        const s = getSource(k);
        return s ? { w: s.width, h: s.height } : null;
      },
    }),
    [t],
  );
}

/** Exact frames at time t for export (awaits seeks/decodes). */
export async function exactAssets(p: ProfileData, t: number): Promise<PaintAssets> {
  const frames = new Map<string, CanvasImageSource>();
  for (const k of profileKeys(p)) {
    const s = getSource(k);
    if (s) frames.set(k, await s.getFrame(t));
  }
  return {
    frame: (k) => (k ? frames.get(k) ?? null : null),
    size: (k) => {
      const s = getSource(k);
      return s ? { w: s.width, h: s.height } : null;
    },
  };
}
