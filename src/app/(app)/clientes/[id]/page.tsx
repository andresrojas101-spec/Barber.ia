import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarPlus, MessageCircle, Receipt } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { ConfirmButton } from "@/components/form";
import { SegmentBadge } from "@/components/segment-badge";
import { requireBusiness } from "@/lib/business";
import { APPOINTMENT_STATUS_LABEL, formatCOP, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { deleteClientRecord, updateClientRecord } from "../actions";
import { ClientForm } from "../client-form";

export const metadata: Metadata = { title: "Cliente" };

export default async function ClientPage({ params }: PageProps<"/clientes/[id]">) {
  const { business, isManager } = await requireBusiness();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: client }, { data: stats }, { data: sales }, { data: appointments }, { data: barbers }] =
    await Promise.all([
      supabase.from("clients").select("*").eq("id", id).eq("business_id", business.id).maybeSingle(),
      supabase.from("client_stats").select("*").eq("client_id", id).maybeSingle(),
      supabase
        .from("sales")
        .select(
          "id, receipt_number, performed_at, total, status, barber:business_members(display_name), sale_items(description, quantity)",
        )
        .eq("client_id", id)
        .order("performed_at", { ascending: false })
        .limit(50),
      supabase
        .from("appointments")
        .select("id, starts_at, status, barber:business_members(display_name), service:services(name)")
        .eq("client_id", id)
        .gte("starts_at", new Date().toISOString())
        .not("status", "in", "(cancelled,no_show,completed)")
        .order("starts_at"),
      supabase
        .from("business_members")
        .select("id, display_name")
        .eq("business_id", business.id)
        .eq("is_barber", true)
        .eq("active", true)
        .order("display_name"),
    ]);
  if (!client) notFound();

  const firstName = client.full_name.split(" ")[0];

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          href="/clientes"
          className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden /> Clientes
        </Link>
        <PageHeader
          title={client.full_name}
          description={
            <span className="flex flex-wrap items-center gap-2">
              {stats && <SegmentBadge segment={stats.segment} />}
              {client.phone && <span>{client.phone}</span>}
            </span>
          }
          action={
            <div className="flex flex-wrap gap-2">
              {client.phone && (
                <a
                  href={buildWhatsAppLink(
                    client.phone,
                    `Hola ${firstName}, te escribimos de ${business.name}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary"
                >
                  <MessageCircle className="size-4 text-emerald-600" aria-hidden /> WhatsApp
                </a>
              )}
              <Link href={`/citas/nueva?cliente=${client.id}`} className="btn-secondary">
                <CalendarPlus className="size-4" aria-hidden /> Agendar
              </Link>
              <Link href={`/caja/nueva?cliente=${client.id}`} className="btn-primary">
                <Receipt className="size-4" aria-hidden /> Cobrar
              </Link>
            </div>
          }
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-xs text-slate-500">Visitas</p>
          <p className="text-2xl font-semibold tabular-nums">{stats?.total_visits ?? 0}</p>
          <p className="text-xs text-slate-500">
            {stats?.recent_visits ?? 0} en los últimos {business.frequency_window_days} días
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Total gastado</p>
          <p className="text-2xl font-semibold tabular-nums">
            {formatCOP(Number(stats?.lifetime_value ?? 0))}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-slate-500">Última visita</p>
          <p className="text-lg font-semibold">
            {stats?.last_visit_at ? formatDateTime(stats.last_visit_at) : "Todavía no"}
          </p>
        </div>
      </div>

      {appointments && appointments.length > 0 && (
        <section>
          <h2 className="mb-2 font-semibold">Próximas citas</h2>
          <ul className="divide-y divide-slate-100 card">
            {appointments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  {formatDateTime(a.starts_at)} · {a.service?.name ?? "Servicio"} con {a.barber?.display_name}
                </span>
                <Link href={`/citas/${a.id}`} className="text-brand-700 hover:underline">
                  {APPOINTMENT_STATUS_LABEL[a.status]}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-2 font-semibold">Historial de visitas</h2>
        {sales && sales.length > 0 ? (
          <ul className="divide-y divide-slate-100 card">
            {sales.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <div>
                  <Link href={`/caja/${s.id}`} className="font-medium text-brand-700 hover:underline">
                    {formatDateTime(s.performed_at)}
                  </Link>
                  <p className="text-slate-500">
                    {s.sale_items
                      .map((i) => (i.quantity > 1 ? `${i.quantity} × ${i.description}` : i.description))
                      .join(", ")}
                    {" · "}
                    {s.barber?.display_name}
                  </p>
                </div>
                <span
                  className={`tabular-nums ${s.status === "voided" ? "text-slate-400 line-through" : ""}`}
                >
                  {formatCOP(s.total)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card p-4 text-sm text-slate-500">Aún no tiene visitas registradas.</p>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">Datos del cliente</h2>
        <ClientForm
          action={updateClientRecord.bind(null, client.id)}
          client={client}
          barbers={barbers ?? []}
          submitLabel="Guardar cambios"
        />
        {isManager && (
          <form action={deleteClientRecord.bind(null, client.id)} className="mt-3">
            <ConfirmButton
              message={`¿Eliminar a ${client.full_name}? Sus ventas se conservan pero quedan sin cliente.`}
              className="text-sm text-accent-600 hover:underline"
            >
              Eliminar cliente
            </ConfirmButton>
          </form>
        )}
      </section>
    </div>
  );
}
