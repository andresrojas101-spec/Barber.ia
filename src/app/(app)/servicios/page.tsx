import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { requireManager } from "@/lib/business";
import { formatCOP } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { createService, moveService, toggleService } from "./actions";
import { ServiceForm } from "./service-form";

export const metadata: Metadata = { title: "Servicios y precios" };

export default async function ServicesPage() {
  const { business } = await requireManager();
  const supabase = await createClient();
  const { data: services } = await supabase
    .from("services")
    .select("*")
    .eq("business_id", business.id)
    .order("sort_order")
    .order("name");

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Servicios y precios" description={`Catálogo de ${business.name}`} />

      <details className="group" open={!services?.length}>
        <summary className="btn-primary cursor-pointer list-none">+ Nuevo servicio</summary>
        <div className="mt-4">
          <ServiceForm action={createService} submitLabel="Crear servicio" />
        </div>
      </details>

      {services?.length ? (
        <div className="divide-y divide-slate-100 card">
          {services.map((s, i) => (
            <div key={s.id} className={`flex items-center gap-3 px-4 py-3 ${s.active ? "" : "opacity-50"}`}>
              <div className="flex flex-col">
                <form action={moveService}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="direction" value="up" />
                  <button
                    type="submit"
                    disabled={i === 0}
                    aria-label="Subir"
                    className="text-slate-400 hover:text-brand-700 disabled:invisible"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                </form>
                <form action={moveService}>
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="direction" value="down" />
                  <button
                    type="submit"
                    disabled={i === services.length - 1}
                    aria-label="Bajar"
                    className="text-slate-400 hover:text-brand-700 disabled:invisible"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                </form>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {s.name}
                  {s.category && (
                    <span className="ml-2 text-xs font-normal text-slate-500">{s.category}</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {s.duration_min} min{s.description ? ` · ${s.description}` : ""}
                </p>
              </div>
              <p className="w-28 text-right font-semibold tabular-nums">{formatCOP(s.price)}</p>
              <form action={toggleService}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="active" value={String(s.active)} />
                <button
                  type="submit"
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    s.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                  }`}
                  title={s.active ? "Desactivar" : "Activar"}
                >
                  {s.active ? "Activo" : "Inactivo"}
                </button>
              </form>
              <Link
                href={`/servicios/${s.id}`}
                aria-label={`Editar ${s.name}`}
                className="text-slate-400 hover:text-brand-700"
              >
                <Pencil className="size-4" />
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="Aún no hay servicios">
          Crea el primero (por ejemplo, &quot;Corte clásico&quot; a $ 25.000) para poder registrar ventas.
        </EmptyState>
      )}
    </div>
  );
}
