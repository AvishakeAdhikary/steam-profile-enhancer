import { expect, test } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { open } from "./helpers";

test.beforeEach(({}, info) => test.skip(info.project.name === "cpu", "gallery is engine-independent"));

test("gallery: search, open a design in its tool, then share it back as a submission zip", async ({ page }, info) => {
  await open(page, info, "gallery/");
  const cards = page.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 2 }) });
  await expect(cards).toHaveCount(5);
  await page.getByRole("searchbox", { name: "search the gallery" }).fill("winter snow");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Snowfall");
  await page.getByRole("button", { name: "#winter" }).click();
  await expect(page.getByRole("button", { name: "#winter" })).toHaveAttribute("aria-pressed", "true");

  // preview images are real files
  const ok = await cards.first().locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(ok).toBe(true);

  await cards.first().getByRole("button", { name: /open in designer/i }).click();
  await page.waitForURL(/designer\/\?project=/);
  await expect(page.getByText(/Opened “Snowfall”/)).toBeVisible({ timeout: 15_000 });

  // the imported project is in the library: share it
  await open(page, info, "gallery/");
  await page.getByRole("button", { name: "+ share yours" }).click();
  const dialog = page.getByRole("dialog", { name: "share a design" });
  await expect(dialog.getByRole("combobox", { name: "project" })).toContainText("Snowfall");
  const dl = dialog.getByRole("button", { name: /download submission zip/ });
  await expect(dl).toBeDisabled();
  await dialog.getByRole("textbox", { name: "title" }).fill("My winter");
  await dialog.getByRole("textbox", { name: /your name/ }).fill("tester");
  await dialog.getByRole("textbox", { name: "tags" }).fill("Winter, blue!");
  await expect(dl).toBeEnabled();
  const [file] = await Promise.all([page.waitForEvent("download"), dl.click()]);
  expect(file.suggestedFilename()).toBe("gallery_my-winter.zip");
  const files = unzipSync(new Uint8Array(readFileSync((await file.path())!)));
  expect(Object.keys(files).sort()).toEqual(["my-winter/entry.json", "my-winter/preview.png", "my-winter/project.spe"]);
  expect(JSON.parse(strFromU8(files["my-winter/entry.json"]))).toMatchObject({ title: "My winter", author: "tester", tool: "designer", tags: ["winter", "blue"], license: "CC0-1.0" });
  const issue = await dialog.getByRole("link", { name: /submission form on GitHub/ }).getAttribute("href");
  expect(issue).toContain("template=gallery.yml");
  expect(issue).toContain("entry-tool=designer");
});
