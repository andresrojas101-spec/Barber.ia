# Flujo de trabajo

## Ramas

```
feat/agenda ──┐
fix/tirilla ──┼──► dev ──► main (producción)
feat/caja ────┘
```

1. Crea tu rama desde `dev`: `git switch dev && git pull && git switch -c feat/agenda-semanal`
2. Haz commits pequeños con [Conventional Commits](https://www.conventionalcommits.org/es/) en español:
   - `feat(agenda): vista semanal por barbero`
   - `fix(caja): redondeo de propina`
   - `chore`, `docs`, `refactor`, `test`, `db` (para migraciones)
3. Abre un PR hacia **`dev`**. El CI debe pasar (lint, tipos, tests, build y pruebas de base de datos).
4. Para salir a producción: PR de **`dev` → `main`**. Cada merge a `main` despliega a los clientes.

## Ambientes sugeridos

| Rama   | Vercel            | Supabase                 |
| ------ | ----------------- | ------------------------ |
| `main` | Producción        | Proyecto `barberia-prod` |
| `dev`  | Preview / staging | Proyecto `barberia-dev`  |

Nunca uses la base de datos de producción para desarrollar.

## Base de datos

- Cada cambio de esquema es un **archivo nuevo** en `supabase/migrations/` con prefijo de fecha
  (`20261215000000_agenda_bloqueos.sql`). No edites migraciones que ya se aplicaron en producción.
- Toda tabla nueva lleva `business_id`, RLS activado y políticas. Agrega casos a
  `supabase/tests/rls_test.sql` y corre `npm run test:db`.
- En las políticas de lectura usa `business_id = any ((select my_business_ids())::uuid[])`, no
  `is_member(business_id)`: la primera se calcula una vez por consulta, la segunda fila por fila.
- Dinero: `bigint` en pesos (sin centavos). Fechas: `timestamptz`; se muestran en `America/Bogota`.

## Convenciones de código

- Código e identificadores en inglés; textos de la interfaz y documentación en español de Colombia.
- Lecturas en Server Components; escrituras con Server Actions validadas con `zod`.
- La autorización real la hace RLS en Postgres; las verificaciones en la app son para la experiencia de usuario.
- Pensar primero en celular: los barberos usan la app desde el teléfono.
