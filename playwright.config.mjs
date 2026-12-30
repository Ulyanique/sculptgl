import { defineConfig } from '@playwright/test';

// Headless browser smoke test: serves the built app/ and drives the real
// UI. WebGL runs on SwiftShader (software GL) in CI sandboxes.
// Browsers are NOT installed by `npm install`; run once:
//   npx playwright install --with-deps chromium
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:8080',
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      // Override with PLAYWRIGHT_CHROMIUM_EXECUTABLE to run against a
      // system/custom Chromium (e.g. @sparticuz/chromium in sandboxes
      // where `playwright install` cannot download browsers).
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader'
      ]
    }
  },
  webServer: {
    command: 'npm run build && npm run server',
    url: 'http://127.0.0.1:8080/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
