"use client";

import { useActionState } from "react";
import type { Business } from "@/types/database";
import type { FormState } from "./actions";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  business?: Business;
  submitLabel: string;
};

const fields: { name: keyof Business; label: string; type?: string; placeholder?: string }[] = [
  { name: "name", label: "Nombre de la barbería", placeholder: "Barbería El Prado" },
  { name: "legal_id", label: "NIT o cédula" },
  { name: "phone", label: "Teléfono", type: "tel" },
  { name: "whatsapp", label: "WhatsApp", type: "tel", placeholder: "300 123 4567" },
  { name: "email", label: "Correo", type: "email" },
  { name: "address", label: "Dirección", placeholder: "Cra 54 # 70-10" },
  { name: "neighborhood", label: "Barrio", placeholder: "El Prado" },
];

export function BusinessForm({ action, business, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="space-y-4 card p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.name} className={f.name === "name" ? "sm:col-span-2" : ""}>
            <label htmlFor={f.name} className="label">
              {f.label}
            </label>
            <input
              id={f.name}
              name={f.name}
              type={f.type ?? "text"}
              required={f.name === "name"}
              placeholder={f.placeholder}
              defaultValue={(business?.[f.name] as string | null) ?? ""}
              className="input"
            />
          </div>
        ))}
        <div className="sm:col-span-2">
          <label htmlFor="receipt_footer" className="label">
            Mensaje al pie de la tirilla
          </label>
          <input
            id="receipt_footer"
            name="receipt_footer"
            placeholder="Síguenos en Instagram @mibarberia"
            defaultValue={business?.receipt_footer ?? ""}
            className="input"
          />
        </div>
        {business && (
          <div>
            <label htmlFor="status" className="label">
              Estado
            </label>
            <select id="status" name="status" defaultValue={business.status} className="input">
              <option value="active">Activa</option>
              <option value="suspended">Suspendida</option>
            </select>
          </div>
        )}
      </div>

      {state.error && <p className="text-sm text-accent-600">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}

      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Guardando…" : submitLabel}
      </button>
    </form>
  );
}
