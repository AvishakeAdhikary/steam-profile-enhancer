import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { open } from "./helpers";

const routes = [...readFileSync("src/lib/tools.ts", "utf8").matchAll(/href: "\/([^"]*)"/g)].map((m) => m[1]);

/**
 * Accessibility audit: every route is scanned with axe (WCAG 2.2 A/AA rules). Serious and
 * critical violations fail the test; a full report is written to test-results/a11y-report.json.
 */
test("every route passes the axe audit (WCAG 2.2 AA)", async ({ page }, info) => {
  test.skip(info.project.name === "cpu", "markup is engine-independent");
  test.setTimeout(600_000);
  const report: Record<string, { id: string; impact: string | null | undefined; help: string; nodes: string[] }[]> = {};
  const failures: string[] = [];
  // the animated tool previews are decorative; scan them in their still state so results don't depend on timing
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const r of ["", ...routes]) {
    await open(page, info, r);
    await page.waitForTimeout(300);
    const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    report[`/${r}`] = res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")}  ::  ${n.html.slice(0, 160)}`) }));
    for (const v of res.violations) if (v.impact === "serious" || v.impact === "critical") failures.push(`/${r}: ${v.id} (${v.impact}) ×${v.nodes.length} — ${v.help} — ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  }
  writeFileSync("test-results/a11y-report.json", JSON.stringify(report, null, 2));
  expect(failures, failures.join("\n")).toEqual([]);
});

test("keyboard: skip link, palette and shortcut help work without a mouse", async ({ page }, info) => {
  test.skip(info.project.name === "cpu", "engine-independent");
  await open(page, info, "workshop/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: /skip to content/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("dialog", { name: /keyboard/i })).toBeVisible();
  await page.keyboard.press("Escape");
});
