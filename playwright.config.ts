import { defineConfig, devices } from "@playwright/test";
import { ANON_KEY, SERVICE_KEY } from "./e2e/supabase-shim.mjs";

/**
 * Pruebas de punta a punta: la app compilada en modo producción (`next build` +
 * `next start`) contra un Postgres local con las migraciones reales y datos de
 * prueba (e2e/seed.sql), servido por una API compatible con Supabase (RLS incluido).
 *
 * Requiere un Postgres local: DATABASE_URL=postgres://postgres@localhost:5432/postgres
 */
const ADMIN_DB = process.env.DATABASE_URL ?? "postgres://postgres@localhost:5432/postgres";
export const E2E_DB = ADMIN_DB.replace(/\/[^/?]*(\?|$)/, "/barberia_e2e$1");
process.env.E2E_DATABASE_URL = E2E_DB;

const SHIM = "http://localhost:54399";
const APP_PORT = 3200;

export default defineConfig({
  testDir: "./e2e",
  // Las pruebas comparten la base de datos (crean y anulan ventas): una a la vez.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    trace: "off",
    locale: "es-CO",
    timezoneId: "America/Bogota",
  },
  projects: [
    {
      name: "computador",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1360, height: 900 } },
      grepInvert: /@movil/,
    },
    { name: "celular", use: { ...devices["Pixel 7"] }, grep: /@movil/ },
  ],
  webServer: [
    {
      command: "./e2e/setup-db.sh && node e2e/start-shim.mjs",
      port: 54399,
      env: { DATABASE_URL: ADMIN_DB, E2E_DATABASE_URL: E2E_DB },
      reuseExistingServer: false,
      stdout: "pipe",
    },
    {
      command: `npx next build && npx next start -p ${APP_PORT}`,
      port: APP_PORT,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: SHIM,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
        SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
        NEXT_PUBLIC_APP_URL: `http://localhost:${APP_PORT}`,
      },
    },
  ],
});
