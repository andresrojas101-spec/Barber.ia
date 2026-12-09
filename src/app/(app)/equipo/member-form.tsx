"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, FormMessage, SubmitButton, type ActionState } from "@/components/form";
import type { BusinessMember } from "@/types/database";

const COLORS = ["#2563eb", "#e23d3d", "#059669", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#475569"];

function roleOf(m?: BusinessMember) {
  if (!m) return "barber";
  if (m.is_manager && m.is_barber) return "both";
  return m.is_manager ? "manager" : "barber";
}

export function MemberForm({
  action,
  member,
  hasLogin,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  member?: BusinessMember;
  hasLogin?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && !member) formRef.current?.reset();
  }, [state, member]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-4 card p-5 sm:grid-cols-2">
      {!member && <h3 className="font-medium sm:col-span-2">Agregar al equipo</h3>}
      <Field label="Nombre" htmlFor="display_name">
        <input
          id="display_name"
          name="display_name"
          required
          defaultValue={member?.display_name}
          className="input"
        />
      </Field>
      <Field label="Rol" htmlFor="role">
        <select id="role" name="role" defaultValue={roleOf(member)} className="input">
          <option value="barber">Barbero</option>
          <option value="manager">Gerente</option>
          <option value="both">Gerente y barbero</option>
        </select>
      </Field>
      <Field label="Celular" htmlFor="phone">
        <input
          id="phone"
          name="phone"
          type="tel"
          placeholder="300 123 4567"
          defaultValue={member?.phone ?? ""}
          className="input"
        />
      </Field>
      <Field label="Comisión (%)" htmlFor="commission_pct" hint="Porcentaje de cada servicio para el barbero">
        <input
          id="commission_pct"
          name="commission_pct"
          type="number"
          min={0}
          max={100}
          step="0.5"
          defaultValue={member?.commission_pct ?? 50}
          className="input"
        />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="label">Color en la agenda</legend>
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c, i) => (
            <label key={c} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={c}
                defaultChecked={member ? member.color === c : i === 0}
                className="peer sr-only"
              />
              <span
                className="block size-7 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-slate-900 peer-focus-visible:ring-2"
                style={{ backgroundColor: c }}
                aria-label={c}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-lg bg-slate-50 p-4 sm:col-span-2">
        {hasLogin ? (
          <Field
            label="Nueva contraseña (opcional)"
            htmlFor="password"
            hint="Llénala solo si la persona olvidó su contraseña. Mínimo 8 caracteres."
          >
            <input id="password" name="password" type="text" autoComplete="off" className="input" />
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-sm text-slate-600 sm:col-span-2">
              <span className="font-medium">Acceso a Barber.ia (opcional).</span> Si le creas acceso, podrá
              ver su agenda y registrar sus servicios desde el celular. Comparte con la persona el correo y la
              contraseña inicial; luego puede cambiarla en &quot;Mi cuenta&quot;.
            </p>
            <Field label="Correo" htmlFor="email">
              <input id="email" name="email" type="email" autoComplete="off" className="input" />
            </Field>
            <Field label="Contraseña inicial" htmlFor="password" hint="Mínimo 8 caracteres">
              <input id="password" name="password" type="text" autoComplete="off" className="input" />
            </Field>
          </div>
        )}
      </div>

      {member && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="active" defaultChecked={member.active} className="size-4" />
          Activo (si lo desactivas, ya no aparece en la agenda ni puede entrar a esta barbería)
        </label>
      )}

      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <SubmitButton>{member ? "Guardar cambios" : "Agregar"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
