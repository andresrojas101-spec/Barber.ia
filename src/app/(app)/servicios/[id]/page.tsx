import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireManager } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";
import { updateService } from "../actions";
import { ServiceForm } from "../service-form";

export const metadata: Metadata = { title: "Editar servicio" };

export default async function EditServicePage({ params }: PageProps<"/servicios/[id]">) {
  const { business } = await requireManager();
  const { id } = await params;
  const supabase = await createClient();
  const { data: service } = await supabase
    .from("services")
    .select("*")
    .eq("id", id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!service) notFound();

  return (
    <div className="max-w-3xl">
      <Link
        href="/servicios"
        className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden /> Servicios
      </Link>
      <PageHeader
        title={`Editar: ${service.name}`}
        description="El nuevo precio aplica a las ventas que se registren desde ahora."
      />
      <ServiceForm action={updateService.bind(null, id)} service={service} submitLabel="Guardar cambios" />
    </div>
  );
}
