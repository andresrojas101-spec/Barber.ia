import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Agenda" };

export default function Page() {
  return (
    <>
      <PageHeader title="Agenda" description="Citas del día y de la semana por barbero" />
      <ComingSoon
        features={[
          "Vista de calendario por día y semana, con una columna por barbero",
          "Crear, editar, reprogramar (arrastrando) y cancelar citas",
          "Estados: programada, confirmada, en silla, atendida, cancelada, no asistió",
          "Al marcar como atendida, abrir el registro de venta con los servicios precargados",
          "Recordatorio por WhatsApp al cliente con un clic",
        ]}
      />
    </>
  );
}
