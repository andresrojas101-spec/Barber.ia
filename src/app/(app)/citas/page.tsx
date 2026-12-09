import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app-shell";
import { ViewToggle, WeekView } from "./week-view";
import { requireBusiness } from "@/lib/business";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  addDaysToDate,
  bogotaDayRange,
  bogotaMinutes,
  formatDayLong,
  formatTime,
  isValidDay,
  todayInBogota,
} from "@/lib/time";

export const metadata: Metadata = { title: "Agenda" };

const PX_PER_MIN = 1.2;
const SLOT_MIN = 30;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const hhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export default async function AgendaPage({ searchParams }: PageProps<"/citas">) {
  const ctx = await requireBusiness();
  const { business, member, isManager } = ctx;
  const sp = await searchParams;
  const today = todayInBogota();
  const day = isValidDay(sp.dia) ? sp.dia : today;
  if (sp.vista === "semana") return <WeekView ctx={ctx} day={day} today={today} />;
  const { from, to } = bogotaDayRange(day);
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();

  const supabase = await createClient();
  const [{ data: barbers }, { data: hours }, { data: appointments }] = await Promise.all([
    supabase
      .from("business_members")
      .select("id, display_name, color")
      .eq("business_id", business.id)
      .eq("is_barber", true)
      .eq("active", true)
      .order("display_name"),
    supabase
      .from("business_hours")
      .select("opens_at, closes_at")
      .eq("business_id", business.id)
      .eq("weekday", weekday),
    supabase
      .from("appointments")
      .select("id, barber_id, starts_at, ends_at, status, client:clients(full_name), service:services(name)")
      .eq("business_id", business.id)
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at"),
  ]);

  const appts = appointments ?? [];
  const closed = !hours?.length;
  // Rango visible: horario del día (o 8:00–20:00), ampliado si hay citas por fuera.
  let startMin = hours?.length ? Math.min(...hours.map((h) => toMinutes(h.opens_at))) : 8 * 60;
  let endMin = hours?.length ? Math.max(...hours.map((h) => toMinutes(h.closes_at))) : 20 * 60;
  for (const a of appts) {
    startMin = Math.min(startMin, bogotaMinutes(a.starts_at));
    endMin = Math.max(endMin, bogotaMinutes(a.ends_at) || 24 * 60);
  }
  startMin = Math.floor(startMin / 60) * 60;
  endMin = Math.min(Math.ceil(endMin / 60) * 60, 24 * 60);
  const slots = Array.from({ length: (endMin - startMin) / SLOT_MIN }, (_, i) => startMin + i * SLOT_MIN);
  const height = (endMin - startMin) * PX_PER_MIN;
  const columns = barbers ?? [];
  const canBookFor = (barberId: string) => isManager || barberId === member?.id;
  const activeCount = appts.filter((a) => !["cancelled", "no_show"].includes(a.status)).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda"
        description={`${activeCount} ${activeCount === 1 ? "cita" : "citas"}${closed ? " · día sin horario configurado" : ""}. Toca un espacio libre para agendar.`}
        action={
          <Link href={`/citas/nueva?dia=${day}`} className="btn-primary">
            + Nueva cita
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/citas?dia=${addDaysToDate(day, -1)}`}
          className="btn-secondary px-2"
          aria-label="Día anterior"
        >
          <ChevronLeft className="size-4" />
        </Link>
        <form className="flex items-center gap-2">
          <input type="date" name="dia" defaultValue={day} aria-label="Día" className="input w-auto" />
          <button type="submit" className="btn-secondary">
            Ver
          </button>
        </form>
        <Link
          href={`/citas?dia=${addDaysToDate(day, 1)}`}
          className="btn-secondary px-2"
          aria-label="Día siguiente"
        >
          <ChevronRight className="size-4" />
        </Link>
        {day !== today && (
          <Link href="/citas" className="text-sm text-brand-700 hover:underline">
            Hoy
          </Link>
        )}
        <span className="ml-2 text-sm text-slate-600 first-letter:uppercase">{formatDayLong(day)}</span>
        <ViewToggle day={day} week={false} />
      </div>

      {columns.length === 0 ? (
        <EmptyState title="No hay barberos activos">Agrega barberos en Equipo y horario.</EmptyState>
      ) : (
        <div className="overflow-x-auto card">
          <div className="flex w-full min-w-fit">
            <div className="sticky left-0 z-10 w-14 shrink-0 border-r border-slate-100 bg-white">
              <div className="h-10 border-b border-slate-100" />
              <div className="relative" style={{ height }}>
                {slots
                  .filter((m) => m % 60 === 0)
                  .map((m) => (
                    <span
                      key={m}
                      className="absolute right-2 -translate-y-1/2 text-xs text-slate-400 tabular-nums"
                      style={{ top: (m - startMin) * PX_PER_MIN }}
                    >
                      {hhmm(m)}
                    </span>
                  ))}
              </div>
            </div>
            {columns.map((b) => (
              <div
                key={b.id}
                className="min-w-48 flex-1 border-r border-slate-100 last:border-r-0 sm:min-w-56"
              >
                <div className="flex h-10 items-center gap-2 border-b border-slate-100 px-3 text-sm font-medium">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: b.color }} aria-hidden />
                  {b.display_name}
                </div>
                <div className="relative" style={{ height }}>
                  {slots.map((m) =>
                    canBookFor(b.id) ? (
                      <Link
                        key={m}
                        href={`/citas/nueva?dia=${day}&barbero=${b.id}&hora=${hhmm(m)}`}
                        aria-label={`Agendar con ${b.display_name} a las ${hhmm(m)}`}
                        className={`absolute inset-x-0 block hover:bg-brand-50 ${m % 60 === 0 ? "border-t border-slate-100" : "border-t border-dashed border-slate-50"}`}
                        style={{ top: (m - startMin) * PX_PER_MIN, height: SLOT_MIN * PX_PER_MIN }}
                      />
                    ) : (
                      <div
                        key={m}
                        className={`absolute inset-x-0 ${m % 60 === 0 ? "border-t border-slate-100" : ""}`}
                        style={{ top: (m - startMin) * PX_PER_MIN, height: SLOT_MIN * PX_PER_MIN }}
                      />
                    ),
                  )}
                  {appts
                    .filter((a) => a.barber_id === b.id)
                    .map((a) => {
                      const top = (bogotaMinutes(a.starts_at) - startMin) * PX_PER_MIN;
                      const mins = (new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60_000;
                      const off = a.status === "cancelled" || a.status === "no_show";
                      return (
                        <Link
                          key={a.id}
                          href={`/citas/${a.id}`}
                          className={`absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-2 py-1 text-xs shadow-sm ${off ? "bg-slate-100 text-slate-400 line-through" : a.status === "completed" ? "bg-emerald-50 text-emerald-900" : "bg-white text-slate-800 ring-1 ring-slate-200"}`}
                          style={{
                            top,
                            height: Math.max(mins * PX_PER_MIN - 2, 22),
                            borderLeftColor: b.color,
                          }}
                        >
                          <p className="font-medium">
                            {formatTime(a.starts_at)} {a.client?.full_name ?? "Sin cliente"}
                          </p>
                          <p className="truncate">
                            {a.service?.name} · {APPOINTMENT_STATUS_LABEL[a.status]}
                          </p>
                        </Link>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
