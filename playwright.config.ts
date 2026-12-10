import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_WEB_PORT ?? 3000);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  // Availability and reservation journeys share slots when they use the PostgreSQL fixture.
  workers: process.env.AVAILABILITY_STUDENT_FIXTURE ? 1 : undefined,
  use: { baseURL },
  webServer: {
    command: "npm run dev:web",
    env: { PORT: String(port) },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
