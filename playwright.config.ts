import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests', timeout: 90000, workers: 1,
  use: { baseURL: 'http://127.0.0.1:5179', viewport: { width: 390, height: 844 }, launchOptions: { executablePath: process.env.CHROME_PATH || (process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : undefined) }, screenshot: 'only-on-failure' },
  outputDir: './artifacts/test-results',
  webServer: [
    { command: 'node scripts/e2e-server.mjs', url: 'http://127.0.0.1:8790/api/health', timeout: 20000 },
    { command: 'VITE_API_BASE=http://127.0.0.1:8790 npx uni --host 127.0.0.1 --port 5179', url: 'http://127.0.0.1:5179', timeout: 60000 },
  ],
})
