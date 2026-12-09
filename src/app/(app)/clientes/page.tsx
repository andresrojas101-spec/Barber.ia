import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Search } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { SegmentBadge } from "@/components/segment-badge";
import { requireBusiness } from "@/lib/business";
import { CLIENT_SEGMENT_LABEL, formatCOP } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatDayShort, toBogotaInput } from "@/lib/time";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import type { ClientSegment } from "@/types/database";

export const metadata: Metadata = { title: "Clientes" };

const SEGMENTS: ClientSegment[] = ["frequent", "occasional", "inactive", "new"];

export default async function ClientsPage({ searchParams }: PageProps<"/clientes">) {
  const { business } = await requireBusiness();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const segment = SEGMENTS.find((s) => s === sp.segmento);

  const supabase = await createClient();
  const { data: all } = await supabase
    .from("client_stats")
    .select("*")
    .eq("business_id", business.id)
    .order("last_visit_at", { ascending: false, nullsFirst: false })
    .order("full_name");

  const clients = all ?? [];
  const counts = Object.fromEntries(SEGMENTS.map((s) => [s, clients.filter((c) => c.segment === s).length]));
  const needle = q.toLowerCase();
  const digits = q.replace(/\D/g, "");
  const visible = clients.filter(
    (c) =>
      (!segment || c.segment === segment) &&
      (!q ||
        c.full_name.toLowerCase().includes(needle) ||
        (digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits))),
  );

  const tabHref = (s?: ClientSegment) => {
    const params = new URLSearchParams();
    if (s) params.set("segmento", s);
    if (q) params.set("q", q);
    const str = params.toString();
    return `/clientes${str ? `?${str}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clientes"
        description={`Frecuente: ${business.frequent_visits}+ visitas en ${business.frequency_window_days} días. Inactivo: sin visitas en ese periodo.`}
        action={
          <Link href="/clientes/nuevo" className="btn-primary">
            + Nuevo cliente
          </Link>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Link
          href={tabHref()}
          className={`rounded-full px-3 py-1 text-sm ${!segment ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
        >
          Todos ({clients.length})
        </Link>
        {SEGMENTS.map((s) => (
          <Link
            key={s}
            href={tabHref(s)}
            className={`rounded-full px-3 py-1 text-sm ${segment === s ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}
          >
            {CLIENT_SEGMENT_LABEL[s]} ({counts[s]})
          </Link>
        ))}
      </div>

      <form className="relative max-w-md">
        {segment && <input type="hidden" name="segmento" value={segment} />}
        <Search className="absolute top-2.5 left-3 size-4 text-slate-400" aria-hidden />
        <input
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre o celular"
          aria-label="Buscar cliente"
          className="input pl-9"
        />
      </form>

      {visible.length ? (
        <div className="overflow-x-auto card">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Segmento</th>
                <th className="px-4 py-3 text-right font-medium">Visitas</th>
                <th className="px-4 py-3 font-medium">Última visita</th>
                <th className="px-4 py-3 text-right font-medium">Total gastado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((c) => (
                <tr key={c.client_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/clientes/${c.client_id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {c.full_name}
                    </Link>
                    {c.phone && <p className="text-xs text-slate-500">{c.phone}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <SegmentBadge segment={c.segment} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.total_visits}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.last_visit_at ? formatDayShort(toBogotaInput(c.last_visit_at).slice(0, 10)) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatCOP(Number(c.lifetime_value))}</td>
                  <td className="px-4 py-3 text-right">
                    {c.phone && (
                      <a
                        href={buildWhatsAppLink(
                          c.phone,
                          c.segment === "inactive"
                            ? `Hola ${c.full_name.split(" ")[0]}, te extrañamos en ${business.name}. ¿Te agendamos tu próximo corte?`
                            : `Hola ${c.full_name.split(" ")[0]}, te escribimos de ${business.name}.`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp a ${c.full_name}`}
                        className="inline-flex text-emerald-600 hover:text-emerald-700"
                      >
                        <MessageCircle className="size-5" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title={q || segment ? "No hay clientes con ese filtro" : "Aún no hay clientes"}>
          Los clientes se crean aquí o al registrar una venta o una cita.
        </EmptyState>
      )}
    </div>
  );
}
