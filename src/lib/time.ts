import { LOCALE, TIMEZONE } from "./format";
import { localDate } from "./periods";

// Colombia no tiene horario de verano: siempre UTC−5.
const BOGOTA_OFFSET = "-05:00";

/** "2026-12-09T10:30" (hora Colombia, de un <input type="datetime-local">) → ISO con zona. */
export function bogotaInputToISO(local: string): string {
  const withSeconds = /T\d{2}:\d{2}$/.test(local) ? `${local}:00` : local;
  return new Date(`${withSeconds}${BOGOTA_OFFSET}`).toISOString();
}

/** ISO → "2026-12-09T10:30" para prellenar un <input type="datetime-local">. */
export function toBogotaInput(iso: string | Date): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** Inicio y fin (exclusivo) de un día de Colombia, en ISO. */
export function bogotaDayRange(day: string): { from: string; to: string } {
  const from = new Date(`${day}T00:00:00${BOGOTA_OFFSET}`);
  const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function addDaysToDate(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isValidDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value));
}

/** "10:30 a. m." */
export function formatTime(iso: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, { timeStyle: "short", timeZone: TIMEZONE })
    .format(new Date(iso))
    .replace(/ /g, " ");
}

/** "miércoles, 9 de diciembre" */
export function formatDayLong(day: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T12:00:00Z`));
}

/** "9 dic" */
export function formatDayShort(day: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(".", "");
}

/** Hora local de Colombia en minutos desde la medianoche (para ubicar citas en la agenda). */
export function bogotaMinutes(iso: string | Date): number {
  const [h, m] = toBogotaInput(iso).slice(11).split(":").map(Number);
  return h * 60 + m;
}

export function todayInBogota(): string {
  return localDate();
}
