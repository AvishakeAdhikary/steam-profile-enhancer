import { expect, test, type Page } from "@playwright/test";
import { open } from "./helpers";

/**
 * On-device AI. These download real models from Hugging Face (~40 MB), so they only run when
 * SPE_AI_E2E=1. The cpu project forces the WASM backend; gpu uses WebGPU when the browser has it.
 */
test.skip(!process.env.SPE_AI_E2E, "set SPE_AI_E2E=1 to run the AI tests (downloads models)");
test.setTimeout(300_000);

/** a cartoon portrait: subject in the middle, flat sky and grass around it */
async function dropPortrait(page: Page, w = 640, h = 480) {
  await page.evaluate(
    async ([w, h]) => {
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext("2d")!;
      g.fillStyle = "#86b6ff";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#5c8a3a";
      g.fillRect(0, h * 0.75, w, h * 0.25);
      g.fillStyle = "#c0392b";
      g.beginPath();
      g.ellipse(w / 2, h, w * 0.27, h * 0.25, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = "#e0ac69";
      g.beginPath();
      g.ellipse(w / 2, h * 0.46, w * 0.12, h * 0.2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3b2314";
      g.beginPath();
      g.ellipse(w / 2, h * 0.33, w * 0.13, h * 0.11, 0, Math.PI, 0);
      g.fill();
      const blob = await c.convertToBlob({ type: "image/png" });
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "portrait.png", { type: "image/png" }));
      const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [w, h],
  );
}

async function setBackend(page: Page, info: { project: { name: string } }) {
  if (info.project.name !== "cpu") return;
  await page.evaluate(() => {
    const raw = localStorage.getItem("spe:settings");
    const v = raw ? JSON.parse(raw) : { state: {}, version: 0 };
    v.state.aiBackend = "wasm";
    localStorage.setItem("spe:settings", JSON.stringify(v));
  });
  await page.reload();
}

const SAMPLE = "https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/portrait-of-woman.jpg";

test("remove background → transparent PNG with the person kept", async ({ page, request }, info) => {
  await open(page, info, "remove-bg/");
  await setBackend(page, info);
  const photo = await (await request.get(SAMPLE)).body();
  await page.locator('input[type="file"]').first().setInputFiles({ name: "portrait.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByRole("button", { name: /remove background/i }).click();
  const link = page.locator('a[download$="_cutout.png"]');
  await expect(link).toBeVisible({ timeout: 240_000 });
  const a = await link.evaluate(async (el: HTMLAnchorElement) => {
    const bm = await createImageBitmap(await (await fetch(el.href)).blob());
    const c = new OffscreenCanvas(bm.width, bm.height);
    const g = c.getContext("2d")!;
    g.drawImage(bm, 0, 0);
    const at = (x: number, y: number) => g.getImageData(Math.round(x * bm.width), Math.round(y * bm.height), 1, 1).data[3];
    return { face: at(0.5, 0.45), hair: at(0.5, 0.15), wall: Math.max(at(0.05, 0.3), at(0.95, 0.3)) };
  });
  expect(a.face).toBeGreaterThan(200);
  expect(a.hair).toBeGreaterThan(200);
  expect(a.wall).toBeLessThan(30);
});

test("3D parallax → depth estimate and an animated GIF", async ({ page }, info) => {
  await open(page, info, "depth/");
  await setBackend(page, info);
  await dropPortrait(page);
  await page.getByRole("button", { name: /estimate depth/i }).click();
  await expect(page.getByRole("button", { name: /depth map/i }).first()).toBeEnabled({ timeout: 240_000 });
  await page.getByRole("button", { name: /export 3D animation/i }).click();
  const link = page.locator('a[download$=".gif"]');
  await expect(link).toBeVisible({ timeout: 120_000 });
  const gif = await link.evaluate(async (a: HTMLAnchorElement) => Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
  expect(gif.at(-1)).toBe(0x21);
  expect(gif[6] | (gif[7] << 8)).toBe(630);
});

test("AI upscale 2× (anime model)", async ({ page }, info) => {
  await open(page, info, "upscale/");
  await setBackend(page, info);
  await dropPortrait(page, 160, 120);
  await page.getByRole("button", { name: /AI \(on-device\)/ }).click();
  await page.getByRole("button", { name: /upscale with AI/i }).click();
  const link = page.locator('a[download$="_2x-ai.png"]');
  await expect(link).toBeVisible({ timeout: 240_000 });
  const w = await link.evaluate(async (a: HTMLAnchorElement) => (await createImageBitmap(await (await fetch(a.href)).blob())).width);
  expect(w).toBe(320);
});
