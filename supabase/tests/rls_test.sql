-- Pruebas de seguridad multiempresa (RLS) y reglas de negocio.
-- Se ejecuta con scripts/test-db.sh. Cualquier aserción fallida aborta con error.
\set ON_ERROR_STOP 1

-- Los permisos de tablas vienen de la migración *_permisos_api.sql (no se otorgan aquí),
-- así las pruebas también verifican que esa migración sea suficiente.

create function pg_temp.as_user(u text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', coalesce(u, ''), false) $$;

-- Verifica que una sentencia falle (error) o no afecte filas (RLS filtra en silencio).
create function pg_temp.blocked(label text, q text) returns void language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  if n > 0 then raise exception 'FALLO: "%" debería estar bloqueado', label; end if;
  raise notice 'ok  %', label;
exception when others then
  if sqlerrm like 'FALLO:%' then raise; end if;
  raise notice 'ok  % (%)', label, left(sqlerrm, 60);
end $$;

create function pg_temp.check(label text, cond boolean) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FALLO: %', label; end if;
  raise notice 'ok  %', label;
end $$;


-- --- Datos base ---------------------------------------------------------------
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"full_name":"Admin"}'),
  ('00000000-0000-0000-0000-0000000000a1', '{"full_name":"Gerente 1"}'),
  ('00000000-0000-0000-0000-0000000000b1', '{"full_name":"Barbero 1"}'),
  ('00000000-0000-0000-0000-0000000000b2', '{"full_name":"Barbero 2"}'),
  ('00000000-0000-0000-0000-0000000000a2', '{"full_name":"Gerente 2"}');

select pg_temp.check('se crea el perfil al registrar el usuario',
  (select count(*) from public.profiles) = 5);

-- Desde el editor SQL se puede crear el primer super admin.
update public.profiles set is_super_admin = true
 where id = '00000000-0000-0000-0000-00000000000a';

set role authenticated;

-- --- Super admin --------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.businesses (id, name, slug) values
  ('11111111-1111-1111-1111-111111111111', 'Barbería El Prado', 'el-prado'),
  ('22222222-2222-2222-2222-222222222222', 'Barber Shop Riomar', 'riomar');
insert into public.business_hours (business_id, weekday, opens_at, closes_at)
  select '11111111-1111-1111-1111-111111111111', d, '08:00', '20:00' from generate_series(0, 6) d;
insert into public.business_members (id, business_id, user_id, display_name, is_manager, is_barber) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000a1', 'Gerente 1', true, true),
  ('bbbbbbbb-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b1', 'Barbero 1', false, true),
  ('bbbbbbbb-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000b2', 'Barbero 2', false, true),
  ('aaaaaaaa-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000a2', 'Gerente 2', true, false);
select pg_temp.check('super admin ve todas las empresas', (select count(*) from public.businesses) = 2);
select pg_temp.blocked('miembro sin rol (ni gerente ni barbero)',
  $$insert into public.business_members (business_id, display_name, is_manager, is_barber)
    values ('11111111-1111-1111-1111-111111111111', 'Nadie', false, false)$$);

-- --- Gerente 1 ----------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.blocked('gerente crea empresa',
  $$insert into public.businesses (name, slug) values ('X', 'x')$$);
select pg_temp.blocked('gerente suspende su empresa',
  $$update public.businesses set status = 'suspended' where id = '11111111-1111-1111-1111-111111111111'$$);
select pg_temp.blocked('gerente edita empresa ajena',
  $$update public.businesses set phone = '1' where id = '22222222-2222-2222-2222-222222222222'$$);
update public.businesses set phone = '+573001112233' where id = '11111111-1111-1111-1111-111111111111';
insert into public.services (id, business_id, name, price) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Corte clásico', 25000),
  ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Barba', 15000);
insert into public.clients (id, business_id, full_name, phone) values
  ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'Carlos Pérez', '+573005556677');

-- --- Gerente 2 (otra empresa) -------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check('gerente 2 solo ve su empresa', (select count(*) from public.businesses) = 1);
select pg_temp.check('gerente 2 no ve servicios ajenos', (select count(*) from public.services) = 0);
select pg_temp.check('gerente 2 no ve clientes ajenos', (select count(*) from public.clients) = 0);

-- --- Barbero 1 ----------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.blocked('barbero edita precios',
  $$update public.services set price = 1$$);
select pg_temp.blocked('barbero se vuelve super admin',
  $$update public.profiles set is_super_admin = true where id = auth.uid()$$);

