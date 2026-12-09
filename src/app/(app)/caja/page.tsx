import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Caja y tirillas" };

export default function Page() {
  return (
    <>
      <PageHeader title="Caja y tirillas" description="Registro de servicios cobrados y envío de tirilla" />
      <ComingSoon
        features={[
          "Registrar servicios cobrados: barbero, cliente, servicios, descuento, propina y medio de pago (efectivo, Nequi, Daviplata, tarjeta)",
          "Registro tardío o fuera de horario: elegir fecha/hora real del servicio y motivo; queda pendiente de aprobación del gerente",
          "Botón Enviar por WhatsApp: abre WhatsApp con la tirilla lista y el enlace público",
          "Anular ventas (solo gerente) conservando el consecutivo",
          "Cierre de caja diario por medio de pago",
        ]}
      />
    </>
  );
}
