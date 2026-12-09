"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, FormMessage, SubmitButton, type ActionState } from "@/components/form";
import type { Service } from "@/types/database";

const CATEGORIES = ["Corte", "Barba", "Cejas", "Tratamiento", "Combo", "Otro"];

export function ServiceForm({
  action,
  service,
  submitLabel,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  service?: Service;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && !service) formRef.current?.reset();
  }, [state, service]);

  return (
    <form ref={formRef} action={formAction} className="grid gap-4 card p-5 sm:grid-cols-6">
      <Field label="Nombre" htmlFor="name" className="sm:col-span-3">
        <input
          id="name"
          name="name"
          required
          placeholder="Corte clásico"
          defaultValue={service?.name}
          className="input"
        />
      </Field>
      <Field label="Categoría" htmlFor="category" className="sm:col-span-3">
        <input
          id="category"
          name="category"
          list="categories"
          placeholder="Corte"
          defaultValue={service?.category ?? ""}
          className="input"
        />
        <datalist id="categories">
          {CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label="Precio (COP)" htmlFor="price" className="sm:col-span-2">
        <input
          id="price"
          name="price"
          inputMode="numeric"
          required
          placeholder="25000"
          defaultValue={service?.price}
          className="input"
        />
      </Field>
      <Field label="Duración (min)" htmlFor="duration_min" className="sm:col-span-2">
        <input
          id="duration_min"
          name="duration_min"
          type="number"
          min={5}
          step={5}
          required
          defaultValue={service?.duration_min ?? 30}
          className="input"
        />
      </Field>
      <Field label="Descripción (opcional)" htmlFor="description" className="sm:col-span-6">
        <input
          id="description"
          name="description"
          defaultValue={service?.description ?? ""}
          className="input"
        />
      </Field>
      {service && (
        <label className="flex items-center gap-2 text-sm sm:col-span-6">
          <input type="checkbox" name="active" defaultChecked={service.active} className="size-4" />
          Activo (aparece al registrar ventas y citas)
        </label>
      )}
      <div className="flex items-center gap-4 sm:col-span-6">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
