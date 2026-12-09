import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { requireSuperAdmin } from "@/lib/auth";
import { createBusiness } from "../actions";
import { BusinessForm } from "../business-form";

export const metadata: Metadata = { title: "Nueva empresa" };

export default async function NewBusinessPage() {
  await requireSuperAdmin();
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Nueva empresa"
        description="Después de crearla podrás agregar a su gerente y barberos."
      />
      <BusinessForm action={createBusiness} submitLabel="Crear empresa" />
    </div>
  );
}
