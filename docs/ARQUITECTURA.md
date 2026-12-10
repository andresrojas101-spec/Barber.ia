# Arquitectura de Barber.ia

## Visión general

```
 Celular / PC (gerente, barbero, admin)          Cliente final
        │                                             │ abre el enlace desde WhatsApp
        ▼                                             ▼
 ┌──────────────────────── Next.js (Vercel) ────────────────────────┐
 │ proxy.ts → refresca sesión y protege rutas                        │
 │ Server Components (lecturas) · Server Actions (escrituras + zod)  │
 │ /t/[token] → tirilla pública                                      │
 └───────────────────────────────┬───────────────────────────────────┘
                                 │ supabase-js (JWT del usuario)
                                 ▼
 ┌──────────────────────── Supabase ─────────────────────────────────┐
 │ Auth (correo + contraseña, invitaciones)                          │
 │ Postgres + RLS: cada fila pertenece a una empresa (business_id)   │
 │ Triggers: consecutivo de tirilla, registro tardío, subtotales     │
 │ Vistas: daily_revenue (dashboards), client_stats (segmentos)      │
 └───────────────────────────────────────────────────────────────────┘
```

## Multiempresa (multi-tenant)

Una sola base de datos para todas las barberías. Cada tabla de negocio tiene `business_id` y
las **políticas RLS** de Postgres deciden qué filas ve cada usuario. Así, aunque haya un error en
la app, un gerente nunca puede leer datos de otra barbería: la base de datos lo impide.

Funciones de autorización (`security definer`):

| Función                 | Devuelve `true` si…                          |
| ----------------------- | -------------------------------------------- |
| `is_super_admin()`      | el usuario es administrador de la plataforma |
| `is_member(empresa)`    | pertenece a la empresa (o es super admin)    |
| `is_manager(empresa)`   | es gerente de la empresa (o es super admin)  |
| `my_member_id(empresa)` | id del barbero asociado al usuario           |

Para **leer**, las políticas no llaman esas funciones fila por fila (Postgres no puede
optimizarlas y el costo crece con cada venta). Usan listas que se calculan **una sola vez por
consulta**: `business_id = any ((select my_business_ids())::uuid[])`, con
`my_business_ids()`, `my_managed_business_ids()` y `my_member_ids()`. Con un año de ventas
(~17.000) la vista de clientes pasó de 428 ms a 11 ms. Usa el mismo patrón en tablas nuevas.

Resumen de permisos:

| Recurso                    | Barbero                        | Gerente               | Admin |
| -------------------------- | ------------------------------ | --------------------- | ----- |
| Empresas                   | ver la suya                    | ver/editar la suya*   | todo  |
| Servicios, equipo, horario | ver                            | todo                  | todo  |
| Clientes                   | ver, crear, editar             | todo                  | todo  |
| Citas                      | ver todas, gestionar las suyas | todo                  | todo  |
| Ventas                     | ver y crear las suyas          | todo, aprobar, anular | todo  |

\* El estado (activa/suspendida) y el slug solo los cambia el admin.

Estas reglas están cubiertas por `supabase/tests/rls_test.sql` (corre en CI).

## Modelo de datos

```
profiles (1:1 auth.users)
businesses ─┬─ business_hours
            ├─ business_members (gerente y/o barbero; user_id opcional)
            ├─ services
            ├─ clients
            ├─ appointments ──► client, barber, service
            └─ sales ──► client, barber, appointment
                 └─ sale_items ──► service
```

### Reglas de negocio en la base de datos

- **Consecutivo de tirilla** por empresa (`T-000001`, …) asignado por trigger, sin huecos por concurrencia.
- **Registro tardío / fuera de horario:** al registrar una venta, el trigger compara `performed_at`
  (cuándo se prestó el servicio) con la fecha actual y el horario de la barbería:
  - otro día → `late`; fuera del horario → `after_hours`.
  - Si lo registra un barbero queda **pendiente** de aprobación; si lo registra el gerente queda aprobado.
  - Los pendientes **no suman** en los dashboards hasta que el gerente los aprueba.
  - No se permiten fechas futuras.
- **Ventas no se borran:** se anulan (`status = 'voided'`) para conservar el consecutivo.
- **Total** = subtotal − descuento + propina (columna generada). El subtotal se recalcula desde los ítems.
- **Reprogramaciones** de citas se cuentan en `reschedule_count`.
- **Ventas solo con `create_sale()`:** la app no inserta en `sales`/`sale_items` directamente (un trigger lo
  bloquea). La función toma los precios del catálogo de servicios (el cliente no puede inventarlos), valida que
  barbero, cliente, cita y servicios sean de la misma barbería y marca la cita como atendida.
- **Choques de agenda:** restricción de exclusión `appointments_no_overlap` (`btree_gist`): un barbero no puede
  tener dos citas activas que se crucen. Las canceladas y "no asistió" liberan el espacio.
- **Revisión:** solo los registros tardíos/fuera de horario se aprueban o rechazan; anular exige motivo.

### Clasificación de clientes (`client_stats`)

| Segmento     | Regla (configurable por barbería)                                           |
| ------------ | --------------------------------------------------------------------------- |
| `frequent`   | ≥ `frequent_visits` visitas (por defecto 3) en `frequency_window_days` (90) |
| `occasional` | al menos 1 visita en la ventana                                             |
| `inactive`   | tuvo visitas, pero ninguna en la ventana → candidato a reactivación         |
| `new`        | aún sin visitas registradas                                                 |

## Tirilla electrónica por WhatsApp

Versión 1 (sin costo, sin aprobación de Meta):

1. Al registrar la venta se genera `receipt_token` (UUID impredecible).
2. Botón **Enviar por WhatsApp** → `https://wa.me/57XXXXXXXXXX?text=…` con la tirilla en texto
   (`src/lib/whatsapp.ts`) y el enlace a `/t/<token>`.
3. `/t/<token>` muestra la tirilla imprimible usando la función `get_receipt(token)`, que expone
   solo los datos del recibo (sin abrir las tablas al público).

Versión 2 (cuando haya volumen): WhatsApp Cloud API para envío automático y recordatorios de cita.

> La tirilla es un comprobante informativo, **no es factura electrónica DIAN**. Si una barbería
> necesita facturar electrónicamente, se integrará un proveedor tecnológico autorizado.

## Decisiones

| Decisión                       | Motivo                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Next.js + Supabase             | Rápido de construir, capa gratuita para arrancar, RLS resuelve el multiempresa                                   |
| Sin `cacheComponents`          | La app es casi toda autenticada; se renderiza por petición. Se puede activar para páginas públicas               |
| `proxy.ts` (antes middleware)  | Convención de Next.js 16                                                                                         |
| Cuentas con contraseña inicial | El SMTP por defecto de Supabase solo envía a miembros del proyecto; el gerente crea el acceso y entrega la clave |
| Empresa activa en cookie       | `barberia_empresa` guarda con qué barbería trabaja el admin (o quien pertenezca a varias)                        |
| Dinero en `bigint` COP         | El peso no usa centavos en la práctica; evita errores de punto flotante                                          |
| Tipos escritos a mano          | Hasta crear el proyecto Supabase; luego `supabase gen types`                                                     |
| Datos personales               | Ley 1581 de 2012: `marketing_opt_in` en clientes antes de enviar campañas                                        |
