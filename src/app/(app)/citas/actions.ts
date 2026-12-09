"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dbErrorMessage, optionalText } from "@/lib/actions";
import { requireBusiness, requireManager } from "@/lib/business";
import { normalizeColombianPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { bogotaInputToISO } from "@/lib/time";
import type { AppointmentStatus } from "@/types/database";

const appointmentSchema = z.object({
  barber_id: z.uuid("Elige el barbero"),
  service_id: z.uuid("Elige el servicio"),
  client_id: optionalText,
  new_client_name: optionalText,
  new_client_phone: optionalText,
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Elige la hora"),
  duration_min: z.coerce.number().int().min(5).max(600).optional(),
  notes: optionalText,
});

type Parsed = z.infer<typeof appointmentSchema>;

async function resolveTimes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  d: Parsed,
) {
  const { data: service } = await supabase
    .from("services")
    .select("duration_min")
    .eq("id", d.service_id)
    .eq("business_id", businessId)
    .maybeSingle();
  const minutes = d.duration_min ?? service?.duration_min ?? 30;
  const starts = new Date(bogotaInputToISO(`${d.day}T${d.time}`));
  const ends = new Date(starts.getTime() + minutes * 60_000);
  return { starts_at: starts.toISOString(), ends_at: ends.toISOString() };
}

async function resolveClient(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  d: Parsed,
): Promise<{ id: string | null; error?: string }> {
  if (d.client_id || !d.new_client_name) return { id: d.client_id };
  const normalized = d.new_client_phone ? normalizeColombianPhone(d.new_client_phone) : null;
  const phone = normalized ? `+${normalized}` : d.new_client_phone;
  if (phone) {
    const { data } = await supabase
      .from("clients")
      .select("id")
      .eq("business_id", businessId)
      .eq("phone", phone)
      .maybeSingle();
    if (data) return { id: data.id };
  }
  const { data, error } = await supabase
    .from("clients")
    .insert({ business_id: businessId, full_name: d.new_client_name, phone })
    .select("id")
    .single();
  if (error) return { id: null, error: dbErrorMessage(error, "No se pudo crear el cliente") };
  return { id: data.id };
}

export async function createAppointment(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireBusiness();
  const parsed = appointmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();

  const client = await resolveClient(supabase, business.id, parsed.data);
  if (client.error) return { error: client.error };
  const times = await resolveTimes(supabase, business.id, parsed.data);

  const { error } = await supabase.from("appointments").insert({
    business_id: business.id,
    barber_id: parsed.data.barber_id,
    service_id: parsed.data.service_id,
    client_id: client.id,
    notes: parsed.data.notes,
    ...times,
  });
  if (error) return { error: dbErrorMessage(error, "No se pudo agendar la cita") };
  revalidatePath("/citas");
  redirect(`/citas?dia=${parsed.data.day}`);
}

export async function updateAppointment(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { business } = await requireBusiness();
  const parsed = appointmentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createClient();

  const client = await resolveClient(supabase, business.id, parsed.data);
  if (client.error) return { error: client.error };
  const times = await resolveTimes(supabase, business.id, parsed.data);

  const { error } = await supabase
    .from("appointments")
    .update({
      barber_id: parsed.data.barber_id,
      service_id: parsed.data.service_id,
      client_id: client.id,
      notes: parsed.data.notes,
      ...times,
    })
    .eq("id", id)
    .eq("business_id", business.id);
  if (error) return { error: dbErrorMessage(error, "No se pudo guardar la cita") };
  revalidatePath("/citas");
  revalidatePath(`/citas/${id}`);
  return { ok: "Cita actualizada" };
}

const STATUSES: AppointmentStatus[] = ["scheduled", "confirmed", "in_progress", "cancelled", "no_show"];

export async function setAppointmentStatus(id: string, status: AppointmentStatus) {
  const { business } = await requireBusiness();
  if (!STATUSES.includes(status)) return;
  const supabase = await createClient();
  await supabase.from("appointments").update({ status }).eq("id", id).eq("business_id", business.id);
  revalidatePath("/citas");
  revalidatePath(`/citas/${id}`);
}

export async function deleteAppointment(id: string, day: string) {
  const { business } = await requireManager();
  const supabase = await createClient();
  await supabase.from("appointments").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/citas");
  redirect(`/citas?dia=${/^\d{4}-\d{2}-\d{2}$/.test(day) ? day : ""}`);
}
