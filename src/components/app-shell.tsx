import Link from "next/link";
import {
  Building2,
  CalendarDays,
  ClipboardClock,
  LayoutDashboard,
  LogOut,
  Receipt,
  Scissors,
  Users,
  UserRoundCog,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { signOut } from "@/app/login/actions";
import { roleLabel, type CurrentUser } from "@/lib/auth";

type NavItem = { href: string; label: string; icon: LucideIcon };

function navFor(user: CurrentUser): NavItem[] {
  const isManager = user.isSuperAdmin || user.memberships.some((m) => m.is_manager);

  const items: NavItem[] = [{ href: "/", label: "Panel", icon: LayoutDashboard }];
  if (user.isSuperAdmin) items.push({ href: "/admin/empresas", label: "Empresas", icon: Building2 });
  items.push(
    { href: "/citas", label: "Agenda", icon: CalendarDays },
    { href: "/caja", label: "Caja y tirillas", icon: Receipt },
    { href: "/clientes", label: "Clientes", icon: Users },
  );
  if (isManager) {
    items.push(
      { href: "/pendientes", label: "Registros tardíos", icon: ClipboardClock },
      { href: "/servicios", label: "Servicios y precios", icon: Scissors },
      { href: "/equipo", label: "Equipo", icon: UserRoundCog },
    );
  }
  return items;
}

export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const business = user.memberships[0]?.business;

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="border-b border-slate-200 px-6 py-5">
          <Logo />
          <p className="mt-1 truncate text-xs text-slate-500">
            {user.isSuperAdmin
              ? "Administración de la plataforma"
              : (business?.name ?? "Sin empresa asignada")}
          </p>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navFor(user).map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-brand-50 hover:text-brand-700"
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <p className="truncate text-sm font-medium">{user.profile.full_name || user.email}</p>
          <p className="text-xs text-slate-500">{roleLabel(user)}</p>
          <form action={signOut} className="mt-3">
            <button
              type="submit"
              className="flex items-center gap-2 text-sm text-slate-500 hover:text-accent-600"
            >
              <LogOut className="size-4" aria-hidden /> Cerrar sesión
            </button>
          </form>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior en móvil: los barberos usarán sobre todo el celular */}
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
          <Logo className="text-lg" />
          <form action={signOut}>
            <button type="submit" aria-label="Cerrar sesión" className="text-slate-500">
              <LogOut className="size-5" />
            </button>
          </form>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
        <nav className="sticky bottom-0 flex justify-around border-t border-slate-200 bg-white py-2 md:hidden">
          {navFor(user)
            .slice(0, 4)
            .map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex flex-col items-center gap-0.5 text-[11px] text-slate-600"
              >
                <Icon className="size-5" aria-hidden />
                {label.split(" ")[0]}
              </Link>
            ))}
        </nav>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Marcador para módulos aún no construidos: deja claro qué hará cada pantalla. */
export function ComingSoon({ features }: { features: string[] }) {
  return (
    <div className="card p-6">
      <p className="text-sm font-medium text-brand-700">En construcción — próximo sprint</p>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
        {features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </div>
  );
}
