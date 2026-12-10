"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import type { FrameSource } from "@/engine/decode";
import { mediaLayer, naturalDuration, type MediaLayer, type Scene } from "@/engine/scene/types";
import { addMedia, BLOBS, ensureMasks, MEDIA, sourceDuration } from "@/store/media";
import { useJobs } from "@/store/jobs";
import { toast } from "@/store/toasts";
import { blobKey, getBlob, loadProject, putBlob, saveProject, deleteProject, type ProjectRecord } from "@/lib/idb";
import { renderStill } from "@/engine/export";
import { relayoutScene, layerRegion, fitScale, type StudioStore } from "./store";

/** Warns before decoding very large files, scaled to the device's memory. */
export function memoryWarning(bytes: number): string | null {
  const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const limit = (gb <= 4 ? 80 : 250) * 1024 * 1024;
  if (bytes > 500 * 1024 * 1024) return "over 500 MB. This may fail; trim it in a video editor first.";
  if (bytes > limit) return `large file (${Math.round(bytes / 1024 / 1024)} MB). Decoding may be slow and use a lot of memory${gb <= 4 ? " on this device" : ""}.`;
  return null;
}

/** Turns low-level failures into something a person can act on. */
export function friendlyError(name: string, e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (e instanceof RangeError || /allocation|out of memory|memory access out of bounds|bad_alloc/i.test(m)) return `${name}: ran out of memory. Try a shorter clip, a smaller file, or close other tabs.`;
  if (/ffmpeg failed/i.test(m)) return `${name}: ffmpeg couldn't convert this file (it may be damaged or use an unusual codec).`;
  if (/Failed to fetch|NetworkError/i.test(m)) return `${name}: a download failed. Check your connection and try again.`;
  return m.startsWith(`"${name}"`) || m.includes(name) ? m : `${name}: ${m}`;
}

/** Decodes dropped files with progress in the ticker and toasts for notes/errors. */
export function useImport() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (files: File[]): Promise<FrameSource[]> => {
    const out: FrameSource[] = [];
    setBusy(true);
    const jobs = useJobs.getState();
    for (const f of files) {
      const warn = memoryWarning(f.size);
      if (warn) toast.warn(`${f.name}: ${warn}`);
      const id = jobs.start(`import ${f.name.slice(0, 24)}`);
      try {
        const src = await addMedia(f, { onStatus: (s) => jobs.update(id, s, 0), onProgress: (p) => jobs.update(id, "decoding", p) });
        src.notes.forEach((n) => toast.info(`${f.name}: ${n}`));
        out.push(src);
      } catch (e) {
        toast.error(friendlyError(f.name, e));
      } finally {
        jobs.finish(id);
      }
    }
    setBusy(false);
    return out;
  }, []);
  return { importFiles: run, importing: busy };
}

/** Adds sources as media layers filling `region` (whole canvas, a row, or a slice). */
export function addSourceLayers(store: StudioStore, srcs: FrameSource[], opts: { fit?: MediaLayer["fit"]; clipRow?: number | null; clipSlice?: string | null; layout?: ShowcaseLayout | null; replace?: boolean; bottom?: boolean } = {}) {
  const st = store.getState();
  const sc = st.scene;
  if (opts.replace) {
    const keep = sc.layers.filter((l) => !(l.type === "media" && (l.clipRow ?? null) === (opts.clipRow ?? null) && (l.clipSlice ?? null) === (opts.clipSlice ?? null)));
    st.setScene((s) => ({ ...s, layers: keep }));
  }
  for (const src of srcs) {
    const l = mediaLayer(src.id, src.name, sc.width, sc.height, src.width, src.height, "cover", src.durationMs);
    l.clipRow = opts.clipRow ?? null;
    l.clipSlice = opts.clipSlice ?? null;
    l.fit = opts.fit ?? "cover";
    const region = layerRegion(l, opts.layout ?? null, sc.width, sc.height);
    l.baseScale = fitScale(l.fit, region, src.width, src.height, l.baseScale);
    l.x = region.x + region.w / 2;
    l.y = region.y + region.h / 2;
    st.addLayer(l, { bottom: opts.bottom });
  }
  // adopt the first animated source's length and a sensible fps
  const anim = srcs.find((s) => s.durationMs > 0);
  if (anim) {
    st.setScene((s) => ({ ...s, durationMs: Math.min(30000, Math.round(naturalDuration(s, sourceDuration) || anim.durationMs)), fps: s.fps || 15 }), { history: false });
  }
}

/** Keeps scene size in sync with the layout, re-anchoring layers. */
export function useLayoutSync(store: StudioStore, layout: ShowcaseLayout) {
  const prev = useRef<ShowcaseLayout | null>(null);
  useEffect(() => {
    const st = store.getState();
    const s = st.scene;
    if (s.width === layout.width && s.height === layout.height) {
      prev.current = layout;
      return;
    }
    st.setScene((sc) => relayoutScene(sc, prev.current, layout, layout.width, layout.height), { history: false });
    prev.current = layout;
  }, [store, layout]);
}

/* ───────────────────────── autosave / restore ───────────────────────── */

export interface SavedState<E> {
  scene: Scene;
  extra: E;
}

const savedBlobKeys = new Map<string, string>();

async function persistMedia(ids: string[]): Promise<Record<string, { key: string; name: string }>> {
  const media: Record<string, { key: string; name: string }> = {};
  for (const id of ids) {
    const src = MEDIA.get(id);
    const blob = BLOBS.get(id);
    if (!src || !blob) continue;
    let key = savedBlobKeys.get(id);
    if (!key) {
      key = await putBlob(blob, `m_${id}`);
      savedBlobKeys.set(id, key);
    }
    media[id] = { key, name: src.name };
  }
  return media;
}

