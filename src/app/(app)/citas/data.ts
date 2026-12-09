import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Barberos, servicios y clientes para los formularios de citas. */
export async function loadAppointmentOptions(businessId: string) {
  const supabase = await createClient();
  const [{ data: barbers }, { data: services }, { data: clients }] = await Promise.all([
    supabase
      .from("business_members")
      .select("id, display_name, color")
      .eq("business_id", businessId)
      .eq("is_barber", true)
      .eq("active", true)
      .order("display_name"),
    supabase
      .from("services")
      .select("id, name, price, duration_min")
      .eq("business_id", businessId)
      .eq("active", true)
      .order("sort_order")
      .order("name"),
    supabase
      .from("clients")
      .select("id, full_name, phone")
      .eq("business_id", businessId)
      .order("full_name")
      .limit(2000),
  ]);
  return {
    barbers: (barbers ?? []).map((b) => ({ id: b.id, name: b.display_name, color: b.color })),
    services: services ?? [],
    clients: (clients ?? []).map((c) => ({ id: c.id, name: c.full_name, phone: c.phone })),
  };
}
