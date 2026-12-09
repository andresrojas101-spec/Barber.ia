import type { Receipt } from "@/types/database";
import { formatCOP, formatDateTime, normalizeColombianPhone, PAYMENT_METHOD_LABEL } from "./format";

/**
 * Tirilla electrónica en texto plano para WhatsApp.
 * WhatsApp interpreta *negrita* y _cursiva_; no soporta tablas, así que usamos líneas simples.
 */
export function buildReceiptMessage(receipt: Receipt, receiptUrl: string): string {
  const b = receipt.business;
  const lines: string[] = [
    `*${b.name}*`,
    ...(b.legal_id ? [`NIT/CC: ${b.legal_id}`] : []),
    `Tirilla N.° ${receipt.receipt_number}`,
    formatDateTime(receipt.performed_at, b.timezone),
    "",
    ...(receipt.client ? [`Cliente: ${receipt.client}`] : []),
    `Barbero: ${receipt.barber}`,
    "",
    ...receipt.items.map(
      (i) => `• ${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.description}: ${formatCOP(i.line_total)}`,
    ),
    "",
    `Subtotal: ${formatCOP(receipt.subtotal)}`,
    ...(receipt.discount > 0 ? [`Descuento: -${formatCOP(receipt.discount)}`] : []),
    ...(receipt.tip > 0 ? [`Propina: ${formatCOP(receipt.tip)}`] : []),
    `*Total: ${formatCOP(receipt.total)}*`,
    `Pago: ${PAYMENT_METHOD_LABEL[receipt.payment_method]}`,
    "",
    `Ver tirilla: ${receiptUrl}`,
    ...(b.footer ? ["", b.footer] : []),
    "",
    "_¡Gracias por tu visita!_",
  ];
  return lines.join("\n");
}

/**
 * Enlace "click to chat" (https://wa.me). Abre WhatsApp con el mensaje listo
 * para enviar al cliente. Gratis y sin aprobación de Meta.
 * Si el teléfono no es válido, devuelve un enlace sin destinatario para elegirlo a mano.
 */
export function buildWhatsAppLink(phone: string | null | undefined, message: string): string {
  const to = phone ? normalizeColombianPhone(phone) : null;
  const text = encodeURIComponent(message);
  return to ? `https://wa.me/${to}?text=${text}` : `https://wa.me/?text=${text}`;
}
