import { formatCOP } from "@/lib/format";

/** "$1,2 M" / "$350 mil" para ejes. */
export function compactCOP(value: number): string {
  if (value >= 1_000_000)
    return `$${(value / 1_000_000).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)} mil`;
  return `$${value}`;
}

function niceMax(max: number): number {
  if (max <= 0) return 100_000;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= max / 1) ?? 10;
  return step * pow;
}

/**
 * Columnas por día (una sola serie, un solo color). Server component: el tooltip es CSS.
 * Las columnas tienen 4px redondeados en la punta, cuadradas en la base.
 */
export function DailyColumns({
  data,
  label,
}: {
  data: { day: string; label: string; value: number; count: number; highlight?: boolean }[];
  label: string;
}) {
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, max / 2, max];
  const height = 180;

  return (
    <figure>
      <div className="flex gap-2" role="img" aria-label={label}>
        <div
          className="relative w-14 shrink-0 text-right text-xs text-slate-400 tabular-nums"
          style={{ height }}
        >
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: height - (t / max) * height }}
            >
              {compactCOP(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-slate-100"
              style={{ top: height - (t / max) * height }}
              aria-hidden
            />
          ))}
          <div className="relative flex items-end gap-0.5" style={{ height }}>
            {data.map((d, i) => (
              <div key={d.day} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                <div
                  className={`w-full max-w-6 origin-bottom animate-grow-up rounded-t transition-colors ${d.highlight ? "bg-accent-500" : "bg-brand-500"} group-hover:bg-brand-900`}
                  style={{
                    height: d.value > 0 ? Math.max((d.value / max) * height, 2) : 0,
                    animationDelay: `${i * 18}ms`,
                  }}
                />
                <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-slate-900 px-2 py-1 text-xs whitespace-nowrap text-white shadow group-hover:block">
                  <p className="font-medium">{d.label}</p>
                  <p className="tabular-nums">
                    {formatCOP(d.value)} · {d.count} {d.count === 1 ? "venta" : "ventas"}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {/* Etiquetas posicionadas encima del ancho de la columna, sin empujar el ancho del gráfico. */}
          <div className="mt-1 flex h-4 gap-0.5 text-xs text-slate-400">
            {data.map((d, i) => (
              <span key={d.day} className="relative min-w-0 flex-1">
                {(data.length - 1 - i) % 7 === 0 && (
                  <span
                    className={`absolute top-0 whitespace-nowrap ${
                      i === data.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"
                    } ${(data.length - 1 - i) % 14 === 0 ? "" : "hidden sm:inline"}`}
                  >
                    {d.label}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer">Ver como tabla</summary>
        <table className="mt-2 w-full max-w-sm">
          <tbody>
            {data.map((d) => (
              <tr key={d.day} className="border-b border-slate-100">
                <td className="py-0.5">{d.label}</td>
                <td className="py-0.5 text-right tabular-nums">{d.count}</td>
                <td className="py-0.5 text-right tabular-nums">{formatCOP(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Barras horizontales (una serie). Valor al final de la barra; el color del punto identifica la fila. */
export function HorizontalBars({
  rows,
  emptyText,
}: {
  rows: { key: string; label: string; value: number; detail?: string; dot?: string }[];
  emptyText: string;
}) {
  if (!rows.length) return <p className="text-sm text-slate-500">{emptyText}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="mb-1 flex items-baseline justify-between gap-2">
            <span className="flex items-center gap-2">
              {r.dot && (
                <span className="size-2.5 rounded-full" style={{ backgroundColor: r.dot }} aria-hidden />
              )}
              {r.label}
              {r.detail && <span className="hidden text-xs text-slate-500 sm:inline">{r.detail}</span>}
            </span>
            <span className="font-medium whitespace-nowrap tabular-nums">{formatCOP(r.value)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div
              className="h-2.5 origin-left animate-grow-right rounded-full bg-brand-500"
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
