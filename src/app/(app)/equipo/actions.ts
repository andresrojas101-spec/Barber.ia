"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dbErrorMessage, optionalText } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { requireManager } from "@/lib/business";
import { normalizeColombianPhone } from "@/lib/format";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/** Verifica que el usuario sea gerente de esa empresa (o super admin). */
async function assertManagerOf(businessId: string) {
  await requireUser();
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("is_manager", { p_business: businessId });
  if (!ok) throw new Error("No tienes permiso para gestionar esta barbería");
  return supabase;
}

function revalidateTeam(businessId: string) {
  revalidatePath("/equipo");
  revalidatePath(`/admin/empresas/${businessId}`);
}

const phone = optionalText.transform((v) => {
  if (!v) return null;
  const normalized = normalizeColombianPhone(v);
  return normalized ? `+${normalized}` : v;
});

const roleFields = {
  display_name: z.string().trim().min(2, "Escribe el nombre"),
  phone,
  role: z.enum(["manager", "barber", "both"]),
  commission_pct: z.coerce.number().min(0, "Mínimo 0 %").max(100, "Máximo 100 %").default(0),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .default("#2563eb"),
};

const accessFields = {
  email: z.union([z.literal(""), z.email("Correo inválido")]).default(""),
  password: z.string().default(""),
};

function roleFlags(role: "manager" | "barber" | "both") {
  return { is_manager: role !== "barber", is_barber: role !== "manager" };
}

/** Crea la cuenta de acceso (correo + contraseña inicial) con la llave de servicio. */
async function createLogin(email: string, password: string, fullName: string) {
  if (password.length < 8) return { error: "La contraseña inicial debe tener al menos 8 caracteres" };
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) {
    return {
      error: /already|registered|exists/i.test(error.message)
        ? "Ese correo ya tiene una cuenta en Barber.ia. Usa otro correo."
        : `No se pudo crear el acceso: ${error.message}`,
    };
  }
  return { userId: data.user.id };
}

export async function addMember(
  businessId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = z.object({ ...roleFields, ...accessFields }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { email, password, role, ...member } = parsed.data;

  let supabase;
  try {
    supabase = await assertManagerOf(businessId);
  } catch (e) {
    return { error: (e as Error).message };
  }

  let userId: string | null = null;
  if (email) {
    const result = await createLogin(email, password, member.display_name);
    if ("error" in result) return { error: result.error };
    userId = result.userId;
  }

  const { error } = await supabase
    .from("business_members")
    .insert({ ...member, ...roleFlags(role), business_id: businessId, user_id: userId });
  if (error) return { error: dbErrorMessage(error, "No se pudo agregar al equipo") };

  revalidateTeam(businessId);
  return {
    ok: email
      ? `${member.display_name} ya puede entrar con ${email} y la contraseña que le asignaste.`
      : `${member.display_name} agregado al equipo.`,
  };
}

export async function updateMember(
  businessId: string,
  memberId: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = z.object({ ...roleFields, ...accessFields }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { email, password, role, ...member } = parsed.data;

  let supabase;
  try {
    supabase = await assertManagerOf(businessId);
  } catch (e) {
    return { error: (e as Error).message };
  }

  const { data: current } = await supabase
    .from("business_members")
    .select("user_id")
    .eq("id", memberId)
    .eq("business_id", businessId)
    .single();
  if (!current) return { error: "Miembro no encontrado" };

  const update: Database["public"]["Tables"]["business_members"]["Update"] = {
    ...member,
    ...roleFlags(role),
    active: formData.get("active") === "on",
  };

  if (!current.user_id && email) {
    // Dar acceso a un miembro que no tenía cuenta.
    const result = await createLogin(email, password, member.display_name);
    if ("error" in result) return { error: result.error };
    update.user_id = result.userId;
  } else if (current.user_id && password) {
    // Restablecer la contraseña de un miembro (nunca la de un super admin).
    if (password.length < 8) return { error: "La nueva contraseña debe tener al menos 8 caracteres" };
    const admin = createAdminClient();
    const { data: target } = await admin
      .from("profiles")
      .select("is_super_admin")
      .eq("id", current.user_id)
      .single();
    if (target?.is_super_admin) return { error: "No se puede cambiar la contraseña del administrador" };
    const { error } = await admin.auth.admin.updateUserById(current.user_id, { password });
    if (error) return { error: `No se pudo cambiar la contraseña: ${error.message}` };
  }

  const { error } = await supabase
    .from("business_members")
    .update(update)
    .eq("id", memberId)
    .eq("business_id", businessId);
  if (error) return { error: dbErrorMessage(error, "No se pudo guardar") };

  revalidateTeam(businessId);
  return { ok: "Cambios guardados" };
}

const DAYS = [0, 1, 2, 3, 4, 5, 6];

export async function saveHours(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireManager();
  const rows: { business_id: string; weekday: number; opens_at: string; closes_at: string }[] = [];

  for (const day of DAYS) {
    if (formData.get(`closed_${day}`) === "on") continue;
    const opens = String(formData.get(`opens_${day}`) ?? "");
    const closes = String(formData.get(`closes_${day}`) ?? "");
    if (!/^\d{2}:\d{2}$/.test(opens) || !/^\d{2}:\d{2}$/.test(closes)) {
      return { error: "Completa la hora de apertura y cierre de cada día abierto" };
    }
    if (closes <= opens) return { error: "La hora de cierre debe ser después de la de apertura" };
    rows.push({ business_id: business.id, weekday: day, opens_at: opens, closes_at: closes });
  }

  const supabase = await createClient();
  const { error: delError } = await supabase.from("business_hours").delete().eq("business_id", business.id);
  if (delError) return { error: dbErrorMessage(delError, "No se pudo guardar el horario") };
  if (rows.length) {
    const { error } = await supabase.from("business_hours").insert(rows);
    if (error) return { error: dbErrorMessage(error, "No se pudo guardar el horario") };
  }

  revalidatePath("/equipo");
  return { ok: "Horario guardado" };
}

const settingsSchema = z.object({
  whatsapp: optionalText,
  receipt_footer: optionalText,
  frequent_visits: z.coerce.number().int().min(1).max(50),
  frequency_window_days: z.coerce.number().int().min(7).max(365),
});

export async function saveSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireManager();
  const parsed = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa los valores de la configuración" };

  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update(parsed.data).eq("id", business.id);
  if (error) return { error: dbErrorMessage(error, "No se pudo guardar") };

  revalidatePath("/equipo");
  revalidatePath("/clientes");
  return { ok: "Configuración guardada" };
}
