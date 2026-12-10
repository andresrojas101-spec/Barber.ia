import { expect, test } from "@playwright/test";
import { EL_PRADO, KEVIN, TODAY, USERS, login, money, one, revenueSince, sql, trackErrors } from "./helpers";

test.describe.configure({ mode: "serial" });

test.describe("Caja", () => {
  let saleId = "";

  test("registrar una venta: total correcto, queda a tiempo y suma en el panel", async ({ page }) => {
    const errors = trackErrors(page);
    await login(page, USERS.gerente);
    const before = await revenueSince(TODAY);

    await page.goto("/caja/nueva");
    await page.selectOption('select[name="barber_id"]', KEVIN);
    await page.selectOption("#add_service", "cccccccc-0000-4000-8000-000000000002");
    await page.getByRole("button", { name: "Agregar otro Corte + barba" }).click();
    await page.selectOption("#add_service", "cccccccc-0000-4000-8000-000000000004");
    await page.selectOption('select[name="payment_method"]', "nequi");
    await page.fill('input[name="discount"]', "4000");
    await page.fill('input[name="tip"]', "5000");
    // Total en vivo: 38.000 × 2 + 8.000 − 4.000 + 5.000
    await expect(page.locator("dl").getByText("Total", { exact: true }).locator("..")).toContainText(
      "85.000",
    );

    const t0 = Date.now();
    await page.getByRole("button", { name: "Registrar venta" }).click();
    await expect(page).toHaveURL(/\/caja\/[0-9a-f-]{36}\?nueva=1/);
    const saveMs = Date.now() - t0;
    test.info().annotations.push({ type: "tiempo", description: `Registrar venta: ${saveMs} ms` });
    expect(saveMs, "registrar una venta tarda menos de 2 s").toBeLessThan(2_000);
    await expect(page.getByText("Venta registrada.")).toBeVisible();

    saleId = page.url().match(/caja\/([0-9a-f-]{36})/)![1];
    const sale = await one<{
      subtotal: number;
      discount: number;
      tip: number;
      total: number;
      entry_type: string;
      barber_id: string;
      items: number;
    }>(
      `select subtotal::int, discount::int, tip::int, total::int, entry_type, barber_id,
              (select sum(quantity)::int from sale_items where sale_id = s.id) as items
         from sales s where id = $1`,
      [saleId],
    );
    expect(sale).toMatchObject({
      subtotal: 84000,
      discount: 4000,
      tip: 5000,
      total: 85000,
      entry_type: "on_time",
      barber_id: KEVIN,
      items: 3,
    });

    const after = await revenueSince(TODAY);
    expect(after.total - before.total).toBe(85000);
    await page.goto("/");
    expect(money(await page.getByTestId("kpi-Hoy").locator("p").nth(1).textContent())).toBe(after.total);
    expect(errors).toEqual([]);
  });

  test("la tirilla pública se abre sin iniciar sesión", async ({ browser }) => {
    const { receipt_token } = await one<{ receipt_token: string }>(
      "select receipt_token from sales where id = $1",
      [saleId],
    );
    const context = await browser.newContext();
    const page = await context.newPage();
    const res = await page.goto(`/t/${receipt_token}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByText("Barbería El Prado").first()).toBeVisible();
    await expect(page.locator("body")).toContainText("85.000");
    await expect(page.locator("body")).toContainText("Corte + barba");
    const bad = await page.goto(`/t/00000000-0000-4000-8000-000000000000`);
    expect(bad?.status()).toBe(404);
    await context.close();
  });

  test("anular exige motivo y la venta deja de sumar", async ({ page }) => {
    await login(page, USERS.gerente);
    const before = await revenueSince(TODAY);
    await page.goto(`/caja/${saleId}`);
    page.on("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Anular venta" }).click();
    // Sin motivo el navegador no envía el formulario.
    expect((await one<{ status: string }>("select status from sales where id = $1", [saleId])).status).toBe(
      "active",
    );

    await page.fill('input[name="void_reason"]', "Prueba de anulación");
    await page.getByRole("button", { name: "Anular venta" }).click();
    await expect(page.getByText(/Anulada/).first()).toBeVisible();
    const sale = await one<{ status: string; void_reason: string }>(
      "select status, void_reason from sales where id = $1",
      [saleId],
    );
    expect(sale).toEqual({ status: "voided", void_reason: "Prueba de anulación" });
    expect(before.total - (await revenueSince(TODAY)).total).toBe(85000);
  });

  test("aprobar un registro tardío lo suma al día en que se hizo", async ({ page }) => {
    await login(page, USERS.gerente);
    const pending = await one<{ id: string; day: string; total: number }>(
      `select id, (performed_at at time zone 'America/Bogota')::date::text as day, total::int
         from sales where business_id = $1 and review_status = 'pending' and status = 'active' limit 1`,
      [EL_PRADO],
    );
    const dayBefore = await one<{ total: number }>(
      "select coalesce(sum(total), 0)::int as total from daily_revenue where business_id = $1 and day = $2",
      [EL_PRADO, pending.day],
    );
    await page.goto("/pendientes");
    await page.getByRole("button", { name: "Aprobar" }).first().click();
    await expect
      .poll(
        async () =>
          (await one<{ s: string }>("select review_status as s from sales where id = $1", [pending.id])).s,
      )
      .toBe("approved");
    const dayAfter = await one<{ total: number }>(
      "select coalesce(sum(total), 0)::int as total from daily_revenue where business_id = $1 and day = $2",
      [EL_PRADO, pending.day],
    );
    expect(dayAfter.total - dayBefore.total).toBe(pending.total);
    await page.goto("/");
    await expect(page.getByText(/registro tardío por aprobar/)).toHaveCount(0);
  });
});

test.describe("Agenda", () => {
  test("agendar una cita y bloquear otra que se cruza", async ({ page }) => {
    await login(page, USERS.gerente);
    const { day } = await one<{ day: string }>(`select (${TODAY} + 6)::text as day`);
    const fill = async () => {
      await page.goto("/citas/nueva");
      await page.selectOption('select[name="barber_id"]', KEVIN);
      await page.selectOption('select[name="service_id"]', "cccccccc-0000-4000-8000-000000000001");
      await page.fill('input[name="day"]', day);
      await page.fill('input[name="time"]', "15:00");
      await page.selectOption('select[name="client_id"]', { index: 1 });
      await page.getByRole("button", { name: /Agendar|Guardar/ }).click();
    };
    await fill();
    await expect(page).toHaveURL(new RegExp(`/citas\\?dia=${day}`));
    const created = await one<{ n: number; local: string }>(
      `select count(*)::int as n, min(to_char(starts_at at time zone 'America/Bogota', 'HH24:MI')) as local
         from appointments where barber_id = $1 and (starts_at at time zone 'America/Bogota')::date = $2`,
      [KEVIN, day],
    );
    expect(created).toEqual({ n: 1, local: "15:00" });

    await fill();
    await expect(page.getByText("Ese horario se cruza con otra cita del mismo barbero")).toBeVisible();
    expect(
      (
        await sql(
          "select 1 from appointments where barber_id = $1 and (starts_at at time zone 'America/Bogota')::date = $2",
          [KEVIN, day],
        )
      ).length,
    ).toBe(1);
  });
});

test.describe("Permisos por rol", () => {
  test("el barbero solo ve lo suyo y no entra a reportes", async ({ page }) => {
    await login(page, USERS.kevin);
    await expect(page.getByRole("link", { name: /Reportes/ })).toHaveCount(0);
    await page.goto("/reportes");
    await expect(page).toHaveURL(/\/$/);

    const mine = await one<{ n: number }>(
      `select count(*)::int as n from sales
        where barber_id = $1 and (performed_at at time zone 'America/Bogota')::date = ${TODAY}`,
      [KEVIN],
    );
    const all = await one<{ n: number }>(
      `select count(*)::int as n from sales where business_id = $1 and (performed_at at time zone 'America/Bogota')::date = ${TODAY}`,
      [EL_PRADO],
    );
    expect(all.n).toBeGreaterThan(mine.n);
    await page.goto("/caja");
    await expect(page.locator('a[href^="/caja/"]:not([href="/caja/nueva"])')).toHaveCount(mine.n);
  });

  test("el administrador ve el consolidado de todas las barberías", async ({ page }) => {
    await login(page, USERS.admin);
    await page.goto("/");
    const all = await revenueSince(TODAY, null);
    expect(money(await page.getByTestId("kpi-Hoy").locator("p").nth(1).textContent())).toBe(all.total);
  });
});
