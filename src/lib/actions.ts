import { z } from "zod";

/** Texto opcional: "" → null. */
export const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null);

/** Monto en pesos desde un input: acepta "25.000", "25000", "$ 25.000". */
export const pesos = z
  .string()
  .optional()
  .transform((v) => Number((v ?? "").replace(/[^\d]/g, "") || 0))
  .pipe(z.number().int().min(0).max(100_000_000));

export const uuid = z.uuid("Selección no válida");

/** Traduce errores comunes de Postgres/Supabase a mensajes en español. */
export function dbErrorMessage(error: { code?: string; message: string } | null, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "23505") return "Ya existe un registro con esos datos";
  if (error.code === "23P01") return "Ese horario se cruza con otra cita del mismo barbero";
  if (error.code === "42501") return "No tienes permiso para hacer esto";
  if (error.code === "P0001") return error.message; // excepciones con mensaje propio (raise exception)
  return fallback;
}
