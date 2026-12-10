import { startShim } from "./supabase-shim.mjs";

const port = Number(process.env.SHIM_PORT ?? 54399);
await startShim(port);
console.log(`Supabase de pruebas en http://localhost:${port}`);
