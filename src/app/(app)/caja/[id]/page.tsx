import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, ExternalLink, MessageCircle } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { SaleBadges } from "@/components/sale-badges";
import { getAppUrl } from "@/lib/app-url";
import { requireBusiness } from "@/lib/business";
import { formatCOP, formatDateTime, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { buildReceiptMessage, buildWhatsAppLink } from "@/lib/whatsapp";
import { reviewSale, voidSale } from "../actions";
import { VoidForm } from "../void-form";

export const metadata: Metadata = { title: "Venta" };

export default async function SalePage({ params, searchParams }: PageProps<"/caja/[id]">) {
  const { business, isManager } = await requireBusiness();
  const { id } = await params;
  const justCreated = (await searchParams).nueva === "1";
  const supabase = await createClient();

  const { data: sale } = await supabase
    .from("sales")
    .select(
      "*, barber:business_members(display_name), client:clients(id, full_name, phone), sale_items(id, description, quantity, unit_price, line_total)",
    )
    .eq("id", id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!sale) notFound();

  const [{ data: receipt }, appUrl] = await Promise.all([
    supabase.rpc("get_receipt", { p_token: sale.receipt_token }),
    getAppUrl(),
  ]);
  const receiptUrl = `${appUrl}/t/${sale.receipt_token}`;
  const whatsapp = receipt
    ? buildWhatsAppLink(sale.client?.phone, buildReceiptMessage(receipt, receiptUrl))
    : null;
  const items = [...sale.sale_items].sort((a, b) => a.id - b.id);

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          href="/caja"
          className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden /> Caja
        </Link>
        <PageHeader
          title={`Tirilla ${sale.receipt_number}`}
          description={
            <span className="flex flex-wrap items-center gap-2">
              {formatDateTime(sale.performed_at)}
              <SaleBadges
                status={sale.status}
                entryType={sale.entry_type}
                reviewStatus={sale.review_status}
              />
            </span>
          }
        />
      </div>

      {justCreated && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Venta registrada.</p>
            {sale.review_status === "pending" && (
              <p>Como es un registro tardío o fuera de horario, el gerente debe aprobarlo.</p>
            )}
            {!sale.client?.phone && (
              <p>El cliente no tiene celular: al enviar, elige el contacto en WhatsApp.</p>
            )}
          </div>
        </div>
      )}

      {sale.status === "active" && whatsapp && (
        <div className="flex flex-wrap gap-2">
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary bg-emerald-600 hover:bg-emerald-700"
          >
            <MessageCircle className="size-4" aria-hidden /> Enviar tirilla por WhatsApp
          </a>
          <a href={receiptUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <ExternalLink className="size-4" aria-hidden /> Ver tirilla
          </a>
        </div>
      )}

      <section className="card p-5">
        <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-slate-500">Cliente</dt>
            <dd className="font-medium">
              {sale.client ? (
                <Link href={`/clientes/${sale.client.id}`} className="text-brand-700 hover:underline">
                  {sale.client.full_name}
                </Link>
              ) : (
                "Mostrador"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Barbero</dt>
            <dd className="font-medium">{sale.barber?.display_name}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Pago</dt>
            <dd className="font-medium">{PAYMENT_METHOD_LABEL[sale.payment_method]}</dd>
          </div>
        </dl>
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-100">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="py-2">
                  {i.quantity > 1 && <span className="text-slate-500">{i.quantity} × </span>}
                  {i.description}
                </td>
                <td className="py-2 text-right tabular-nums">{formatCOP(i.line_total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200">
            <tr>
              <td className="pt-2 text-slate-500">Subtotal</td>
              <td className="pt-2 text-right tabular-nums">{formatCOP(sale.subtotal)}</td>
            </tr>
            {sale.discount > 0 && (
              <tr>
                <td className="text-slate-500">Descuento</td>
                <td className="text-right tabular-nums">−{formatCOP(sale.discount)}</td>
              </tr>
            )}
            {sale.tip > 0 && (
              <tr>
                <td className="text-slate-500">Propina</td>
                <td className="text-right tabular-nums">{formatCOP(sale.tip)}</td>
              </tr>
            )}
            <tr className="text-base font-semibold">
              <td className="pt-1">Total</td>
              <td className="pt-1 text-right tabular-nums">{formatCOP(sale.total)}</td>
            </tr>
          </tfoot>
        </table>
        {sale.notes && <p className="mt-3 text-sm text-slate-600">Nota: {sale.notes}</p>}
        {sale.entry_type !== "on_time" && (
          <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            {sale.entry_type === "late" ? "Registro tardío" : "Fuera de horario"}. Motivo: {sale.entry_reason}
          </p>
        )}
        {sale.status === "voided" && (
          <p className="mt-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
            Anulada. Motivo: {sale.void_reason}
          </p>
        )}
      </section>

      {isManager && sale.status === "active" && (
        <section className="space-y-3">
          {sale.review_status === "pending" && (
            <div className="flex flex-wrap gap-2">
              <form action={reviewSale.bind(null, sale.id, "approved")}>
                <button type="submit" className="btn-primary">
                  Aprobar registro
                </button>
              </form>
              <form action={reviewSale.bind(null, sale.id, "rejected")}>
                <button type="submit" className="btn-secondary">
                  Rechazar
                </button>
              </form>
            </div>
          )}
          <VoidForm action={voidSale.bind(null, sale.id)} />
        </section>
      )}
    </div>
  );
}
