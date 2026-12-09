-- =============================================================================
-- Sprint 1: caja (registro de ventas) y agenda (choques de horario)
-- =============================================================================

create extension if not exists btree_gist;

-- -----------------------------------------------------------------------------
-- Agenda: un barbero no puede tener dos citas activas que se crucen.
-- Las canceladas y las de "no asistió" no bloquean el horario.
-- -----------------------------------------------------------------------------
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status not in ('cancelled', 'no_show'));

-- -----------------------------------------------------------------------------
-- Ventas: solo se crean con create_sale().
-- Así el precio sale del catálogo (nadie lo puede inflar desde el navegador)
-- y la venta y sus ítems se guardan juntos o no se guarda nada.
-- -----------------------------------------------------------------------------
create or replace function public.block_direct_sale_insert()
returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Las ventas se registran con create_sale()';
  end if;
  return new;
end;
$$;

create trigger block_direct_sale_insert
  before insert on public.sales
  for each row execute function public.block_direct_sale_insert();

create trigger block_direct_sale_item_insert
  before insert on public.sale_items
  for each row execute function public.block_direct_sale_insert();

-- p_items: [{"service_id": "<uuid>", "quantity": 1}, …]
create or replace function public.create_sale(
  p_business     uuid,
  p_barber       uuid,
  p_items        jsonb,
  p_client       uuid default null,
  p_performed_at timestamptz default now(),
  p_payment      payment_method default 'cash',
  p_discount     bigint default 0,
  p_tip          bigint default 0,
  p_entry_reason text default null,
  p_notes        text default null,
  p_appointment  uuid default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_item     jsonb;
  v_service  public.services;
  v_qty      int;
  v_subtotal bigint := 0;
  v_sale     public.sales;
begin
  -- Permisos: gerente de la empresa, o el propio barbero registrando lo suyo.
  if not (public.is_manager(p_business) or p_barber = public.my_member_id(p_business)) then
    raise exception 'No tienes permiso para registrar ventas de este barbero';
  end if;

  if not exists (select 1 from public.business_members
                 where id = p_barber and business_id = p_business and is_barber and active) then
    raise exception 'El barbero no pertenece a esta barbería';
  end if;

  if p_client is not null and not exists (
    select 1 from public.clients where id = p_client and business_id = p_business) then
    raise exception 'El cliente no pertenece a esta barbería';
  end if;

  if p_appointment is not null and not exists (
    select 1 from public.appointments where id = p_appointment and business_id = p_business) then
    raise exception 'La cita no pertenece a esta barbería';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un servicio';
  end if;

  -- Validar servicios y calcular subtotal con los precios del catálogo.
  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_service from public.services
     where id = (v_item ->> 'service_id')::uuid and business_id = p_business and active;
    if not found then
      raise exception 'Servicio no válido o inactivo';
    end if;
    v_qty := coalesce((v_item ->> 'quantity')::int, 1);
    if v_qty < 1 then raise exception 'Cantidad no válida'; end if;
    v_subtotal := v_subtotal + v_service.price * v_qty;
  end loop;

  if p_discount < 0 or p_tip < 0 then raise exception 'Descuento y propina no pueden ser negativos'; end if;
  if p_discount > v_subtotal then raise exception 'El descuento no puede ser mayor que el subtotal'; end if;

  insert into public.sales (business_id, barber_id, client_id, appointment_id, performed_at,
                            subtotal, discount, tip, payment_method, entry_reason, notes)
  values (p_business, p_barber, p_client, p_appointment, coalesce(p_performed_at, now()),
          v_subtotal, p_discount, p_tip, p_payment, nullif(trim(p_entry_reason), ''), nullif(trim(p_notes), ''))
  returning * into v_sale;

  insert into public.sale_items (sale_id, business_id, service_id, description, unit_price, quantity)
  select v_sale.id, p_business, s.id, s.name, s.price, coalesce((i ->> 'quantity')::int, 1)
    from jsonb_array_elements(p_items) with ordinality as e(i, n)
    join public.services s on s.id = (i ->> 'service_id')::uuid
   order by n;

  if p_appointment is not null then
    update public.appointments set status = 'completed' where id = p_appointment;
  end if;

  select * into v_sale from public.sales where id = v_sale.id;

  return jsonb_build_object(
    'id', v_sale.id,
    'receipt_number', v_sale.receipt_number,
    'receipt_token', v_sale.receipt_token,
    'total', v_sale.total,
    'entry_type', v_sale.entry_type,
    'review_status', v_sale.review_status
  );
end;
$$;

revoke all on function public.create_sale(uuid, uuid, jsonb, uuid, timestamptz, payment_method, bigint, bigint, text, text, uuid) from public, anon;
grant execute on function public.create_sale(uuid, uuid, jsonb, uuid, timestamptz, payment_method, bigint, bigint, text, text, uuid) to authenticated;

-- La revisión (aprobar/rechazar) solo aplica a registros tardíos.
create or replace function public.guard_sale_review()
returns trigger language plpgsql as $$
begin
  if new.review_status is distinct from old.review_status then
    if old.entry_type = 'on_time' then
      raise exception 'Solo los registros tardíos o fuera de horario requieren revisión';
    end if;
    if new.review_status in ('approved', 'rejected') then
      new.reviewed_by := coalesce(new.reviewed_by, auth.uid());
      new.reviewed_at := coalesce(new.reviewed_at, now());
    end if;
  end if;
  if new.status = 'voided' and old.status <> 'voided' and coalesce(trim(new.void_reason), '') = '' then
    raise exception 'Indica el motivo de la anulación';
  end if;
  return new;
end;
$$;

create trigger guard_sale_review
  before update on public.sales
  for each row execute function public.guard_sale_review();
