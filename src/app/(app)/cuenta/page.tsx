import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { requireUser } from "@/lib/auth";
import { NameForm, PasswordForm } from "./account-forms";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="max-w-lg space-y-6">
      <PageHeader title="Mi cuenta" description={user.email ?? undefined} />
      <NameForm name={user.profile.full_name} />
      <PasswordForm />
    </div>
  );
}
