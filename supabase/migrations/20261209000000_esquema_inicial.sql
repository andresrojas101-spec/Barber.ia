-- =============================================================================
-- Barber.ia — Esquema inicial
-- CRM multiempresa para barberías (Barranquilla, Colombia)
--
-- Convenciones:
--   * Identificadores en inglés, textos de UI en español.
--   * Dinero en pesos colombianos (COP) como bigint: no se usan centavos.
--   * Fechas en timestamptz; la zona horaria de negocio es America/Bogota.
--   * Toda tabla de negocio lleva business_id y está protegida con RLS.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type business_status as enum ('active', 'suspended');

create type appointment_status as enum (
  'scheduled',   -- Programada
  'confirmed',   -- Confirmada por el cliente
  'in_progress', -- En silla
  'completed',   -- Atendida
  'cancelled',   -- Cancelada
  'no_show'      -- No asistió
);

create type payment_method as enum (
  'cash', 'nequi', 'daviplata', 'card', 'transfer', 'other'
);

create type sale_status as enum ('active', 'voided');

-- Registro tardío: servicios que el barbero no alcanzó a registrar a tiempo
-- o que se hicieron fuera del horario de la barbería.
create type entry_type as enum ('on_time', 'late', 'after_hours');

create type review_status as enum ('not_required', 'pending', 'approved', 'rejected');

