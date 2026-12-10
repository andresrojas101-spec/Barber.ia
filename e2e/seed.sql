-- Datos de prueba realistas para las pruebas E2E (se cargan en un Postgres local
-- limpio, después de supabase/tests/auth_stub.sql y las migraciones).
-- Las ventas se crean con create_sale() y con el rol de cada usuario, igual que en
-- la app, para que los disparadores y RLS calculen todo como en producción.
\set ON_ERROR_STOP 1

create function pg_temp.as_user(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', coalesce(u::text, ''), false) $$;

-- Usuarios (contraseña de pruebas en e2e/supabase-shim.mjs)
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000000a', 'admin@prueba.co',   '{"full_name":"Admin Plataforma"}'),
  ('00000000-0000-4000-8000-0000000000a1', 'gerente@prueba.co', '{"full_name":"Andrés Rojas"}'),
  ('00000000-0000-4000-8000-0000000000b1', 'kevin@prueba.co',   '{"full_name":"Kevin Ariza"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'yeison@prueba.co',  '{"full_name":"Yeison Polo"}'),
  ('00000000-0000-4000-8000-0000000000a2', 'riomar@prueba.co',  '{"full_name":"Gerente Riomar"}');
update public.profiles set is_super_admin = true where id = '00000000-0000-4000-8000-00000000000a';

set role authenticated;
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a');

insert into public.businesses (id, name, slug, city, neighborhood, phone) values
  ('11111111-1111-4111-8111-111111111111', 'Barbería El Prado', 'el-prado', 'Barranquilla', 'El Prado', '+573001112233'),
  ('22222222-2222-4222-8222-222222222222', 'Barber Shop Riomar', 'riomar', 'Barranquilla', 'Riomar', '+573004445566');
-- Abierto todo el día: las pruebas corren a cualquier hora sin marcar "fuera de horario".
insert into public.business_hours (business_id, weekday, opens_at, closes_at)
  select b, d, '00:00', '23:59:59'
  from unnest(array['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']::uuid[]) b,
       generate_series(0, 6) d;

insert into public.business_members (id, business_id, user_id, display_name, is_manager, is_barber, commission_pct, color) values
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-0000000000a1', 'Andrés', true,  true, 50, '#0fa3a3'),
  ('bbbbbbbb-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-0000000000b1', 'Kevin',  false, true, 45, '#ff6b4a'),
  ('bbbbbbbb-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-0000000000b2', 'Yeison', false, true, 40, '#ffb703'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', '00000000-0000-4000-8000-0000000000a2', 'Riomar', true,  true, 50, '#102a43');

-- Catálogo y clientes (los crea el gerente)
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
insert into public.services (id, business_id, name, price, duration_min, category, sort_order) values
  ('cccccccc-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Corte clásico', 25000, 40, 'Cortes', 1),
  ('cccccccc-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Corte + barba', 38000, 60, 'Combos', 2),
  ('cccccccc-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'Barba',         15000, 20, 'Barba',  3),
  ('cccccccc-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'Cejas',          8000, 10, 'Otros',  4),
  ('cccccccc-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'Corte niño',    20000, 30, 'Cortes', 5);
insert into public.clients (id, business_id, full_name, phone)
  select ('dddddddd-0000-4000-8000-0000000000' || lpad(i::text, 2, '0'))::uuid,
         '11111111-1111-4111-8111-111111111111',
         (array['Carlos Pérez','Luis Fernando Gómez','Jhon Mario Ortiz','Sebastián Díaz','Andrés Felipe Mejía',
                'Camilo Rangel','Julián Barrios','Miguel Ángel Rúa','Daniel Charris','Óscar De la Hoz',
                'Mateo Fontalvo','Samuel Pacheco','Tomás Barrios','Felipe Ariza'])[i],
         '+57300' || (1234560 + i * 7)
  from generate_series(1, 14) i;  -- 13 y 14 sin visitas: clientes nuevos

-- Historial de 120 días (más de 1.000 ventas, para probar la paginación) registrado por el gerente (queda aprobado automáticamente).
do $$
declare
  d int; k int; n int;
  barbers uuid[] := array['aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000002'];
  svc uuid; pay payment_method; at timestamptz;
  day0 timestamptz := date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota';
begin
  for d in 1..120 loop
    for k in 1..3 loop
      n := 1 + ((d * 7 + k * 3) % 4);              -- 1 a 4 servicios por barbero y día
      for i in 1..n loop
        svc := ('cccccccc-0000-4000-8000-00000000000' || (1 + (d + k + i) % 5))::uuid;
        pay := (array['cash','nequi','cash','daviplata','card','transfer'])[1 + (d + i) % 6]::payment_method;
        at := day0 - make_interval(days => d) + make_interval(hours => 9 + i * 2 + k);
        perform public.create_sale(
          p_business => '11111111-1111-4111-8111-111111111111',
          p_barber => barbers[k],
          p_items => jsonb_build_array(jsonb_build_object('service_id', svc, 'quantity', 1)),
          p_client => ('dddddddd-0000-4000-8000-0000000000' || lpad((1 + (d + i * k) % 12)::text, 2, '0'))::uuid,
          p_performed_at => at,
          p_payment => pay,
          p_discount => case when (d + i) % 9 = 0 then 3000 else 0 end,
          p_tip => case when (d + k + i) % 4 = 0 then 2000 * k else 0 end,
          p_entry_reason => 'Carga histórica');
      end loop;
    end loop;
  end loop;
end $$;

-- Ventas de HOY registradas por cada barbero (a tiempo).
create function pg_temp.today_at(minutes_ago int) returns timestamptz language sql as $$
  select greatest(now() - make_interval(mins => minutes_ago),
                  date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota' + interval '1 minute')
$$;

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b1');
select public.create_sale('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000002"}]', 'dddddddd-0000-4000-8000-000000000001',
  pg_temp.today_at(50), 'nequi', 0, 5000);
select public.create_sale('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000001"},{"service_id":"cccccccc-0000-4000-8000-000000000004"}]',
  'dddddddd-0000-4000-8000-000000000002', pg_temp.today_at(30), 'cash', 3000, 0);
-- Registro tardío de ayer: queda pendiente (no suma hasta que el gerente lo apruebe).
select public.create_sale('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000002"}]', null, now() - interval '1 day', 'cash', 0, 0,
  'Se me olvidó registrarlo');

select pg_temp.as_user('00000000-0000-4000-8000-0000000000b2');
select public.create_sale('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000002',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000003"}]', 'dddddddd-0000-4000-8000-000000000003',
  pg_temp.today_at(40), 'daviplata', 0, 2000);
-- Otro tardío que el gerente rechazará.
select (public.create_sale('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000002',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000001"}]', null, now() - interval '2 days', 'cash', 0, 0,
  'Prueba de rechazo')) ->> 'id' as rejected_id \gset

select pg_temp.as_user('00000000-0000-4000-8000-0000000000a1');
select public.create_sale('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000001',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000001"}]', 'dddddddd-0000-4000-8000-000000000004',
  pg_temp.today_at(20), 'card', 0, 0);
-- Venta anulada: no debe sumar en ningún lado.
select (public.create_sale('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000001',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000002"}]', null, pg_temp.today_at(10), 'cash', 0, 0)) ->> 'id' as voided_id \gset
update public.sales set status = 'voided', void_reason = 'Cobrada dos veces' where id = :'voided_id';
update public.sales set review_status = 'rejected' where id = :'rejected_id';

-- Citas de hoy y de los próximos días (sin cruces por barbero).
insert into public.appointments (business_id, barber_id, client_id, service_id, starts_at, ends_at, status)
select '11111111-1111-4111-8111-111111111111', b.barber, c.client, s.id,
       base + make_interval(mins => slot * 60), base + make_interval(mins => slot * 60 + s.duration_min), st.status::appointment_status
from (select date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota' + interval '8 hours' as base) x,
     (values (0, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'completed'),
             (1, 'bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'completed'),
             (2, 'bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'in_progress'),
             (6, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'confirmed'),
             (7, 'bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'scheduled'),
             (9, 'bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'scheduled'),
             (10, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'cancelled')) as b(slot, barber, status0)
cross join lateral (select b.status0 as status) st
cross join lateral (select ('dddddddd-0000-4000-8000-0000000000' || lpad((1 + b.slot)::text, 2, '0'))::uuid as client) c
cross join lateral (select id, duration_min from public.services where sort_order = 1 + b.slot % 5 and business_id = '11111111-1111-4111-8111-111111111111') s;

insert into public.appointments (business_id, barber_id, client_id, service_id, starts_at, ends_at)
select '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001',
       'dddddddd-0000-4000-8000-000000000005', 'cccccccc-0000-4000-8000-000000000001',
       date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota' + make_interval(days => d, hours => 10),
       date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota' + make_interval(days => d, hours => 10, mins => 40)
from generate_series(1, 4) d;

-- Otra barbería: sus ventas nunca deben aparecer en El Prado.
select pg_temp.as_user('00000000-0000-4000-8000-0000000000a2');
insert into public.services (id, business_id, name, price) values
  ('cccccccc-0000-4000-8000-000000000099', '22222222-2222-4222-8222-222222222222', 'Corte Riomar', 90000);
select public.create_sale('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-0000-4000-8000-000000000002',
  '[{"service_id":"cccccccc-0000-4000-8000-000000000099","quantity":3}]', null, pg_temp.today_at(5), 'cash', 0, 0);

reset role;
