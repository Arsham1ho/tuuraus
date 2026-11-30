import { defineConfig } from "@playwright/test";

/** Tests start in the planner; the intro has its own test with empty storage. */
const seen = (origin: string) => ({ cookies: [], origins: [{ origin, localStorage: [{ name: "tuuraus-intro", value: "seen" }] }] });

export default defineConfig({
  testDir: "e2e",
  projects: [
    { name: "browser", testIgnore: /api\.spec\.ts/, use: { baseURL: "http://localhost:4173", storageState: seen("http://localhost:4173") } },
    { name: "api", testMatch: /api\.spec\.ts/, use: { baseURL: "http://localhost:5180", storageState: seen("http://localhost:5180") } },
  ],
  webServer: [
    { command: "npm run build && npx vite preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true },
    { command: "TUURAUS_API=memory npx vite --port 5180 --strictPort", port: 5180, reuseExistingServer: true },
  ],
});
