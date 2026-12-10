"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dbErrorMessage, optionalText } from "@/lib/actions";
import { requireBusiness, requireManager } from "@/lib/business";
import { normalizeColombianPhone } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const clientPhone = optionalText.transform((v) => {
  if (!v) return null;
  const normalized = normalizeColombianPhone(v);
  return normalized ? `+${normalized}` : v;
});

const clientSchema = z.object({
  full_name: z.string().trim().min(2, "Escribe el nombre del cliente"),
  phone: clientPhone,
  email: z
    .union([z.literal(""), z.email("Correo inválido")])
    .optional()
    .transform((v) => v || null),
  birthday: optionalText,
  notes: optionalText,
  preferred_barber_id: optionalText,
});

export async function createClientRecord(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireBusiness();
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("clients")
    .insert({
      ...parsed.data,
      business_id: business.id,
      marketing_opt_in: formData.get("marketing_opt_in") === "on",
    })
    .select("id")
    .single();
  if (error) {
    return {
      error:
        error.code === "23505"
          ? "Ya existe un cliente con ese celular"
          : dbErrorMessage(error, "No se pudo crear el cliente"),
    };
  }
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function updateClientRecord(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { business } = await requireBusiness();
  const parsed = clientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ ...parsed.data, marketing_opt_in: formData.get("marketing_opt_in") === "on" })
    .eq("id", id)
    .eq("business_id", business.id);
  if (error) {
    return {
      error:
        error.code === "23505"
          ? "Ya existe un cliente con ese celular"
          : dbErrorMessage(error, "No se pudo guardar"),
    };
  }
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${id}`);
  return { ok: "Cambios guardados" };
}

export async function deleteClientRecord(id: string) {
  const { business } = await requireManager();
  const supabase = await createClient();
  await supabase.from("clients").delete().eq("id", id).eq("business_id", business.id);
  revalidatePath("/clientes");
  redirect("/clientes");
}
