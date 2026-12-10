-- =============================================================================
-- Rendimiento de RLS y de la vista de clientes.
--
-- Problema: las políticas de lectura llamaban is_member()/is_manager()/my_member_id()
-- por CADA fila (son SECURITY DEFINER y Postgres no las puede "inlinear"). En la
-- vista client_stats, además, la tabla de ventas se recorría una vez por cliente:
-- con 14 clientes y ~1.300 ventas tardaba 300 ms; con un año de ventas reales
-- habrían sido segundos o minutos.
--
-- Solución (patrón recomendado por Supabase): calcular una sola vez por consulta
-- la lista de barberías/miembros del usuario, envolviendo la función en
-- `(select ...)` para que Postgres la evalúe como InitPlan. Los permisos no
-- cambian: las mismas pruebas de supabase/tests/rls_test.sql siguen pasando.
-- Las políticas de escritura (una fila a la vez) se dejan igual.
-- =============================================================================

-- Barberías donde el usuario es miembro activo (todas si es super admin).
create or replace function public.my_business_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select case when public.is_super_admin()
    then (select coalesce(array_agg(id), '{}') from public.businesses)
    else (select coalesce(array_agg(business_id), '{}') from public.business_members
           where user_id = auth.uid() and active)
  end;
$$;

-- Barberías donde el usuario es gerente activo (todas si es super admin).
create or replace function public.my_managed_business_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select case when public.is_super_admin()
    then (select coalesce(array_agg(id), '{}') from public.businesses)
    else (select coalesce(array_agg(business_id), '{}') from public.business_members
           where user_id = auth.uid() and active and is_manager)
  end;
$$;

-- Ids de miembro (barbero) del usuario, uno por barbería.
create or replace function public.my_member_ids()
returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.business_members
   where user_id = auth.uid() and active;
$$;

revoke execute on function public.my_business_ids(), public.my_managed_business_ids(), public.my_member_ids() from public, anon;
grant execute on function public.my_business_ids(), public.my_managed_business_ids(), public.my_member_ids() to authenticated;

-- --- Políticas de lectura ----------------------------------------------------------
alter policy businesses_select on public.businesses
  using (id = any ((select public.my_business_ids())::uuid[]));
alter policy business_hours_select on public.business_hours
  using (business_id = any ((select public.my_business_ids())::uuid[]));
alter policy members_select on public.business_members
  using (business_id = any ((select public.my_business_ids())::uuid[]));
alter policy services_select on public.services
  using (business_id = any ((select public.my_business_ids())::uuid[]));
alter policy clients_select on public.clients
  using (business_id = any ((select public.my_business_ids())::uuid[]));
alter policy appointments_select on public.appointments
  using (business_id = any ((select public.my_business_ids())::uuid[]));
alter policy sales_select on public.sales
  using (business_id = any ((select public.my_managed_business_ids())::uuid[])
         or (business_id = any ((select public.my_business_ids())::uuid[])
             and barber_id = any ((select public.my_member_ids())::uuid[])));
alter policy activity_select on public.activity_log
  using (business_id = any ((select public.my_managed_business_ids())::uuid[]));

-- --- Vista de clientes: agrega las ventas una sola vez y luego une ----------------
-- También deja de contar como visita un registro tardío pendiente o rechazado
-- (antes contaba cualquier venta activa).
create or replace view public.client_stats
with (security_invoker = true) as
with visits as (
  select
    s.client_id,
    count(*) as total_visits,
    count(*) filter (
      where s.performed_at >= now() - make_interval(days => b.frequency_window_days)
    ) as recent_visits,
    sum(s.total) as lifetime_value,
    max(s.performed_at) as last_visit_at
  from public.sales s
  join public.businesses b on b.id = s.business_id
  where s.client_id is not null
    and s.status = 'active'
    and s.review_status in ('not_required', 'approved')
  group by s.client_id
)
select
  c.id as client_id,
  c.business_id,
  c.full_name,
  c.phone,
  coalesce(v.total_visits, 0) as total_visits,
  coalesce(v.recent_visits, 0) as recent_visits,
  coalesce(v.lifetime_value, 0) as lifetime_value,
  v.last_visit_at,
  case
    when coalesce(v.total_visits, 0) = 0 then 'new'
    when coalesce(v.recent_visits, 0) >= b.frequent_visits then 'frequent'
    when coalesce(v.recent_visits, 0) > 0 then 'occasional'
    else 'inactive'
  end as segment
from public.clients c
join public.businesses b on b.id = c.business_id
left join visits v on v.client_id = c.id;

-- Historial de visitas en la ficha del cliente.
create index if not exists sales_client_id_performed_at_idx on public.sales (client_id, performed_at desc);