-- -----------------------------------------------------------------------------
-- Perfiles (1:1 con auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  full_name      text not null default '',
  phone          text,
  is_super_admin boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on column public.profiles.is_super_admin is
  'Administrador de la plataforma (andresrojas.dev). Ve y gestiona todas las empresas.';

-- -----------------------------------------------------------------------------
-- Empresas (barberías)
-- -----------------------------------------------------------------------------
create table public.businesses (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  legal_id           text,                 -- NIT o cédula
  phone              text,
  whatsapp           text,
  email              text,
  address            text,
  neighborhood       text,                 -- Barrio
  city               text not null default 'Barranquilla',
  logo_url           text,
  timezone           text not null default 'America/Bogota',
  status             business_status not null default 'active',
  -- Umbrales para clasificar clientes (ver vista client_stats)
  frequent_visits    int not null default 3 check (frequent_visits > 0),
  frequency_window_days int not null default 90 check (frequency_window_days > 0),
  -- Consecutivo de tirillas
  receipt_prefix     text not null default 'T',
  receipt_footer     text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Horario de atención (0 = domingo … 6 = sábado). Define qué es "fuera de horario".
create table public.business_hours (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  opens_at    time not null,
  closes_at   time not null,
  check (closes_at > opens_at),
  unique (business_id, weekday, opens_at)
);

-- -----------------------------------------------------------------------------
-- Equipo: gerentes y barberos. Una misma persona puede ser ambas cosas.
-- user_id es opcional: un barbero puede existir sin cuenta de acceso.
-- -----------------------------------------------------------------------------
create table public.business_members (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  user_id        uuid references auth.users (id) on delete set null,
  display_name   text not null,
  phone          text,
  is_manager     boolean not null default false,
  is_barber      boolean not null default true,
  commission_pct numeric(5,2) not null default 0 check (commission_pct between 0 and 100),
  color          text not null default '#2563eb', -- Color en la agenda
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (is_manager or is_barber),
  unique (business_id, user_id)
);

create index on public.business_members (user_id);

-- -----------------------------------------------------------------------------
-- Servicios y precios (editables por el gerente)
-- -----------------------------------------------------------------------------
create table public.services (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  name         text not null,
  description  text,
  category     text,
  duration_min int not null default 30 check (duration_min > 0),
  price        bigint not null check (price >= 0), -- COP
  active       boolean not null default true,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index on public.services (business_id);

-- -----------------------------------------------------------------------------
-- Clientes
-- -----------------------------------------------------------------------------
create table public.clients (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  full_name    text not null,
  phone        text,          -- Número de WhatsApp, formato E.164 (+57…)
  email        text,
  birthday     date,
  preferred_barber_id uuid references public.business_members (id) on delete set null,
  notes        text,
  marketing_opt_in boolean not null default false, -- Ley 1581 de 2012 (habeas data)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (business_id, phone)
);

create index on public.clients (business_id);

-- -----------------------------------------------------------------------------
-- Citas
-- -----------------------------------------------------------------------------
create table public.appointments (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses (id) on delete cascade,
  client_id    uuid references public.clients (id) on delete set null,
  barber_id    uuid not null references public.business_members (id),
  service_id   uuid references public.services (id) on delete set null,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  status       appointment_status not null default 'scheduled',
  notes        text,
  reschedule_count int not null default 0,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (ends_at > starts_at)
);

create index on public.appointments (business_id, starts_at);
create index on public.appointments (barber_id, starts_at);

-- -----------------------------------------------------------------------------
-- Ventas (facturación) y su detalle. Cada venta genera una tirilla electrónica.
-- -----------------------------------------------------------------------------
create table public.sales (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  receipt_number text not null,
  appointment_id uuid references public.appointments (id) on delete set null,
  client_id      uuid references public.clients (id) on delete set null,
  barber_id      uuid not null references public.business_members (id),
  performed_at   timestamptz not null default now(), -- Cuándo se prestó el servicio
  subtotal       bigint not null default 0 check (subtotal >= 0),
  discount       bigint not null default 0 check (discount >= 0),
  tip            bigint not null default 0 check (tip >= 0),
  total          bigint generated always as (subtotal - discount + tip) stored,
  payment_method payment_method not null default 'cash',
  status         sale_status not null default 'active',
  entry_type     entry_type not null default 'on_time',
  entry_reason   text,           -- Motivo del registro tardío / fuera de horario
  review_status  review_status not null default 'not_required',
  reviewed_by    uuid references auth.users (id) on delete set null,
  reviewed_at    timestamptz,
  void_reason    text,
  receipt_token  uuid not null unique default gen_random_uuid(), -- Enlace público de la tirilla
  notes          text,
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (discount <= subtotal),
  check (entry_type = 'on_time' or entry_reason is not null),
  unique (business_id, receipt_number)
);

create index on public.sales (business_id, performed_at);
create index on public.sales (barber_id, performed_at);

create table public.sale_items (
  id          bigint generated always as identity primary key, -- conserva el orden de la tirilla
  sale_id     uuid not null references public.sales (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  service_id  uuid references public.services (id) on delete set null,
  description text not null,
  unit_price  bigint not null check (unit_price >= 0),
  quantity    int not null default 1 check (quantity > 0),
  line_total  bigint generated always as (unit_price * quantity) stored
);

create index on public.sale_items (sale_id);

-- Consecutivo de tirillas por empresa. Solo lo toca el trigger assign_receipt_number.
create table public.receipt_sequences (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  last_number bigint not null default 0
);

-- -----------------------------------------------------------------------------
-- Bitácora de cambios (quién hizo qué)
-- -----------------------------------------------------------------------------
create table public.activity_log (
  id          bigint generated always as identity primary key,
  business_id uuid references public.businesses (id) on delete cascade,
  actor_id    uuid references auth.users (id) on delete set null,
  entity      text not null,
  entity_id   uuid,
  action      text not null,
  details     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

create index on public.activity_log (business_id, created_at desc);

-- =============================================================================
-- Funciones auxiliares de autorización (usadas por las políticas RLS)
-- SECURITY DEFINER evita recursión de RLS al consultar business_members.
-- =============================================================================
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_member(p_business uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.business_members
    where business_id = p_business and user_id = auth.uid() and active
  );
$$;

create or replace function public.is_manager(p_business uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (
    select 1 from public.business_members
    where business_id = p_business and user_id = auth.uid() and active and is_manager
  );
$$;

-- Id del miembro (barbero) asociado al usuario actual en una empresa.
create or replace function public.my_member_id(p_business uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.business_members
  where business_id = p_business and user_id = auth.uid() and active
  limit 1;
$$;

-- =============================================================================
-- Triggers
-- =============================================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','businesses','business_members','services',
                           'clients','appointments','sales']
  loop
    execute format(
      'create trigger touch_updated_at before update on public.%I
         for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Crear el perfil automáticamente cuando se registra un usuario en Auth.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.phone);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un usuario no puede auto-promoverse a super admin.
create or replace function public.protect_super_admin_flag()
returns trigger language plpgsql as $$
begin
  -- current_user es 'authenticated' para usuarios de la app; el editor SQL y el
  -- service role (postgres/service_role) quedan exentos para poder crear el primer admin.
  if new.is_super_admin is distinct from old.is_super_admin
     and current_user in ('authenticated', 'anon')
     and not public.is_super_admin() then
    raise exception 'Solo un super admin puede cambiar este permiso';
  end if;
  return new;
end;
$$;

create trigger protect_super_admin_flag
  before update on public.profiles
  for each row execute function public.protect_super_admin_flag();

-- Campos de la empresa que solo el super admin puede cambiar (estado y slug).
create or replace function public.protect_business_admin_fields()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_super_admin() and (
       new.status is distinct from old.status
    or new.slug is distinct from old.slug) then
    raise exception 'Solo el administrador de la plataforma puede cambiar el estado o el slug';
  end if;
  return new;
end;
$$;

create trigger protect_business_admin_fields
  before update on public.businesses
  for each row execute function public.protect_business_admin_fields();

-- Consecutivo de tirilla por empresa (T-000001, T-000002, …), sin huecos por concurrencia.
create or replace function public.assign_receipt_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_number bigint;
  v_prefix text;
begin
  insert into public.receipt_sequences as rs (business_id, last_number)
  values (new.business_id, 1)
  on conflict (business_id) do update set last_number = rs.last_number + 1
  returning last_number into v_number;

  select receipt_prefix into v_prefix from public.businesses where id = new.business_id;

  new.receipt_number := v_prefix || '-' || lpad(v_number::text, 6, '0');
  return new;
end;
$$;

create trigger assign_receipt_number
  before insert on public.sales
  for each row execute function public.assign_receipt_number();

-- Clasifica el registro: tardío (otro día) o fuera de horario, y exige revisión del gerente.
create or replace function public.classify_sale_entry()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_tz text;
  v_local timestamp;
  v_in_hours boolean;
begin
  select timezone into v_tz from public.businesses where id = new.business_id;
  v_local := new.performed_at at time zone v_tz;

  if new.performed_at > now() + interval '15 minutes' then
    raise exception 'No se puede registrar un servicio con fecha futura';
  end if;

  -- Una venta siempre nace activa; la anulación es una acción posterior del gerente.
  new.status := 'active';
  new.reviewed_by := null;
  new.reviewed_at := null;

  select exists (
    select 1 from public.business_hours h
    where h.business_id = new.business_id
      and h.weekday = extract(dow from v_local)
      and v_local::time between h.opens_at and h.closes_at
  ) into v_in_hours;

  -- Si la empresa no tiene horario configurado, no se marca fuera de horario.
  if not exists (select 1 from public.business_hours where business_id = new.business_id) then
    v_in_hours := true;
  end if;

  if (now() at time zone v_tz)::date > v_local::date then
    new.entry_type := 'late';
  elsif not v_in_hours then
    new.entry_type := 'after_hours';
  else
    new.entry_type := 'on_time';
    new.review_status := 'not_required';
  end if;

  if new.entry_type <> 'on_time' then
    new.entry_reason := coalesce(new.entry_reason, 'Sin motivo indicado');
    -- Lo que registra un gerente queda aprobado; lo de un barbero, pendiente.
    new.review_status := case when public.is_manager(new.business_id)
                              then 'approved' else 'pending' end;
  end if;
  return new;
end;
$$;

create trigger classify_sale_entry
  before insert on public.sales
  for each row execute function public.classify_sale_entry();

-- Mantener subtotal de la venta = suma de sus líneas.
create or replace function public.recalc_sale_subtotal()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_sale uuid := coalesce(new.sale_id, old.sale_id);
begin
  update public.sales
     set subtotal = coalesce((select sum(line_total) from public.sale_items where sale_id = v_sale), 0)
   where id = v_sale;
  return null;
end;
$$;

create trigger recalc_sale_subtotal
  after insert or update or delete on public.sale_items
  for each row execute function public.recalc_sale_subtotal();

-- Contar reprogramaciones de citas.
create or replace function public.count_reschedules()
returns trigger language plpgsql as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.reschedule_count := old.reschedule_count + 1;
  end if;
  return new;
end;
$$;

create trigger count_reschedules
  before update on public.appointments
  for each row execute function public.count_reschedules();

-- =============================================================================
-- Vistas de reportes (respetan RLS del usuario que consulta)
-- =============================================================================

-- Clasificación de clientes: frecuente / ocasional / inactivo / nuevo.
create or replace view public.client_stats
with (security_invoker = true) as
select
  c.id as client_id,
  c.business_id,
  c.full_name,
  c.phone,
  count(s.id) filter (where s.status = 'active') as total_visits,
  count(s.id) filter (
    where s.status = 'active'
      and s.performed_at >= now() - make_interval(days => b.frequency_window_days)
  ) as recent_visits,
  coalesce(sum(s.total) filter (where s.status = 'active'), 0) as lifetime_value,
  max(s.performed_at) filter (where s.status = 'active') as last_visit_at,
  case
    when count(s.id) filter (where s.status = 'active') = 0 then 'new'
    when count(s.id) filter (
      where s.status = 'active'
        and s.performed_at >= now() - make_interval(days => b.frequency_window_days)
    ) >= b.frequent_visits then 'frequent'
    when count(s.id) filter (
      where s.status = 'active'
        and s.performed_at >= now() - make_interval(days => b.frequency_window_days)
    ) > 0 then 'occasional'
    else 'inactive'
  end as segment
from public.clients c
join public.businesses b on b.id = c.business_id
left join public.sales s on s.client_id = c.id
group by c.id, b.id;

-- Ingresos por día (hora local de la empresa) y barbero. Base de los dashboards.
create or replace view public.daily_revenue
with (security_invoker = true) as
select
  s.business_id,
  s.barber_id,
  (s.performed_at at time zone b.timezone)::date as day,
  count(*) as sales_count,
  sum(s.subtotal - s.discount) as revenue,
  sum(s.tip) as tips,
  sum(s.total) as total
from public.sales s
join public.businesses b on b.id = s.business_id
where s.status = 'active' and s.review_status in ('not_required', 'approved')
group by s.business_id, s.barber_id, day, b.timezone;

-- =============================================================================
-- Tirilla pública: se consulta con el token del enlace, sin iniciar sesión.
-- Devuelve solo lo necesario para mostrar el recibo.
-- =============================================================================
create or replace function public.get_receipt(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'receipt_number', s.receipt_number,
    'performed_at',   s.performed_at,
    'subtotal',       s.subtotal,
    'discount',       s.discount,
    'tip',            s.tip,
    'total',          s.total,
    'payment_method', s.payment_method,
    'status',         s.status,
    'business', jsonb_build_object(
      'name', b.name, 'legal_id', b.legal_id, 'address', b.address,
      'neighborhood', b.neighborhood, 'city', b.city, 'phone', b.phone,
      'logo_url', b.logo_url, 'footer', b.receipt_footer, 'timezone', b.timezone),
    'barber', m.display_name,
    'client', c.full_name,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'description', i.description, 'quantity', i.quantity,
        'unit_price', i.unit_price, 'line_total', i.line_total) order by i.id)
      from public.sale_items i where i.sale_id = s.id), '[]'::jsonb)
  )
  from public.sales s
  join public.businesses b on b.id = s.business_id
  join public.business_members m on m.id = s.barber_id
  left join public.clients c on c.id = s.client_id
  where s.receipt_token = p_token;
$$;

revoke all on function public.get_receipt(uuid) from public;
grant execute on function public.get_receipt(uuid) to anon, authenticated;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.profiles         enable row level security;
alter table public.businesses       enable row level security;
alter table public.business_hours   enable row level security;
alter table public.business_members enable row level security;
alter table public.services         enable row level security;
alter table public.clients          enable row level security;
alter table public.appointments     enable row level security;
alter table public.sales            enable row level security;
alter table public.sale_items       enable row level security;
alter table public.activity_log     enable row level security;
alter table public.receipt_sequences enable row level security; -- sin políticas: solo vía trigger

-- Perfiles: cada quien ve y edita el suyo; el super admin ve todos.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super_admin());

-- Empresas: solo el super admin crea/elimina; el gerente edita la suya.
create policy businesses_select on public.businesses for select to authenticated
  using (public.is_member(id));
create policy businesses_insert on public.businesses for insert to authenticated
  with check (public.is_super_admin());
create policy businesses_update on public.businesses for update to authenticated
  using (public.is_manager(id));
create policy businesses_delete on public.businesses for delete to authenticated
  using (public.is_super_admin());

-- Tablas de configuración: lectura para miembros, escritura para gerentes.
create policy business_hours_select on public.business_hours for select to authenticated
  using (public.is_member(business_id));
create policy business_hours_write on public.business_hours for all to authenticated
  using (public.is_manager(business_id)) with check (public.is_manager(business_id));

create policy members_select on public.business_members for select to authenticated
  using (public.is_member(business_id));
create policy members_write on public.business_members for all to authenticated
  using (public.is_manager(business_id)) with check (public.is_manager(business_id));

create policy services_select on public.services for select to authenticated
  using (public.is_member(business_id));
create policy services_write on public.services for all to authenticated
  using (public.is_manager(business_id)) with check (public.is_manager(business_id));

-- Clientes: todo el equipo puede verlos y registrarlos; solo el gerente elimina.
create policy clients_select on public.clients for select to authenticated
  using (public.is_member(business_id));
create policy clients_insert on public.clients for insert to authenticated
  with check (public.is_member(business_id));
create policy clients_update on public.clients for update to authenticated
  using (public.is_member(business_id));
create policy clients_delete on public.clients for delete to authenticated
  using (public.is_manager(business_id));

-- Citas: el equipo ve la agenda completa; el barbero gestiona las suyas, el gerente todas.
create policy appointments_select on public.appointments for select to authenticated
  using (public.is_member(business_id));
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.is_manager(business_id)
              or barber_id = public.my_member_id(business_id));
