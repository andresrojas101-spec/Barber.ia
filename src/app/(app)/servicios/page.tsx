import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Servicios y precios" };

export default function Page() {
  return (
    <>
      <PageHeader title="Servicios y precios" description="Catálogo de servicios de la barbería" />
      <ComingSoon
        features={[
          "Crear, editar, ordenar y desactivar servicios",
          "Precio en pesos y duración (para calcular el fin de la cita)",
          "Categorías: corte, barba, cejas, tratamientos, combos",
        ]}
      />
    </>
  );
}
