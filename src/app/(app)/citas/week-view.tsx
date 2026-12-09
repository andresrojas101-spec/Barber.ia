import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import type { BusinessContext } from "@/lib/business";
import { APPOINTMENT_STATUS_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { addDaysToDate, bogotaDayRange, formatDayShort, formatTime, toBogotaInput } from "@/lib/time";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

/** Semana (lunes a domingo) que contiene `day`, con las citas de cada día en lista. */
export async function WeekView({ ctx, day, today }: { ctx: BusinessContext; day: string; today: string }) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const monday = addDaysToDate(day, -((weekday + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDaysToDate(monday, i));
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select(
      "id, starts_at, status, client:clients(full_name), service:services(name), barber:business_members(display_name, color)",
    )
    .eq("business_id", ctx.business.id)
    .gte("starts_at", bogotaDayRange(monday).from)
    .lt("starts_at", bogotaDayRange(days[6]).to)
    .order("starts_at");

  const byDay = new Map<string, NonNullable<typeof data>>();
  for (const a of data ?? []) {
    const d = toBogotaInput(a.starts_at).slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }
  const active = (data ?? []).filter((a) => !["cancelled", "no_show"].includes(a.status)).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agenda"
        description={`Semana del ${formatDayShort(monday)} al ${formatDayShort(days[6])} · ${active} ${active === 1 ? "cita" : "citas"}`}
        action={
          <Link href={`/citas/nueva?dia=${day}`} className="btn-primary">
            + Nueva cita
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/citas?vista=semana&dia=${addDaysToDate(monday, -7)}`}
          className="btn-secondary px-2"
          aria-label="Semana anterior"
        >
          <ChevronLeft className="size-4" />
        </Link>
        <Link
          href={`/citas?vista=semana&dia=${addDaysToDate(monday, 7)}`}
          className="btn-secondary px-2"
          aria-label="Semana siguiente"
        >
          <ChevronRight className="size-4" />
        </Link>
        {!days.includes(today) && (
          <Link href="/citas?vista=semana" className="text-sm text-brand-700 hover:underline">
            Esta semana
          </Link>
        )}
        <ViewToggle day={day} week />
      </div>

      <div className="grid gap-3 md:grid-cols-7">
        {days.map((d, i) => {
          const list = byDay.get(d) ?? [];
          return (
            <section key={d} className={`min-h-32 card p-3 ${d === today ? "ring-2 ring-brand-500" : ""}`}>
              <Link
                href={`/citas?dia=${d}`}
                className="mb-2 flex items-baseline justify-between hover:text-brand-700"
              >
                <span className="text-sm font-semibold">{WEEKDAYS[i]}</span>
                <span className="text-xs text-slate-500">{formatDayShort(d)}</span>
              </Link>
              {list.length ? (
                <ul className="space-y-1.5">
                  {list.map((a) => {
                    const off = a.status === "cancelled" || a.status === "no_show";
                    return (
                      <li key={a.id}>
                        <Link
                          href={`/citas/${a.id}`}
                          className={`block rounded-md border-l-4 bg-slate-50 px-2 py-1 text-xs hover:bg-brand-50 ${off ? "text-slate-400 line-through" : ""}`}
                          style={{ borderLeftColor: a.barber?.color }}
                          title={`${a.barber?.display_name} · ${APPOINTMENT_STATUS_LABEL[a.status]}`}
                        >
                          <span className="font-medium tabular-nums">{formatTime(a.starts_at)}</span>{" "}
                          {a.client?.full_name ?? "Sin cliente"}
                          <span className="block truncate text-slate-500">
                            {a.service?.name} · {a.barber?.display_name}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">Sin citas</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function ViewToggle({ day, week }: { day: string; week: boolean }) {
  return (
    <div className="ml-auto flex rounded-lg bg-white p-1 text-sm ring-1 ring-slate-200">
      <Link
        href={`/citas?dia=${day}`}
        className={`rounded-md px-3 py-1 ${!week ? "bg-brand-600 text-white" : "text-slate-600"}`}
      >
        Día
      </Link>
      <Link
        href={`/citas?vista=semana&dia=${day}`}
        className={`rounded-md px-3 py-1 ${week ? "bg-brand-600 text-white" : "text-slate-600"}`}
      >
        Semana
      </Link>
    </div>
  );
}
