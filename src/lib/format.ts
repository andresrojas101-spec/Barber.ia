import type { AppointmentStatus, ClientSegment, PaymentMethod } from "@/types/database";

export const TIMEZONE = "America/Bogota";
export const LOCALE = "es-CO";

const copFormatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

/** 25000 → "$ 25.000" */
export function formatCOP(value: number): string {
  // Intl usa un espacio duro (U+00A0) tras el símbolo; lo normalizamos para WhatsApp.
  return copFormatter.format(value).replace(/ /g, " ");
}

/** Fecha y hora en hora de Colombia: "9 dic 2026, 10:30 a. m." */
export function formatDateTime(iso: string | Date, timeZone = TIMEZONE): string {
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  })
    .format(new Date(iso))
    .replace(/ /g, " ");
}

/** Normaliza un celular colombiano a E.164 sin "+": "300 123 4567" → "573001234567". */
export function normalizeColombianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^3\d{9}$/.test(digits)) return `57${digits}`;
  if (/^573\d{9}$/.test(digits)) return digits;
  return null;
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: "Efectivo",
  nequi: "Nequi",
  daviplata: "Daviplata",
  card: "Tarjeta",
  transfer: "Transferencia",
  other: "Otro",
};

export const APPOINTMENT_STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: "Programada",
  confirmed: "Confirmada",
  in_progress: "En silla",
  completed: "Atendida",
  cancelled: "Cancelada",
  no_show: "No asistió",
};

export const CLIENT_SEGMENT_LABEL: Record<ClientSegment, string> = {
  new: "Nuevo",
  frequent: "Frecuente",
  occasional: "Ocasional",
  inactive: "Inactivo",
};

/** Convierte "Barbería El Prado" → "barberia-el-prado" para el slug de la empresa. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function memberRole(m: { is_manager: boolean; is_barber: boolean }): string {
  if (m.is_manager && m.is_barber) return "Gerente y barbero";
  return m.is_manager ? "Gerente" : "Barbero";
}
