import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { SaleBadges } from "@/components/sale-badges";
import { requireBusiness } from "@/lib/business";
import { formatCOP, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  addDaysToDate,
  bogotaDayRange,
  formatDayLong,
  formatTime,
  isValidDay,
  todayInBogota,
} from "@/lib/time";
import type { PaymentMethod } from "@/types/database";

export const metadata: Metadata = { title: "Caja" };

export default async function CashPage({ searchParams }: PageProps<"/caja">) {
  const { business, isManager } = await requireBusiness();
  const sp = await searchParams;
  const today = todayInBogota();
  const day = isValidDay(sp.dia) && sp.dia <= today ? sp.dia : today;
  const { from, to } = bogotaDayRange(day);

  const supabase = await createClient();
  const { data } = await supabase
    .from("sales")
    .select(
      "id, receipt_number, performed_at, total, tip, payment_method, status, entry_type, review_status, barber:business_members(display_name), client:clients(full_name), sale_items(description, quantity)",
    )
    .eq("business_id", business.id)
    .gte("performed_at", from)
    .lt("performed_at", to)
    .order("performed_at", { ascending: false });
  const sales = data ?? [];

  // Cuentan para la caja las ventas activas que no fueron rechazadas.
  const counted = sales.filter((s) => s.status === "active" && s.review_status !== "rejected");
  const total = counted.reduce((sum, s) => sum + s.total, 0);
  const tips = counted.reduce((sum, s) => sum + s.tip, 0);
  const byMethod = new Map<PaymentMethod, number>();
  for (const s of counted) byMethod.set(s.payment_method, (byMethod.get(s.payment_method) ?? 0) + s.total);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Caja"
        description={isManager ? "Ventas de todo el equipo." : "Tus ventas."}
        action={
          <Link href="/caja/nueva" className="btn-primary">
            + Nueva venta
          </Link>
        }
      />

      <div className="flex items-center gap-2">
        <Link
          href={`/caja?dia=${addDaysToDate(day, -1)}`}
          className="btn-secondary px-2"
          aria-label="Día anterior"
        >
          <ChevronLeft className="size-4" />
        </Link>
        <form className="flex items-center gap-2">
          <input
            type="date"
            name="dia"
            defaultValue={day}
            max={today}
            aria-label="Día"
            className="input w-auto"
          />
          <button type="submit" className="btn-secondary">
            Ver
          </button>
        </form>
        {day < today && (
          <Link
            href={`/caja?dia=${addDaysToDate(day, 1)}`}
            className="btn-secondary px-2"
            aria-label="Día siguiente"
          >
            <ChevronRight className="size-4" />
          </Link>
        )}
        <span className="ml-2 text-sm text-slate-600 capitalize">
          {day === today ? "Hoy" : formatDayLong(day)}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs text-slate-500">Total del día</p>
          <p className="text-2xl font-semibold tabular-nums">{formatCOP(total)}</p>
          <p className="text-xs text-slate-500">
            {counted.length} {counted.length === 1 ? "venta" : "ventas"} · propinas {formatCOP(tips)}
          </p>
        </div>
        <div className="card p-4 sm:col-span-2">
          <p className="mb-1 text-xs text-slate-500">Por medio de pago</p>
          {byMethod.size ? (
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {[...byMethod.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([m, v]) => (
                  <li key={m}>
                    <span className="text-slate-500">{PAYMENT_METHOD_LABEL[m]}:</span>{" "}
                    <span className="font-medium tabular-nums">{formatCOP(v)}</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">—</p>
          )}
        </div>
      </div>

      {sales.length ? (
        <ul className="divide-y divide-slate-100 card">
          {sales.map((s) => (
            <li key={s.id}>
              <Link
                href={`/caja/${s.id}`}
                className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50"
              >
                <span className="w-20 text-slate-500 tabular-nums">{formatTime(s.performed_at)}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {s.client?.full_name ?? "Cliente de mostrador"}{" "}
                    <span className="font-normal text-slate-500">· {s.barber?.display_name}</span>
                  </p>
                  <p className="truncate text-slate-500">
                    {s.sale_items
                      .map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.description}` : i.description))
                      .join(", ")}
                  </p>
                </div>
                <SaleBadges status={s.status} entryType={s.entry_type} reviewStatus={s.review_status} />
                <span className="text-xs text-slate-500">{PAYMENT_METHOD_LABEL[s.payment_method]}</span>
                <span
                  className={`w-24 text-right font-medium tabular-nums ${s.status === "voided" ? "text-slate-400 line-through" : ""}`}
                >
                  {formatCOP(s.total)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="No hay ventas este día">
          Registra cada servicio al terminarlo. Si se te pasó, puedes registrarlo después con la fecha real:
          queda como registro tardío para que el gerente lo apruebe.
        </EmptyState>
      )}
    </div>
  );
}
