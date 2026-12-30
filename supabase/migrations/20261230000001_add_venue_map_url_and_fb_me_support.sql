-- Add optional Google Maps venue URL to site_settings and accept fb.me share links on registrations

alter table public.site_settings
  add column if not exists venue_map_url text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'site_settings_venue_map_url_check'
      and conrelid = 'public.site_settings'::regclass
  ) then
    alter table public.site_settings
      add constraint site_settings_venue_map_url_check
      check (venue_map_url is null or venue_map_url = '' or venue_map_url ~* '^https?://.+');
  end if;
end $$;

alter table public.registrations
  drop constraint if exists registrations_facebook_url_check;

alter table public.registrations
  add constraint registrations_facebook_url_check
  check (facebook_url ~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)/.+');

drop policy if exists "Visitors can register without an account" on public.registrations;
create policy "Visitors can register without an account"
  on public.registrations for insert
  to anon, authenticated
  with check (
    char_length(trim(full_name)) >= 2
    and char_length(trim(contact)) >= 5
    and batch_number ~ '^BBA [1-9][0-9]{0,2}$'
    and roll_number is not null
    and roll_number between 1 and 99999
    and facebook_url ~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)/.+$'
    and added_to_fb_group = false
  );
