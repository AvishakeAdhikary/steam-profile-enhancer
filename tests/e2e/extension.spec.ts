import { chromium, expect, test, type BrowserContext, type Request } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Loads the real extension in Chromium and runs a 3-file queue against a mock of Steam's upload page
 * (Playwright serves it for https://steamcommunity.com, so nothing reaches Steam).
 */
const EXT = join(process.cwd(), "extension");

const UPLOAD_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Steam Community :: Upload</title></head><body>
<form id="SubmitItemForm" method="post" enctype="multipart/form-data" action="https://steamcommunity.com/sharedfiles/upload/">
  <input type="hidden" name="consumer_app_id" value="767">
  <input type="hidden" name="file_type" value="3">
  <input type="hidden" name="visibility" value="2">
  <input type="hidden" name="image_width" value="">
  <input type="hidden" name="image_height" value="">
  <input type="file" name="file" id="file">
  <input type="text" name="title" id="title">
  <textarea name="description"></textarea>
  <label><input type="checkbox" name="agree_terms" id="agree_terms"> I agree to the terms</label>
  <button type="submit">Save and Continue</button>
</form></body></html>`;

const details = (title: string) => `<!doctype html><html><head><meta charset="utf-8"><title>Steam Workshop :: ${title}</title></head><body><div class="workshopItemTitle">${title}</div></body></html>`;

test.setTimeout(120_000);

let ctx: BrowserContext;
const posts: { title: string; fields: Record<string, string>; fileName: string; fileBytes: number }[] = [];

test.beforeAll(async () => {
  test.skip(test.info().project.name === "cpu", "extension test runs once, in Chromium");
  ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "spe-ext-")), {
    channel: "chromium",
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    viewport: { width: 1400, height: 900 },
  });
  await ctx.route("https://steamcommunity.com/**", async (route, req: Request) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith("/sharedfiles/edititem/")) return route.fulfill({ contentType: "text/html", body: UPLOAD_PAGE });
    if (url.pathname === "/sharedfiles/upload/" && req.method() === "POST") {
      const body = req.postDataBuffer()!.toString("latin1");
      const field = (n: string) => body.match(new RegExp(`name="${n}"\\r\\n\\r\\n([^\\r]*)`))?.[1] ?? "";
      const file = body.match(/name="file"; filename="([^"]*)"\r\nContent-Type: [^\r]*\r\n\r\n([\s\S]*?)\r\n--/);
      const title = Buffer.from(field("title"), "latin1").toString("utf8");
      posts.push({ title, fields: Object.fromEntries(["consumer_app_id", "file_type", "visibility", "image_width", "image_height", "agree_terms"].map((k) => [k, field(k)])), fileName: file?.[1] ?? "", fileBytes: file?.[2].length ?? 0 });
      // a client-side redirect: Playwright doesn't intercept HTTP redirects it fulfilled itself
      return route.fulfill({ contentType: "text/html", body: `<script>location.replace("/sharedfiles/filedetails/?id=${posts.length}")</script>` });
    }
    if (url.pathname.startsWith("/sharedfiles/filedetails/")) return route.fulfill({ contentType: "text/html", body: details(posts[Number(url.searchParams.get("id")) - 1]?.title ?? "?") });
    return route.fulfill({ status: 404, body: "" });
  });
  // anything else Steam-hosted is blocked rather than fetched
  await ctx.route(/steampowered\.com|steamstatic\.com|akamaihd\.net/, (r) => r.abort());
});
test.afterAll(async () => ctx?.close());

test("uploader: site detects it, queues 3 files, fills Steam's form and walks the queue", async ({ baseURL }) => {
  const page = await ctx.newPage();
  await page.goto(`${baseURL}uploader/`);
  await expect(page.getByRole("status").filter({ hasText: "is installed" })).toBeVisible({ timeout: 15_000 });

  // queue: two workshop parts and one tall artwork, sent the way the export panel does.
  // open:false keeps the extension from opening its own tab, which the mock can't intercept
  const queued = await page.evaluate(async () => {
    const gif = (n: number) => new Blob([new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, n, 0, 1, 0, 0, 0, 0, 0x21])], { type: "image/gif" });
    const id = "t1";
    return await new Promise<{ ok: boolean; count: number }>((resolve) => {
      window.addEventListener("message", (e) => e.data?.source === "spe-uploader" && e.data.type === "uploader:queued" && e.data.id === id && resolve(e.data));
      window.postMessage(
        {
          source: "spe-app",
          type: "uploader:queue",
          id,
          job: {
            label: "test kit",
            open: false,
            items: [
              { order: 2, name: "02_workshop-A_row1_part2.gif", title: "test kit · Workshop A 02", mode: "workshop", data: gif(2) },
              { order: 1, name: "01_workshop-A_row1_part1.gif", title: "test kit · Workshop A 01", mode: "workshop", data: gif(1) },
              { order: 3, name: "01_featured_630.gif", title: "test kit · Featured 03", mode: "artwork-long", data: gif(3) },
            ],
          },
        },
        window.location.origin,
      );
    });
  });
  expect(queued).toMatchObject({ ok: true, count: 3 });

  const steam = await ctx.newPage();
  await steam.goto("https://steamcommunity.com/sharedfiles/edititem/767/3/");
  for (let i = 0; i < 3; i++) {
    await steam.waitForURL(/edititem/);
    const panel = steam.getByRole("region", { name: "SPE Uploader" });
    await expect(panel).toContainText(`${i + 1}/3`);
    await expect(steam.locator("#file")).toHaveJSProperty("files.length", 1);
    // Steam's agreement is never ticked for you
    await expect(steam.locator("#agree_terms")).not.toBeChecked();
    await steam.locator("#agree_terms").check();
    await panel.getByRole("button", { name: "save now" }).click();
    await steam.waitForURL(/filedetails/);
    await expect(steam.getByRole("region", { name: "SPE Uploader" })).toContainText(i < 2 ? "uploaded" : "All 3 files uploaded");
  }

  expect(posts.map((p) => p.fileName)).toEqual(["01_workshop-A_row1_part1.gif", "02_workshop-A_row1_part2.gif", "01_featured_630.gif"]);
  expect(posts[0].title).toBe("test kit · Workshop A 01");
  expect(posts[0].fields).toMatchObject({ consumer_app_id: "480", file_type: "0", visibility: "0", agree_terms: "on" });
  expect(posts[2].fields).toMatchObject({ consumer_app_id: "767", file_type: "3", image_width: "1000", image_height: "1" });
  expect(posts.every((p) => p.fileBytes === 14)).toBe(true);
});
