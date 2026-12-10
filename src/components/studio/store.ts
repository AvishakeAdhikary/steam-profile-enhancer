"use client";
import { createStore, type StoreApi } from "zustand";
import type { ShowcaseLayout } from "@/lib/steam/layout";
import { getMedia } from "@/store/media";
import type { Layer, MediaLayer, Scene } from "@/engine/scene/types";
import { uid } from "@/engine/scene/types";

export interface StudioState {
  scene: Scene;
  selectedId: string | null;
  past: Scene[];
  future: Scene[];
  playing: boolean;
  time: number;
  /** last commit time — slider drags within 450ms coalesce into one undo step */
  lastPush: number;
  setScene: (fn: (s: Scene) => Scene, opts?: { history?: boolean }) => void;
  replaceScene: (s: Scene) => void;
  select: (id: string | null) => void;
  updateLayer: (id: string, patch: Partial<Layer>) => void;
  addLayer: (l: Layer, opts?: { bottom?: boolean }) => void;
  removeLayer: (id: string) => void;
  moveLayer: (id: string, dir: -1 | 1) => void;
  duplicateLayer: (id: string) => void;
  undo: () => void;
  redo: () => void;
  setPlaying: (p: boolean) => void;
  setTime: (t: number) => void;
}

export type StudioStore = StoreApi<StudioState>;

export function createStudioStore(initial: Scene): StudioStore {
  return createStore<StudioState>((set, get) => {
    const commit = (next: Scene, history = true) => {
      const { scene, past, lastPush } = get();
      const now = performance.now();
      if (!history) return set({ scene: next });
      if (now - lastPush > 450) set({ scene: next, past: [...past.slice(-80), scene], future: [], lastPush: now });
      else set({ scene: next, future: [], lastPush: now });
    };
    return {
      scene: initial,
      selectedId: null,
      past: [],
      future: [],
      playing: true,
      time: 0,
      lastPush: 0,
      setScene: (fn, opts) => commit(fn(get().scene), opts?.history !== false),
      replaceScene: (s) => set({ scene: s, past: [], future: [], selectedId: null }),
      select: (id) => set({ selectedId: id }),
      updateLayer: (id, patch) => commit({ ...get().scene, layers: get().scene.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) }),
      addLayer: (l, opts) => {
        const layers = opts?.bottom ? [l, ...get().scene.layers] : [...get().scene.layers, l];
        set({ lastPush: 0 });
        commit({ ...get().scene, layers });
        set({ selectedId: l.id });
      },
      removeLayer: (id) => {
        set({ lastPush: 0 });
        commit({ ...get().scene, layers: get().scene.layers.filter((l) => l.id !== id) });
        if (get().selectedId === id) set({ selectedId: null });
      },
      moveLayer: (id, dir) => {
        const layers = [...get().scene.layers];
        const i = layers.findIndex((l) => l.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= layers.length) return;
        [layers[i], layers[j]] = [layers[j], layers[i]];
        set({ lastPush: 0 });
        commit({ ...get().scene, layers });
      },
      duplicateLayer: (id) => {
        const l = get().scene.layers.find((x) => x.id === id);
        if (!l) return;
        const copy = { ...structuredClone(l), id: uid(), name: `${l.name} copy`, x: l.x + 12, y: l.y + 12 } as Layer;
        get().addLayer(copy);
      },
      undo: () => {
        const { past, scene, future } = get();
        if (!past.length) return;
        set({ scene: past[past.length - 1], past: past.slice(0, -1), future: [scene, ...future].slice(0, 80), lastPush: 0 });
      },
      redo: () => {
        const { past, scene, future } = get();
        if (!future.length) return;
        set({ scene: future[0], future: future.slice(1), past: [...past, scene], lastPush: 0 });
      },
      setPlaying: (p) => set({ playing: p }),
      setTime: (t) => set({ time: t }),
    };
  });
}

/* ───────────────────────── layout-aware helpers ───────────────────────── */

export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function layerRegion(l: Layer, layout: ShowcaseLayout | null, W: number, H: number): Region {
  if (layout) {
    let rects = null as null | Region[];
    if (l.clipSlice) rects = layout.slices.filter((s) => s.id === l.clipSlice);
    else if (l.clipRow) rects = layout.slices.filter((s) => s.row === l.clipRow);
    if (rects && rects.length) {
      const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
      const x1 = Math.max(...rects.map((r) => r.x + r.w)), y1 = Math.max(...rects.map((r) => r.y + r.h));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
  }
  return { x: 0, y: 0, w: W, h: H };
}

export function fitScale(fit: MediaLayer["fit"], region: Region, sw: number, sh: number, current: number): number {
  switch (fit) {
    case "cover":
      return Math.max(region.w / sw, region.h / sh);
    case "contain":
      return Math.min(region.w / sw, region.h / sh);
    case "width":
      return region.w / sw;
    case "height":
      return region.h / sh;
    default:
      return current;
  }
}

/** Keeps every layer anchored to its region when the canvas/layout changes size. */
export function relayoutScene(scene: Scene, oldLayout: ShowcaseLayout | null, layout: ShowcaseLayout | null, W: number, H: number): Scene {
  const oW = scene.width, oH = scene.height;
  const layers = scene.layers.map((l) => {
    const or = layerRegion(l, oldLayout, oW, oH);
    const nr = layerRegion(l, layout, W, H);
    const kx = nr.w / Math.max(1, or.w), ky = nr.h / Math.max(1, or.h);
    const x = nr.x + nr.w / 2 + (l.x - (or.x + or.w / 2)) * kx;
    const y = nr.y + nr.h / 2 + (l.y - (or.y + or.h / 2)) * ky;
    if (l.type === "media") {
      const src = getMedia(l.sourceId);
      const sw = src ? (l.crop ? l.crop.w : 1) * src.width : 1;
      const sh = src ? (l.crop ? l.crop.h : 1) * src.height : 1;
      const baseScale = src ? fitScale(l.fit, nr, sw, sh, l.baseScale * Math.max(kx, ky)) : l.baseScale;
      return { ...l, x, y, baseScale };
    }
    if (l.type === "shape") return { ...l, x, y, w: l.w * kx, h: l.h * ky };
    return { ...l, x, y };
  });
  return { ...scene, width: W, height: H, layers };
}
