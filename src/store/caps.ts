"use client";
import { create } from "zustand";
import { detectCapabilities, setEngineOverride, type Capabilities, type EnginePref } from "@/engine/capabilities";

interface CapsState {
  caps: Capabilities | null;
  init: (pref: EnginePref) => Capabilities;
  setPref: (pref: EnginePref) => void;
}

export const useCaps = create<CapsState>((set) => ({
  caps: null,
  init: (pref) => {
    setEngineOverride(pref);
    const caps = detectCapabilities();
    set({ caps });
    return caps;
  },
  setPref: (pref) => {
    setEngineOverride(pref);
    set({ caps: { ...detectCapabilities() } });
  },
}));