insert into public.sales (id, business_id, barber_id, client_id, performed_at, payment_method, tip)
values ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'bbbbbbbb-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000001',
        least(now(), date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota' + interval '10 hours'),
        'nequi', 5000);
insert into public.sale_items (sale_id, business_id, service_id, description, unit_price) values
  ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-000000000001', 'Corte clásico', 25000),
  ('eeeeeeee-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'cccccccc-0000-0000-0000-000000000002', 'Barba', 15000);

-- Registro tardío: intenta autoaprobarse, debe quedar pendiente.
insert into public.sales (id, business_id, barber_id, performed_at, review_status, entry_reason)
values ('eeeeeeee-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111',
        'bbbbbbbb-0000-0000-0000-000000000001', now() - interval '1 day', 'approved', 'No alcancé a registrarlo');
insert into public.sale_items (sale_id, business_id, description, unit_price) values
  ('eeeeeeee-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'Corte', 20000);

select pg_temp.check('subtotal, propina y total calculados',
  (select subtotal = 40000 and tip = 5000 and total = 45000 from public.sales where id = 'eeeeeeee-0000-0000-0000-000000000001'));
select pg_temp.check('consecutivo de tirilla T-000001 / T-000002',
  (select array_agg(receipt_number order by receipt_number) = array['T-000001', 'T-000002'] from public.sales));
select pg_temp.check('venta tardía queda "late" y pendiente de aprobación',
  (select entry_type = 'late' and review_status = 'pending' from public.sales where id = 'eeeeeeee-0000-0000-0000-000000000002'));
select pg_temp.blocked('barbero registra venta a nombre de otro barbero',
  $$insert into public.sales (business_id, barber_id) values ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002')$$);
select pg_temp.blocked('venta con fecha futura',
  $$insert into public.sales (business_id, barber_id, performed_at) values ('11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', now() + interval '1 day')$$);
select pg_temp.blocked('barbero anula su venta',
  $$update public.sales set status = 'voided'$$);
select pg_temp.blocked('barbero aprueba su registro tardío',
  $$update public.sales set review_status = 'approved'$$);

-- --- Barbero 2 ----------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check('barbero 2 no ve ventas de barbero 1', (select count(*) from public.sales) = 0);
insert into public.appointments (id, business_id, barber_id, client_id, service_id, starts_at, ends_at)
values ('ffffffff-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111',
        'bbbbbbbb-0000-0000-0000-000000000002', 'dddddddd-0000-0000-0000-000000000001',
        'cccccccc-0000-0000-0000-000000000001', now() + interval '1 day', now() + interval '1 day 30 min');
update public.appointments set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour';
select pg_temp.check('reprogramar cuenta en reschedule_count',
  (select reschedule_count = 1 from public.appointments));
select pg_temp.blocked('barbero elimina cita (solo gerente)',
  $$delete from public.appointments$$);
select pg_temp.blocked('barbero mueve su cita a otro barbero',
  $$update public.appointments set barber_id = 'bbbbbbbb-0000-0000-0000-000000000001'$$);

-- --- Gerente 1: aprobación y reportes ----------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.check('gerente ve todas las ventas', (select count(*) from public.sales) = 2);
select pg_temp.check('pendiente no suma en ingresos',
  (select sum(total) = 45000 from public.daily_revenue));
update public.sales set review_status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
 where id = 'eeeeeeee-0000-0000-0000-000000000002';
select pg_temp.check('aprobada sí suma en ingresos',
  (select sum(total) = 65000 from public.daily_revenue));
select pg_temp.check('cliente con 1 visita reciente es ocasional (umbral 3)',
  (select segment = 'occasional' and total_visits = 1 from public.client_stats));

-- --- Anónimo: tirilla pública -------------------------------------------------
reset role;
select receipt_token as tok from public.sales where id = 'eeeeeeee-0000-0000-0000-000000000001' \gset
set role anon;
select pg_temp.as_user(null);
select pg_temp.blocked('anónimo lee ventas', $$select * from public.sales$$);
select pg_temp.blocked('anónimo lee clientes', $$select * from public.clients$$);
select pg_temp.check('anónimo lee la tirilla con su token',
  (select (r ->> 'total')::int = 45000 and r -> 'items' -> 0 ->> 'description' = 'Corte clásico'
     from public.get_receipt(:'tok') r));
select pg_temp.check('token inválido no devuelve nada', public.get_receipt(gen_random_uuid()) is null);

reset role;
\echo '✅ Todas las pruebas de base de datos pasaron'
