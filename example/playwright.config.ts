import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const HDD_RESULTS_DIR = 'D:/agent-browser/screenshots/rn-lekha/playwright-results';
const outputDir = fs.existsSync('D:/agent-browser/screenshots/rn-lekha')
  ? HDD_RESULTS_DIR
  : './test-results';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  workers: 1,
  fullyParallel: false,
  reporter: [['list']],
  outputDir,
  use: {
    baseURL: process.env.LEKHA_BASE_URL || 'http://localhost:8089',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
    screenshot: 'only-on-failure',
  },
});
