import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { getBusinessContext } from "@/lib/business";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const ctx = await getBusinessContext();

  let pendingCount = 0;
  if (ctx?.isManager) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("sales")
      .select("id", { count: "exact", head: true })
      .eq("business_id", ctx.business.id)
      .eq("review_status", "pending")
      .eq("status", "active");
    pendingCount = count ?? 0;
  }

  return (
    <AppShell user={user} ctx={ctx} pendingCount={pendingCount}>
      {children}
    </AppShell>
  );
}
