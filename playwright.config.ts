import { defineConfig, devices } from '@playwright/test';

const BACKEND_DIR = process.env.E2E_BACKEND_DIR ?? '../BackEndTFG';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://localhost:4300',
    locale: 'es-ES',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'Firebase',
      command:
        'npx firebase emulators:start --only auth,firestore --project tfg-fib-41049 --config e2e/firebase.json',
      url: 'http://127.0.0.1:9099',
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      name: 'API',
      command: 'npm run start:e2e',
      cwd: BACKEND_DIR,
      url: 'http://localhost:3100',
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      name: 'Web',
      command: 'npx ng serve --configuration e2e --port 4300',
      url: 'http://localhost:4300',
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
