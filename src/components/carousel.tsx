"use client";

import { Children, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

// Posición de cada lámina medida desde la primera (independiente de márgenes y rellenos).
function positions(el: HTMLElement): number[] {
  const items = Array.from(el.children) as HTMLElement[];
  return items.map((item) => item.offsetLeft - items[0].offsetLeft);
}

/**
 * Carrusel deslizable: con el dedo en el celular (scroll-snap nativo) y con flechas,
 * puntos o teclado en el computador. Avanza solo cada `autoplayMs` si se pide, y se
 * detiene al tocarlo, al pasar el mouse o si el usuario prefiere menos movimiento.
 */
export function Carousel({
  label,
  children,
  autoplayMs,
  slideClassName = "basis-[85%] sm:basis-[48%] lg:basis-[32%]",
}: {
  label: string;
  children: React.ReactNode;
  autoplayMs?: number;
  /** Ancho de cada lámina (clases flex-basis). */
  slideClassName?: string;
}) {
  const slides = Children.toArray(children);
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(slides.length <= 1);
  const [paused, setPaused] = useState(false);

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el || !el.children.length) return;
    const pos = positions(el);
    const left = el.scrollLeft;
    let best = 0;
    pos.forEach((p, i) => {
      if (Math.abs(p - left) < Math.abs(pos[best] - left)) best = i;
    });
    const end = left + el.clientWidth >= el.scrollWidth - 4;
    setActive(end && left > 4 ? pos.length - 1 : best);
    setAtStart(left <= 4);
    setAtEnd(end);
  }, []);

  const goTo = useCallback((i: number) => {
    const el = trackRef.current;
    if (!el || !el.children[i]) return;
    el.scrollTo({ left: positions(el)[i], behavior: "smooth" });
  }, []);

  useEffect(() => {
    update();
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);

  useEffect(() => {
    if (!autoplayMs || paused || slides.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => goTo(atEnd ? 0 : active + 1), autoplayMs);
    return () => window.clearInterval(id);
  }, [autoplayMs, paused, active, atEnd, goTo, slides.length]);

  const scrollable = !(atStart && atEnd);

  return (
    <section
      aria-roledescription="carrusel"
      aria-label={label}
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocus={() => setPaused(true)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") goTo(Math.min(active + 1, slides.length - 1));
        if (e.key === "ArrowLeft") goTo(Math.max(active - 1, 0));
      }}
    >
      <div
        ref={trackRef}
        onScroll={update}
        tabIndex={0}
        className="-mx-1 no-scrollbar flex snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto scroll-smooth px-1 pb-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
      >
        {slides.map((slide, i) => (
          <div
            key={i}
            role="group"
            aria-roledescription="lámina"
            aria-label={`${i + 1} de ${slides.length}`}
            className={`shrink-0 snap-start ${slideClassName}`}
          >
            {slide}
          </div>
        ))}
      </div>

      {scrollable && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Ir a la lámina ${i + 1}`}
                aria-current={i === active ? "true" : undefined}
                className={`h-2 rounded-full transition-all ${
                  i === active ? "w-6 bg-brand-500" : "w-2 bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>
          <div className="hidden gap-2 sm:flex">
            <button
              type="button"
              onClick={() => goTo(Math.max(active - 1, 0))}
              disabled={atStart}
              aria-label="Anterior"
              className="grid size-9 place-items-center rounded-full bg-white text-ink shadow-sm ring-1 ring-slate-200 transition hover:bg-brand-50 disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => goTo(Math.min(active + 1, slides.length - 1))}
              disabled={atEnd}
              aria-label="Siguiente"
              className="grid size-9 place-items-center rounded-full bg-white text-ink shadow-sm ring-1 ring-slate-200 transition hover:bg-brand-50 disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
