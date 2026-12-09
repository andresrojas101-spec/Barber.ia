import { describe, expect, it } from "vitest";
import { currentPeriods, localDate, summarizeRevenue } from "./periods";

describe("periodos en hora de Colombia", () => {
  it("a las 9 p. m. del lunes en Barranquilla sigue siendo lunes (en UTC ya es martes)", () => {
    const now = new Date("2026-12-08T02:00:00Z"); // lunes 7 dic, 9:00 p. m. en Bogotá
    expect(localDate(now)).toBe("2026-12-07");
    expect(currentPeriods(now)).toEqual({
      today: "2026-12-07",
      weekStart: "2026-12-07",
      monthStart: "2026-12-01",
    });
  });

  it("el domingo pertenece a la semana que empezó el lunes anterior", () => {
    const now = new Date("2026-12-13T15:00:00Z"); // domingo 13 dic
    expect(currentPeriods(now).weekStart).toBe("2026-12-07");
  });

  it("suma ingresos del día, semana y mes", () => {
    const periods = { today: "2026-12-09", weekStart: "2026-12-07", monthStart: "2026-12-01" };
    const rows = [
      { day: "2026-11-30", total: 999, sales_count: 9 }, // mes anterior
      { day: "2026-12-02", total: 100, sales_count: 1 },
      { day: "2026-12-08", total: 200, sales_count: 2 },
      { day: "2026-12-09", total: 300, sales_count: 3 },
    ];
    expect(summarizeRevenue(rows, periods)).toEqual({
      day: { total: 300, count: 3 },
      week: { total: 500, count: 5 },
      month: { total: 600, count: 6 },
    });
  });
});
