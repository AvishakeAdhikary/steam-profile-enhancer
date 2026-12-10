import { expect, test } from "@playwright/test";
import { dropFiles, downloadZip, gifFrames, gifSize, open } from "./helpers";

const gifsOf = (files: Record<string, Uint8Array>) => Object.entries(files).filter(([n]) => n.endsWith(".gif")).sort(([a], [b]) => a.localeCompare(b));

test("designer: template with no media → animated workshop set", async ({ page }, info) => {
  const errors = await open(page, info, "designer/");
  await page.getByRole("button", { name: "Neon night" }).click();
  await page.getByRole("button", { name: /^export 5 files$/ }).click();
  const btn = page.getByRole("button", { name: /download zip/ });
  await expect(btn).toBeVisible({ timeout: 90_000 });
  const { files } = await downloadZip(page, () => btn.click());
  const gifs = gifsOf(files);
  expect(gifs).toHaveLength(5);
  for (const [, b] of gifs) {
    expect(gifSize(b).w).toBe(150);
    expect(gifFrames(b)).toBeGreaterThan(1);
    expect(b.at(-1)).toBe(0x21);
  }
  expect(errors).toEqual([]);
});

test("background cutter: workshop + artwork + avatar from one background", async ({ page }, info) => {
  test.skip(info.project.name === "cpu");
  const errors = await open(page, info, "background/");
  await dropFiles(page, ["bg1920.png"]);
  await expect(page.getByRole("button", { name: /cut & zip/ })).toBeEnabled({ timeout: 30_000 });
  const { name, files } = await downloadZip(page, () => page.getByRole("button", { name: /cut & zip/ }).click());
  expect(name).toContain("background-cut");
  const paths = Object.keys(files);
  expect(paths.filter((p) => /workshop.*\.(gif|png)$/.test(p))).toHaveLength(5);
  expect(paths.filter((p) => /artwork.*\.(gif|png)$/.test(p))).toHaveLength(2);
  expect(paths).toContain("avatar/avatar_184.png");
  expect(errors).toEqual([]);
});

test("kit: three files → workshop, artwork and featured in one zip", async ({ page }, info) => {
  test.skip(info.project.name === "cpu");
  const errors = await open(page, info, "kit/");
  await dropFiles(page, ["anim.gif", "clip.mp4", "still.png"]);
  await expect(page.getByText("still.png ·")).toBeVisible({ timeout: 30_000 });
  const { files } = await downloadZip(page, () => page.getByRole("button", { name: /build kit zip/ }).click());
  const media = Object.keys(files).filter((p) => /\.(gif|png|jpg)$/.test(p));
  expect(media.filter((p) => p.startsWith("01_workshop-A_tier1/"))).toHaveLength(5);
  expect(media.filter((p) => p.startsWith("02_artwork/"))).toHaveLength(2);
  expect(media.filter((p) => p.startsWith("03_featured/"))).toHaveLength(1);
  expect(Object.keys(files)).toContain("00_README.txt");
  expect(errors).toEqual([]);
});
