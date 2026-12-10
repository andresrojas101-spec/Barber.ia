import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { requireBusiness } from "@/lib/business";
import { isValidDay, todayInBogota } from "@/lib/time";
import { createAppointment } from "../actions";
import { AppointmentForm } from "../appointment-form";
import { loadAppointmentOptions } from "../data";

export const metadata: Metadata = { title: "Nueva cita" };

export default async function NewAppointmentPage({ searchParams }: PageProps<"/citas/nueva">) {
  const { business, member, isManager } = await requireBusiness();
  const sp = await searchParams;
  const day = isValidDay(sp.dia) ? sp.dia : todayInBogota();
  const time = typeof sp.hora === "string" && /^\d{2}:\d{2}$/.test(sp.hora) ? sp.hora : undefined;
  const { barbers, services, clients } = await loadAppointmentOptions(business.id);

  const lockBarber = !isManager;
  if (lockBarber && !member?.is_barber) return <EmptyState title="Solo barberos y gerentes agendan citas" />;
  if (!barbers.length || !services.length) {
    return (
      <EmptyState title="Faltan barberos o servicios">
        Para agendar necesitas al menos un barbero activo (en Equipo) y un servicio (en Servicios).
      </EmptyState>
    );
  }
  const requested = typeof sp.barbero === "string" ? sp.barbero : undefined;
  const barberId = lockBarber ? member?.id : (requested ?? (member?.is_barber ? member.id : undefined));

  return (
    <div className="max-w-3xl">
      <Link
        href={`/citas?dia=${day}`}
        className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden /> Agenda
      </Link>
      <PageHeader title="Nueva cita" description="La hora de fin se calcula con la duración del servicio." />
      <AppointmentForm
        action={createAppointment}
        barbers={barbers}
        services={services}
        clients={clients}
        defaults={{
          barberId,
          day,
          time,
          clientId: typeof sp.cliente === "string" ? sp.cliente : undefined,
        }}
        lockBarber={lockBarber}
        submitLabel="Agendar cita"
      />
    </div>
  );
}
