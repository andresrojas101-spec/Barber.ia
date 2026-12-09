import type { NextConfig } from "next";

// Barber.ia es una app casi 100 % autenticada (cada vista depende de la sesión),
// así que no usamos `cacheComponents`: todas las rutas privadas se renderizan
// por petición. Se puede activar más adelante para la web pública de marketing.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
