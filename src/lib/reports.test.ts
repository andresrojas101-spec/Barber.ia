import { describe, expect, it } from "vitest";
import { buildReport, toCSV, type ReportSale } from "./reports";

const sale = (over: Partial<ReportSale>): ReportSale => ({
  id: "s",
  receipt_number: "T-000001",
  performed_at: "2026-12-09T15:00:00Z",
  barber_id: "b1",
  payment_method: "cash",
  subtotal: 30000,
  discount: 0,
  tip: 0,
  total: 30000,
  items: [{ service_id: "corte", description: "Corte", quantity: 1, line_total: 30000 }],
  ...over,
});

describe("buildReport", () => {
  it("calcula comisión sobre ventas sin propina y paga la propina completa", () => {
    const r = buildReport(
      [
        sale({ id: "1", discount: 5000, tip: 2000, total: 27000 }),
        sale({
          id: "2",
          subtotal: 45000,
          total: 45000,
          payment_method: "nequi",
          items: [
            { service_id: "corte", description: "Corte", quantity: 1, line_total: 30000 },
            { service_id: "barba", description: "Barba", quantity: 1, line_total: 15000 },
          ],
        }),
      ],
      [{ id: "b1", name: "Juan", commission_pct: 40 }],
    );
    expect(r.totals).toEqual({ sales: 2, net: 70000, tips: 2000, total: 72000 });
    expect(r.barbers[0]).toMatchObject({
      name: "Juan",
      services: 3,
      net: 70000,
      commission: 28000,
      payout: 30000,
    });
    expect(r.services.map((s) => [s.name, s.quantity, s.amount])).toEqual([
      ["Corte", 2, 60000],
      ["Barba", 1, 15000],
    ]);
    expect(r.methods.map((m) => m.method)).toEqual(["nequi", "cash"]);
  });

  it("devuelve todo en cero sin ventas", () => {
    expect(buildReport([], []).totals.total).toBe(0);
  });
});

describe("toCSV", () => {
  it("usa ; y escapa comillas, con BOM", () => {
    const csv = toCSV(["a", "b"], [['Corte "fade"; barba', 1000]]);
    expect(csv).toBe('﻿a;b\r\n"Corte ""fade""; barba";1000\r\n');
  });
});
