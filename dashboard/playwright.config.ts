import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests', testMatch: /.*\.spec\.ts/,
  use: { baseURL: 'http://localhost:4173', channel: 'chrome' },
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', port: 4173, reuseExistingServer: true },
});
