import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  use: {
    // Extensions require headed mode (Playwright's headless shell does not
    // load --load-extension); a Chrome window pops up briefly per test run.
    headless: false,
    launchOptions: {
      args: [
        '--disable-extensions-except=dist',
        '--load-extension=dist',
        '--no-sandbox',
      ],
    },
  },
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: 'http://127.0.0.1:8787/',
    reuseExistingServer: true,
    timeout: 15_000,
  },
})
