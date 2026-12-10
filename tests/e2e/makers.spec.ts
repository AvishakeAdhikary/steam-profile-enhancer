import { expect, test } from "@playwright/test";
import { dropFiles, downloadZip, gifFrames, gifSize, open } from "./helpers";

const MB5 = 5 * 1024 * 1024;

test("workshop tier 3 from a GIF → 15 synced, hex-fixed 150px parts", async ({ page }, info) => {
  const errors = await open(page, info, "workshop/");
  await page.getByRole("button", { name: "3 rows", exact: true }).first().click();
  await dropFiles(page, ["anim.gif"]);
  await page.getByRole("button", { name: /^export 15 files$/ }).click();
  const btn = page.getByRole("button", { name: /download zip/ });
  await expect(btn).toBeVisible({ timeout: 90_000 });
  const { name, files } = await downloadZip(page, () => btn.click());
  expect(name).toMatch(/_\d{4}-\d{2}-\d{2}\.zip$/);
  const gifs = Object.entries(files).filter(([n]) => n.endsWith(".gif")).sort(([a], [b]) => a.localeCompare(b));
  expect(gifs).toHaveLength(15);
  expect(gifs[0][0]).toMatch(/01_workshop.*_row1_part1\.gif$/);
  expect(gifs[14][0]).toMatch(/15_workshop.*_row3_part5\.gif$/);
  const frames = new Set<number>();
  for (const [, b] of gifs) {
    expect(b.length).toBeLessThanOrEqual(MB5);
    expect(b.at(-1)).toBe(0x21);
    expect(gifSize(b).w).toBe(150);
    frames.add(gifFrames(b));
  }
  expect(frames.size).toBe(1);
  expect([...frames][0]).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test("artwork from an MP4 → 506 + 100 GIF pair", async ({ page }, info) => {
  const errors = await open(page, info, "artwork/");
  await dropFiles(page, ["clip.mp4"]);
  await page.getByRole("button", { name: /^export 2 files$/ }).click();
  const btn = page.getByRole("button", { name: /download zip/ });
  await expect(btn).toBeVisible({ timeout: 90_000 });
  const { files } = await downloadZip(page, () => btn.click());
  const gifs = Object.entries(files).filter(([n]) => n.endsWith(".gif")).sort(([a], [b]) => a.localeCompare(b));
  expect(gifs.map(([n]) => n.split("/").pop())).toEqual(["01_artwork_main-506.gif", "02_artwork_side-100.gif"]);
  expect(gifs.map(([, b]) => gifSize(b).w)).toEqual([506, 100]);
  expect(gifFrames(gifs[0][1])).toBe(gifFrames(gifs[1][1]));
  for (const [, b] of gifs) {
    expect(b.length).toBeLessThanOrEqual(MB5);
    expect(b.at(-1)).toBe(0x21);
  }
  expect(errors).toEqual([]);
});

test("hex fix batch", async ({ page }, info) => {
  test.skip(info.project.name === "cpu");
  await open(page, info, "hexfix/");
  await dropFiles(page, ["anim.gif", "still.png"]);
  const btn = page.getByRole("button", { name: /zip 2 files/ });
  await expect(btn).toBeEnabled();
  const { files } = await downloadZip(page, () => btn.click());
  const out = Object.values(files);
  expect(out).toHaveLength(2);
  for (const b of out) expect(b.at(-1)).toBe(0x21);
});
