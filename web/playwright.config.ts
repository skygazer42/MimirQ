import { defineConfig, devices } from '@playwright/test'

const PORT = Number(process.env.PLAYWRIGHT_PORT || 3100)
const baseURL = `http://127.0.0.1:${PORT}`
const useProdServer = Boolean(process.env.CI) || process.env.PLAYWRIGHT_USE_PROD_SERVER === '1'
const useExternalServer = process.env.PLAYWRIGHT_EXTERNAL_SERVER === '1'
const reuseBuildOutput = process.env.PLAYWRIGHT_REUSE_BUILD === '1'
const runLiveStack = process.env.PLAYWRIGHT_LIVE_STACK === '1'
const browserChannel = process.env.PLAYWRIGHT_CHANNEL
const markdownImageProxySecret = process.env.MARKDOWN_IMAGE_PROXY_SECRET || 'playwright-markdown-image-proxy-secret'
const LOCAL_NO_PROXY_HOSTS = ['127.0.0.1', 'localhost']

function ensureLocalNoProxy(envName: 'NO_PROXY' | 'no_proxy') {
  const current = process.env[envName] || ''
  const entries = new Set(
    current
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  )
  for (const host of LOCAL_NO_PROXY_HOSTS) entries.add(host)
  process.env[envName] = Array.from(entries).join(',')
}

// The local webServer readiness probe must never be routed through a global proxy.
ensureLocalNoProxy('NO_PROXY')
ensureLocalNoProxy('no_proxy')

export default defineConfig({
  testDir: './e2e',
  testIgnore: runLiveStack ? undefined : /(?:live-stack\.smoke|remaining-batch-(?:one|two)-live)\.spec\.ts/,
  outputDir: './test-results/playwright',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  timeout: 120_000,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL,
    navigationTimeout: 90_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: browserChannel ? 'off' : 'retain-on-failure',
    viewport: { width: 1600, height: 1000 },
  },
  webServer: useExternalServer
    ? undefined
    : {
        command: useProdServer
          ? reuseBuildOutput
            ? 'pnpm start'
            : 'pnpm run build && pnpm start'
          : `node scripts/sync-monaco-assets.mjs && pnpm exec next dev --webpack -H 127.0.0.1 -p ${PORT}`,
        env: useProdServer
          ? { MARKDOWN_IMAGE_PROXY_SECRET: markdownImageProxySecret, HOST: '127.0.0.1', PORT: String(PORT) }
          : undefined,
        url: baseURL,
        reuseExistingServer: !process.env.CI && !useProdServer,
        stdout: 'pipe',
        stderr: 'pipe',
        timeout: useProdServer ? 900_000 : 120_000,
      },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(browserChannel ? { channel: browserChannel } : {}),
      },
    },
  ],
})
