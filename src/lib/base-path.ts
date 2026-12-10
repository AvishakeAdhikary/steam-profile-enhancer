/** Absolute URL for a file in /public, honouring the GitHub Pages basePath. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function publicUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") return `${BASE_PATH}${p}`;
  return new URL(`${BASE_PATH}${p}`, window.location.origin).href;
}
