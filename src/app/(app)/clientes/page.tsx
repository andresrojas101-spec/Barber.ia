import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Clientes" };

export default function Page() {
  return (
    <>
      <PageHeader title="Clientes" description="Base de clientes clasificada por frecuencia" />
      <ComingSoon
        features={[
          "Listado con segmento: frecuente, ocasional, inactivo o nuevo (umbral configurable por barbería)",
          "Ficha del cliente: historial de visitas, barbero preferido, gasto total",
          "Búsqueda por nombre o celular",
          "Campaña de reactivación: mensaje de WhatsApp a clientes inactivos (con autorización de datos)",
        ]}
      />
    </>
  );
}
