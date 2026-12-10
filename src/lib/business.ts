import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Business, BusinessMember } from "@/types/database";

export const ACTIVE_BUSINESS_COOKIE = "barberia_empresa";

export type BusinessOption = Pick<Business, "id" | "name">;

export type BusinessContext = {
  user: CurrentUser;
  business: Business;
  /** Miembro del usuario en esta empresa (null si es el admin sin membresía). */
  member: BusinessMember | null;
  /** Gerente de la empresa o super admin. */
  isManager: boolean;
  /** Empresas entre las que el usuario puede cambiar. */
  options: BusinessOption[];
};

/**
 * Empresa con la que está trabajando el usuario.
 * - Gerentes y barberos: su barbería (o la elegida, si pertenecen a varias).
 * - Admin: la que eligió en el selector; por defecto, la primera.
 */
export const getBusinessContext = cache(async (): Promise<BusinessContext | null> => {
  const user = await requireUser();
  const supabase = await createClient();
  const selected = (await cookies()).get(ACTIVE_BUSINESS_COOKIE)?.value;

  let options: BusinessOption[];
  if (user.isSuperAdmin) {
    const { data } = await supabase.from("businesses").select("id, name").order("name");
    options = data ?? [];
  } else {
    options = user.memberships.map((m) => ({ id: m.business.id, name: m.business.name }));
  }
  if (options.length === 0) return null;

  const activeId = options.find((o) => o.id === selected)?.id ?? options[0].id;
  const { data: business } = await supabase.from("businesses").select("*").eq("id", activeId).single();
  if (!business) return null;

  const member = user.memberships.find((m) => m.business_id === activeId) ?? null;
  return {
    user,
    business,
    member,
    isManager: user.isSuperAdmin || Boolean(member?.is_manager),
    options,
  };
});

/** Para páginas de la barbería: sin empresa, manda a crearla (admin) o al panel. */
export async function requireBusiness(): Promise<BusinessContext> {
  const ctx = await getBusinessContext();
  if (!ctx) {
    const user = await requireUser();
    redirect(user.isSuperAdmin ? "/admin/empresas" : "/");
  }
  return ctx;
}

/** Para páginas solo de gerente (servicios, equipo, aprobaciones). */
export async function requireManager(): Promise<BusinessContext> {
  const ctx = await requireBusiness();
  if (!ctx.isManager) redirect("/");
  return ctx;
}
