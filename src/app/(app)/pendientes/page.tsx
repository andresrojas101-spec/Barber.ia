import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { SaleBadges } from "@/components/sale-badges";
import { requireManager } from "@/lib/business";
import { formatCOP, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { reviewSale } from "../caja/actions";

export const metadata: Metadata = { title: "Registros tardíos" };

export default async function PendingPage() {
  const { business } = await requireManager();
  const supabase = await createClient();
  const [{ data: pending }, { data: recent }] = await Promise.all([
    supabase
      .from("sales")
      .select(
        "id, receipt_number, performed_at, created_at, total, status, entry_type, entry_reason, review_status, barber:business_members(display_name), client:clients(full_name), sale_items(description, quantity)",
      )
      .eq("business_id", business.id)
      .eq("review_status", "pending")
      .eq("status", "active")
      .order("performed_at"),
    supabase
      .from("sales")
      .select(
        "id, receipt_number, performed_at, total, status, entry_type, review_status, barber:business_members(display_name)",
      )
      .eq("business_id", business.id)
      .in("review_status", ["approved", "rejected"])
      .order("reviewed_at", { ascending: false })
      .limit(15),
  ]);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Registros tardíos"
        description="Servicios que un barbero registró otro día o fuera del horario. No suman en los reportes hasta que los apruebes."
      />

      {pending?.length ? (
        <ul className="space-y-3">
          {pending.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start gap-4 card p-4">
              <div className="min-w-0 flex-1 text-sm">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <Link href={`/caja/${s.id}`} className="text-brand-700 hover:underline">
                    {s.receipt_number}
                  </Link>
                  <SaleBadges status={s.status} entryType={s.entry_type} reviewStatus={s.review_status} />
                </p>
                <p className="mt-1">
                  {s.barber?.display_name} · {s.client?.full_name ?? "Mostrador"} ·{" "}
                  {s.sale_items
                    .map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.description}` : i.description))
                    .join(", ")}
                </p>
                <p className="text-slate-500">
                  Hecho: {formatDateTime(s.performed_at)} · Registrado: {formatDateTime(s.created_at)}
                </p>
                <p className="mt-1 text-amber-900">Motivo: {s.entry_reason}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                <span className="text-lg font-semibold tabular-nums">{formatCOP(s.total)}</span>
                <div className="flex gap-2">
                  <form action={reviewSale.bind(null, s.id, "rejected")}>
                    <button type="submit" className="btn-secondary">
                      Rechazar
                    </button>
                  </form>
                  <form action={reviewSale.bind(null, s.id, "approved")}>
                    <button type="submit" className="btn-primary">
                      Aprobar
                    </button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Todo al día">No hay registros pendientes de aprobar.</EmptyState>
      )}

      {recent && recent.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Revisados recientemente</h2>
          <ul className="divide-y divide-slate-100 card text-sm">
            {recent.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
                <Link href={`/caja/${s.id}`} className="text-brand-700 hover:underline">
                  {s.receipt_number}
                </Link>
                <span className="text-slate-500">
                  {formatDateTime(s.performed_at)} · {s.barber?.display_name}
                </span>
                <span className="flex-1" />
                <span className={s.review_status === "approved" ? "text-emerald-700" : "text-accent-600"}>
                  {s.review_status === "approved" ? "Aprobado" : "Rechazado"}
                </span>
                <span className="w-24 text-right tabular-nums">{formatCOP(s.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
