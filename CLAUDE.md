@AGENTS.md

# Barber.ia

CRM multiempresa para barberías en Barranquilla (Colombia), de andresrojas.dev.

- Lee `docs/ARQUITECTURA.md` antes de tocar la base de datos o los permisos.
- PRs hacia `dev`; solo `dev` → `main` sale a producción.
- Cambios de esquema = nueva migración en `supabase/migrations/` + casos en `supabase/tests/rls_test.sql`.
- Verificar antes de entregar: `npm run format:check && npm run lint && npm run typecheck && npm test && npm run build`
  y `npm run test:db` si hay cambios de base de datos, `npm run test:e2e` si hay cambios de pantallas.
- UI en español de Colombia, montos en COP (`formatCOP`), horas en `America/Bogota`.
