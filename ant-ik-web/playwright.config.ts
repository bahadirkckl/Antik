import { defineConfig, devices } from '@playwright/test';

/**
 * ANT İK — Kapsamlı E2E Test Altyapısı
 *
 * İki proje:
 *  - "api": Tarayıcı gerektirmez. Tüm backend akışlarını (kayıt, aktivasyon, proje,
 *           vardiya/kadrolama, gizli yedek, dinamik SPV, saha alarmları, masraf) gerçek
 *           API uçları + canlı MySQL üzerinden uçtan uca doğrular. `npm run test:e2e` bunu çalıştırır.
 *  - "ui":  Chromium tarayıcısıyla görsel/DOM senaryoları (kayıt başarı mesajı, IBAN maskesi,
 *           SPV ekran kısıtlaması). `npm run test:e2e:ui` ile çalışır (önce: npx playwright install chromium).
 *
 * Sunucu otomatik başlatılır (webServer). XAMPP MySQL'in açık olması yeterlidir.
 */

const PORT = Number(process.env.E2E_PORT || 3000);
// Not: 'localhost' kullanılır; Next dev varsayılan olarak yalnızca localhost'u güvenli origin
// sayar. 127.0.0.1 allowedDevOrigins'te olmadığından HMR/JS chunk'ları engellenir → hydrate olmaz.
const BASE_URL = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  // Senaryolar veritabanı durumunu sırayla kurguladığı için tek worker en güvenlisidir.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // Yerel XAMPP MySQL yoğun çalışmada zaman zaman geçici bağlantı hatası verebilir;
  // 1 retry transient hataları otomatik toparlar (gerçek mantık hatalarını maskelemez).
  retries: process.env.CI ? 2 : 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    actionTimeout: 15_000,
  },
  projects: [
    {
      name: 'api',
      testMatch: /api[\\/].*\.spec\.ts$/,
    },
    {
      name: 'ui',
      testMatch: /ui[\\/].*\.spec\.ts$/,
      use: { ...devices['Desktop Chrome'], baseURL: BASE_URL },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
