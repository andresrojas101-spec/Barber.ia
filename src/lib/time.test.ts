import { describe, expect, it } from "vitest";
import {
  addDaysToDate,
  bogotaDayRange,
  bogotaInputToISO,
  bogotaMinutes,
  isValidDay,
  toBogotaInput,
} from "./time";

describe("horas de Colombia", () => {
  it("convierte la hora del formulario a UTC (+5 h)", () => {
    expect(bogotaInputToISO("2026-12-09T10:30")).toBe("2026-12-09T15:30:00.000Z");
  });

  it("y de vuelta para prellenar el formulario", () => {
    expect(toBogotaInput("2026-12-09T15:30:00Z")).toBe("2026-12-09T10:30");
    expect(toBogotaInput("2026-12-10T02:00:00Z")).toBe("2026-12-09T21:00");
  });

  it("el día de Colombia va de 05:00 UTC a 05:00 UTC del día siguiente", () => {
    expect(bogotaDayRange("2026-12-09")).toEqual({
      from: "2026-12-09T05:00:00.000Z",
      to: "2026-12-10T05:00:00.000Z",
    });
  });

  it("minutos desde la medianoche en hora local", () => {
    expect(bogotaMinutes("2026-12-09T13:15:00Z")).toBe(8 * 60 + 15);
  });

  it("suma días cruzando meses", () => {
    expect(addDaysToDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDate("2026-12-01", -1)).toBe("2026-11-30");
  });

  it("valida fechas de la URL", () => {
    expect(isValidDay("2026-12-09")).toBe(true);
    expect(isValidDay("hoy")).toBe(false);
    expect(isValidDay(undefined)).toBe(false);
  });
});
