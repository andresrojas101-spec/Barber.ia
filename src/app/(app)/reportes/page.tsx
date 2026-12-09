import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { HorizontalBars } from "@/components/charts";
import { requireManager } from "@/lib/business";
import { formatCOP, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { currentPeriods } from "@/lib/periods";
import { buildReport } from "@/lib/reports";
import { addDaysToDate, formatDayShort, todayInBogota } from "@/lib/time";
import { loadReportData, reportRange } from "./data";

export const metadata: Metadata = { title: "Reportes" };

export default async function ReportsPage({ searchParams }: PageProps<"/reportes">) {
  const { business } = await requireManager();
  const sp = await searchParams;
  const today = todayInBogota();
  const { from, to } = reportRange(sp, today);
  const { sales, barbers } = await loadReportData(business.id, from, to);
  const report = buildReport(sales, barbers);
  const colorOf = new Map(barbers.map((b) => [b.id, b.color]));

  const p = currentPeriods();
  const prevMonthEnd = addDaysToDate(p.monthStart, -1);
  const presets = [
    { label: "Hoy", from: today, to: today },
    { label: "Esta semana", from: p.weekStart, to: today },
    { label: "Este mes", from: p.monthStart, to: today },
    { label: "Mes pasado", from: `${prevMonthEnd.slice(0, 8)}01`, to: prevMonthEnd },
  ];
  const qs = `desde=${from}&hasta=${to}`;
  const rangeLabel = from === to ? formatDayShort(from) : `${formatDayShort(from)} – ${formatDayShort(to)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes y comisiones"
        description={`${rangeLabel}. Cuentan las ventas activas y los registros tardíos aprobados.`}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          {presets.map((pr) => {
            const active = pr.from === from && pr.to === to;
            return (
              <Link
                key={pr.label}
                href={`/reportes?desde=${pr.from}&hasta=${pr.to}`}
                className={`rounded-full px-3 py-1 text-sm ${active ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
              >
                {pr.label}
              </Link>
            );
          })}
        </div>
        <form className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-500">
            Desde
            <input type="date" name="desde" defaultValue={from} max={today} className="mt-1 input w-auto" />
          </label>
          <label className="text-xs text-slate-500">
            Hasta
            <input type="date" name="hasta" defaultValue={to} max={today} className="mt-1 input w-auto" />
          </label>
          <button type="submit" className="btn-secondary">
            Ver
          </button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Total recibido", value: formatCOP(report.totals.total) },
          { label: "Ventas sin propina", value: formatCOP(report.totals.net) },
          { label: "Propinas", value: formatCOP(report.totals.tips) },
          { label: "Ventas", value: String(report.totals.sales) },
        ].map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-xs text-slate-500">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{c.value}</p>
          </div>
        ))}
      </div>

      <section className="overflow-x-auto card">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h2 className="font-semibold">Comisiones por barbero</h2>
          <a href={`/reportes/exportar?tipo=barberos&${qs}`} className="btn-secondary text-sm">
            <Download className="size-4" aria-hidden /> Excel
          </a>
        </div>
        <p className="px-5 pt-1 text-xs text-slate-500">
          Comisión = porcentaje del barbero × ventas sin propina (después de descuentos). Las propinas son
          completas para el barbero.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-2 font-medium">Barbero</th>
              <th className="px-3 py-2 text-right font-medium">Servicios</th>
              <th className="px-3 py-2 text-right font-medium">Vendido</th>
              <th className="px-3 py-2 text-right font-medium">Comisión</th>
              <th className="px-3 py-2 text-right font-medium">Propinas</th>
              <th className="px-5 py-2 text-right font-medium">A pagar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.barbers.map((r) => (
              <tr key={r.id}>
                <td className="px-5 py-2">
                  <span className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: colorOf.get(r.id) }}
                      aria-hidden
                    />
                    {r.name}
                  </span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{r.services}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCOP(r.net)}</td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatCOP(r.commission)}{" "}
                  <span className="text-xs text-slate-400">({r.commission_pct} %)</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCOP(r.tips)}</td>
                <td className="px-5 py-2 text-right font-semibold tabular-nums">{formatCOP(r.payout)}</td>
              </tr>
            ))}
            {!report.barbers.length && (
              <tr>
                <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                  Sin ventas en este periodo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold">Por servicio</h2>
            <a href={`/reportes/exportar?tipo=servicios&${qs}`} className="btn-secondary text-sm">
              <Download className="size-4" aria-hidden /> Excel
            </a>
          </div>
          <HorizontalBars
            rows={report.services.map((s) => ({
              key: s.key,
              label: s.name,
              value: s.amount,
              detail: `× ${s.quantity}`,
            }))}
            emptyText="Sin ventas en este periodo."
          />
          <p className="mt-3 text-xs text-slate-400">Valores antes de descuentos.</p>
        </section>
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Por medio de pago (cierre de caja)</h2>
          <HorizontalBars
            rows={report.methods.map((m) => ({
              key: m.method,
              label: PAYMENT_METHOD_LABEL[m.method],
              value: m.amount,
              detail: `${m.count} ${m.count === 1 ? "venta" : "ventas"}`,
            }))}
            emptyText="Sin ventas en este periodo."
          />
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <a href={`/reportes/exportar?tipo=ventas&${qs}`} className="btn-primary">
          <Download className="size-4" aria-hidden /> Descargar todas las ventas (Excel)
        </a>
        <span className="text-slate-500">Archivo CSV; se abre directamente con Excel o Google Sheets.</span>
      </div>
    </div>
  );
}
