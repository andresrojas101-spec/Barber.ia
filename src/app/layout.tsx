import type { Metadata } from "next";
import { Archivo_Black, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const archivoBlack = Archivo_Black({ variable: "--font-archivo-black", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Barber.ia", template: "%s · Barber.ia" },
  description: "CRM para barberías en Barranquilla — por andresrojas.dev",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" className={`${inter.variable} ${archivoBlack.variable} h-full`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
