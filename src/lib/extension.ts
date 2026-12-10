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
