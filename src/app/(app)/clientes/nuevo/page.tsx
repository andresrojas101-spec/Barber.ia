import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireBusiness } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";
import { createClientRecord } from "../actions";
import { ClientForm } from "../client-form";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NewClientPage() {
  const { business } = await requireBusiness();
  const supabase = await createClient();
  const { data: barbers } = await supabase
    .from("business_members")
    .select("id, display_name")
    .eq("business_id", business.id)
    .eq("is_barber", true)
    .eq("active", true)
    .order("display_name");

  return (
    <div className="max-w-3xl">
      <Link
        href="/clientes"
        className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden /> Clientes
      </Link>
      <PageHeader title="Nuevo cliente" />
      <ClientForm action={createClientRecord} barbers={barbers ?? []} submitLabel="Crear cliente" />
    </div>
  );
}
