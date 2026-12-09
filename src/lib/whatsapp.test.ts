import { describe, expect, it } from "vitest";
import { formatCOP, normalizeColombianPhone, slugify } from "./format";
import { buildReceiptMessage, buildWhatsAppLink } from "./whatsapp";
import type { Receipt } from "@/types/database";

const receipt: Receipt = {
  receipt_number: "T-000001",
  performed_at: "2026-12-09T15:00:00Z",
  subtotal: 40000,
  discount: 0,
  tip: 5000,
  total: 45000,
  payment_method: "nequi",
  status: "active",
  business: {
    name: "Barbería El Prado",
    legal_id: null,
    address: "Cra 54 # 70-10",
    neighborhood: "El Prado",
    city: "Barranquilla",
    phone: null,
    logo_url: null,
    footer: null,
    timezone: "America/Bogota",
  },
  barber: "Juan",
  client: "Carlos Pérez",
  items: [
    { description: "Corte clásico", quantity: 1, unit_price: 25000, line_total: 25000 },
    { description: "Barba", quantity: 1, unit_price: 15000, line_total: 15000 },
  ],
};

describe("formatCOP", () => {
  it("usa punto de miles y sin decimales", () => {
    expect(formatCOP(25000)).toBe("$ 25.000");
    expect(formatCOP(1250000)).toBe("$ 1.250.000");
  });
});

describe("normalizeColombianPhone", () => {
  it.each([
    ["300 123 4567", "573001234567"],
    ["+57 300-123-4567", "573001234567"],
    ["573001234567", "573001234567"],
  ])("%s → %s", (input, expected) => {
    expect(normalizeColombianPhone(input)).toBe(expected);
  });

  it("rechaza fijos y números incompletos", () => {
    expect(normalizeColombianPhone("6053601234")).toBeNull();
    expect(normalizeColombianPhone("300123")).toBeNull();
  });
});

describe("slugify", () => {
  it("quita tildes y espacios", () => {
    expect(slugify("Barbería El Prado ")).toBe("barberia-el-prado");
  });
});

describe("tirilla de WhatsApp", () => {
  const message = buildReceiptMessage(receipt, "https://app.barber.ia/t/abc");

  it("incluye ítems, propina, total y enlace", () => {
    expect(message).toContain("*Barbería El Prado*");
    expect(message).toContain("Tirilla N.° T-000001");
    expect(message).toContain("• Corte clásico: $ 25.000");
    expect(message).toContain("Propina: $ 5.000");
    expect(message).toContain("*Total: $ 45.000*");
    expect(message).toContain("Pago: Nequi");
    expect(message).toContain("https://app.barber.ia/t/abc");
    expect(message).not.toContain("Descuento");
  });

  it("muestra la hora de Colombia, no la UTC", () => {
    expect(message).toMatch(/10:00/);
  });

  it("arma el enlace wa.me con el celular normalizado", () => {
    const link = buildWhatsAppLink("300 123 4567", "Hola");
    expect(link).toBe("https://wa.me/573001234567?text=Hola");
  });

  it("sin celular válido deja elegir el contacto", () => {
    expect(buildWhatsAppLink(null, "Hola")).toBe("https://wa.me/?text=Hola");
  });
});
