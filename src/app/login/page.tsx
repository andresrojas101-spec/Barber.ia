import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm card p-8">
        <div className="mb-6 text-center">
          <Logo className="text-3xl" />
          <p className="mt-2 text-sm text-slate-500">Gestión de tu barbería en un solo lugar</p>
        </div>

        {isSupabaseConfigured ? (
          <LoginForm next={typeof next === "string" ? next : "/"} />
        ) : (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Falta configurar Supabase. Copia <code>.env.example</code> como <code>.env.local</code> y completa
            las llaves de tu proyecto.
          </p>
        )}

        <p className="mt-6 text-center text-xs text-slate-400">
          Un producto de <span className="font-medium">andresrojas.dev</span>
        </p>
      </div>
    </main>
  );
}
