"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({
  href,
  mobile,
  children,
}: {
  href: string;
  mobile?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);

  if (mobile) {
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-w-16 flex-col items-center gap-0.5 rounded-xl px-1 py-1 text-[11px] transition-colors ${
          active ? "bg-brand-50 font-semibold text-brand-700" : "text-slate-500"
        }`}
      >
        {children}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-r-full border-l-4 py-2.5 pr-3 pl-5 text-sm font-medium transition-colors ${
        active
          ? "border-brand-500 bg-brand-50 text-ink"
          : "border-transparent text-slate-600 hover:bg-slate-50 hover:text-brand-700"
      }`}
    >
      {children}
    </Link>
  );
}
