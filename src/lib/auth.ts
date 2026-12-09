import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Business, BusinessMember, Profile } from "@/types/database";

export type Membership = BusinessMember & { business: Pick<Business, "id" | "name" | "slug" | "status"> };

export type CurrentUser = {
  id: string;
  email: string | null;
  profile: Profile;
  memberships: Membership[];
  isSuperAdmin: boolean;
};

/**
 * Capa de acceso a datos de la sesión (patrón DAL de Next.js).
 * `cache` evita repetir la consulta en el mismo render.
 * Ojo: esto decide QUÉ MOSTRAR; quién puede leer/escribir lo garantiza RLS.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return null;

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).single(),
    supabase
      .from("business_members")
      .select("*, business:businesses(id, name, slug, status)")
      .eq("user_id", userId)
      .eq("active", true),
  ]);

  if (!profile) return null;

  return {
    id: userId,
    email: (claimsData.claims.email as string | undefined) ?? null,
    profile,
    memberships: (memberships ?? []) as unknown as Membership[],
    isSuperAdmin: profile.is_super_admin,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isSuperAdmin) redirect("/");
  return user;
}

export function roleLabel(user: CurrentUser): string {
  if (user.isSuperAdmin) return "Administrador";
  const m = user.memberships[0];
  if (!m) return "Sin empresa";
  if (m.is_manager && m.is_barber) return "Gerente y barbero";
  return m.is_manager ? "Gerente" : "Barbero";
}
