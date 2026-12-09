"use client";

import { useActionState } from "react";
import type { FormState } from "../actions";

export function MemberForm({
  action,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="grid gap-4 card p-6 sm:grid-cols-2">
      <h3 className="font-medium sm:col-span-2">Agregar al equipo</h3>
      <div>
        <label htmlFor="display_name" className="label">
          Nombre
        </label>
        <input id="display_name" name="display_name" required className="input" />
      </div>
      <div>
        <label htmlFor="role" className="label">
          Rol
        </label>
        <select id="role" name="role" defaultValue="barber" className="input">
          <option value="barber">Barbero</option>
          <option value="manager">Gerente</option>
          <option value="both">Gerente y barbero</option>
        </select>
      </div>
      <div>
        <label htmlFor="phone" className="label">
          Celular
        </label>
        <input id="phone" name="phone" type="tel" className="input" />
      </div>
      <div>
        <label htmlFor="email" className="label">
          Correo (opcional, para darle acceso)
        </label>
        <input id="email" name="email" type="email" className="input" />
      </div>
      {state.error && <p className="text-sm text-accent-600 sm:col-span-2">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700 sm:col-span-2">{state.ok}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Agregando…" : "Agregar"}
        </button>
      </div>
    </form>
  );
}
