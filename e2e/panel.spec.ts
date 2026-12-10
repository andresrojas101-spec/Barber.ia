import { expect, test } from "@playwright/test";
import {
  EL_PRADO,
  MONTH_START,
  TODAY,
  USERS,
  WEEK_START,
  login,
  money,
  one,
  revenueSince,
  sql,
  trackErrors,
} from "./helpers";

test.describe("Panel: cifras iguales a la base de datos", () => {
  test("Hoy, semana y mes coinciden con las ventas válidas", async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, USERS.gerente);

    for (const [label, from] of [
      ["Hoy", TODAY],
      ["Esta semana", WEEK_START],
      ["Este mes", MONTH_START],
    ] as const) {
      const expected = await revenueSince(from);
      const tile = page.getByTestId(`kpi-${label}`);
      await expect(tile.locator("p").nth(1), `total de "${label}"`).toHaveText(
        new RegExp(expected.total.toLocaleString("es-CO").replace(/\./g, "\\.") + "$"),
      );
      await expect(tile, `servicios de "${label}"`).toContainText(`${expected.count} servicio`);
    }
    expect(errors).toEqual([]);
  });

  test("no cuenta ventas anuladas, pendientes, rechazadas ni de otra barbería", async ({ page }) => {
    await login(page, USERS.gerente);
    const raw = await one<{ total: number }>(
      `select coalesce(sum(total), 0)::int as total from sales
        where business_id = $1 and (performed_at at time zone 'America/Bogota')::date = ${TODAY}
          and status = 'active' and review_status in ('not_required', 'approved')`,
      [EL_PRADO],
    );
    const excluded = await one<{ n: number }>(
      `select count(*)::int as n from sales
        where (status = 'voided' or review_status in ('pending', 'rejected') or business_id <> $1)`,
      [EL_PRADO],
    );
    expect(excluded.n, "los datos de prueba incluyen casos que no deben sumar").toBeGreaterThan(0);
    const shown = money(await page.getByTestId("kpi-Hoy").locator("p").nth(1).textContent());
    expect(shown).toBe(raw.total);
  });

  test("destacados: barbero del mes, mejor día y ticket promedio", async ({ page }) => {
    await login(page, USERS.gerente);
    const top = await one<{ name: string; total: number }>(
      `select m.display_name as name, sum(r.total)::int as total
         from daily_revenue r join business_members m on m.id = r.barber_id
        where r.business_id = $1 and r.day >= ${MONTH_START}
        group by m.display_name order by 2 desc limit 1`,
      [EL_PRADO],
    );
    const month = await revenueSince(MONTH_START);
    const best = await one<{ total: number }>(
      `select sum(total)::int as total from daily_revenue
        where business_id = $1 and day > ${TODAY} - 30 and day <= ${TODAY}
        group by day order by 1 desc limit 1`,
      [EL_PRADO],
    );

    const slide = (kicker: string) =>
      page.locator('[aria-roledescription="lámina"]').filter({ hasText: kicker });
    await expect(slide("Barbero del mes")).toContainText(top.name);
    expect(money(await slide("Barbero del mes").locator("p").nth(2).textContent())).toBe(top.total);
    expect(money(await slide("Mejor día").locator("p").nth(2).textContent())).toBe(best.total);
    expect(money(await slide("Ticket promedio").locator("p").nth(1).textContent())).toBe(
      Math.round(month.total / month.count),
    );
  });

  test("por barbero y medios de pago suman el total del mes", async ({ page }) => {
    await login(page, USERS.gerente);
    const month = await revenueSince(MONTH_START);
    const sumOf = async (heading: string) => {
      const section = page.locator("section").filter({ has: page.getByRole("heading", { name: heading }) });
      const values = await section.locator("li span.font-medium").allTextContents();
      return values.reduce((s, v) => s + money(v), 0);
    };
    expect(await sumOf("Por barbero este mes")).toBe(month.total);
    expect(await sumOf("Medios de pago este mes")).toBe(month.total);
  });

  test("agenda de hoy muestra las citas activas del día en orden", async ({ page }) => {
    await login(page, USERS.gerente);
    const expected = await sql<{ name: string }>(
      `select c.full_name as name from appointments a join clients c on c.id = a.client_id
        where a.business_id = $1 and (a.starts_at at time zone 'America/Bogota')::date = ${TODAY}
          and a.status not in ('cancelled', 'no_show')
        order by a.starts_at limit 6`,
      [EL_PRADO],
    );
    const section = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Agenda de hoy" }) });
    const names = await section.locator("li span.truncate.font-medium").allTextContents();
    expect(names).toEqual(expected.map((r) => r.name));
  });
});

