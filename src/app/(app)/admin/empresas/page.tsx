import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireSuperAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Empresas" };

export default async function BusinessesPage() {
  await requireSuperAdmin();
  const supabase = await createClient();
  const { data: businesses, error } = await supabase
    .from("businesses")
    .select("id, name, neighborhood, city, status, phone, business_members(count)")
    .order("name");

  return (
    <>
      <PageHeader
        title="Empresas"
        description="Barberías que usan Barber.ia"
        action={
          <Link href="/admin/empresas/nueva" className="btn-primary">
            <Plus className="size-4" aria-hidden /> Nueva empresa
          </Link>
        }
      />

      {error && <p className="text-sm text-accent-600">No se pudieron cargar las empresas.</p>}

      <div className="overflow-hidden card">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Barbería</th>
              <th className="px-4 py-3 font-medium">Barrio</th>
              <th className="px-4 py-3 font-medium">Equipo</th>
              <th className="px-4 py-3 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {businesses?.map((b) => {
              const team = (b.business_members as unknown as { count: number }[])[0]?.count ?? 0;
              return (
                <tr key={b.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/empresas/${b.id}`}
                      className="font-medium text-brand-700 hover:underline"
                    >
                      {b.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{b.neighborhood ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{team}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        b.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {b.status === "active" ? "Activa" : "Suspendida"}
                    </span>
                  </td>
                </tr>
              );
            })}
            {businesses?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                  Aún no hay empresas. Crea la primera barbería.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
