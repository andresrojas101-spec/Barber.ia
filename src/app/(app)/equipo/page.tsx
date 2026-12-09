import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Equipo" };

export default function Page() {
  return (
    <>
      <PageHeader title="Equipo" description="Gerentes y barberos de la barbería" />
      <ComingSoon
        features={[
          "Agregar barberos y gerentes (una persona puede ser ambos)",
          "Invitar por correo para que tengan su propio acceso",
          "Porcentaje de comisión por barbero y color en la agenda",
          "Horario de atención de la barbería (define qué es fuera de horario)",
        ]}
      />
    </>
  );
}
