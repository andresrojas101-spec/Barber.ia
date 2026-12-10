"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ACTIVE_BUSINESS_COOKIE } from "@/lib/business";

export async function setActiveBusiness(formData: FormData) {
  const id = String(formData.get("business_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  // Solo guarda la preferencia: si el usuario no tiene acceso, RLS no le muestra nada
  // y getBusinessContext vuelve a la primera empresa permitida.
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}

/** Admin: entrar a gestionar una barbería concreta (agenda, caja, equipo…). */
export async function openBusiness(businessId: string, destination: string) {
  const formData = new FormData();
  formData.set("business_id", businessId);
  await setActiveBusiness(formData);
  redirect(destination.startsWith("/") ? destination : "/");
}