/** mask blob keys referenced by scenes (kept in the project's media map so deletes stay reference-safe) */
export function sceneMaskKeys(scenes: Scene[]): Record<string, { key: string; name: string }> {
  const out: Record<string, { key: string; name: string }> = {};
  for (const s of scenes) for (const l of s.layers) if (l.type === "media" && l.maskId) out[`mask:${l.maskId}`] = { key: l.maskId, name: "mask.png" };
  return out;
}

export function sceneMediaIds(scenes: Scene[]): string[] {
  const ids = new Set<string>();
  for (const s of scenes) for (const l of s.layers) if (l.type === "media") ids.add(l.sourceId);
  return [...ids];
}

export async function restoreMedia(media: Record<string, { key: string; name: string }>) {
  for (const [id, m] of Object.entries(media)) {
    if (id.startsWith("mask:") || MEDIA.has(id)) continue;
    const blob = await getBlob(m.key);
    if (!blob) continue;
    savedBlobKeys.set(id, m.key);
    try {
      await addMedia(new File([blob], m.name, { type: blob.type }), { id });
    } catch {
      /* skip unreadable */
    }
  }
}

/**
 * Autosaves {scenes, extra} of a tool to IndexedDB and restores them on load.
 * `stores` lets multi-showcase tools (workshop A/B) persist together.
 */
export function useAutosave<E>(toolId: string, stores: StudioStore[], extra: E, setExtra: (e: E) => void) {
  const [restored, setRestored] = useState(false);
  const scenes = stores.map((s) => useStore(s, (x) => x.scene)); // eslint-disable-line react-hooks/rules-of-hooks
  const key = `autosave:${toolId}`;

  useEffect(() => {
    let cancelled = false;
    // opening a library project (?project=…) or a remote file (?src=…) wins over the autosave
    const qp = new URLSearchParams(window.location.search);
    if (qp.get("project") || qp.get("src") || qp.get("handoff")) {
      setRestored(true);
      return;
    }
    (async () => {
      try {
        const p = await loadProject<{ scenes: Scene[]; extra: E }>(key);
        if (p && !cancelled) {
          await restoreMedia(p.media);
          await ensureMasks(p.state.scenes.flatMap((s) => s.layers));
          p.state.scenes.forEach((sc, i) => stores[i]?.getState().replaceScene(sc));
          setExtra(p.state.extra);
          if (p.state.scenes.some((s) => s.layers.length)) toast.info("Restored your last session");
        }
      } catch (e) {
        console.warn("restore failed", e);
      } finally {
        if (!cancelled) setRestored(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!restored) return;
    const t = setTimeout(async () => {
      const media = { ...(await persistMedia(sceneMediaIds(scenes))), ...sceneMaskKeys(scenes) };
      const rec: ProjectRecord<{ scenes: Scene[]; extra: E }> = { id: key, name: `${toolId} (autosave)`, tool: toolId, createdAt: Date.now(), updatedAt: Date.now(), media, state: { scenes, extra } };
      await saveProject(rec).catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, extra, ...scenes]);

  const clear = useCallback(async () => {
    await deleteProject(key).catch(() => {});
    // blobs may have been deleted: re-write them on the next save
    savedBlobKeys.clear();
  }, [key]);

  /** Save a named copy to the library (with thumbnail). */
  const saveAs = useCallback(
    async (name: string, layout?: ShowcaseLayout | null) => {
      const media = { ...(await persistMedia(sceneMediaIds(scenes))), ...sceneMaskKeys(scenes) };
      let thumb: string | undefined;
      try {
        const png = await renderStill(scenes[0], MEDIA, 0, layout);
        thumb = await putBlob(png, blobKey("t"));
      } catch {
        /* no thumbnail */
      }
      const id = `p_${Date.now().toString(36)}`;
      await saveProject({ id, name, tool: toolId, createdAt: Date.now(), updatedAt: Date.now(), media, thumb, state: { scenes, extra } });
      toast.success(`Saved “${name}” to Library`);
      return id;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toolId, extra, ...scenes],
  );

  return { restored, clear, saveAs };
}

/** Load a library project into a tool on mount if ?project=<id> is present. */
export function useProjectParam<E>(toolId: string, stores: StudioStore[], setExtra: (e: E) => void) {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("project");
    if (!id) return;
    (async () => {
      const p = await loadProject<{ scenes: Scene[]; extra: E }>(id);
      if (!p || p.tool !== toolId) return;
      await restoreMedia(p.media);
      await ensureMasks(p.state.scenes.flatMap((s) => s.layers));
      p.state.scenes.forEach((sc, i) => stores[i]?.getState().replaceScene(sc));
      setExtra(p.state.extra);
      toast.success(`Opened “${p.name}”`);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** `?src=<url>` opens a remote file (via the proxy when set), e.g. from the backgrounds browser. */
export function useSrcParam(onFiles: (files: File[]) => void | Promise<void>) {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const handoffKey = params.get("handoff");
    if (handoffKey) {
      (async () => {
        const { takeHandoff } = await import("@/lib/handoff");
        const f = await takeHandoff(handoffKey);
        history.replaceState(null, "", window.location.pathname);
        if (f) await onFiles([f]);
        else toast.error("That file is no longer available. Send it again from the other tool.");
      })();
      return;
    }
    const url = params.get("src");
    if (!url) return;
    (async () => {
      try {
        const { proxyFile } = await import("@/lib/proxy");
        const { useSettings } = await import("@/store/settings");
        toast.info("Downloading background…");
        await onFiles([await proxyFile(useSettings.getState().proxyUrl, url)]);
      } catch (e) {
        toast.error(`Couldn't load ${url}: ${(e as Error).message}`);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
