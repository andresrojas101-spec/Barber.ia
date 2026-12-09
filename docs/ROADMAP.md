# Hoja de ruta

## Sprint 0 — Bases ✅ (este PR)

- [x] Ramas `main` (producción) y `dev` (integración), CI y plantillas de GitHub
- [x] Next.js 16 + Supabase + Tailwind, identidad visual clara (azul + acento rojo)
- [x] Esquema de base de datos multiempresa con RLS y 29 pruebas automáticas
- [x] Login, menú según rol (admin / gerente / barbero), versión móvil
- [x] Admin: listar, crear y editar empresas; agregar gerentes y barberos (con invitación por correo)
- [x] Panel de ingresos de hoy, semana y mes
- [x] Tirilla pública `/t/<token>` y mensaje de WhatsApp

## Sprint 1 — Operación diaria

- [ ] **Servicios y precios:** CRUD, orden, categorías, activar/desactivar
- [ ] **Equipo:** el gerente gestiona barberos, comisiones, colores y horario de atención
- [ ] **Caja:** registrar venta (servicios, cliente, propina, descuento, medio de pago) y botón de WhatsApp
- [ ] **Registro tardío:** formulario con fecha real y motivo + bandeja de aprobación del gerente
- [ ] Selector de empresa para el admin (entrar a ver cualquier barbería)

## Sprint 2 — Agenda

- [ ] Calendario día/semana con columna por barbero
- [ ] Crear, editar, reprogramar (arrastrar), cancelar y eliminar citas
- [ ] Validar choques de horario del barbero
- [ ] De cita atendida → venta con servicios precargados

## Sprint 3 — Clientes y reportes

- [ ] Listado con segmentos (frecuente, ocasional, inactivo, nuevo) y ficha con historial
- [ ] Dashboards con gráficas: ingresos por día/semana/mes, por barbero, por servicio, por medio de pago
- [ ] Comisiones por barbero y cierre de caja diario
- [ ] Exportar a Excel

## Ideas para después

- Reserva en línea para el cliente final (enlace propio de cada barbería, ej. `barber.ia/el-prado`)
- Recordatorios automáticos de cita por WhatsApp Cloud API
- Campañas de reactivación de clientes inactivos
- Venta de productos (ceras, aceites) e inventario
- Programa de fidelización (ej. el 10.º corte gratis)
- Planes de suscripción para las barberías (cobro mensual por sede)
- PWA instalable en el celular del barbero