test.describe("Carrusel de destacados (computador)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, USERS.gerente);
    await page.mouse.move(0, 0);
  });

  const carousel = (page: import("@playwright/test").Page) =>
    page.locator('[aria-roledescription="carrusel"]');

  test("flechas, puntos y teclado mueven las láminas", async ({ page }) => {
    const c = carousel(page);
    const slides = c.locator('[aria-roledescription="lámina"]');
    const dots = c.getByRole("button", { name: /Ir a la lámina/ });
    const n = await slides.count();
    expect(n).toBeGreaterThanOrEqual(4);
    await expect(dots).toHaveCount(n);
    await expect(dots.first()).toHaveAttribute("aria-current", "true");
    await expect(c.getByRole("button", { name: "Anterior" })).toBeDisabled();

    const track = c.locator('[tabindex="0"]');
    const scroll = () => track.evaluate((el) => el.scrollLeft);

    await c.getByRole("button", { name: "Siguiente" }).click();
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
    expect(await scroll()).toBeGreaterThan(0);
    await expect(c.getByRole("button", { name: "Anterior" })).toBeEnabled();

    await dots.last().click();
    await expect(dots.last()).toHaveAttribute("aria-current", "true");
    await expect(c.getByRole("button", { name: "Siguiente" })).toBeDisabled();

    await track.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(dots.last()).not.toHaveAttribute("aria-current", "true");
    await dots.first().click();
    await expect(dots.first()).toHaveAttribute("aria-current", "true");
    await expect.poll(scroll, { message: "vuelve exactamente al inicio" }).toBe(0);
  });

  test("avanza solo cada 5 segundos", async ({ page }) => {
    const dots = carousel(page).getByRole("button", { name: /Ir a la lámina/ });
    await expect(dots.first()).toHaveAttribute("aria-current", "true");
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "true", { timeout: 7_000 });
  });

  test("se detiene mientras el mouse está encima", async ({ page }) => {
    const c = carousel(page);
    await c.hover();
    await page.waitForTimeout(6_000);
    await expect(c.getByRole("button", { name: /Ir a la lámina/ }).first()).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  test("no se mueve solo si el usuario prefiere menos movimiento", async ({ browser }) => {
    const context = await browser.newContext({
      reducedMotion: "reduce",
      viewport: { width: 1360, height: 900 },
    });
    const page = await context.newPage();
    await login(page, USERS.gerente);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(6_000);
    await expect(
      carousel(page)
        .getByRole("button", { name: /Ir a la lámina/ })
        .first(),
    ).toHaveAttribute("aria-current", "true");
    await context.close();
  });
});

test.describe("Celular @movil", () => {
  test("deslizar el carrusel con el dedo cambia la lámina", async ({ page }) => {
    await login(page, USERS.gerente);
    const c = page.locator('[aria-roledescription="carrusel"]');
    const track = c.locator('[tabindex="0"]');
    const dots = c.getByRole("button", { name: /Ir a la lámina/ });
    await c.dispatchEvent("touchstart"); // pausa el avance automático, como un dedo real
    const box = (await track.boundingBox())!;
    // Gesto de deslizar: arrastre horizontal sobre el carril (scroll-snap hace el resto).
    await track.evaluate((el) => el.scrollBy({ left: el.clientWidth * 0.9 }));
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
    expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    await dots.nth(3).tap();
    await expect(dots.nth(3)).toHaveAttribute("aria-current", "true");
  });

  test("las tarjetas de Hoy/Semana/Mes se deslizan sin romper el ancho", async ({ page }) => {
    await login(page, USERS.gerente);
    const row = page.getByTestId("kpi-Hoy").locator("..");
    const overflow = await row.evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(overflow, "la fila de tarjetas es deslizable").toBe(true);
    await row.evaluate((el) => el.scrollBy({ left: el.clientWidth }));
    await expect(page.getByTestId("kpi-Este mes")).toBeInViewport();
  });

  for (const path of [
    "/",
    "/citas",
    "/citas?vista=semana",
    "/caja",
    "/caja/nueva",
    "/clientes",
    "/reportes",
    "/pendientes",
    "/servicios",
    "/equipo",
  ]) {
    test(`sin desborde horizontal en ${path}`, async ({ page }) => {
      const errors = trackErrors(page);
      await login(page, USERS.gerente);
      await page.goto(path);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `ancho de la página en ${path}`).toBeLessThanOrEqual(client);
      expect(errors).toEqual([]);
    });
  }
});
