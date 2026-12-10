import { expect, test } from "@playwright/test";
import { EL_PRADO, MONTH_START, TODAY, USERS, login, money, sql } from "./helpers";

test("comisiones por barbero = % × (ventas − descuentos) + propinas", async ({ page }) => {
  await login(page, USERS.gerente);
  const expected = await sql<{
    name: string;
    services: number;
    net: number;
    commission: number;
    tips: number;
    payout: number;
  }>(
    `select m.display_name as name,
            sum((select coalesce(sum(quantity), 0) from sale_items i where i.sale_id = s.id))::int as services,
            sum(s.subtotal - s.discount)::int as net,
            round(sum(s.subtotal - s.discount) * m.commission_pct / 100)::int as commission,
            sum(s.tip)::int as tips,
            (round(sum(s.subtotal - s.discount) * m.commission_pct / 100) + sum(s.tip))::int as payout
       from sales s join business_members m on m.id = s.barber_id
      where s.business_id = $1 and s.status = 'active' and s.review_status in ('not_required', 'approved')
        and (s.performed_at at time zone 'America/Bogota')::date between ${MONTH_START} and ${TODAY}
      group by m.display_name, m.commission_pct`,
    [EL_PRADO],
  );
  expect(expected.length).toBe(3);

  await page.goto("/reportes");
  const table = page.locator("table").first();
  for (const e of expected) {
    const row = table.locator("tr").filter({ hasText: e.name });
    const cells = await row.locator("td").allTextContents();
    // Barbero | Servicios | Vendido | Comisión | Propinas | A pagar
    expect(Number(cells[1]), `servicios de ${e.name}`).toBe(e.services);
    expect(money(cells[2]), `vendido de ${e.name}`).toBe(e.net);
    expect(money(cells[3].split("(")[0]), `comisión de ${e.name}`).toBe(e.commission);
    expect(money(cells[4]), `propinas de ${e.name}`).toBe(e.tips);
    expect(money(cells[5]), `a pagar de ${e.name}`).toBe(e.payout);
  }
});

test("el Excel de ventas trae todas las ventas del periodo con totales correctos", async ({ page }) => {
  await login(page, USERS.gerente);
  await page.goto("/reportes?desde=2000-01-01");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: /Descargar todas las ventas/ }).click();
  const file = await download;
  const text = (await (await file.createReadStream()).toArray()).join("");
  expect(text.charCodeAt(0), "empieza con BOM para que Excel lea las tildes").toBe(0xfeff);
  const lines = text.slice(1).trim().split(/\r?\n/);
  const header = lines[0].split(";");
  const totalCol = header.findIndex((h) => /^total$/i.test(h.trim()));
  expect(totalCol).toBeGreaterThan(-1);

  const truth = await sql<{ n: number; total: number }>(
    `select count(*)::int as n, coalesce(sum(total), 0)::int as total from sales
      where business_id = $1 and status = 'active' and review_status in ('not_required', 'approved')
        and (performed_at at time zone 'America/Bogota')::date <= ${TODAY}`,
    [EL_PRADO],
  );
  // Más de 1.000 ventas: comprueba que se leen todas las páginas, no solo las primeras 1.000.
  expect(lines.length - 1).toBe(truth[0].n);
  const sum = lines.slice(1).reduce((s, l) => s + Number(l.split(";")[totalCol].replace(/\D/g, "")), 0);
  expect(sum).toBe(truth[0].total);
  expect(text).toContain("Carlos Pérez");
});
