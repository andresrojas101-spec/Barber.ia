"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import type { Business } from "@/types/database";
import { saveSettings } from "./actions";

export function SettingsForm({ business }: { business: Business }) {
  const [state, formAction] = useActionState(saveSettings, {});

  return (
    <form action={formAction} className="grid gap-4 card p-5 sm:grid-cols-2">
      <Field label="WhatsApp de la barbería" htmlFor="whatsapp">
        <input
          id="whatsapp"
          name="whatsapp"
          type="tel"
          defaultValue={business.whatsapp ?? ""}
          className="input"
        />
      </Field>
      <Field label="Mensaje al pie de la tirilla" htmlFor="receipt_footer">
        <input
          id="receipt_footer"
          name="receipt_footer"
          placeholder="Síguenos en Instagram @mibarberia"
          defaultValue={business.receipt_footer ?? ""}
          className="input"
        />
      </Field>
      <Field
        label="Visitas para ser cliente frecuente"
        htmlFor="frequent_visits"
        hint="Cantidad mínima de visitas dentro del periodo"
      >
        <input
          id="frequent_visits"
          name="frequent_visits"
          type="number"
          min={1}
          max={50}
          defaultValue={business.frequent_visits}
          className="input"
        />
      </Field>
      <Field
        label="Periodo de análisis (días)"
        htmlFor="frequency_window_days"
        hint="Si no vuelve en este tiempo, pasa a inactivo"
      >
        <input
          id="frequency_window_days"
          name="frequency_window_days"
          type="number"
          min={7}
          max={365}
          defaultValue={business.frequency_window_days}
          className="input"
        />
      </Field>
      <div className="flex items-center gap-4 sm:col-span-2">
        <SubmitButton>Guardar configuración</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
