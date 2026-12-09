import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle, Receipt } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { ConfirmButton } from "@/components/form";
import { requireBusiness } from "@/lib/business";
import { APPOINTMENT_STATUS_LABEL, formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { formatTime, toBogotaInput } from "@/lib/time";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import type { AppointmentStatus } from "@/types/database";
import { deleteAppointment, setAppointmentStatus, updateAppointment } from "../actions";
import { AppointmentForm } from "../appointment-form";
import { loadAppointmentOptions } from "../data";

export const metadata: Metadata = { title: "Cita" };

const NEXT_STATUS: Partial<Record<AppointmentStatus, AppointmentStatus[]>> = {
  scheduled: ["confirmed", "in_progress", "no_show", "cancelled"],
  confirmed: ["in_progress", "no_show", "cancelled"],
  in_progress: ["cancelled"],
  cancelled: ["scheduled"],
  no_show: ["scheduled"],
};

const STATUS_ACTION: Record<AppointmentStatus, string> = {
  scheduled: "Reactivar",
  confirmed: "Confirmar",
  in_progress: "Pasar a la silla",
  completed: "Atendida",
  cancelled: "Cancelar cita",
  no_show: "No asistió",
};

export default async function AppointmentPage({ params }: PageProps<"/citas/[id]">) {
  const { business, member, isManager } = await requireBusiness();
  const { id } = await params;
  const supabase = await createClient();
  const { data: appt } = await supabase
    .from("appointments")
    .select(
      "*, client:clients(id, full_name, phone), barber:business_members(display_name), service:services(name)",
    )
    .eq("id", id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!appt) notFound();

  const canEdit = isManager || appt.barber_id === member?.id;
  const { barbers, services, clients } = canEdit
    ? await loadAppointmentOptions(business.id)
    : { barbers: [], services: [], clients: [] };
  const start = toBogotaInput(appt.starts_at);
  const day = start.slice(0, 10);
  const durationMin = Math.round(
    (new Date(appt.ends_at).getTime() - new Date(appt.starts_at).getTime()) / 60_000,
  );
  const firstName = appt.client?.full_name.split(" ")[0];
  const reminder =
    appt.client?.phone &&
    buildWhatsAppLink(
      appt.client.phone,
      `Hola ${firstName}, te recordamos tu cita en ${business.name} el ${formatDateTime(appt.starts_at)} con ${appt.barber?.display_name}. ¿Nos confirmas?`,
    );
  const active = !["completed", "cancelled", "no_show"].includes(appt.status);

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <Link
          href={`/citas?dia=${day}`}
          className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft className="size-4" aria-hidden /> Agenda
        </Link>
        <PageHeader
          title={`${appt.service?.name ?? "Cita"} · ${appt.client?.full_name ?? "Sin cliente"}`}
          description={`${formatDateTime(appt.starts_at)} – ${formatTime(appt.ends_at)} · ${appt.barber?.display_name} · ${APPOINTMENT_STATUS_LABEL[appt.status]}${appt.reschedule_count ? ` · reprogramada ${appt.reschedule_count} ${appt.reschedule_count === 1 ? "vez" : "veces"}` : ""}`}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {active && canEdit && (
          <Link href={`/caja/nueva?cita=${appt.id}`} className="btn-primary">
            <Receipt className="size-4" aria-hidden /> Cobrar
          </Link>
        )}
        {reminder && active && (
          <a href={reminder} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            <MessageCircle className="size-4 text-emerald-600" aria-hidden /> Recordar por WhatsApp
          </a>
        )}
        {canEdit &&
          (NEXT_STATUS[appt.status] ?? []).map((s) => (
            <form key={s} action={setAppointmentStatus.bind(null, appt.id, s)}>
              <button type="submit" className={`btn-secondary ${s === "cancelled" ? "text-accent-600" : ""}`}>
                {STATUS_ACTION[s]}
              </button>
            </form>
          ))}
      </div>

      {appt.notes && <p className="text-sm text-slate-600">Nota: {appt.notes}</p>}

      {canEdit && appt.status !== "completed" && (
        <section>
          <h2 className="mb-2 font-semibold">Editar o reprogramar</h2>
          <AppointmentForm
            action={updateAppointment.bind(null, appt.id)}
            barbers={barbers}
            services={services}
            clients={clients}
            defaults={{
              barberId: appt.barber_id,
              serviceId: appt.service_id ?? undefined,
              clientId: appt.client_id ?? undefined,
              day,
              time: start.slice(11, 16),
              durationMin,
              notes: appt.notes,
            }}
            lockBarber={!isManager}
            submitLabel="Guardar cambios"
          />
        </section>
      )}

      {isManager && (
        <form action={deleteAppointment.bind(null, appt.id, day)}>
          <ConfirmButton
            message="¿Eliminar esta cita? Mejor cancélala si quieres conservar el historial."
            className="text-sm text-accent-600 hover:underline"
          >
            Eliminar cita
          </ConfirmButton>
        </form>
      )}
    </div>
  );
}
