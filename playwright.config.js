import { defineConfig, devices } from '@playwright/test';

// тести піднімають власний сервер на окремому порту, щоб не залежати від того, що запущено в терміналі
const PORT = 4174;
// і другий — для зібраного сайту (як його викладають на хостинг): built-site.spec.js
export const BUILT_PORT = 4175;

export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
  },
  webServer: [
    {
      command: `node scripts/serve.js ${PORT}`,
      url: `http://127.0.0.1:${PORT}`,
      reuseExistingServer: false,
    },
    {
      command: `node scripts/build.js dist-e2e && node scripts/serve.js ${BUILT_PORT} dist-e2e`,
      url: `http://127.0.0.1:${BUILT_PORT}`,
      reuseExistingServer: false,
    },
  ],
  // п'ять браузерів зі скілу dev-workflow («Браузери»): три рушії на компʼютері й дві емуляції телефона
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'iphone', use: { ...devices['iPhone 15 Pro'] } },
    { name: 'android', use: { ...devices['Pixel 8'] } },
  ],
});
