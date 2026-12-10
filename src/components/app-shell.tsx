import Link from "next/link";
import {
  BarChart3,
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
import { BusinessSwitcher } from "@/components/business-switcher";
import { NavLink } from "@/components/nav-link";
import { signOut } from "@/app/login/actions";
import type { CurrentUser } from "@/lib/auth";
import type { BusinessContext } from "@/lib/business";

type NavItem = { href: string; label: string; short: string; icon: LucideIcon };

function navFor(user: CurrentUser, ctx: BusinessContext | null): NavItem[] {
  const items: NavItem[] = [{ href: "/", label: "Panel", short: "Panel", icon: LayoutDashboard }];
  if (ctx) {
    items.push(
      { href: "/citas", label: "Agenda", short: "Agenda", icon: CalendarDays },
      { href: "/caja", label: "Caja y tirillas", short: "Caja", icon: Receipt },
      { href: "/clientes", label: "Clientes", short: "Clientes", icon: Users },
    );
    if (ctx.isManager) {
      items.push(
        { href: "/reportes", label: "Reportes y comisiones", short: "Reportes", icon: BarChart3 },
        { href: "/pendientes", label: "Registros tardíos", short: "Tardíos", icon: ClipboardClock },
        { href: "/servicios", label: "Servicios y precios", short: "Servicios", icon: Scissors },
        { href: "/equipo", label: "Equipo y horario", short: "Equipo", icon: UserRoundCog },
      );
    }
  }
  if (user.isSuperAdmin) {
    items.push({ href: "/admin/empresas", label: "Empresas", short: "Empresas", icon: Building2 });
  }
  return items;
}

function roleLabel(user: CurrentUser, ctx: BusinessContext | null): string {
  if (user.isSuperAdmin) return "Administrador";
  const m = ctx?.member;
  if (!m) return "Sin barbería asignada";
  if (m.is_manager && m.is_barber) return "Gerente y barbero";
  return m.is_manager ? "Gerente" : "Barbero";
}

export function AppShell({
  user,
  ctx,
  pendingCount = 0,
  children,
}: {
  user: CurrentUser;
  ctx: BusinessContext | null;
  pendingCount?: number;
  children: React.ReactNode;
}) {
  const nav = navFor(user, ctx);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="h-2 shrink-0 barber-stripe" aria-hidden />
        <div className="border-b border-slate-200 px-6 py-5">
          <Logo />
          {ctx ? (
            <BusinessSwitcher key={ctx.business.id} options={ctx.options} activeId={ctx.business.id} />
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              {user.isSuperAdmin ? "Crea tu primera barbería" : "Sin barbería asignada"}
            </p>
          )}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto py-3 pr-3">
          {nav.map(({ href, label, icon: Icon }) => (
            <NavLink key={href} href={href}>
              <Icon className="size-4" aria-hidden />
              <span className="flex-1">{label}</span>
              {href === "/pendientes" && pendingCount > 0 && (
                <span className="rounded-full bg-accent-500 px-2 py-0.5 text-xs font-semibold text-white">
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <Link href="/cuenta" className="block rounded-lg hover:text-brand-700">
            <p className="truncate text-sm font-medium">{user.profile.full_name || user.email}</p>
            <p className="text-xs text-slate-500">{roleLabel(user, ctx)} · Mi cuenta</p>
          </Link>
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
        <header className="border-b border-slate-200 bg-white md:hidden">
          <div className="h-1.5 barber-stripe" aria-hidden />
          <div className="flex items-center justify-between px-4 pt-3 pb-1">
            <Logo className="text-lg" />
            <Link href="/cuenta" className="mr-4 ml-auto text-sm text-slate-600">
              Mi cuenta
            </Link>
            <form action={signOut}>
              <button type="submit" aria-label="Cerrar sesión" className="text-slate-500">
                <LogOut className="size-5" />
              </button>
            </form>
          </div>
          {ctx && (
            <div className="px-4 pb-3">
              <BusinessSwitcher key={ctx.business.id} options={ctx.options} activeId={ctx.business.id} />
            </div>
          )}
        </header>
        <main className="flex-1 p-4 pb-24 md:p-8">{children}</main>
        <nav className="fixed inset-x-0 bottom-0 z-20 no-scrollbar flex justify-around overflow-x-auto border-t border-slate-200 bg-white/95 py-2 backdrop-blur md:hidden">
          {nav.map(({ href, short, icon: Icon }) => (
            <NavLink key={href} href={href} mobile>
              <Icon className="size-5" aria-hidden />
              {short}
            </NavLink>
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
  description?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex animate-rise flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-title text-2xl text-ink md:text-4xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {children && <div className="mt-2 text-sm text-slate-500">{children}</div>}
    </div>
  );
}
