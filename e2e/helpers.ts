import { expect, type Page } from "@playwright/test";
import pg from "pg";
import { TEST_PASSWORD } from "./supabase-shim.mjs";

export const EL_PRADO = "11111111-1111-4111-8111-111111111111";
export const USERS = {
  admin: "admin@prueba.co",
  gerente: "gerente@prueba.co",
  kevin: "kevin@prueba.co",
} as const;
export const KEVIN = "bbbbbbbb-0000-4000-8000-000000000001";

let pool: pg.Pool | null = null;

/** Consulta directa a la base de pruebas como `postgres` (sin RLS): la "verdad" contra la que se compara la app. */
export async function sql<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  pool ??= new pg.Pool({ connectionString: process.env.E2E_DATABASE_URL, max: 2 });
  const { rows } = await pool.query<T>(text, params);
  return rows;
}

export async function one<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T> {
  const rows = await sql<T>(text, params);
  return rows[0];
}

/** "$ 1.306.000" → 1306000 */
export function money(text: string | null): number {
  const digits = (text ?? "").replace(/[^\d-]/g, "");
  return Number(digits);
}

export async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', TEST_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/$|\/admin\/empresas$/);
}

/** Expresiones SQL con los periodos en hora de Colombia (igual que la app). */
export const TODAY = `(now() at time zone 'America/Bogota')::date`;
export const WEEK_START = `date_trunc('week', ${TODAY})::date`;
export const MONTH_START = `date_trunc('month', ${TODAY})::date`;

/** Ingresos (venta + propina) y número de ventas de una barbería desde una fecha. */
export async function revenueSince(from: string, businessId: string | null = EL_PRADO) {
  return one<{ total: number; count: number }>(
    `select coalesce(sum(total), 0)::int as total, coalesce(sum(sales_count), 0)::int as count
       from daily_revenue
      where day >= ${from} and day <= ${TODAY} and ($1::uuid is null or business_id = $1)`,
    [businessId],
  );
}

/** Falla la prueba si la página registra errores en la consola o excepciones. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}
