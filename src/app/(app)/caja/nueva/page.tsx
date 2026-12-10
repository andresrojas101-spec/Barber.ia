import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { requireBusiness } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";
import { toBogotaInput, todayInBogota } from "@/lib/time";
import { createSale } from "../actions";
import { SaleForm } from "../sale-form";

export const metadata: Metadata = { title: "Nueva venta" };

export default async function NewSalePage({ searchParams }: PageProps<"/caja/nueva">) {
  const { business, member, isManager } = await requireBusiness();
  const sp = await searchParams;
  const appointmentId = typeof sp.cita === "string" ? sp.cita : undefined;
  const clientParam = typeof sp.cliente === "string" ? sp.cliente : undefined;
  const supabase = await createClient();

  const [{ data: barbers }, { data: services }, { data: clients }, { data: appointment }] = await Promise.all(
    [
      supabase
        .from("business_members")
        .select("id, display_name")
        .eq("business_id", business.id)
        .eq("is_barber", true)
        .eq("active", true)
        .order("display_name"),
      supabase
        .from("services")
        .select("id, name, price, category")
        .eq("business_id", business.id)
        .eq("active", true)
        .order("sort_order")
        .order("name"),
      supabase
        .from("clients")
        .select("id, full_name, phone")
        .eq("business_id", business.id)
        .order("full_name")
        .limit(2000),
      appointmentId
        ? supabase
            .from("appointments")
            .select("id, client_id, barber_id, service_id, status")
            .eq("id", appointmentId)
            .eq("business_id", business.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ],
  );

  const isBarber = Boolean(member?.is_barber);
  const lockBarber = !isManager;
  if (lockBarber && !isBarber) {
    return <EmptyState title="Solo los barberos y gerentes registran ventas" />;
  }
  if (!services?.length) {
    return (
      <EmptyState title="Primero crea los servicios">
        {isManager ? (
          <Link href="/servicios" className="text-brand-700 hover:underline">
            Ir a Servicios
          </Link>
        ) : (
          "Pídele al gerente que cree los servicios y precios."
        )}
      </EmptyState>
    );
  }

  const validAppointment = appointment && appointment.status !== "completed" ? appointment : null;
  const barberId = lockBarber
    ? member?.id
    : (validAppointment?.barber_id ?? (isBarber ? member?.id : undefined));

  return (
    <div>
      <Link
        href="/caja"
        className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden /> Caja
      </Link>
      <PageHeader
        title="Nueva venta"
        description="Los precios salen de la lista de servicios. Al registrar, se genera la tirilla para enviar por WhatsApp."
      />
      <SaleForm
        action={createSale}
        barbers={(barbers ?? []).map((b) => ({ id: b.id, name: b.display_name }))}
        services={services}
        clients={(clients ?? []).map((c) => ({ id: c.id, name: c.full_name, phone: c.phone }))}
        defaults={{
          barberId,
          clientId: validAppointment?.client_id ?? clientParam,
          serviceId: validAppointment?.service_id ?? undefined,
          appointmentId: validAppointment?.id,
        }}
        lockBarber={lockBarber}
        now={toBogotaInput(new Date())}
        today={todayInBogota()}
      />
    </div>
  );
}
