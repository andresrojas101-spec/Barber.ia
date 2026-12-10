"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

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
