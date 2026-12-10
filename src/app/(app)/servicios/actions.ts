"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/components/form";
import { dbErrorMessage, optionalText, pesos } from "@/lib/actions";
import { requireManager } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";

const serviceSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del servicio"),
  category: optionalText,
  description: optionalText,
  price: pesos,
  duration_min: z.coerce.number().int().min(5, "Mínimo 5 minutos").max(480, "Máximo 8 horas"),
});

export async function createService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { business } = await requireManager();
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { count } = await supabase
    .from("services")
    .select("id", { count: "exact", head: true })
    .eq("business_id", business.id);
  const { error } = await supabase
    .from("services")
    .insert({ ...parsed.data, business_id: business.id, sort_order: count ?? 0 });
  if (error) return { error: dbErrorMessage(error, "No se pudo crear el servicio") };

  revalidatePath("/servicios");
  return { ok: `Servicio "${parsed.data.name}" creado` };
}

export async function updateService(
  id: string,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { business } = await requireManager();
  const parsed = serviceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ ...parsed.data, active: formData.get("active") === "on" })
    .eq("id", id)
    .eq("business_id", business.id);
  if (error) return { error: dbErrorMessage(error, "No se pudo guardar") };

  revalidatePath("/servicios");
  redirect("/servicios");
}

export async function toggleService(formData: FormData) {
  const { business } = await requireManager();
  const id = String(formData.get("id"));
  const active = formData.get("active") === "true";
  const supabase = await createClient();
  await supabase.from("services").update({ active: !active }).eq("id", id).eq("business_id", business.id);
  revalidatePath("/servicios");
}

export async function moveService(formData: FormData) {
  const { business } = await requireManager();
  const id = String(formData.get("id"));
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const supabase = await createClient();
  const { data: services } = await supabase
    .from("services")
    .select("id, sort_order")
    .eq("business_id", business.id)
    .order("sort_order")
    .order("name");
  if (!services) return;
  const index = services.findIndex((s) => s.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= services.length) return;
  // Reasigna posiciones consecutivas con el par intercambiado.
  const reordered = [...services];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  await Promise.all(
    reordered.map((s, i) =>
      s.sort_order === i ? null : supabase.from("services").update({ sort_order: i }).eq("id", s.id),
    ),
  );
  revalidatePath("/servicios");
}
