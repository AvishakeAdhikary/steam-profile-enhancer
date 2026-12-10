"use client";
/**
 * Hand a local file to another tool: the blob is parked in IndexedDB and the target page picks it
 * up from `?handoff=<key>` (see useSrcParam). Nothing leaves the browser.
 */
import { blobKey, deleteBlobs, getBlob, putBlob } from "./idb";
import { BASE_PATH } from "./base-path";

export interface SendTarget {
  href: string;
  label: string;
}

/** Tools that accept a dropped file, for "send to" menus. */
export const SEND_TARGETS: SendTarget[] = [
  { href: "/designer/", label: "Designer" },
  { href: "/character/", label: "Character" },
  { href: "/workshop/", label: "Workshop" },
  { href: "/artwork/", label: "Artwork" },
  { href: "/featured/", label: "Featured" },
  { href: "/avatar/", label: "Avatar" },
  { href: "/background/", label: "Bg cutter" },
  { href: "/convert/", label: "Converter" },
  { href: "/optimizer/", label: "Optimizer" },
  { href: "/upscale/", label: "Upscale" },
  { href: "/remove-bg/", label: "Remove bg" },
  { href: "/depth/", label: "3D parallax" },
];

export async function sendFile(blob: Blob, name: string, href: string) {
  const key = await putBlob(blob, blobKey("handoff"));
  sessionStorage.setItem(`spe:handoff:${key}`, name);
  const url = `${BASE_PATH}${href}?handoff=${encodeURIComponent(key)}`;
  window.location.assign(url);
}

export async function takeHandoff(key: string): Promise<File | null> {
  const blob = await getBlob(key);
  if (!blob) return null;
  const name = sessionStorage.getItem(`spe:handoff:${key}`) ?? "file";
  sessionStorage.removeItem(`spe:handoff:${key}`);
  await deleteBlobs([key]);
  return new File([blob], name, { type: blob.type });
}
