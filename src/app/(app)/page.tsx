import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { formatCOP } from "@/lib/format";
import { currentPeriods, summarizeRevenue } from "@/lib/periods";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Panel" };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const periods = currentPeriods();

  // RLS limita las filas: el admin ve todas las empresas, el gerente la suya
  // y el barbero solo sus propias ventas.
  const { data: rows } = await supabase
    .from("daily_revenue")
    .select("day, total, sales_count")
    .gte("day", periods.monthStart < periods.weekStart ? periods.monthStart : periods.weekStart);

  const summary = summarizeRevenue(rows ?? [], periods);
  const name = user.profile.full_name.split(" ")[0] || "";

  const cards = [
    { label: "Hoy", ...summary.day },
    { label: "Esta semana", ...summary.week },
    { label: "Este mes", ...summary.month },
  ];

  return (
    <>
      <PageHeader
        title={`Hola${name ? `, ${name}` : ""}`}
        description={
          user.isSuperAdmin
            ? "Ingresos consolidados de todas las barberías"
            : user.memberships.some((m) => m.is_manager)
              ? "Ingresos de tu barbería"
              : "Tus servicios registrados"
        }
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-5">
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{formatCOP(c.total)}</p>
            <p className="mt-1 text-xs text-slate-500">
              {c.count} {c.count === 1 ? "servicio" : "servicios"}
            </p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-400">
        Incluye propinas. Los registros tardíos suman cuando el gerente los aprueba.
      </p>
    </>
  );
}
