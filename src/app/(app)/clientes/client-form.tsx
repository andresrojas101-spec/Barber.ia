"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, type ActionState } from "@/components/form";
import type { BusinessMember, Client } from "@/types/database";

export function ClientForm({
  action,
  client,
  barbers,
  submitLabel,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  client?: Client;
  barbers: Pick<BusinessMember, "id" | "display_name">[];
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});

  return (
    <form action={formAction} className="grid gap-4 card p-5 sm:grid-cols-2">
      <Field label="Nombre" htmlFor="full_name">
        <input id="full_name" name="full_name" required defaultValue={client?.full_name} className="input" />
      </Field>
      <Field label="Celular (WhatsApp)" htmlFor="phone">
        <input
          id="phone"
          name="phone"
          type="tel"
          placeholder="300 123 4567"
          defaultValue={client?.phone ?? ""}
          className="input"
        />
      </Field>
      <Field label="Correo (opcional)" htmlFor="email">
        <input id="email" name="email" type="email" defaultValue={client?.email ?? ""} className="input" />
      </Field>
      <Field label="Cumpleaños (opcional)" htmlFor="birthday">
        <input
          id="birthday"
          name="birthday"
          type="date"
          defaultValue={client?.birthday ?? ""}
          className="input"
        />
      </Field>
      <Field label="Barbero preferido" htmlFor="preferred_barber_id">
        <select
          id="preferred_barber_id"
          name="preferred_barber_id"
          defaultValue={client?.preferred_barber_id ?? ""}
          className="input"
        >
          <option value="">Sin preferencia</option>
          {barbers.map((b) => (
            <option key={b.id} value={b.id}>
              {b.display_name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Notas" htmlFor="notes">
        <input
          id="notes"
          name="notes"
          placeholder="Ej.: corte bajo a los lados, alérgico a…"
          defaultValue={client?.notes ?? ""}
          className="input"
        />
      </Field>
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="marketing_opt_in"
          defaultChecked={client?.marketing_opt_in}
          className="mt-0.5 size-4"
        />
        <span>
          El cliente autoriza recibir mensajes de promociones y recordatorios por WhatsApp
          <span className="block text-xs text-slate-500">
            Ley 1581 de 2012 (protección de datos personales).
          </span>
        </span>
      </label>
      <div className="flex items-center gap-4 sm:col-span-2">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
