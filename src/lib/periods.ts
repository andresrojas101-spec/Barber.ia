import { TIMEZONE } from "./format";

/** Fecha local (YYYY-MM-DD) en la zona horaria dada. */
export function localDate(date: Date = new Date(), timeZone = TIMEZONE): string {
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(date);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export type Periods = { today: string; weekStart: string; monthStart: string };

/** Hoy, inicio de semana (lunes) e inicio de mes, en hora de Colombia. */
export function currentPeriods(now: Date = new Date(), timeZone = TIMEZONE): Periods {
  const today = localDate(now, timeZone);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = domingo
  const daysSinceMonday = (weekday + 6) % 7;
  return {
    today,
    weekStart: addDays(today, -daysSinceMonday),
    monthStart: `${today.slice(0, 8)}01`,
  };
}

/** Suma totales por periodo a partir de filas diarias. */
export function summarizeRevenue<T extends { day: string; total: number; sales_count: number }>(
  rows: T[],
  periods: Periods,
) {
  const sum = (from: string) => {
    const r = rows.filter((x) => x.day >= from && x.day <= periods.today);
    return {
      total: r.reduce((a, x) => a + Number(x.total), 0),
      count: r.reduce((a, x) => a + Number(x.sales_count), 0),
    };
  };
  return {
    day: sum(periods.today),
    week: sum(periods.weekStart),
    month: sum(periods.monthStart),
  };
}
