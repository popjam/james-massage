-- The remedial history form was removed from the admin. Drop what it left behind.
-- Stops without changing anything if a saved form still holds data, so none is lost.
do $$
begin
  if exists (select 1 from public.appointments where remedial_form is not null)
     or exists (select 1 from public.clients where history_profile <> '{}'::jsonb) then
    raise exception 'Saved history forms exist. Export them before removing the columns.';
  end if;
end;
$$;

drop trigger client_profile_revision on public.clients;
drop function public.bump_client_profile_revision();
drop function public.save_remedial_history(uuid, jsonb, text, integer, integer, boolean);

alter table public.clients
  drop column history_profile,
  drop column profile_revision;

alter table public.appointments
  drop column remedial_form,
  drop column form_revision,
  drop column form_updated_at;
