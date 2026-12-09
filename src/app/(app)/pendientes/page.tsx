import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Registros tardíos" };

export default function Page() {
  return (
    <>
      <PageHeader title="Registros tardíos" description="Servicios registrados otro día o fuera de horario" />
      <ComingSoon
        features={[
          "Bandeja de registros pendientes de aprobación",
          "Aprobar o rechazar con un clic; solo los aprobados suman en los ingresos",
          "Historial de quién registró y quién aprobó",
        ]}
      />
    </>
  );
}
