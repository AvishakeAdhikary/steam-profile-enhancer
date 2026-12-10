"use client";
/** IndexedDB persistence (local-first): blobs, projects, presets. */
import { createStore, del, get, keys, set, getMany, delMany } from "idb-keyval";

const blobs = () => createStore("spe-blobs", "blobs");
const projects = () => createStore("spe-projects", "projects");

const urlCache = new Map<string, string>();

export function blobKey(prefix = "b") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function putBlob(blob: Blob, key = blobKey()): Promise<string> {
  await set(key, blob, blobs());
  const old = urlCache.get(key);
  if (old) URL.revokeObjectURL(old);
  urlCache.set(key, URL.createObjectURL(blob));
  return key;
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  return get<Blob>(key, blobs());
}

/** Object URL for a stored blob (cached for the session). */
export async function blobUrl(key: string): Promise<string | null> {
  if (urlCache.has(key)) return urlCache.get(key)!;
  const b = await getBlob(key);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  urlCache.set(key, u);
  return u;
}

export function cachedBlobUrl(key: string): string | null {
  return urlCache.get(key) ?? null;
}

export async function deleteBlobs(keysToDelete: string[]) {
  keysToDelete.forEach((k) => {
    const u = urlCache.get(k);
    if (u) URL.revokeObjectURL(u);
    urlCache.delete(k);
  });
  await delMany(keysToDelete, blobs());
}

export interface ProjectRecord<T = unknown> {
  id: string;
  name: string;
  tool: string;
  createdAt: number;
  updatedAt: number;
  thumb?: string; // blob key
  /** media blobs referenced by the state: sourceId → blob key */
  media: Record<string, { key: string; name: string }>;
  state: T;
}

export async function saveProject<T>(p: ProjectRecord<T>) {
  await set(p.id, p, projects());
}

export async function loadProject<T>(id: string): Promise<ProjectRecord<T> | undefined> {
  return get<ProjectRecord<T>>(id, projects());
}

export async function listProjects(): Promise<ProjectRecord[]> {
  const ks = await keys(projects());
  const all = await getMany<ProjectRecord>(ks as string[], projects());
  return all.filter((p): p is ProjectRecord => !!p).sort((a, b) => b.updatedAt - a.updatedAt);
}

const projectKeys = (p: ProjectRecord) => [...Object.values(p.media).map((m) => m.key), ...(p.thumb ? [p.thumb] : [])];

/** Deletes a project and only those blobs no other project (or the profile mock-up) still references. */
export async function deleteProject(id: string, keepKeys: string[] = []) {
  const p = await loadProject(id);
  await del(id, projects());
  if (!p) return;
  const inUse = new Set<string>(keepKeys);
  for (const other of await listProjects()) projectKeys(other).forEach((k) => inUse.add(k));
  try {
    const prof = JSON.parse(localStorage.getItem("spe:profile") ?? "{}")?.state;
    if (prof) [prof.avatar, prof.frame, prof.background, ...(prof.showcases ?? []).flatMap((s: { images: string[] }) => s.images)].forEach((k) => k && inUse.add(k));
  } catch {
    /* ignore */
  }
  await deleteBlobs(projectKeys(p).filter((k) => !inUse.has(k)));
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? 0, quota: e.quota ?? 0 };
}

export async function clearAll() {
  const { clear } = await import("idb-keyval");
  await clear(blobs());
  await clear(projects());
  urlCache.forEach((u) => URL.revokeObjectURL(u));
  urlCache.clear();
}
