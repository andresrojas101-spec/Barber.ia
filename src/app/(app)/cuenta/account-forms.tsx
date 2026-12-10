"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { changePassword, updateName } from "./actions";

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateName, {});
  return (
    <form action={action} className="space-y-4 card p-5">
      <Field label="Tu nombre" htmlFor="full_name">
        <input id="full_name" name="full_name" defaultValue={name} required className="input" />
      </Field>
      <div className="flex items-center gap-4">
        <SubmitButton>Guardar</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePassword, {});
  return (
    <form action={action} className="space-y-4 card p-5">
      <Field label="Nueva contraseña" htmlFor="password" hint="Mínimo 8 caracteres">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="input"
        />
      </Field>
      <Field label="Repite la contraseña" htmlFor="confirm">
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          className="input"
        />
      </Field>
      <div className="flex items-center gap-4">
        <SubmitButton>Cambiar contraseña</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
