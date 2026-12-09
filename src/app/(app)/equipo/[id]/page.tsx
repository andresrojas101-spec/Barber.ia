import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { requireManager } from "@/lib/business";
import { memberRole } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { updateMember } from "../actions";
import { MemberForm } from "../member-form";

export const metadata: Metadata = { title: "Editar miembro" };

export default async function EditMemberPage({ params }: PageProps<"/equipo/[id]">) {
  const { business } = await requireManager();
  const { id } = await params;
  const supabase = await createClient();
  const { data: member } = await supabase
    .from("business_members")
    .select("*")
    .eq("id", id)
    .eq("business_id", business.id)
    .maybeSingle();
  if (!member) notFound();

  return (
    <div className="max-w-3xl">
      <Link
        href="/equipo"
        className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700"
      >
        <ArrowLeft className="size-4" aria-hidden /> Equipo
      </Link>
      <PageHeader title={member.display_name} description={memberRole(member)} />
      <MemberForm
        action={updateMember.bind(null, business.id, member.id)}
        member={member}
        hasLogin={Boolean(member.user_id)}
      />
    </div>
  );
}
