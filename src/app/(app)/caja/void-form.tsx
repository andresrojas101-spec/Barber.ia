"use client";

import { useActionState } from "react";
import { ConfirmButton, FormMessage, type ActionState } from "@/components/form";

export function VoidForm({
  action,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <input
        name="void_reason"
        required
        minLength={3}
        placeholder="Motivo de la anulación"
        aria-label="Motivo de la anulación"
        className="input max-w-xs"
      />
      <ConfirmButton
        message="¿Anular esta venta? No se puede deshacer."
        className="btn-secondary text-accent-600"
      >
        Anular venta
      </ConfirmButton>
      <FormMessage state={state} />
    </form>
  );
}
