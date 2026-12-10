-- =============================================================================
-- Permisos explícitos para la Data API de Supabase.
--
-- Los proyectos nuevos de Supabase pueden crearse SIN dar acceso automático a
-- las tablas nuevas ("Grant API access to new tables automatically"). Esta
-- migración otorga los permisos de forma explícita para que la app funcione
-- igual en cualquier proyecto (dev o producción).
--
-- Los permisos solo abren la puerta: qué filas ve cada usuario lo deciden las
-- políticas RLS. El rol `anon` (sin sesión) no recibe acceso a ninguna tabla;
-- solo puede llamar a get_receipt() para ver una tirilla con su token.
-- Es idempotente: se puede ejecutar varias veces sin problema.
-- =============================================================================

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;

-- Tablas y funciones que creen migraciones futuras quedan con los mismos permisos.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
alter default privileges in schema public
  grant execute on functions to authenticated;

-- El público solo ve tirillas, y únicamente con el token del enlace.
revoke all on all tables in schema public from anon;
grant execute on function public.get_receipt(uuid) to anon;
