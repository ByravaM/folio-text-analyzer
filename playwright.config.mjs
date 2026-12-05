import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 3,
  timeout: 90000,
  use: { baseURL: process.env.FOLIO_TEST_URL || 'http://127.0.0.1:3125' },
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({
    name: browserName, use: { browserName }
  }))
});
