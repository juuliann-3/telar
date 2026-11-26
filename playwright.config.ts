import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e/specs',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['json', { outputFile: 'e2e/resultados.json' }]],
  use: {
    baseURL: 'http://localhost:4173/',
    launchOptions: { executablePath: '/usr/bin/google-chrome' },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
  },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1440, height: 900 } }, grepInvert: /@solomovil/, testIgnore: /rendimiento\.spec/ },
    { name: 'movil', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, launchOptions: { executablePath: '/usr/bin/google-chrome' } }, grep: /@movil|@solomovil/, testIgnore: /rendimiento\.spec/ },
    // F1/F2: las medidas de rendimiento van al final y de una en una, sin otros tests compitiendo por la CPU
    { name: 'rendimiento-escritorio', testMatch: /rendimiento\.spec/, use: { viewport: { width: 1440, height: 900 } }, grepInvert: /@solomovil/, dependencies: ['escritorio', 'movil'] },
    { name: 'rendimiento-movil', testMatch: /rendimiento\.spec/, use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, launchOptions: { executablePath: '/usr/bin/google-chrome' } }, grep: /@solomovil/, dependencies: ['rendimiento-escritorio'] },
  ],
  webServer: { command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
});
