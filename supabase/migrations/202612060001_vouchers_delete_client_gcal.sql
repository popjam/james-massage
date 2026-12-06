-- Vouchers management (expiry, total/per-client usage limits, treatment scope, notes),
-- client profile deletion, and automatic Google Calendar sync tracking.

alter table public.discount_codes
  add column expires_at timestamptz,
  add column max_uses integer check (max_uses is null or max_uses >= 1),
  add column max_uses_per_client integer check (max_uses_per_client is null or max_uses_per_client >= 1),
  add column treatment text check (treatment is null or treatment in ('relaxation', 'remedial')),
  add column note text not null default '' check (length(note) <= 500),
  add column created_at timestamptz not null default now();

create index appointment_discount_code
  on public.appointments(discount_code)
  where discount_code is not null and status = 'confirmed';

-- Admins can list vouchers; anonymous and non-admin callers still cannot.
grant select on public.discount_codes to authenticated;
create policy admin_discount_codes_read
  on public.discount_codes
  for select
  to authenticated
  using ((select public.is_admin()));

-- Track automatic Google Calendar event creation for idempotency.
alter table public.appointments
  add column google_calendar_synced_at timestamptz,
  add column google_calendar_event_id text;

-- Replace quote_booking with optional phone check for per-person voucher limits.
drop function public.quote_booking(text, text);
create function public.quote_booking(
  p_treatment text,
  p_discount_code text default null,
  p_phone text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := nullif(upper(trim(coalesce(p_discount_code, ''))), '');
  v_percent integer := 0;
  v_price integer;
  dc public.discount_codes;
  v_uses integer;
  v_phone text;
  v_client_uses integer;
begin
  if p_treatment is null or p_treatment not in ('relaxation', 'remedial') then
    raise exception 'Invalid treatment' using errcode = '22023';
  end if;
  v_price := case p_treatment when 'relaxation' then 100 else 120 end;
  if v_code is not null then
    select * into dc from public.discount_codes where code = v_code and active;
    if not found then
      raise exception 'Voucher code not recognised or no longer available.' using errcode = '22023';
    end if;
    if dc.expires_at is not null and dc.expires_at <= now() then
      raise exception 'This voucher has expired.' using errcode = '22023';
    end if;
    if dc.treatment is not null and dc.treatment <> p_treatment then
      raise exception 'This voucher is only valid for % massages.', dc.treatment using errcode = '22023';
    end if;
    if dc.max_uses is not null then
      select count(*)::integer into v_uses
      from public.appointments
      where discount_code = dc.code and status = 'confirmed';
      if v_uses >= dc.max_uses then
        raise exception 'This voucher has reached its usage limit.' using errcode = '22023';
      end if;
    end if;
    if dc.max_uses_per_client is not null and p_phone is not null and length(trim(p_phone)) > 0 then
      v_phone := public.normalize_phone(p_phone);
      if length(v_phone) between 8 and 15 then
        select count(*)::integer into v_client_uses
        from public.appointments a
        join public.clients c on c.id = a.client_id
        where a.discount_code = dc.code
          and a.status = 'confirmed'
          and c.phone = v_phone;
        if v_client_uses >= dc.max_uses_per_client then
          raise exception 'You have already used this voucher the maximum number of times.' using errcode = '22023';
        end if;
      end if;
    end if;
    v_percent := dc.percent_off;
  end if;
  return jsonb_build_object(
    'original_price', v_price,
    'price', round(v_price * (100 - v_percent) / 100.0)::integer,
    'discount_code', v_code,
    'discount_percent', v_percent
  );
end;
$$;
revoke all on function public.quote_booking(text, text, text) from public;
grant execute on function public.quote_booking(text, text, text) to anon, authenticated, service_role;

-- Update create_booking to lock the voucher row and enforce expiry/treatment/usage limits atomically.
create or replace function public.create_booking(
  p_slot_id uuid,
  p_treatment text,
  p_name text,
  p_email text,
  p_phone text,
  p_intake_notes text,
  p_body_parts text,
  p_consent boolean,
  p_request_id uuid,
  p_discount_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.slots;
  a public.appointments;
  c_id uuid;
  v_email text;
  v_phone text;
  q jsonb;
  v_code text;
begin
  if p_request_id is null or p_slot_id is null or p_treatment is null or p_treatment not in ('relaxation', 'remedial') or p_consent is distinct from true then
    raise exception 'Invalid booking details' using errcode = '22023';
  end if;
  if p_name is null or length(trim(p_name)) not between 2 and 100
     or p_email is null or length(p_email) > 254 or trim(p_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or p_phone is null or length(p_phone) > 30 or p_phone !~ '^[+0-9 ().-]+$' then
    raise exception 'Invalid contact details' using errcode = '22023';
  end if;
  v_email := lower(trim(p_email));
  v_phone := public.normalize_phone(p_phone);
  if length(v_phone) not between 8 and 15 then
    raise exception 'Invalid phone number' using errcode = '22023';
  end if;
  if length(coalesce(p_intake_notes, '')) > 2000
     or length(coalesce(p_body_parts, '')) > 1000
     or (p_treatment = 'remedial' and length(trim(coalesce(p_body_parts, ''))) = 0) then
    raise exception 'Invalid massage details' using errcode = '22023';
  end if;
  v_code := nullif(upper(trim(coalesce(p_discount_code, ''))), '');
  -- Lock idempotent retries even when they attempt different slots concurrently.
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into a from public.appointments where request_id = p_request_id;
  if found then
    if a.discount_code is distinct from v_code
       or a.slot_id <> p_slot_id
       or a.treatment <> p_treatment
       or not exists(select 1 from public.clients c where c.id = a.client_id and c.phone = v_phone) then
      raise exception 'Request already used' using errcode = '22023';
    end if;
    if a.status <> 'confirmed' then
      raise exception 'This booking has been cancelled' using errcode = '22023';
    end if;
    select * into s from public.slots where id = a.slot_id;
  else
    -- Lock the voucher row so concurrent bookings cannot exceed max_uses or max_uses_per_client.
    if v_code is not null then
      perform 1 from public.discount_codes where code = v_code for update;
    end if;
    q := public.quote_booking(p_treatment, v_code, v_phone);
    select * into s from public.slots where id = p_slot_id for update;
    if not found or not s.active or s.starts_at <= now()
       or exists(select 1 from public.appointments where slot_id = p_slot_id and status = 'confirmed') then
      raise exception 'Slot unavailable' using errcode = 'P0002';
    end if;
    insert into public.clients(name, email, phone) values(trim(p_name), v_email, v_phone)
      on conflict(phone) do nothing;
    select id into c_id from public.clients where phone = v_phone;
    -- Never overwrite an existing client's name or private notes from a public form.
    insert into public.appointments(
      request_id, slot_id, client_id, treatment, price,
      intake_notes, body_parts, original_price, discount_code, discount_percent
    )
    values(
      p_request_id, p_slot_id, c_id, p_treatment, (q->>'price')::integer,
      trim(coalesce(p_intake_notes, '')),
      case p_treatment when 'remedial' then trim(p_body_parts) else '' end,
      (q->>'original_price')::integer, v_code, (q->>'discount_percent')::integer
    )
    returning * into a;
  end if;
  return jsonb_build_object(
    'reference', a.reference,
    'treatment', a.treatment,
    'price', a.price,
    'original_price', a.original_price,
    'discount_code', a.discount_code,
    'discount_percent', a.discount_percent,
    'starts_at', s.starts_at,
    'ends_at', s.ends_at
  );
end;
$$;
revoke all on function public.create_booking(uuid, text, text, text, text, text, text, boolean, uuid, text) from public, anon, authenticated;
grant execute on function public.create_booking(uuid, text, text, text, text, text, text, boolean, uuid, text) to service_role;

-- Admin-only voucher create/update and delete RPCs.
create function public.save_voucher(
  p_code text,
  p_percent_off integer,
  p_active boolean default true,
  p_expires_at timestamptz default null,
  p_max_uses integer default null,
  p_max_uses_per_client integer default null,
  p_treatment text default null,
  p_note text default '',
  p_is_new boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_treatment text := nullif(trim(coalesce(p_treatment, '')), '');
  v_note text := trim(coalesce(p_note, ''));
  dc public.discount_codes;
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if length(v_code) not between 1 and 40 or v_code ~ '[[:space:]]' then
    raise exception 'Enter a voucher code up to 40 characters without spaces.' using errcode = '22023';
  end if;
  if p_percent_off is null or p_percent_off not between 1 and 100 then
    raise exception 'Discount percentage must be between 1 and 100.' using errcode = '22023';
  end if;
  if p_max_uses is not null and p_max_uses < 1 then
    raise exception 'Total uses must be at least 1.' using errcode = '22023';
  end if;
  if p_max_uses_per_client is not null and p_max_uses_per_client < 1 then
    raise exception 'Uses per person must be at least 1.' using errcode = '22023';
  end if;
  if v_treatment is not null and v_treatment not in ('relaxation', 'remedial') then
    raise exception 'Invalid massage type.' using errcode = '22023';
  end if;
  if length(v_note) > 500 then
    raise exception 'Note must be 500 characters or fewer.' using errcode = '22023';
  end if;

  if p_is_new then
    if exists(select 1 from public.discount_codes where code = v_code) then
      raise exception 'A voucher with that code already exists.' using errcode = '23505';
    end if;
    insert into public.discount_codes(code, percent_off, active, expires_at, max_uses, max_uses_per_client, treatment, note)
    values(v_code, p_percent_off, coalesce(p_active, true), p_expires_at, p_max_uses, p_max_uses_per_client, v_treatment, v_note)
    returning * into dc;
  else
    update public.discount_codes
    set percent_off = p_percent_off,
        active = coalesce(p_active, true),
        expires_at = p_expires_at,
        max_uses = p_max_uses,
        max_uses_per_client = p_max_uses_per_client,
        treatment = v_treatment,
        note = v_note
    where code = v_code
    returning * into dc;
    if not found then
      raise exception 'Voucher not found.' using errcode = 'P0002';
    end if;
  end if;

  return to_jsonb(dc);
end;
$$;

create function public.delete_voucher(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  delete from public.discount_codes where code = v_code;
  if not found then
    raise exception 'Voucher not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- Admin-only client profile deletion (removes client and their appointments).
create function public.delete_client(p_client_id uuid, p_reopen boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  perform 1 from public.clients where id = p_client_id for update;
  if not found then
    raise exception 'Client not found.' using errcode = 'P0002';
  end if;
  perform 1 from public.slots
  where id in (select slot_id from public.appointments where client_id = p_client_id)
  for update;
  if not coalesce(p_reopen, false) then
    update public.slots
    set active = false
    where id in (
      select slot_id
      from public.appointments
      where client_id = p_client_id and status = 'confirmed'
    )
    and starts_at > now();
  end if;
  delete from public.appointments where client_id = p_client_id;
  delete from public.clients where id = p_client_id;
end;
$$;

revoke all on function
  public.save_voucher(text, integer, boolean, timestamptz, integer, integer, text, text, boolean),
  public.delete_voucher(text),
  public.delete_client(uuid, boolean)
from public, anon;

grant execute on function
  public.save_voucher(text, integer, boolean, timestamptz, integer, integer, text, text, boolean),
  public.delete_voucher(text),
  public.delete_client(uuid, boolean)
to authenticated;
