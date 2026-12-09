import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ReportBarber, ReportSale } from "@/lib/reports";
import { addDaysToDate, bogotaDayRange, isValidDay } from "@/lib/time";

const PAGE = 1000;

/** Rango del reporte desde la URL (?desde=&hasta=), por defecto el mes en curso. */
export function reportRange(sp: Record<string, string | string[] | undefined>, today: string) {
  const monthStart = `${today.slice(0, 8)}01`;
  let from = isValidDay(sp.desde) ? sp.desde : monthStart;
  let to = isValidDay(sp.hasta) ? sp.hasta : today;
  if (from > to) [from, to] = [to, from];
  // Máximo un año para no traer demasiadas filas.
  if (from < addDaysToDate(to, -366)) from = addDaysToDate(to, -366);
  return { from, to };
}

/** Ventas que cuentan (activas y aprobadas) en el rango, con sus ítems. Pagina de a 1000. */
export async function loadReportData(businessId: string, from: string, to: string) {
  const supabase = await createClient();
  const range = { from: bogotaDayRange(from).from, to: bogotaDayRange(to).to };
  const sales: (ReportSale & { client: { full_name: string } | null })[] = [];

  for (let page = 0; ; page++) {
    const { data, error } = await supabase
      .from("sales")
      .select(
        "id, receipt_number, performed_at, barber_id, payment_method, subtotal, discount, tip, total, client:clients(full_name), items:sale_items(service_id, description, quantity, line_total)",
      )
      .eq("business_id", businessId)
      .eq("status", "active")
      .in("review_status", ["not_required", "approved"])
      .gte("performed_at", range.from)
      .lt("performed_at", range.to)
      .order("performed_at")
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw new Error(error.message);
    sales.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }

  const { data: members } = await supabase
    .from("business_members")
    .select("id, display_name, commission_pct, color")
    .eq("business_id", businessId);
  const barbers: (ReportBarber & { color: string })[] = (members ?? []).map((m) => ({
    id: m.id,
    name: m.display_name,
    commission_pct: Number(m.commission_pct),
    color: m.color,
  }));

  return { sales, barbers };
}
