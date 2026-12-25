create function public.rename_client(p_client_id uuid, p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if not public.is_admin() then
    raise exception 'Not authorised' using errcode = '42501';
  end if;
  if length(v_name) not between 2 and 100 then
    raise exception 'A name needs 2 to 100 characters.' using errcode = '22023';
  end if;
  update public.clients set name = v_name where id = p_client_id;
  if not found then
    raise exception 'Client not found.' using errcode = 'P0002';
  end if;
  return v_name;
end;
$$;

revoke all on function public.rename_client(uuid, text) from public, anon;
grant execute on function public.rename_client(uuid, text) to authenticated;
