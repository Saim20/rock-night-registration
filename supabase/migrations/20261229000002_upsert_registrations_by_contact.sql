-- Automatically update an existing registration when the same email or phone registers again with new info
create or replace function private.handle_registration_upsert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm text := lower(trim(new.contact));
  v_existing public.registrations%rowtype;
begin
  select *
  into v_existing
  from public.registrations
  where contact_normalized = v_norm
  limit 1;

  if found then
    if (
      v_existing.full_name is distinct from trim(new.full_name)
      or v_existing.batch_number is distinct from trim(new.batch_number)
      or v_existing.facebook_url is distinct from trim(new.facebook_url)
      or v_existing.contact is distinct from trim(new.contact)
    ) then
      update public.registrations
      set
        full_name = trim(new.full_name),
        contact = trim(new.contact),
        batch_number = trim(new.batch_number),
        facebook_url = trim(new.facebook_url),
        added_to_fb_group = case
          when v_existing.facebook_url is distinct from trim(new.facebook_url) then false
          else v_existing.added_to_fb_group
        end
      where id = v_existing.id;
    end if;

    return null;
  end if;

  new.full_name := trim(new.full_name);
  new.contact := trim(new.contact);
  new.batch_number := trim(new.batch_number);
  new.facebook_url := trim(new.facebook_url);
  return new;
end;
$$;

revoke all on function private.handle_registration_upsert() from public, anon, authenticated;

drop trigger if exists registrations_handle_upsert on public.registrations;
create trigger registrations_handle_upsert
  before insert on public.registrations
  for each row execute function private.handle_registration_upsert();
