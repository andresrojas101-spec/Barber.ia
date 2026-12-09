"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { createAdminClient, createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string };

const optional = z
  .string()
  .trim()
  .transform((v) => v || null);

const businessSchema = z.object({
  name: z.string().trim().min(2, "El nombre es obligatorio"),
  legal_id: optional,
  phone: optional,
  whatsapp: optional,
  email: optional,
  address: optional,
  neighborhood: optional,
  receipt_footer: optional,
  status: z.enum(["active", "suspended"]).default("active"),
});

export async function createBusiness(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = businessSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("businesses")
    .insert({ ...parsed.data, slug: slugify(parsed.data.name) })
    .select("id")
    .single();

  if (error) {
    return {
      error: error.code === "23505" ? "Ya existe una barbería con ese nombre" : "No se pudo crear la empresa",
    };
  }
  revalidatePath("/admin/empresas");
  redirect(`/admin/empresas/${data.id}`);
}

export async function updateBusiness(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = businessSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.from("businesses").update(parsed.data).eq("id", id);
  if (error) return { error: "No se pudo guardar" };

  revalidatePath("/admin/empresas");
  revalidatePath(`/admin/empresas/${id}`);
  return { ok: "Cambios guardados" };
}

const memberSchema = z
  .object({
    display_name: z.string().trim().min(2, "El nombre es obligatorio"),
    phone: optional,
    email: z.union([z.literal(""), z.email("Correo inválido")]),
    role: z.enum(["manager", "barber", "both"]),
  })
  .transform(({ role, ...rest }) => ({
    ...rest,
    is_manager: role !== "barber",
    is_barber: role !== "manager",
  }));

/**
 * Agrega un miembro al equipo. Si trae correo, se le envía una invitación de
 * Supabase Auth para que cree su contraseña y tenga su propio acceso.
 */
export async function addMember(
  businessId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { email, ...member } = parsed.data;

  let userId: string | null = null;
  if (email) {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { full_name: member.display_name },
    });
    if (error) return { error: `No se pudo invitar a ${email}: ${error.message}` };
    userId = data.user.id;
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("business_members")
    .insert({ ...member, business_id: businessId, user_id: userId });
  if (error) return { error: "No se pudo agregar al equipo" };

  revalidatePath(`/admin/empresas/${businessId}`);
  return { ok: email ? `Invitación enviada a ${email}` : "Miembro agregado" };
}
