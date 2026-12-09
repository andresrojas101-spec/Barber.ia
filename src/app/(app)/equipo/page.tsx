import type { Metadata } from "next";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireManager } from "@/lib/business";
import { memberRole } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addMember } from "./actions";
import { HoursForm } from "./hours-form";
import { MemberForm } from "./member-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Equipo y horario" };

export default async function TeamPage() {
  const { business } = await requireManager();
  const supabase = await createClient();
  const [{ data: members }, { data: hours }] = await Promise.all([
    supabase
      .from("business_members")
      .select("*")
      .eq("business_id", business.id)
      .order("active", { ascending: false })
      .order("display_name"),
    supabase.from("business_hours").select("*").eq("business_id", business.id),
  ]);

  return (
    <div className="max-w-4xl space-y-10">
      <PageHeader title="Equipo y horario" description={business.name} />

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Equipo</h2>
        <div className="divide-y divide-slate-100 card">
          {members?.map((m) => (
            <div
              key={m.id}
              className={`flex items-center gap-3 px-4 py-3 text-sm ${m.active ? "" : "opacity-50"}`}
            >
              <span
                className="size-3 shrink-0 rounded-full"
                style={{ backgroundColor: m.color }}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {m.display_name}
                  {!m.active && <span className="ml-2 text-xs font-normal">(inactivo)</span>}
                </p>
                <p className="text-xs text-slate-500">
                  {memberRole(m)}
                  {m.is_barber && ` · ${Number(m.commission_pct)} % comisión`}
                  {m.user_id ? " · con acceso" : " · sin acceso"}
                </p>
              </div>
              <Link
                href={`/equipo/${m.id}`}
                aria-label={`Editar ${m.display_name}`}
                className="text-slate-400 hover:text-brand-700"
              >
                <Pencil className="size-4" />
              </Link>
            </div>
          ))}
        </div>
        <details>
          <summary className="btn-primary cursor-pointer list-none">+ Agregar barbero o gerente</summary>
          <div className="mt-4">
            <MemberForm action={addMember.bind(null, business.id)} />
          </div>
        </details>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Horario de atención</h2>
          <p className="text-sm text-slate-500">
            Los servicios registrados fuera de este horario quedan pendientes de tu aprobación.
          </p>
        </div>
        <HoursForm hours={hours ?? []} />
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Configuración</h2>
        <SettingsForm business={business} />
      </section>
    </div>
  );
}
