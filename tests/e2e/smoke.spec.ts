import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { open } from "./helpers";

const routes = [...readFileSync("src/lib/tools.ts", "utf8").matchAll(/href: "\/([^"]*)"/g)].map((m) => m[1]);

test("every tool route renders without errors", async ({ page }, info) => {
  test.skip(info.project.name === "cpu", "routes are engine-independent");
  expect(routes.length).toBeGreaterThan(25);
  for (const r of ["", ...routes]) {
    const errors = await open(page, info, r);
    expect(errors, `/${r}`).toEqual([]);
  }
});
