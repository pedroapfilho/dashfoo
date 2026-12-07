import { defineConfig, devices } from "@playwright/test";

const PORT = process.env.BENCH_PORT ?? "5184";
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  reporter: [["list"]],
  testDir: "./bench",
  testMatch: /.*\.bench\.ts/v,
  use: { baseURL: BASE_URL },
  webServer: {
    command: `pnpm exec vite build && pnpm exec vite preview --port ${PORT} --strictPort`,
    reuseExistingServer: false,
    timeout: 120_000,
    url: BASE_URL,
  },
});
