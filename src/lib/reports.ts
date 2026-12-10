import type { PaymentMethod } from "@/types/database";

export type ReportSale = {
  id: string;
  receipt_number: string;
  performed_at: string;
  barber_id: string;
  payment_method: PaymentMethod;
  subtotal: number;
  discount: number;
  tip: number;
  total: number;
  items: { service_id: string | null; description: string; quantity: number; line_total: number }[];
};

export type ReportBarber = { id: string; name: string; commission_pct: number };

export type BarberRow = {
  id: string;
  name: string;
  sales: number;
  services: number;
  /** Ventas sin propina (subtotal − descuento). Base de la comisión. */
  net: number;
  tips: number;
  commission_pct: number;
  commission: number;
  /** Lo que se le paga al barbero: comisión + propinas. */
  payout: number;
};

export type ServiceRow = { key: string; name: string; quantity: number; amount: number };

/** Agrega ventas por barbero (con comisión), por servicio y por medio de pago. */
export function buildReport(sales: ReportSale[], barbers: ReportBarber[]) {
  const byBarber = new Map<string, BarberRow>();
  const barberInfo = new Map(barbers.map((b) => [b.id, b]));
  const byService = new Map<string, ServiceRow>();
  const byMethod = new Map<PaymentMethod, { count: number; amount: number }>();
  let net = 0;
  let tips = 0;

  for (const s of sales) {
    const info = barberInfo.get(s.barber_id);
    const row =
      byBarber.get(s.barber_id) ??
      ({
        id: s.barber_id,
        name: info?.name ?? "Barbero",
        sales: 0,
        services: 0,
        net: 0,
        tips: 0,
        commission_pct: Number(info?.commission_pct ?? 0),
        commission: 0,
        payout: 0,
      } satisfies BarberRow);
    const saleNet = s.subtotal - s.discount;
    row.sales += 1;
    row.services += s.items.reduce((n, i) => n + i.quantity, 0);
    row.net += saleNet;
    row.tips += s.tip;
    byBarber.set(s.barber_id, row);
    net += saleNet;
    tips += s.tip;

    for (const i of s.items) {
      const key = i.service_id ?? `txt:${i.description}`;
      const svc = byService.get(key) ?? { key, name: i.description, quantity: 0, amount: 0 };
      svc.quantity += i.quantity;
      svc.amount += i.line_total;
      byService.set(key, svc);
    }

    const m = byMethod.get(s.payment_method) ?? { count: 0, amount: 0 };
    m.count += 1;
    m.amount += s.total;
    byMethod.set(s.payment_method, m);
  }

  const barberRows = [...byBarber.values()]
    .map((r) => {
      const commission = Math.round((r.net * r.commission_pct) / 100);
      return { ...r, commission, payout: commission + r.tips };
    })
    .sort((a, b) => b.net - a.net);

  return {
    totals: { sales: sales.length, net, tips, total: net + tips },
    barbers: barberRows,
    services: [...byService.values()].sort((a, b) => b.amount - a.amount),
    methods: [...byMethod.entries()]
      .map(([method, v]) => ({ method, ...v }))
      .sort((a, b) => b.amount - a.amount),
  };
}

/** CSV que Excel en español abre bien: separador ";" y BOM UTF-8 para las tildes. */
export function toCSV(header: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
