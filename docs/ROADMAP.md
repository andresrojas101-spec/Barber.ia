# Hoja de ruta

## Sprint 0 — Bases ✅ (este PR)

- [x] Ramas `main` (producción) y `dev` (integración), CI y plantillas de GitHub
- [x] Next.js 16 + Supabase + Tailwind, identidad visual clara (azul + acento rojo)
- [x] Esquema de base de datos multiempresa con RLS y 29 pruebas automáticas
- [x] Login, menú según rol (admin / gerente / barbero), versión móvil
- [x] Admin: listar, crear y editar empresas; agregar gerentes y barberos (con contraseña inicial)
- [x] Panel de ingresos de hoy, semana y mes
- [x] Tirilla pública `/t/<token>` y mensaje de WhatsApp

## Sprint 1 — Operación diaria ✅

- [x] **Servicios y precios:** CRUD, orden, categorías, activar/desactivar
- [x] **Equipo:** el gerente gestiona barberos, comisiones, colores y horario de atención
- [x] **Caja:** registrar venta (servicios, cliente, propina, descuento, medio de pago) y botón de WhatsApp
- [x] **Registro tardío:** formulario con fecha real y motivo + bandeja de aprobación del gerente
- [x] Selector de empresa para el admin (entrar a ver cualquier barbería)

## Sprint 2 — Agenda ✅ (salvo arrastrar)

- [x] Calendario del día con columna por barbero
- [x] Vista semanal
- [x] Crear, editar, reprogramar, cancelar y eliminar citas; recordatorio por WhatsApp
- [ ] Reprogramar arrastrando
- [x] Validar choques de horario del barbero
- [x] De cita atendida → venta con servicios precargados

## Sprint 3 — Clientes y reportes ✅

- [x] Listado con segmentos (frecuente, ocasional, inactivo, nuevo) y ficha con historial
- [x] Dashboards: hoy/semana/mes, últimos 30 días, por barbero, por medio de pago, por barbería (admin)
- [x] Ingresos por servicio (en Reportes)
- [x] Comisiones por barbero y cierre de caja por medio de pago (Reportes)
- [x] Exportar a Excel (CSV: ventas, barberos, servicios)

## Ideas para después

- Reserva en línea para el cliente final (enlace propio de cada barbería, ej. `barber.ia/el-prado`)
- Recordatorios automáticos de cita por WhatsApp Cloud API
- Campañas de reactivación de clientes inactivos
- Venta de productos (ceras, aceites) e inventario
- Programa de fidelización (ej. el 10.º corte gratis)
- Planes de suscripción para las barberías (cobro mensual por sede)
- PWA instalable en el celular del barbero
