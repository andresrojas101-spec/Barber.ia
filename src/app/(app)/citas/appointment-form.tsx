"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton, type ActionState } from "@/components/form";
import { formatCOP } from "@/lib/format";

type Option = { id: string; name: string };

export function AppointmentForm({
  action,
  barbers,
  services,
  clients,
  defaults,
  lockBarber,
  submitLabel,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  barbers: Option[];
  services: (Option & { price: number; duration_min: number })[];
  clients: (Option & { phone: string | null })[];
  defaults: {
    barberId?: string;
    serviceId?: string;
    clientId?: string;
    day: string;
    time?: string;
    durationMin?: number;
    notes?: string | null;
  };
  lockBarber: boolean;
  submitLabel: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [newClient, setNewClient] = useState(false);
  const [serviceId, setServiceId] = useState(defaults.serviceId ?? "");
  const [duration, setDuration] = useState(
    defaults.durationMin ?? services.find((s) => s.id === defaults.serviceId)?.duration_min ?? 30,
  );

  return (
    <form action={formAction} className="grid gap-4 card p-5 sm:grid-cols-2">
      <Field label="Barbero" htmlFor="barber_id">
        {lockBarber ? (
          <>
            <input type="hidden" name="barber_id" value={defaults.barberId} />
            <p className="input bg-slate-50">{barbers.find((b) => b.id === defaults.barberId)?.name}</p>
          </>
        ) : (
          <select
            id="barber_id"
            name="barber_id"
            required
            defaultValue={defaults.barberId ?? ""}
            className="input"
          >
            <option value="" disabled>
              Elige…
            </option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field label="Servicio" htmlFor="service_id">
        <select
          id="service_id"
          name="service_id"
          required
          value={serviceId}
          onChange={(e) => {
            setServiceId(e.target.value);
            const s = services.find((x) => x.id === e.target.value);
            if (s) setDuration(s.duration_min);
          }}
          className="input"
        >
          <option value="" disabled>
            Elige…
          </option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.duration_min} min · {formatCOP(s.price)}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-3 gap-3 sm:col-span-2">
        <Field label="Fecha" htmlFor="day">
          <input id="day" name="day" type="date" required defaultValue={defaults.day} className="input" />
        </Field>
        <Field label="Hora" htmlFor="time">
          <input
            id="time"
            name="time"
            type="time"
            required
            step={300}
            defaultValue={defaults.time}
            className="input"
          />
        </Field>
        <Field label="Duración (min)" htmlFor="duration_min">
          <input
            id="duration_min"
            name="duration_min"
            type="number"
            min={5}
            max={600}
            step={5}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="input"
          />
        </Field>
      </div>

      <div className="sm:col-span-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="label mb-0">Cliente</span>
          <button
            type="button"
            onClick={() => setNewClient((v) => !v)}
            className="text-sm text-brand-700 hover:underline"
          >
            {newClient ? "Elegir uno existente" : "+ Cliente nuevo"}
          </button>
        </div>
        {newClient ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              name="new_client_name"
              placeholder="Nombre"
              aria-label="Nombre del cliente"
              className="input"
            />
            <input
              name="new_client_phone"
              type="tel"
              placeholder="Celular"
              aria-label="Celular"
              className="input"
            />
          </div>
        ) : (
          <select
            name="client_id"
            defaultValue={defaults.clientId ?? ""}
            aria-label="Cliente"
            className="input"
          >
            <option value="">Sin cliente registrado</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.phone ? ` · ${c.phone}` : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      <Field label="Nota (opcional)" htmlFor="notes" className="sm:col-span-2">
        <input id="notes" name="notes" defaultValue={defaults.notes ?? ""} className="input" />
      </Field>

      <div className="flex items-center gap-4 sm:col-span-2">
        <SubmitButton>{submitLabel}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
