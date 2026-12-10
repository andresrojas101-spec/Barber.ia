import { requireManager } from "@/lib/business";
import { PAYMENT_METHOD_LABEL } from "@/lib/format";
import { buildReport, toCSV } from "@/lib/reports";
import { todayInBogota, toBogotaInput } from "@/lib/time";
import { loadReportData, reportRange } from "../data";

/** Descarga CSV (abre en Excel): ?tipo=ventas|barberos|servicios&desde=&hasta= */
export async function GET(request: Request) {
  const { business } = await requireManager();
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const { from, to } = reportRange(params, todayInBogota());
  const { sales, barbers } = await loadReportData(business.id, from, to);
  const report = buildReport(sales, barbers);
  const barberName = new Map(barbers.map((b) => [b.id, b.name]));

  let csv: string;
  const tipo = params.tipo ?? "ventas";
  if (tipo === "barberos") {
    csv = toCSV(
      [
        "Barbero",
        "Ventas",
        "Servicios",
        "Vendido sin propina",
        "Comisión %",
        "Comisión",
        "Propinas",
        "A pagar",
      ],
      report.barbers.map((r) => [
        r.name,
        r.sales,
        r.services,
        r.net,
        r.commission_pct,
        r.commission,
        r.tips,
        r.payout,
      ]),
    );
  } else if (tipo === "servicios") {
    csv = toCSV(
      ["Servicio", "Cantidad", "Valor (antes de descuentos)"],
      report.services.map((s) => [s.name, s.quantity, s.amount]),
    );
  } else {
    csv = toCSV(
      [
        "Tirilla",
        "Fecha y hora",
        "Barbero",
        "Cliente",
        "Servicios",
        "Medio de pago",
        "Subtotal",
        "Descuento",
        "Propina",
        "Total",
      ],
      sales.map((s) => [
        s.receipt_number,
        toBogotaInput(s.performed_at).replace("T", " "),
        barberName.get(s.barber_id) ?? "",
        s.client?.full_name ?? "",
        s.items.map((i) => (i.quantity > 1 ? `${i.quantity} x ${i.description}` : i.description)).join(", "),
        PAYMENT_METHOD_LABEL[s.payment_method],
        s.subtotal,
        s.discount,
        s.tip,
        s.total,
      ]),
    );
  }

  const filename = `${business.slug}-${tipo}-${from}_a_${to}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
