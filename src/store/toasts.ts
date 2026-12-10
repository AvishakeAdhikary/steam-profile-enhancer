"use client";
import { create } from "zustand";

export type ToastKind = "info" | "success" | "error" | "warn";
export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

interface ToastState {
  toasts: Toast[];
  push: (kind: ToastKind, text: string, ms?: number) => void;
  dismiss: (id: number) => void;
}

let n = 1;
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (kind, text, ms = 4200) => {
    const id = n++;
    set({ toasts: [...get().toasts.slice(-4), { id, kind, text }] });
    setTimeout(() => get().dismiss(id), ms);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const toast = {
  info: (t: string) => useToasts.getState().push("info", t),
  success: (t: string) => useToasts.getState().push("success", t),
  error: (t: string) => useToasts.getState().push("error", t, 7000),
  warn: (t: string) => useToasts.getState().push("warn", t, 6000),
};
