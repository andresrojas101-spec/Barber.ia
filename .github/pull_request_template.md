## ¿Qué cambia?

<!-- Resumen corto del cambio y por qué. -->

## Módulo

- [ ] Empresas / admin
- [ ] Agenda (citas)
- [ ] Caja y tirillas
- [ ] Clientes
- [ ] Servicios
- [ ] Equipo
- [ ] Dashboards
- [ ] Base de datos (migración)
- [ ] Infraestructura / otros

## Cómo probarlo

1.

## Checklist

- [ ] El PR va hacia `dev` (solo `dev` → `main` para salir a producción)
- [ ] Si toqué la base de datos: agregué una **nueva** migración (no edité una ya aplicada) y pruebas en `supabase/tests/rls_test.sql`
- [ ] Probé en celular (los barberos usan la app desde el teléfono)
- [ ] Textos en español de Colombia, montos en COP y horas en `America/Bogota`
