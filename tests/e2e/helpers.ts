import { expect, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";

export const fixture = (name: string) => join(process.cwd(), "tests", "fixtures", name);

/** Opens a route (relative, e.g. "workshop/") on the GPU or the forced CPU path, with no boot animation. */
export async function open(page: Page, info: TestInfo, route: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const q = info.project.name === "cpu" ? "?engine=cpu" : "";
  await page.goto(route + q);
  await expect(page.locator("h1").first()).toBeVisible();
  return errors;
}

export async function dropFiles(page: Page, names: string[]) {
  await page.locator('input[type="file"]').first().setInputFiles(names.map(fixture));
}

export async function downloadZip(page: Page, click: () => Promise<void>) {
  const [dl] = await Promise.all([page.waitForEvent("download"), click()]);
  const path = await dl.path();
  const files = unzipSync(new Uint8Array(readFileSync(path!)));
  return { name: dl.suggestedFilename(), files };
}

export const gifSize = (b: Uint8Array) => ({ w: b[6] | (b[7] << 8), h: b[8] | (b[9] << 8) });

/** counts image descriptors (frames) by walking the GIF block structure */
export function gifFrames(b: Uint8Array): number {
  let p = 13;
  if (b[10] & 0x80) p += 3 * (1 << ((b[10] & 7) + 1));
  let n = 0;
  const skipSub = () => {
    while (b[p]) p += b[p] + 1;
    p++;
  };
  while (p < b.length) {
    const t = b[p++];
    if (t === 0x2c) {
      n++;
      const flags = b[p + 8];
      p += 9;
      if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
      p++; // LZW min code size
      skipSub();
    } else if (t === 0x21) {
      p++;
      skipSub();
    } else break; // trailer (0x3B) or Steam's 0x21-patched end
  }
  return n;
}
