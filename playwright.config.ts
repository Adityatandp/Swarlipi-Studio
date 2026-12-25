import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

function detectChromiumExecutable(): string | undefined {
  const candidates: string[] = [];
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) {
    candidates.push(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  }
  candidates.push('/opt/ms-playwright/chromium-1255/chrome-linux64/chrome');
  if (fs.existsSync('/opt/ms-playwright')) {
    for (const entry of fs.readdirSync('/opt/ms-playwright')) {
      if (entry.startsWith('chromium-')) {
        candidates.push(path.join('/opt/ms-playwright', entry, 'chrome-linux64', 'chrome'));
      }
    }
  }
  candidates.push('/usr/bin/google-chrome');
  return candidates.find((candidate) => fs.existsSync(candidate));
}

const executablePath = detectChromiumExecutable();

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
