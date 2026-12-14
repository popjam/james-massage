-- Minimum booking notice: a slot stops being bookable notice_days × 24 hours before it starts.
alter table public.slots
  add column notice_days smallint not null default 0 check (notice_days between 0 and 14);

create or replace function public.available_slots()
returns table(id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.starts_at, s.ends_at from public.slots s
  where s.active and s.starts_at > now()
    and s.starts_at - s.notice_days * interval '24 hours' > now()
    and not exists(select 1 from public.appointments a where a.slot_id = s.id and a.status = 'confirmed')
  order by s.starts_at;
$$;
revoke all on function public.available_slots() from public;
grant execute on function public.available_slots() to anon, authenticated;

-- Same as 202612060001, plus the notice cutoff for new bookings.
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
    -- clock_timestamp(): a booking that waited on a lock must not slip past the cutoff.
    if not found or not s.active or s.starts_at <= now()
       or s.starts_at - s.notice_days * interval '24 hours' <= clock_timestamp()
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

-- The new trailing parameters have defaults, so calls with the old named arguments still work.
drop function public.add_slots(date, time, integer);
create function public.add_slots(p_date date, p_time time, p_weeks integer default 1, p_notice_days integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare v_series uuid; v_start timestamptz; v_local timestamp; i integer;
begin
  if not public.is_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  if p_date is null or p_time is null or p_weeks is null or p_weeks not between 1 and 104 then raise exception 'Invalid availability' using errcode = '22023'; end if;
  if p_notice_days is null or p_notice_days not between 0 and 14 then raise exception 'Minimum notice must be 0 to 14 days.' using errcode = '22023'; end if;
  if p_weeks > 1 then v_series := gen_random_uuid(); end if;
  for i in 0..p_weeks-1 loop
    v_local := (p_date + i*7) + p_time;
    v_start := v_local at time zone 'Australia/Melbourne';
    if v_start <= now() or (v_start at time zone 'Australia/Melbourne') <> v_local then raise exception 'Invalid local time' using errcode = '22023'; end if;
    insert into public.slots(starts_at, ends_at, series_id, notice_days) values(v_start, v_start + interval '1 hour', v_series, p_notice_days);
  end loop;
end;
$$;

create function public.set_slot_notice(p_slot_id uuid, p_notice_days integer, p_series boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.slots;
begin
  if not public.is_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  if p_notice_days is null or p_notice_days not between 0 and 14 then raise exception 'Minimum notice must be 0 to 14 days.' using errcode = '22023'; end if;
  select * into target from public.slots where id = p_slot_id;
  if not found or not target.active then raise exception 'Slot not found' using errcode = 'P0002'; end if;
  -- Lock in start order, like remove_slots, so the two can't deadlock.
  perform 1 from public.slots
  where id = p_slot_id
     or (coalesce(p_series, false) and target.series_id is not null and series_id = target.series_id
         and active and starts_at >= target.starts_at)
  order by starts_at for update;
  update public.slots set notice_days = p_notice_days
  where id = p_slot_id
     or (coalesce(p_series, false) and target.series_id is not null and series_id = target.series_id
         and active and starts_at >= target.starts_at);
end;
$$;

drop function public.cancel_appointment(uuid, boolean);
create function public.cancel_appointment(p_id uuid, p_reopen boolean default false, p_ignore_notice boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.appointments;
begin
  if not public.is_admin() then raise exception 'Not authorised' using errcode = '42501'; end if;
  select * into a from public.appointments where id = p_id;
  if not found then raise exception 'Appointment not found'; end if;
  perform 1 from public.slots where id = a.slot_id for update;
  select * into a from public.appointments where id = p_id;
  if a.status = 'confirmed' then
    update public.appointments set status = 'cancelled' where id = p_id;
    update public.slots
    set active = coalesce(p_reopen, false),
        notice_days = case when coalesce(p_reopen, false) and coalesce(p_ignore_notice, false) then 0 else notice_days end
    where id = a.slot_id;
  end if;
end;
$$;

revoke all on function
  public.add_slots(date, time, integer, integer),
  public.set_slot_notice(uuid, integer, boolean),
  public.cancel_appointment(uuid, boolean, boolean)
from public, anon;
grant execute on function
  public.add_slots(date, time, integer, integer),
  public.set_slot_notice(uuid, integer, boolean),
  public.cancel_appointment(uuid, boolean, boolean)
to authenticated;
