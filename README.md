# Barber.ia

**CRM para barberías en Barranquilla, Colombia** — un producto de [andresrojas.dev](https://andresrojas.dev).

Barber.ia centraliza la agenda, la caja, los clientes y los ingresos de cada barbería, con
tirillas electrónicas que se envían al cliente por WhatsApp.

## Funcionalidades

| Módulo                | Quién lo usa            | Estado                   |
| --------------------- | ----------------------- | ------------------------ |
| Login y roles         | Todos                   | ✅ Base lista            |
| Empresas (barberías)  | Administrador           | ✅ Crear, editar, equipo |
| Panel de ingresos     | Admin, gerente, barbero | ✅ Día / semana / mes    |
| Agenda de citas       | Gerente, barbero        | 🚧 Próximo sprint        |
| Caja y tirillas       | Gerente, barbero        | 🚧 Tirilla pública lista |
| Registros tardíos     | Gerente (aprueba)       | 🚧 Reglas en BD listas   |
| Clientes y frecuencia | Gerente, barbero        | 🚧 Segmentación en BD    |
| Servicios y precios   | Gerente                 | 🚧 Próximo sprint        |

Detalle y orden de trabajo en [docs/ROADMAP.md](docs/ROADMAP.md).

### Roles

- **Administrador (super admin):** dueño de la plataforma. Ve y gestiona todas las barberías.
- **Gerente:** administra su barbería: servicios, precios, equipo, aprueba registros tardíos, anula ventas.
- **Barbero:** ve la agenda, registra sus servicios y envía tirillas. Solo ve sus propias ventas.
- Una persona puede ser **gerente y barbero** a la vez (barberías de una sola persona).

## Stack

- [Next.js 16](https://nextjs.org) (App Router, Server Actions) + TypeScript + Tailwind CSS 4
- [Supabase](https://supabase.com): Postgres, autenticación y seguridad por filas (RLS) por empresa
- Despliegue sugerido: [Vercel](https://vercel.com) (app) + Supabase (base de datos)

Arquitectura y decisiones en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Ramas

| Rama              | Uso                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| `main`            | **Producción**: lo que ven los clientes. Solo recibe PR desde `dev`. |
| `dev`             | Integración: aquí llegan todos los desarrollos.                      |
| `feat/*`, `fix/*` | Trabajo del día a día; PR hacia `dev`.                               |

Ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Puesta en marcha local

Requisitos: Node.js 22+ y un proyecto de Supabase (la capa gratuita sirve para desarrollo).

```bash
npm install
cp .env.example .env.local   # completa las llaves de Supabase
npm run dev                  # http://localhost:3000
```

### Base de datos

1. En Supabase → **SQL Editor**, ejecuta **en orden** el contenido de cada archivo de
   `supabase/migrations/` (primero `…000000_esquema_inicial.sql`, luego `…000001_permisos_api.sql`)
   o, con la CLI, `npx supabase link` y `npx supabase db push`.
2. En **Authentication → Users**, crea tu usuario.
3. Conviértelo en administrador desde el SQL Editor:

   ```sql
   update public.profiles set is_super_admin = true
   where id = (select id from auth.users where email = 'tu-correo@ejemplo.com');
   ```

4. Inicia sesión en la app y crea la primera barbería en **Empresas**.

### Despliegue (Vercel)

El proyecto `barber-ia` en Vercel está conectado a este repositorio:

| Rama                | Se publica como       | Dirección                                         |
| ------------------- | --------------------- | ------------------------------------------------- |
| `main`              | Producción (clientes) | https://barber-ia-mu.vercel.app                   |
| `dev` y demás ramas | Preview (pruebas)     | una URL por rama, visible en Vercel → Deployments |

Variables de entorno configuradas en Vercel (Settings → Environment Variables):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (llave _publishable_) y
`SUPABASE_SERVICE_ROLE_KEY` (llave _secret_, marcada como sensible).
Las funciones corren en la región `pdx1` de Vercel (Portland, ver `vercel.json`), junto a Supabase
(`us-west-2`, Oregón): cada consulta a la base de datos queda a pocos milisegundos.
Hoy producción y preview usan el mismo proyecto de Supabase (`Barberia-dev`); antes de tener
clientes reales se creará un proyecto de Supabase aparte para producción.

### Scripts

| Comando             | Qué hace                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`       | Servidor de desarrollo                                                                     |
| `npm run build`     | Build de producción                                                                        |
| `npm run lint`      | ESLint                                                                                     |
| `npm run typecheck` | Verificación de tipos                                                                      |
| `npm test`          | Pruebas unitarias (Vitest)                                                                 |
| `npm run test:db`   | Aplica migraciones en un Postgres limpio y prueba las reglas RLS (requiere `DATABASE_URL`) |
| `npm run test:e2e`  | Pruebas de punta a punta con la app compilada y datos de prueba (requiere `DATABASE_URL`)  |
| `npm run format`    | Formatea con Prettier                                                                      |

### Pruebas de punta a punta

`npm run test:e2e` compila la app en modo producción y la prueba en un navegador contra un
Postgres local con las migraciones reales y los datos de `e2e/seed.sql` (más de 1.000 ventas,
3 barberos, citas, anuladas, tardías y una segunda barbería). Una API compatible con Supabase
(`e2e/supabase-shim.mjs`) aplica RLS igual que en producción. Comprueba:

- Que las cifras del panel, reportes, comisiones y el Excel coincidan con la base de datos.
- El carrusel de destacados (flechas, puntos, teclado, deslizar, avance automático y pausa).
- Los flujos de caja, tirilla pública, anulación, aprobación de tardíos y citas que se cruzan.
- Los permisos de barbero, gerente y administrador.
- Que cada pantalla responda en menos de 800 ms y no se desborde en el celular.

```bash
DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run test:e2e
```

## Licencia

Software propietario © andresrojas.dev. Todos los derechos reservados.
