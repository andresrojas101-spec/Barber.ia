import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { formatCOP, formatDateTime, PAYMENT_METHOD_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tirilla", robots: { index: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tirilla electrónica pública. Se abre desde el enlace que se envía por WhatsApp. */
export default async function ReceiptPage({ params }: PageProps<"/t/[token]">) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();

  const supabase = await createClient();
  const { data: receipt } = await supabase.rpc("get_receipt", { p_token: token });
  if (!receipt) notFound();

  const b = receipt.business;

  return (
    <main className="flex min-h-screen justify-center bg-slate-100 p-4 print:bg-white">
      <article className="w-full max-w-sm bg-white p-6 font-mono text-sm shadow-sm print:shadow-none">
        <header className="border-b border-dashed border-slate-300 pb-4 text-center">
          <h1 className="text-base font-bold">{b.name}</h1>
          {b.legal_id && <p>NIT/CC {b.legal_id}</p>}
          {b.address && (
            <p>
              {b.address}
              {b.neighborhood ? ` · ${b.neighborhood}` : ""}
            </p>
          )}
          <p>{b.city}</p>
          {b.phone && <p>Tel. {b.phone}</p>}
        </header>

        <section className="space-y-0.5 border-b border-dashed border-slate-300 py-3">
          <p>Tirilla N.° {receipt.receipt_number}</p>
          <p>{formatDateTime(receipt.performed_at, b.timezone)}</p>
          {receipt.client && <p>Cliente: {receipt.client}</p>}
          <p>Atendido por: {receipt.barber}</p>
          {receipt.status === "voided" && <p className="font-bold text-accent-600">ANULADA</p>}
        </section>

        <section className="space-y-1 border-b border-dashed border-slate-300 py-3">
          {receipt.items.map((i, idx) => (
            <div key={idx} className="flex justify-between gap-4">
              <span>
                {i.quantity > 1 && `${i.quantity} × `}
                {i.description}
              </span>
              <span>{formatCOP(i.line_total)}</span>
            </div>
          ))}
        </section>

        <section className="space-y-1 py-3">
          <Row label="Subtotal" value={formatCOP(receipt.subtotal)} />
          {receipt.discount > 0 && <Row label="Descuento" value={`-${formatCOP(receipt.discount)}`} />}
          {receipt.tip > 0 && <Row label="Propina" value={formatCOP(receipt.tip)} />}
          <Row label="TOTAL" value={formatCOP(receipt.total)} bold />
          <Row label="Pago" value={PAYMENT_METHOD_LABEL[receipt.payment_method]} />
        </section>

        <footer className="border-t border-dashed border-slate-300 pt-4 text-center text-xs text-slate-500">
          {b.footer && <p className="mb-2">{b.footer}</p>}
          <p>¡Gracias por tu visita!</p>
          <p className="mt-3 text-[10px] text-slate-400">
            Documento informativo, no es factura electrónica DIAN.
          </p>
          <p className="mt-3">
            <Logo className="text-xs" />
          </p>
        </footer>
      </article>
    </main>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "text-base font-bold" : ""}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
