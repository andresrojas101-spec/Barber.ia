import type { EntryType, ReviewStatus, SaleStatus } from "@/types/database";

/** Etiquetas de estado de una venta: anulada, tardía, fuera de horario, pendiente/rechazada. */
export function SaleBadges({
  status,
  entryType,
  reviewStatus,
}: {
  status: SaleStatus;
  entryType: EntryType;
  reviewStatus: ReviewStatus;
}) {
  const badges: { text: string; className: string }[] = [];
  if (status === "voided") badges.push({ text: "Anulada", className: "bg-slate-100 text-slate-600" });
  if (entryType === "late") badges.push({ text: "Tardía", className: "bg-amber-50 text-amber-800" });
  if (entryType === "after_hours")
    badges.push({ text: "Fuera de horario", className: "bg-amber-50 text-amber-800" });
  if (reviewStatus === "pending")
    badges.push({ text: "Por aprobar", className: "bg-accent-50 text-accent-700" });
  if (reviewStatus === "rejected")
    badges.push({ text: "Rechazada", className: "bg-accent-50 text-accent-700" });
  if (!badges.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {badges.map((b) => (
        <span key={b.text} className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.className}`}>
          {b.text}
        </span>
      ))}
    </span>
  );
}
