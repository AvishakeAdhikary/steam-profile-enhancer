"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { EnginePref } from "@/engine/capabilities";
import type { Dither } from "@/engine/encode/gif.worker";

export type Theme = "signal" | "phosphor";

interface SettingsState {
  theme: Theme;
  engine: EnginePref;
  budgetMB: number;
  dither: Dither;
  hexFix: boolean;
  gapAware: boolean;
  proxyUrl: string;
  bootSeen: boolean;
  previewQuality: number; // 0.5..1 preview render scale
  reduceMotion: boolean;
  /** on-device AI: model host and backend */
  aiHost: string;
  aiBackend: "auto" | "webgpu" | "wasm";
  set: (p: Partial<Omit<SettingsState, "set">>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: "signal",
      engine: "auto",
      budgetMB: 4.95,
      dither: "bayer",
      hexFix: true,
      gapAware: true,
      proxyUrl: "",
      bootSeen: false,
      previewQuality: 1,
      reduceMotion: false,
      aiHost: "https://huggingface.co",
      aiBackend: "auto",
      set: (p) => set(p),
    }),
    { name: "spe:settings" },
  ),
);
