import { defineConfig, devices } from "@playwright/test";

const BASE = "/steam-profile-enhancer";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:4173${BASE}/`, acceptDownloads: true, trace: "retain-on-failure" },
  projects: [
    { name: "gpu", use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1000 } } },
    { name: "cpu", use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1000 } }, metadata: { engine: "cpu" } },
  ],
  webServer: { command: "node scripts/serve-out.mjs", url: `http://localhost:4173${BASE}/`, reuseExistingServer: true, env: { NEXT_PUBLIC_BASE_PATH: BASE, PORT: "4173" } },
});
