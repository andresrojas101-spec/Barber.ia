import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { DailyColumns, HorizontalBars } from "@/components/charts";
import { requireUser } from "@/lib/auth";
import { getBusinessContext } from "@/lib/business";
import { formatCOP, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { currentPeriods, summarizeRevenue } from "@/lib/periods";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDate, bogotaDayRange, formatDayShort } from "@/lib/time";
import type { PaymentMethod } from "@/types/database";

export const metadata: Metadata = { title: "Panel" };

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const ctx = await getBusinessContext();
  const sp = await searchParams;
  // El admin ve por defecto el consolidado de todas las barberías; con ?vista=empresa, la activa.
  const consolidated = user.isSuperAdmin && sp.vista !== "empresa";
  const businessId = consolidated ? null : (ctx?.business.id ?? null);

  const periods = currentPeriods();
  const chartStart = addDaysToDate(periods.today, -29);
  const prevMonthStart = `${addDaysToDate(periods.monthStart, -1).slice(0, 8)}01`;
  const from = [periods.monthStart, periods.weekStart, chartStart, prevMonthStart].sort()[0];

  const supabase = await createClient();
  let revenueQuery = supabase
    .from("daily_revenue")
    .select("business_id, barber_id, day, total, tips, sales_count")
    .gte("day", from);
  let paymentsQuery = supabase
    .from("sales")
    .select("payment_method, total")
    .eq("status", "active")
    .in("review_status", ["not_required", "approved"])
    .gte("performed_at", bogotaDayRange(periods.monthStart).from);
  let membersQuery = supabase.from("business_members").select("id, display_name, color, business_id");
  let pendingQuery = supabase
    .from("sales")
    .select("id", { count: "exact", head: true })
    .eq("review_status", "pending")
    .eq("status", "active");
  let apptQuery = supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .gte("starts_at", new Date().toISOString())
    .lt("starts_at", bogotaDayRange(periods.today).to)
    .in("status", ["scheduled", "confirmed"]);
  if (businessId) {
    revenueQuery = revenueQuery.eq("business_id", businessId);
    paymentsQuery = paymentsQuery.eq("business_id", businessId);
    membersQuery = membersQuery.eq("business_id", businessId);
    pendingQuery = pendingQuery.eq("business_id", businessId);
    apptQuery = apptQuery.eq("business_id", businessId);
  }

  const [
    { data: revenue },
    { data: payments },
    { data: members },
    { count: pending },
    { count: upcoming },
    businesses,
  ] = await Promise.all([
    revenueQuery,
    paymentsQuery,
    membersQuery,
    pendingQuery,
    apptQuery,
    consolidated
      ? supabase.from("businesses").select("id, name").order("name")
      : Promise.resolve({ data: null }),
  ]);

  const rows = (revenue ?? []).map((r) => ({
    ...r,
    total: Number(r.total),
    sales_count: Number(r.sales_count),
  }));
  const summary = summarizeRevenue(rows, periods);

  // Mismo tramo del mes anterior (del 1 al mismo día), para comparar.
  const dayOfMonth = Number(periods.today.slice(8, 10));
  const prevSameDay = addDaysToDate(prevMonthStart, dayOfMonth - 1);
  const prevMonthEnd = addDaysToDate(periods.monthStart, -1);
  const prevTotal = rows
    .filter(
      (r) => r.day >= prevMonthStart && r.day <= (prevSameDay < prevMonthEnd ? prevSameDay : prevMonthEnd),
    )
    .reduce((s, r) => s + r.total, 0);
  const delta = prevTotal > 0 ? Math.round(((summary.month.total - prevTotal) / prevTotal) * 100) : null;

  const byDay = new Map<string, { value: number; count: number }>();
  for (const r of rows) {
    if (r.day < chartStart) continue;
    const cur = byDay.get(r.day) ?? { value: 0, count: 0 };
    byDay.set(r.day, { value: cur.value + r.total, count: cur.count + r.sales_count });
  }
  const chart = Array.from({ length: 30 }, (_, i) => {
    const day = addDaysToDate(chartStart, i);
    return {
      day,
      label: formatDayShort(day),
      highlight: day === periods.today,
      ...(byDay.get(day) ?? { value: 0, count: 0 }),
    };
  });

  const monthRows = rows.filter((r) => r.day >= periods.monthStart);
  const memberById = new Map((members ?? []).map((m) => [m.id, m]));
  const byBarber = new Map<string, { value: number; count: number; tips: number }>();
  for (const r of monthRows) {
    const cur = byBarber.get(r.barber_id) ?? { value: 0, count: 0, tips: 0 };
    byBarber.set(r.barber_id, {
      value: cur.value + r.total,
      count: cur.count + r.sales_count,
      tips: cur.tips + Number(r.tips),
    });
  }
  const barberRows = [...byBarber.entries()]
    .map(([id, v]) => {
      const m = memberById.get(id);
      return {
        key: id,
        label: m?.display_name ?? "Barbero",
        dot: m?.color,
        value: v.value,
        detail: `${v.count} ${v.count === 1 ? "servicio" : "servicios"}${v.tips ? ` · propinas ${formatCOP(v.tips)}` : ""}`,
      };
    })
    .sort((a, b) => b.value - a.value);

  const byMethod = new Map<PaymentMethod, number>();
  for (const p of payments ?? [])
    byMethod.set(p.payment_method, (byMethod.get(p.payment_method) ?? 0) + p.total);
  const methodRows = [...byMethod.entries()]
    .map(([m, v]) => ({ key: m, label: PAYMENT_METHOD_LABEL[m], value: v }))
    .sort((a, b) => b.value - a.value);

  const byBusiness = new Map<string, number>();
  for (const r of monthRows) byBusiness.set(r.business_id, (byBusiness.get(r.business_id) ?? 0) + r.total);
  const businessRows = (businesses?.data ?? [])
    .map((b) => ({ key: b.id, label: b.name, value: byBusiness.get(b.id) ?? 0 }))
    .sort((a, b) => b.value - a.value);

  const name = user.profile.full_name.split(" ")[0] || "";
  const isBarberOnly = !user.isSuperAdmin && !ctx?.isManager;
  const cards = [
    { label: "Hoy", ...summary.day },
    { label: "Esta semana", ...summary.week },
    { label: "Este mes", ...summary.month },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hola${name ? `, ${name}` : ""}`}
        description={
          consolidated
            ? "Ingresos consolidados de todas las barberías"
            : isBarberOnly
              ? `Tus servicios en ${ctx?.business.name ?? "la barbería"}`
              : `Ingresos de ${ctx?.business.name ?? "tu barbería"}`
        }
        action={
          user.isSuperAdmin && ctx ? (
            <div className="flex rounded-lg bg-white p-1 text-sm ring-1 ring-slate-200">
              <Link
                href="/"
                className={`rounded-md px-3 py-1 ${consolidated ? "bg-brand-600 text-white" : "text-slate-600"}`}
              >
                Todas
              </Link>
              <Link
                href="/?vista=empresa"
                className={`rounded-md px-3 py-1 ${!consolidated ? "bg-brand-600 text-white" : "text-slate-600"}`}
              >
                {ctx.business.name}
              </Link>
            </div>
          ) : undefined
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{formatCOP(c.total)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {c.count} {c.count === 1 ? "servicio" : "servicios"}
              {c.label === "Este mes" && delta !== null && (
                <span className={delta >= 0 ? "text-emerald-700" : "text-accent-600"}>
                  {" "}
                  · {delta >= 0 ? "▲ +" : "▼ "}
                  {delta}% vs. mes pasado a la fecha
                </span>
              )}
            </p>
          </div>
        ))}
      </div>

      {(!!pending || !!upcoming) && (
        <div className="flex flex-wrap gap-3 text-sm">
          {!!upcoming && (
            <Link href="/citas" className="rounded-lg bg-brand-50 px-3 py-2 text-brand-700 hover:underline">
              {upcoming} {upcoming === 1 ? "cita pendiente" : "citas pendientes"} hoy
            </Link>
          )}
          {!!pending && !isBarberOnly && (
            <Link
              href="/pendientes"
              className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 hover:underline"
            >
              {pending} {pending === 1 ? "registro tardío" : "registros tardíos"} por aprobar
            </Link>
          )}
        </div>
      )}

      <section className="card p-5">
        <h2 className="mb-4 font-semibold">Ingresos de los últimos 30 días</h2>
        <DailyColumns data={chart} label="Ingresos por día de los últimos 30 días" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {consolidated ? (
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">Por barbería este mes</h2>
            <HorizontalBars rows={businessRows} emptyText="Aún no hay barberías." />
          </section>
        ) : (
          <section className="card p-5">
            <h2 className="mb-4 font-semibold">{isBarberOnly ? "Tu mes" : "Por barbero este mes"}</h2>
            <HorizontalBars rows={barberRows} emptyText="Sin ventas este mes." />
          </section>
        )}
        <section className="card p-5">
          <h2 className="mb-4 font-semibold">Medios de pago este mes</h2>
          <HorizontalBars rows={methodRows} emptyText="Sin ventas este mes." />
        </section>
      </div>

      <p className="text-xs text-slate-400">
        Incluye propinas. No incluye ventas anuladas ni registros tardíos sin aprobar.
      </p>
    </div>
  );
}
