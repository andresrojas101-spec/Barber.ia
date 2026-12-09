import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireSuperAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addMember, updateBusiness } from "../actions";
import { BusinessForm } from "../business-form";
import { MemberForm } from "./member-form";

export const metadata: Metadata = { title: "Empresa" };

function memberRole(m: { is_manager: boolean; is_barber: boolean }) {
  if (m.is_manager && m.is_barber) return "Gerente y barbero";
  return m.is_manager ? "Gerente" : "Barbero";
}

export default async function BusinessPage({ params }: PageProps<"/admin/empresas/[id]">) {
  await requireSuperAdmin();
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: business }, { data: members }] = await Promise.all([
    supabase.from("businesses").select("*").eq("id", id).maybeSingle(),
    supabase.from("business_members").select("*").eq("business_id", id).order("display_name"),
  ]);
  if (!business) notFound();

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <Link
          href="/admin/empresas"
          className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden /> Empresas
        </Link>
        <PageHeader
          title={business.name}
          description={[business.neighborhood, business.city].filter(Boolean).join(", ")}
        />
        <BusinessForm
          action={updateBusiness.bind(null, id)}
          business={business}
          submitLabel="Guardar cambios"
        />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Equipo</h2>
        <div className="mb-4 divide-y divide-slate-100 card">
          {members?.map((m) => (
            <div key={m.id} className="flex items-center justify-between px-4 py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="size-3 rounded-full" style={{ backgroundColor: m.color }} aria-hidden />
                <span className="font-medium">{m.display_name}</span>
                {!m.user_id && <span className="text-xs text-slate-400">(sin acceso)</span>}
              </div>
              <span className="text-slate-500">{memberRole(m)}</span>
            </div>
          ))}
          {members?.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Aún no hay miembros en el equipo.</p>
          )}
        </div>
        <MemberForm action={addMember.bind(null, id)} />
      </section>
    </div>
  );
}
