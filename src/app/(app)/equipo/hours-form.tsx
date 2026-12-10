"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import type { BusinessHours } from "@/types/database";
import { saveHours } from "./actions";

// Lunes primero, como se usa en Colombia.
const DAYS: [number, string][] = [
  [1, "Lunes"],
  [2, "Martes"],
  [3, "Miércoles"],
  [4, "Jueves"],
  [5, "Viernes"],
  [6, "Sábado"],
  [0, "Domingo"],
];

export function HoursForm({ hours }: { hours: BusinessHours[] }) {
  const [state, formAction] = useActionState(saveHours, {});
  const configured = hours.length > 0;

  return (
    <form action={formAction} className="space-y-3 card p-5">
      {!configured && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Aún no hay horario. Mientras no lo configures, ningún servicio se marca como &quot;fuera de
          horario&quot;.
        </p>
      )}
      {DAYS.map(([day, label]) => {
        const h = hours.find((x) => x.weekday === day);
        const closed = configured ? !h : day === 0;
        return (
          <div
            key={day}
            className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 text-sm sm:grid-cols-[6rem_1fr_1fr_auto]"
          >
            <span className="font-medium">{label}</span>
            <input
              type="time"
              name={`opens_${day}`}
              defaultValue={h?.opens_at.slice(0, 5) ?? "08:00"}
              aria-label={`${label}: abre`}
              className="input min-w-0 px-2 py-1.5"
            />
            <input
              type="time"
              name={`closes_${day}`}
              defaultValue={h?.closes_at.slice(0, 5) ?? "20:00"}
              aria-label={`${label}: cierra`}
              className="input min-w-0 px-2 py-1.5"
            />
            <label className="flex items-center gap-1.5 text-slate-600">
              <input type="checkbox" name={`closed_${day}`} defaultChecked={closed} className="size-4" />
              Cerrado
            </label>
          </div>
        );
      })}
      <div className="flex items-center gap-4 pt-2">
        <SubmitButton>Guardar horario</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
