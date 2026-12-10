import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CreditCard, HandCoins, Plus, Receipt, Trophy } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { Carousel } from "@/components/carousel";
import { DailyColumns, HorizontalBars } from "@/components/charts";
import { requireUser } from "@/lib/auth";
import { getBusinessContext } from "@/lib/business";
import { APPOINTMENT_STATUS_LABEL, formatCOP, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { currentPeriods, summarizeRevenue } from "@/lib/periods";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDate, bogotaDayRange, formatDayLong, formatDayShort, formatTime } from "@/lib/time";
import type { AppointmentStatus, PaymentMethod } from "@/types/database";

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
    { data: todayAppts },
  ] = await Promise.all([
    revenueQuery,
    paymentsQuery,
    membersQuery,
    pendingQuery,
    apptQuery,
    consolidated
      ? supabase.from("businesses").select("id, name").order("name")
      : Promise.resolve({ data: null }),
    businessId
      ? supabase
          .from("appointments")
          .select(
            "id, barber_id, starts_at, status, client:clients(full_name), service:services(name), barber:business_members(display_name, color)",
          )
          .eq("business_id", businessId)
          .gte("starts_at", bogotaDayRange(periods.today).from)
          .lt("starts_at", bogotaDayRange(periods.today).to)
          .not("status", "in", "(cancelled,no_show)")
          .order("starts_at")
          .limit(6)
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
    {
      label: "Hoy",
      ...summary.day,
      tone: "bg-brand-600 text-white border-brand-600",
      sub: "text-brand-50",
    },
    { label: "Esta semana", ...summary.week, tone: "bg-accent-50 border-accent-100", sub: "text-slate-600" },
    { label: "Este mes", ...summary.month, tone: "bg-mango-50 border-mango-100", sub: "text-slate-600" },
  ];

  // Destacados para el carrusel: solo los que tienen datos.
  const bestDay = chart.reduce((a, b) => (b.value > a.value ? b : a), chart[0]);
  const monthTips = monthRows.reduce((s, r) => s + Number(r.tips), 0);
  const topRow = consolidated ? businessRows[0] : barberRows[0];
  const highlights: Highlight[] = [];
  if (topRow && topRow.value > 0)
    highlights.push({
      icon: Trophy,
      tone: "bg-accent-500 text-white",
      kicker: consolidated ? "Barbería del mes" : isBarberOnly ? "Tu mes" : "Barbero del mes",
      title: topRow.label,
      value: formatCOP(topRow.value),
      note: consolidated ? undefined : barberRows[0]?.detail,
    });
  if (bestDay && bestDay.value > 0)
    highlights.push({
      icon: CalendarClock,
      tone: "bg-brand-500 text-white",
      kicker: "Mejor día (30 días)",
      title: bestDay.label,
      value: formatCOP(bestDay.value),
      note: `${bestDay.count} ${bestDay.count === 1 ? "venta" : "ventas"}`,
    });
  if (summary.month.count > 0)
    highlights.push({
      icon: Receipt,
      tone: "bg-mango-500 text-ink",
      kicker: "Ticket promedio del mes",
      title: formatCOP(Math.round(summary.month.total / summary.month.count)),
      note: `${summary.month.count} servicios en el mes`,
    });
  if (monthTips > 0)
    highlights.push({
      icon: HandCoins,
      tone: "bg-ink text-white",
      kicker: "Propinas del mes",
      title: formatCOP(monthTips),
      note: "100 % para los barberos",
    });
  if (methodRows[0])
    highlights.push({
      icon: CreditCard,
      tone: "bg-brand-50 text-ink",
      kicker: "Medio de pago favorito",
      title: methodRows[0].label,
      value: formatCOP(methodRows[0].value),
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hola${name ? `, ${name}` : ""}`}
        description={
          <span className="inline-block first-letter:uppercase">
            {formatDayLong(periods.today)} ·{" "}
            {consolidated
              ? "Todas las barberías"
              : isBarberOnly
                ? `Tus servicios en ${ctx?.business.name ?? "la barbería"}`
                : (ctx?.business.name ?? "tu barbería")}
          </span>
        }
        action={
          <div className="flex flex-wrap items-center gap-3">
            {user.isSuperAdmin && ctx && (
              <div className="flex rounded-full bg-white p-1 text-sm ring-1 ring-slate-200">
                <Link
                  href="/"
                  className={`rounded-full px-3 py-1 ${consolidated ? "bg-brand-600 text-white" : "text-slate-600"}`}
                >
                  Todas
                </Link>
                <Link
                  href="/?vista=empresa"
                  className={`rounded-full px-3 py-1 ${!consolidated ? "bg-brand-600 text-white" : "text-slate-600"}`}
                >
                  {ctx.business.name}
                </Link>
              </div>
            )}
            {ctx && !consolidated && (
              <Link href="/caja/nueva" className="btn-primary">
                <Plus className="size-4" aria-hidden /> Nueva venta
              </Link>
            )}
          </div>
        }
      />

      {/* En el celular las tarjetas se deslizan; en pantallas grandes van en fila. */}
      <div className="-mx-4 no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0">
        {cards.map((c, i) => (
          <div
            key={c.label}
            data-testid={`kpi-${c.label}`}
            className={`min-w-[78%] shrink-0 animate-rise snap-start rounded-2xl border p-5 shadow-sm transition-transform hover:-translate-y-0.5 sm:min-w-0 ${c.tone}`}
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <p className={`text-sm ${c.sub}`}>{c.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{formatCOP(c.total)}</p>
            <p className={`mt-1 text-xs ${c.sub}`}>
              {c.count} {c.count === 1 ? "servicio" : "servicios"}
              {c.label === "Este mes" && delta !== null && (
                <span className={delta >= 0 ? "font-medium text-emerald-700" : "font-medium text-accent-700"}>
                  {" "}
                  · {delta >= 0 ? "▲ +" : "▼ "}
                  {delta}% vs. mes pasado
                </span>
              )}
            </p>
          </div>
        ))}
      </div>

      {(!!pending || !!upcoming) && (
        <div className="flex flex-wrap gap-3 text-sm">
          {!!upcoming && (
            <Link
              href="/citas"
              className="rounded-full bg-brand-50 px-4 py-2 font-medium text-brand-700 hover:bg-brand-100"
            >
              {upcoming} {upcoming === 1 ? "cita pendiente" : "citas pendientes"} hoy
            </Link>
          )}
          {!!pending && !isBarberOnly && (
            <Link
              href="/pendientes"
              className="rounded-full bg-mango-100 px-4 py-2 font-medium text-mango-800 hover:bg-mango-50"
            >
              {pending} {pending === 1 ? "registro tardío" : "registros tardíos"} por aprobar
            </Link>
          )}
        </div>
      )}

      {highlights.length > 0 && (
        <div>
          <h2 className="mb-3 font-title text-lg">Destacados</h2>
          <Carousel label="Destacados del mes" autoplayMs={5000}>
            {highlights.map((h) => (
              <HighlightCard key={h.kicker} {...h} />
            ))}
          </Carousel>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className={`min-w-0 card p-5 ${todayAppts ? "lg:col-span-2" : "lg:col-span-3"}`}>
          <h2 className="mb-4 font-title text-lg">Ingresos · últimos 30 días</h2>
          <DailyColumns data={chart} label="Ingresos por día de los últimos 30 días" />
        </section>
        {todayAppts && (
          <section className="min-w-0 card p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-title text-lg">Agenda de hoy</h2>
              <Link href="/citas" className="text-sm font-medium text-brand-700 hover:underline">
                Ver todo
              </Link>
            </div>
            {todayAppts.length === 0 ? (
              <p className="text-sm text-slate-500">No hay citas para hoy.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {todayAppts.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/citas/${a.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-sand"
                    >
                      <span className="w-[4.5rem] shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
                        {formatTime(a.starts_at)}
                      </span>
                      <span
                        className="h-9 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: a.barber?.color ?? "#0fa3a3" }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {a.client?.full_name ?? "Cliente"}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {a.service?.name ?? "Servicio"} · {a.barber?.display_name ?? "Barbero"}
                        </span>
                      </span>
                      <StatusChip status={a.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {consolidated ? (
          <section className="card p-5">
            <h2 className="mb-4 font-title text-lg">Por barbería este mes</h2>
            <HorizontalBars rows={businessRows} emptyText="Aún no hay barberías." />
          </section>
        ) : (
          <section className="card p-5">
            <h2 className="mb-4 font-title text-lg">{isBarberOnly ? "Tu mes" : "Por barbero este mes"}</h2>
            <HorizontalBars rows={barberRows} emptyText="Sin ventas este mes." />
          </section>
        )}
        <section className="card p-5">
          <h2 className="mb-4 font-title text-lg">Medios de pago este mes</h2>
          <HorizontalBars rows={methodRows} emptyText="Sin ventas este mes." />
        </section>
      </div>

      <p className="text-xs text-slate-400">
        Incluye propinas. No incluye ventas anuladas ni registros tardíos sin aprobar.
      </p>
    </div>
  );
}

type Highlight = {
  icon: LucideIcon;
  tone: string;
  kicker: string;
  title: string;
  value?: string;
  note?: string;
};

function HighlightCard({ icon: Icon, tone, kicker, title, value, note }: Highlight) {
  return (
    <div className={`relative h-full overflow-hidden rounded-2xl p-5 shadow-sm ${tone}`}>
      <Icon className="absolute -right-3 -bottom-3 size-24 opacity-15" aria-hidden />
      <p className="text-xs font-semibold tracking-wide uppercase opacity-80">{kicker}</p>
      <p className="mt-2 truncate font-title text-2xl">{title}</p>
      {value && <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>}
      {note && <p className="mt-1 text-sm opacity-80">{note}</p>}
    </div>
  );
}

const STATUS_TONE: Record<AppointmentStatus, string> = {
  scheduled: "bg-slate-100 text-slate-700",
  confirmed: "bg-mango-100 text-mango-800",
  in_progress: "bg-brand-600 text-white",
  completed: "bg-brand-50 text-brand-700",
  cancelled: "bg-slate-100 text-slate-500",
  no_show: "bg-accent-50 text-accent-700",
};

function StatusChip({ status }: { status: AppointmentStatus }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}>
      {APPOINTMENT_STATUS_LABEL[status]}
    </span>
  );
}
