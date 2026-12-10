"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ShowcaseKind, WorkshopTier } from "@/lib/steam/specs";

export interface ProfileShowcase {
  id: string;
  kind: ShowcaseKind;
  tier: WorkshopTier;
  /** bought as an extra Points Shop slot (vs. unlocked by level) */
  extraSlot: boolean;
  /** blob keys (idb) of the images shown, in slot order */
  images: string[];
  /** custom info box */
  title?: string;
  text?: string;
  /** label shown in the editor list, e.g. "Workshop A" */
  label?: string;
}

export type ProfileTheme = "default" | "summer" | "midnight" | "steel" | "cosmic" | "darkmode";

export interface ProfileData {
  name: string;
  realName: string;
  country: string;
  level: number;
  status: "online" | "offline" | "ingame";
  game: string;
  summary: string;
  avatar: string | null; // blob key
  frame: string | null; // blob key
  background: string | null; // blob key
  backgroundIsVideo: boolean;
  fullWidthBg: boolean;
  theme: ProfileTheme;
  badgeCount: number;
  gameCount: number;
  showcases: ProfileShowcase[];
  rightCol: { badges: boolean; games: boolean; inventory: boolean; screenshots: boolean; workshop: boolean; reviews: boolean; groups: boolean; friends: boolean };
}

interface ProfileState extends ProfileData {
  set: (p: Partial<ProfileData>) => void;
  setShowcase: (id: string, p: Partial<ProfileShowcase>) => void;
  addShowcase: (s: Omit<ProfileShowcase, "id">) => string;
  removeShowcase: (id: string) => void;
  moveShowcase: (id: string, dir: -1 | 1) => void;
  /** put exported images into a showcase of `kind` (creating it if needed) */
  sendToShowcase: (kind: ShowcaseKind, images: string[], opts?: { tier?: WorkshopTier; label?: string; replaceId?: string }) => string;
  reset: () => void;
}

const DEFAULT: ProfileData = {
  name: "your_name",
  realName: "",
  country: "",
  level: 42,
  status: "online",
  game: "Counter-Strike 2",
  summary: "No information given.",
  avatar: null,
  frame: null,
  background: null,
  backgroundIsVideo: false,
  fullWidthBg: false,
  theme: "default",
  badgeCount: 87,
  gameCount: 312,
  showcases: [],
  rightCol: { badges: true, games: true, inventory: true, screenshots: true, workshop: true, reviews: false, groups: true, friends: true },
};

const sid = () => `sc_${Math.random().toString(36).slice(2, 9)}`;

export const useProfile = create<ProfileState>()(
  persist(
    (set, get) => ({
      ...DEFAULT,
      set: (p) => set(p),
      setShowcase: (id, p) => set({ showcases: get().showcases.map((s) => (s.id === id ? { ...s, ...p } : s)) }),
      addShowcase: (s) => {
        const id = sid();
        set({ showcases: [...get().showcases, { ...s, id }] });
        return id;
      },
      removeShowcase: (id) => set({ showcases: get().showcases.filter((s) => s.id !== id) }),
      moveShowcase: (id, dir) => {
        const arr = [...get().showcases];
        const i = arr.findIndex((s) => s.id === id);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= arr.length) return;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        set({ showcases: arr });
      },
      sendToShowcase: (kind, images, opts) => {
        const arr = [...get().showcases];
        let target = opts?.replaceId ? arr.find((s) => s.id === opts.replaceId) : undefined;
        if (!target && opts?.label) target = arr.find((s) => s.kind === kind && s.label === opts.label);
        if (!target && kind !== "workshop") target = arr.find((s) => s.kind === kind);
        if (target) {
          target = { ...target, images, tier: opts?.tier ?? target.tier };
          set({ showcases: arr.map((s) => (s.id === target!.id ? target! : s)) });
          return target.id;
        }
        const id = sid();
        set({ showcases: [...arr, { id, kind, tier: opts?.tier ?? 1, extraSlot: false, images, label: opts?.label }] });
        return id;
      },
      reset: () => set({ ...DEFAULT }),
    }),
    { name: "spe:profile", version: 1 },
  ),
);
