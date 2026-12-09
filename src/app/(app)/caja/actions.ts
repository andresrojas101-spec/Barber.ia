"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dbErrorMessage, optionalText, pesos } from "@/lib/actions";
import { requireBusiness, requireManager } from "@/lib/business";
import { normalizeColombianPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { bogotaInputToISO } from "@/lib/time";
import type { PaymentMethod } from "@/types/database";

const PAYMENT_METHODS = [
  "cash",
  "nequi",
  "daviplata",
  "card",
  "transfer",
  "other",
] as const satisfies readonly PaymentMethod[];

const saleSchema = z.object({
  barber_id: z.uuid("Elige el barbero"),
  client_id: optionalText,
  new_client_name: optionalText,
  new_client_phone: optionalText,
  appointment_id: optionalText,
  items: z
    .string()
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Servicios no válidos" });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(z.object({ service_id: z.uuid(), quantity: z.number().int().min(1).max(20) }))
        .min(1, "Agrega al menos un servicio"),
    ),
  performed_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/, "Fecha y hora no válidas"),
  payment_method: z.enum(PAYMENT_METHODS),
  discount: pesos,
  tip: pesos,
  entry_reason: optionalText,
  notes: optionalText,
});

export async function createSale(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireBusiness();
  const parsed = saleSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const d = parsed.data;
  const supabase = await createClient();

  // Cliente nuevo desde la caja: si ya existe con ese celular, se reutiliza.
  let clientId = d.client_id;
  if (!clientId && d.new_client_name) {
    const normalized = d.new_client_phone ? normalizeColombianPhone(d.new_client_phone) : null;
    const phone = normalized ? `+${normalized}` : d.new_client_phone;
    if (phone) {
      const { data: existing } = await supabase
        .from("clients")
        .select("id")
        .eq("business_id", business.id)
        .eq("phone", phone)
        .maybeSingle();
      clientId = existing?.id ?? null;
    }
    if (!clientId) {
      const { data: created, error } = await supabase
        .from("clients")
        .insert({ business_id: business.id, full_name: d.new_client_name, phone })
        .select("id")
        .single();
      if (error) return { error: dbErrorMessage(error, "No se pudo crear el cliente") };
      clientId = created.id;
    }
  }

  const { data: sale, error } = await supabase.rpc("create_sale", {
    p_business: business.id,
    p_barber: d.barber_id,
    p_items: d.items,
    p_client: clientId,
    p_performed_at: bogotaInputToISO(d.performed_at),
    p_payment: d.payment_method,
    p_discount: d.discount,
    p_tip: d.tip,
    p_entry_reason: d.entry_reason,
    p_notes: d.notes,
    p_appointment: d.appointment_id,
  });
  if (error || !sale) return { error: dbErrorMessage(error, "No se pudo registrar la venta") };

  revalidatePath("/", "layout");
  redirect(`/caja/${sale.id}?nueva=1`);
}

export async function voidSale(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireManager();
  const reason = String(formData.get("void_reason") ?? "").trim();
  if (reason.length < 3) return { error: "Escribe el motivo de la anulación" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("sales")
    .update({ status: "voided", void_reason: reason })
    .eq("id", id)
    .eq("business_id", business.id);
  if (error) return { error: dbErrorMessage(error, "No se pudo anular") };
  revalidatePath("/", "layout");
  return { ok: "Venta anulada" };
}

export async function reviewSale(id: string, decision: "approved" | "rejected") {
  const { business } = await requireManager();
  const supabase = await createClient();
  await supabase
    .from("sales")
    .update({ review_status: decision })
    .eq("id", id)
    .eq("business_id", business.id);
  revalidatePath("/", "layout");
}
