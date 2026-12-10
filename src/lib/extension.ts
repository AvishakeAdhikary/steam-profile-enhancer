"use client";
import { useEffect, useState } from "react";
import type { ZipShowcase } from "@/engine/zip";
import { showcaseLabel, sliceFileName } from "@/lib/steam/naming";

/** Talks to the SPE Uploader browser extension (extension/bridge.js) over window.postMessage. */

export type UploadMode = "artwork" | "artwork-long" | "workshop" | "screenshot";
export interface UploadItem {
  order: number;
  name: string;
  title: string;
  mode: UploadMode;
  data: Blob;
}
export interface UploadJob {
  label: string;
  items: UploadItem[];
  /** open Steam's upload page when queued (default true) */
  open?: boolean;
}

/**
 * Reported by several sites: since 2 December 2026 Steam decides the item type on its server, so a file
 * sent from its upload page is saved as Artwork whatever the hidden fields say. Workshop and screenshot
 * uploads through the page therefore land as Artwork until there's another way in.
 */
export const STEAM_TYPE_LOCK = {
  since: "2 December 2026",
  modes: ["workshop", "screenshot"] as UploadMode[],
  message: (n: number) =>
    `Heads up: since 2 December 2026 Steam saves everything sent from its upload page as Artwork, so ${n === 1 ? "this Workshop/screenshot file" : `these ${n} Workshop/screenshot files`} will land as Artwork and won't show in a Workshop or Screenshot showcase. Artwork, Featured Artwork and long artwork still work.`,
};

const SRC = "spe-app";
let version: string | null = null;
const listeners = new Set<(v: string | null) => void>();

function onMessage(e: MessageEvent) {
  if (e.source !== window || !e.data || e.data.source !== "spe-uploader") return;
  if (e.data.type === "uploader:hello" || e.data.type === "uploader:pong") {
    version = String(e.data.version ?? "1");
    listeners.forEach((l) => l(version));
  }
}
if (typeof window !== "undefined") window.addEventListener("message", onMessage);

/** Resolves with the extension version, or null when it isn't installed (or not enabled on this site). */
export function detectUploader(timeoutMs = 600): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (version) return Promise.resolve(version);
  return new Promise((resolve) => {
    const id = Math.random().toString(36).slice(2);
    const done = (v: string | null) => {
      listeners.delete(done);
      clearTimeout(t);
      resolve(v);
    };
    const t = setTimeout(() => done(null), timeoutMs);
    listeners.add(done);
    window.postMessage({ source: SRC, type: "uploader:ping", id }, window.location.origin);
  });
}

export function useUploader(): string | null {
  const [v, setV] = useState<string | null>(version);
  useEffect(() => {
    let live = true;
    detectUploader().then((x) => live && setV(x));
    const l = (x: string | null) => live && setV(x);
    listeners.add(l);
    return () => {
      live = false;
      listeners.delete(l);
    };
  }, []);
  return v;
}

/** Sends files to the extension's queue. Resolves with the number queued. */
export function queueUpload(job: UploadJob, onProgress?: (done: number, total: number) => void): Promise<number> {
  return new Promise((resolve, reject) => {
    const id = Math.random().toString(36).slice(2);
    const t = setTimeout(() => finish(new Error("the uploader extension didn't answer")), 60_000);
    const listener = (e: MessageEvent) => {
      if (e.source !== window || e.data?.source !== "spe-uploader" || e.data.id !== id) return;
      if (e.data.type === "uploader:progress") onProgress?.(e.data.done, e.data.total);
      if (e.data.type === "uploader:queued") finish(e.data.ok ? null : new Error(e.data.error || "the extension refused the job"), e.data.count);
    };
    function finish(err: Error | null, count = 0) {
      clearTimeout(t);
      window.removeEventListener("message", listener);
      if (err) reject(err);
      else resolve(count);
    }
    window.addEventListener("message", listener);
    window.postMessage({ source: SRC, type: "uploader:queue", id, job }, window.location.origin);
  });
}

/** 1.1.0+ can read public Steam pages for profile import and the Points Shop (no proxy needed). */
export function extensionCanFetch(v: string | null): boolean {
  if (!v) return false;
  const [a, b] = v.split(".").map(Number);
  return a > 1 || (a === 1 && b >= 1);
}

/**
 * Asks the extension to GET a public Steam page (profile pages and the Points Shop API only; it
 * refuses anything else and never sends your Steam cookies).
 */
export function extensionFetch(url: string, timeoutMs = 20_000): Promise<{ ok: boolean; status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const id = Math.random().toString(36).slice(2);
    const t = setTimeout(() => finish(new Error("the SPE extension didn't answer; reload this page and try again")), timeoutMs);
    const listener = (e: MessageEvent) => {
      if (e.source !== window || e.data?.source !== "spe-uploader" || e.data.id !== id || e.data.type !== "uploader:net-result") return;
      if (e.data.error) finish(new Error(e.data.error));
      else finish(null, { ok: !!e.data.ok, status: Number(e.data.status) || 0, text: String(e.data.text ?? "") });
    };
    function finish(err: Error | null, res?: { ok: boolean; status: number; text: string }) {
      clearTimeout(t);
      window.removeEventListener("message", listener);
      if (err) reject(err);
      else resolve(res!);
    }
    window.addEventListener("message", listener);
    window.postMessage({ source: SRC, type: "uploader:net", id, url }, window.location.origin);
  });
}

const MIME: Record<string, string> = { gif: "image/gif", png: "image/png", jpg: "image/jpeg" };

/** How Steam should receive a file: workshop items, screenshots, and artwork (long when tall). */
export function uploadModeFor(showcase: string, width: number, height: number): UploadMode | null {
  if (showcase === "guide-cover") return null; // guide covers go on the guide's own edit page
  if (showcase === "workshop") return "workshop";
  if (showcase === "screenshot") return height > width * 2 ? "screenshot" : "artwork";
  return height > width * 2 ? "artwork-long" : "artwork";
}

/** Turns exported showcases into upload items, numbered in profile order. */
export function itemsFromShowcases(project: string, shows: ZipShowcase[]): UploadItem[] {
  const items: UploadItem[] = [];
  for (const sc of shows) {
    for (const f of sc.files) {
      const mode = uploadModeFor(sc.parts.showcase, f.width, f.height);
      if (!mode) continue;
      const name = sliceFileName(f.slice, sc.parts, f.ext, sc.rows);
      items.push({ order: items.length + 1, name, title: `${project} · ${showcaseLabel(sc.parts)} ${String(items.length + 1).padStart(2, "0")}`.slice(0, 128), mode, data: new Blob([f.bytes as BlobPart], { type: MIME[f.ext] ?? "image/gif" }) });
    }
  }
  return items;
}

export const UPLOADER_PAGE = "/uploader/";
