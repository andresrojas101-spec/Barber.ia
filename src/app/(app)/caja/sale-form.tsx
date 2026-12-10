"use client";

import { useActionState, useMemo, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Field, FormMessage, SubmitButton, type ActionState } from "@/components/form";
import { formatCOP, PAYMENT_METHOD_LABEL } from "@/lib/format";
import type { PaymentMethod } from "@/types/database";

type Option = { id: string; name: string };
type ServiceOption = Option & { price: number; category: string | null };
type Line = { service_id: string; quantity: number };

const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

function parsePesos(v: string): number {
  return Number(v.replace(/[^\d]/g, "") || 0);
}

export function SaleForm({
  action,
  barbers,
  services,
  clients,
  defaults,
  lockBarber,
  now,
  today,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  barbers: Option[];
  services: ServiceOption[];
  clients: (Option & { phone: string | null })[];
  defaults: { barberId?: string; clientId?: string; serviceId?: string; appointmentId?: string };
  /** El barbero solo registra sus propias ventas. */
  lockBarber: boolean;
  /** "2026-12-09T10:30" en hora Colombia. */
  now: string;
  today: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [lines, setLines] = useState<Line[]>(
    defaults.serviceId && services.some((s) => s.id === defaults.serviceId)
      ? [{ service_id: defaults.serviceId, quantity: 1 }]
      : [],
  );
  const [newClient, setNewClient] = useState(false);
  const [performedAt, setPerformedAt] = useState(now);
  const [discount, setDiscount] = useState("");
  const [tip, setTip] = useState("");

  const priceOf = useMemo(() => new Map(services.map((s) => [s.id, s])), [services]);
  const subtotal = lines.reduce((sum, l) => sum + (priceOf.get(l.service_id)?.price ?? 0) * l.quantity, 0);
  const total = Math.max(subtotal - parsePesos(discount), 0) + parsePesos(tip);
  const isLate = performedAt.slice(0, 10) < today;

  function addService(id: string) {
    if (!id) return;
    setLines((prev) =>
      prev.some((l) => l.service_id === id)
        ? prev.map((l) => (l.service_id === id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...prev, { service_id: id, quantity: 1 }],
    );
  }

  function changeQty(id: string, delta: number) {
    setLines((prev) =>
      prev
        .map((l) => (l.service_id === id ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  }

  return (
    <form action={formAction} className="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <input type="hidden" name="items" value={JSON.stringify(lines)} />
      {defaults.appointmentId && <input type="hidden" name="appointment_id" value={defaults.appointmentId} />}

      <div className="space-y-5">
        <section className="grid gap-4 card p-5 sm:grid-cols-2">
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

          <Field
            label="Fecha y hora del servicio"
            htmlFor="performed_at"
            hint={isLate ? "Es de un día anterior: quedará como registro tardío." : undefined}
          >
            <input
              id="performed_at"
              name="performed_at"
              type="datetime-local"
              required
              value={performedAt}
              onChange={(e) => setPerformedAt(e.target.value)}
              className="input"
            />
          </Field>

          {isLate && (
            <Field label="¿Por qué se registra tarde?" htmlFor="entry_reason" className="sm:col-span-2">
              <input
                id="entry_reason"
                name="entry_reason"
                required
                placeholder="Ej.: se fue la luz, olvidé registrarlo…"
                className="input"
              />
            </Field>
          )}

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
                  placeholder="Celular (para la tirilla)"
                  aria-label="Celular del cliente"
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
                <option value="">Sin cliente (venta de mostrador)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
        </section>

        <section className="card p-5">
          <label htmlFor="add_service" className="label">
            Servicios
          </label>
          <select id="add_service" value="" onChange={(e) => addService(e.target.value)} className="input">
            <option value="">+ Agregar servicio…</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {formatCOP(s.price)}
              </option>
            ))}
          </select>
          {lines.length > 0 ? (
            <ul className="mt-3 divide-y divide-slate-100">
              {lines.map((l) => {
                const s = priceOf.get(l.service_id);
                return (
                  <li key={l.service_id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="flex-1">{s?.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeQty(l.service_id, -1)}
                        aria-label={`Quitar uno de ${s?.name}`}
                        className="rounded p-1 hover:bg-slate-100"
                      >
                        {l.quantity === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
                      </button>
                      <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                      <button
                        type="button"
                        onClick={() => changeQty(l.service_id, 1)}
                        aria-label={`Agregar otro ${s?.name}`}
                        className="rounded p-1 hover:bg-slate-100"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <span className="w-24 text-right tabular-nums">
                      {formatCOP((s?.price ?? 0) * l.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Agrega los servicios que se hicieron.</p>
          )}
        </section>
      </div>

      <aside className="h-fit space-y-4 card p-5 lg:sticky lg:top-4">
        <Field label="Medio de pago" htmlFor="payment_method">
          <select id="payment_method" name="payment_method" defaultValue="cash" className="input">
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABEL[m]}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Descuento" htmlFor="discount">
            <input
              id="discount"
              name="discount"
              inputMode="numeric"
              placeholder="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
              className="input"
            />
          </Field>
          <Field label="Propina" htmlFor="tip">
            <input
              id="tip"
              name="tip"
              inputMode="numeric"
              placeholder="0"
              value={tip}
              onChange={(e) => setTip(e.target.value)}
              className="input"
            />
          </Field>
        </div>
        <Field label="Nota (opcional)" htmlFor="notes">
          <input id="notes" name="notes" className="input" />
        </Field>
        <dl className="space-y-1 border-t border-slate-100 pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Subtotal</dt>
            <dd className="tabular-nums">{formatCOP(subtotal)}</dd>
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatCOP(total)}</dd>
          </div>
        </dl>
        <SubmitButton pendingText="Registrando…" className="btn-primary w-full">
          Registrar venta
        </SubmitButton>
        <FormMessage state={state} />
      </aside>
    </form>
  );
}
