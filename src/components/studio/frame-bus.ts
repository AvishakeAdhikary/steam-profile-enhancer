"use client";
import { useMemo } from "react";
import type { FrameListener } from "./canvas";

/** Tiny pub/sub so several previews can mirror the studio canvas without re-rendering React. */
export function useFrameBus() {
  return useMemo(() => {
    const subs = new Set<FrameListener>();
    return {
      emit: ((c, k) => subs.forEach((f) => f(c, k))) as FrameListener,
      subscribe(f: FrameListener) {
        subs.add(f);
        return () => {
          subs.delete(f);
        };
      },
    };
  }, []);
}

export type FrameBus = ReturnType<typeof useFrameBus>;