create policy appointments_update on public.appointments for update to authenticated
  using (public.is_manager(business_id) or barber_id = public.my_member_id(business_id))
  with check (public.is_manager(business_id) or barber_id = public.my_member_id(business_id));
create policy appointments_delete on public.appointments for delete to authenticated
  using (public.is_manager(business_id));

-- Ventas: el barbero ve y registra las suyas; el gerente ve todas, aprueba y anula.
create policy sales_select on public.sales for select to authenticated
  using (public.is_manager(business_id) or barber_id = public.my_member_id(business_id));
create policy sales_insert on public.sales for insert to authenticated
  with check (public.is_manager(business_id) or barber_id = public.my_member_id(business_id));
create policy sales_update on public.sales for update to authenticated
  using (public.is_manager(business_id));
-- Las ventas no se borran: se anulan (status = 'voided') para conservar el consecutivo.

create policy sale_items_select on public.sale_items for select to authenticated
  using (exists (select 1 from public.sales s where s.id = sale_id));
create policy sale_items_insert on public.sale_items for insert to authenticated
  with check (exists (
    select 1 from public.sales s
    where s.id = sale_id and s.business_id = sale_items.business_id
      and (public.is_manager(s.business_id) or s.barber_id = public.my_member_id(s.business_id))
  ));
create policy sale_items_modify on public.sale_items for update to authenticated
  using (public.is_manager(business_id));
create policy sale_items_delete on public.sale_items for delete to authenticated
  using (public.is_manager(business_id));

create policy activity_select on public.activity_log for select to authenticated
  using (public.is_manager(business_id));
create policy activity_insert on public.activity_log for insert to authenticated
  with check (actor_id = auth.uid() and (business_id is null or public.is_member(business_id)));
