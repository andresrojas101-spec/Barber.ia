import { expect, test } from "@playwright/test";
import { USERS, login, trackErrors } from "./helpers";

/**
 * Tiempos de respuesta de cada pantalla con la app compilada (modo producción)
 * y la base de datos local. Mide lo que tarda la app en sí; en producción hay
 * que sumar la latencia de red hasta Supabase y Vercel.
 */
const PAGES = [
  "/",
  "/citas",
  "/citas?vista=semana",
  "/caja",
  "/caja/nueva",
  "/clientes",
  "/reportes",
  "/reportes?desde=2000-01-01",
  "/pendientes",
  "/servicios",
  "/equipo",
  "/cuenta",
];
const SERVER_BUDGET_MS = 800; // respuesta del servidor (HTML listo)
const LOAD_BUDGET_MS = 2_000; // página completa cargada

test("cada pantalla responde rápido y sin errores", async ({ page }) => {
  const errors = trackErrors(page);
  await login(page, USERS.gerente);
  const rows: string[] = [];
  for (const path of PAGES) {
    await page.goto(path); // primera visita: calienta cachés de la app
    const samples: { server: number; load: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await page.goto(path, { waitUntil: "load" });
      expect(res?.status(), path).toBe(200);
      samples.push(
        await page.evaluate(() => {
          const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
          return {
            server: Math.round(n.responseEnd - n.requestStart),
            load: Math.round(n.loadEventEnd - n.startTime),
          };
        }),
      );
    }
    const median = (k: "server" | "load") => samples.map((s) => s[k]).sort((a, b) => a - b)[1];
    rows.push(
      `${path.padEnd(28)} servidor ${String(median("server")).padStart(4)} ms · carga ${String(median("load")).padStart(4)} ms`,
    );
    expect.soft(median("server"), `${path}: respuesta del servidor`).toBeLessThan(SERVER_BUDGET_MS);
    expect.soft(median("load"), `${path}: carga completa`).toBeLessThan(LOAD_BUDGET_MS);
  }
  console.log("\nTiempos (mediana de 3):\n" + rows.join("\n"));
  test.info().annotations.push({ type: "tiempos", description: rows.join(" | ") });
  expect(errors).toEqual([]);
});

test("navegar por el menú es inmediato", async ({ page }) => {
  await login(page, USERS.gerente);
  const nav = page.locator("aside nav");
  for (const name of ["Agenda", "Caja y tirillas", "Clientes", "Reportes y comisiones", "Panel"]) {
    const t0 = Date.now();
    await nav.getByRole("link", { name }).click();
    await expect(nav.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    await page.waitForLoadState("networkidle");
    expect.soft(Date.now() - t0, `abrir ${name}`).toBeLessThan(1_500);
  }
});
