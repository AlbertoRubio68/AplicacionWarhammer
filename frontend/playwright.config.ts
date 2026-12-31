import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
export default defineConfig({
  testDir: './e2e',
  use: { baseURL, viewport: { width: 390, height: 844 } },
  webServer: { command: 'npm run preview', url: baseURL, reuseExistingServer: false },
});
