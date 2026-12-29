-- Rock Night 2027 (IBA, University of Dhaka)
-- Full Schema, RLS Policies, Triggers, Storage Bucket, and Seed Data
-- Applied to Supabase project: moojqfxnwjaknvhygsbd

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table if not exists private.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

alter table private.admin_users enable row level security;
revoke all on table private.admin_users from public, anon, authenticated;

create policy "Admins can view own record"
  on private.admin_users for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.bands (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) between 2 and 100),
  tagline text not null check (char_length(trim(tagline)) between 2 and 180),
  genre text not null check (char_length(trim(genre)) between 2 and 80),
  bio text not null check (char_length(trim(bio)) >= 10),
  origin text not null default 'Dhaka, Bangladesh',
  stage_slot text not null default '8:00 PM',
  accent_color text not null default '#ff5a1f',
  image_url text,
  members jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  display_order integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bands_display_order_idx on public.bands (display_order asc, id asc);
create trigger bands_set_updated_at before update on public.bands for each row execute function private.set_updated_at();

alter table public.bands enable row level security;
revoke all on table public.bands from public, anon, authenticated;
grant select on table public.bands to anon;
grant select, insert, update, delete on table public.bands to authenticated;
grant usage, select on sequence public.bands_id_seq to authenticated;

create policy "Anyone can view bands" on public.bands for select to anon, authenticated using (true);
create policy "Admins can insert bands" on public.bands for insert to authenticated with check ((select private.is_admin()));
create policy "Admins can update bands" on public.bands for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can delete bands" on public.bands for delete to authenticated using ((select private.is_admin()));

create table if not exists public.songs (
  id bigint generated always as identity primary key,
  band_id bigint not null references public.bands(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text not null check (char_length(trim(title)) between 1 and 120),
  album text not null default 'Single',
  release_year integer not null default 2026 check (release_year between 1970 and 2100),
  duration_label text not null default '3:45',
  bpm integer not null default 124 check (bpm between 60 and 220),
  musical_key text not null default 'E minor',
  story text not null default '',
  lyrics text not null default '',
  audio_url text check (audio_url is null or audio_url = '' or audio_url ~* '^https?://.+'),
  external_link text check (external_link is null or external_link = '' or external_link ~* '^https?://.+'),
  synth_preset text not null default 'anthem',
  track_order integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists songs_band_id_idx on public.songs (band_id, track_order asc);
create trigger songs_set_updated_at before update on public.songs for each row execute function private.set_updated_at();

alter table public.songs enable row level security;
revoke all on table public.songs from public, anon, authenticated;
grant select on table public.songs to anon;
grant select, insert, update, delete on table public.songs to authenticated;
grant usage, select on sequence public.songs_id_seq to authenticated;

create policy "Anyone can view songs" on public.songs for select to anon, authenticated using (true);
create policy "Admins can insert songs" on public.songs for insert to authenticated with check ((select private.is_admin()));
create policy "Admins can update songs" on public.songs for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can delete songs" on public.songs for delete to authenticated using ((select private.is_admin()));

create table if not exists public.site_settings (
  id integer primary key default 1 check (id = 1),
  event_name text not null default 'Rock Night 2027',
  event_subtitle text not null default 'IBA, University of Dhaka — Annual Undergraduate Rock Night',
  event_date timestamptz not null default '2027-02-19T18:30:00+06:00',
  venue text not null default 'IBA Courtyard & Auditorium, University of Dhaka',
  facebook_group_name text not null default 'IBA DU Rock Night 2027 — Official Private Group',
  facebook_group_url text not null default 'https://www.facebook.com/groups/iba-du-rock-night-2027',
  default_song_id bigint references public.songs(id) on delete set null,
  auto_play_default_song boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists site_settings_default_song_id_idx on public.site_settings (default_song_id);
create trigger site_settings_set_updated_at before update on public.site_settings for each row execute function private.set_updated_at();

alter table public.site_settings enable row level security;
revoke all on table public.site_settings from public, anon, authenticated;
grant select on table public.site_settings to anon;
grant select, update on table public.site_settings to authenticated;

create policy "Anyone can view site settings" on public.site_settings for select to anon, authenticated using (true);
create policy "Admins can update site settings" on public.site_settings for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create table if not exists public.registrations (
  id bigint generated always as identity primary key,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  contact text not null check (char_length(trim(contact)) between 5 and 160),
  contact_normalized text generated always as (lower(trim(contact))) stored,
  batch_number text not null check (char_length(trim(batch_number)) between 1 and 40),
  facebook_url text not null check (facebook_url ~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com)/.+'),
  added_to_fb_group boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists registrations_contact_normalized_uidx on public.registrations (contact_normalized);
create index if not exists registrations_batch_number_idx on public.registrations (batch_number);
create index if not exists registrations_created_at_idx on public.registrations (created_at desc);

alter table public.registrations enable row level security;
revoke all on table public.registrations from public, anon, authenticated;
grant insert on table public.registrations to anon;
grant select, insert, update, delete on table public.registrations to authenticated;
grant usage, select on sequence public.registrations_id_seq to anon, authenticated;

create policy "Visitors can register without an account"
  on public.registrations for insert to anon, authenticated
  with check (
    char_length(trim(full_name)) >= 2
    and char_length(trim(contact)) >= 5
    and char_length(trim(batch_number)) >= 1
    and facebook_url ~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com)/.+$'
    and added_to_fb_group = false
  );

create policy "Admins can view all registrations" on public.registrations for select to authenticated using ((select private.is_admin()));
create policy "Admins can update registrations" on public.registrations for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can delete registrations" on public.registrations for delete to authenticated using ((select private.is_admin()));

create table if not exists public.attendance_rollcall (
  batch_number text primary key,
  attendee_count integer not null default 0 check (attendee_count >= 0),
  updated_at timestamptz not null default now()
);

alter table public.attendance_rollcall enable row level security;
revoke all on table public.attendance_rollcall from public, anon, authenticated;
grant select on table public.attendance_rollcall to anon, authenticated;
create policy "Anyone can view batch turnout roll call" on public.attendance_rollcall for select to anon, authenticated using (true);

create table if not exists public.recent_checkins (
  id bigint generated always as identity primary key,
  registration_id bigint not null unique references public.registrations(id) on delete cascade,
  first_name text not null,
  batch_number text not null,
  created_at timestamptz not null default now()
);

create index if not exists recent_checkins_created_at_idx on public.recent_checkins (created_at desc);
alter table public.recent_checkins enable row level security;
revoke all on table public.recent_checkins from public, anon, authenticated;
grant select on table public.recent_checkins to anon, authenticated;
create policy "Anyone can view first-name recent check-ins" on public.recent_checkins for select to anon, authenticated using (true);

create or replace function private.sync_registration_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT') then
    insert into public.attendance_rollcall (batch_number, attendee_count, updated_at)
    values (new.batch_number, 1, now())
    on conflict (batch_number)
    do update set attendee_count = public.attendance_rollcall.attendee_count + 1, updated_at = now();

    insert into public.recent_checkins (registration_id, first_name, batch_number, created_at)
    values (new.id, split_part(trim(new.full_name), ' ', 1), new.batch_number, new.created_at)
    on conflict (registration_id) do nothing;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.attendance_rollcall set attendee_count = greatest(attendee_count - 1, 0), updated_at = now() where batch_number = old.batch_number;
    delete from public.attendance_rollcall where batch_number = old.batch_number and attendee_count = 0;
    return old;
  elsif (tg_op = 'UPDATE') then
    if (old.batch_number is distinct from new.batch_number) then
      update public.attendance_rollcall set attendee_count = greatest(attendee_count - 1, 0), updated_at = now() where batch_number = old.batch_number;
      delete from public.attendance_rollcall where batch_number = old.batch_number and attendee_count = 0;
      insert into public.attendance_rollcall (batch_number, attendee_count, updated_at)
      values (new.batch_number, 1, now())
      on conflict (batch_number) do update set attendee_count = public.attendance_rollcall.attendee_count + 1, updated_at = now();
    end if;
    update public.recent_checkins set first_name = split_part(trim(new.full_name), ' ', 1), batch_number = new.batch_number where registration_id = new.id;
    return new;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_registration_stats() from public, anon, authenticated;
create trigger registrations_sync_stats after insert or update or delete on public.registrations for each row execute function private.sync_registration_stats();

create table if not exists public.playlist_submissions (
  id bigint generated always as identity primary key,
  submitter_name text not null check (char_length(trim(submitter_name)) between 2 and 80),
  batch_number text not null check (char_length(trim(batch_number)) between 1 and 40),
  submitter_key text check (submitter_key is null or char_length(submitter_key) between 8 and 128),
  song_title text not null check (char_length(trim(song_title)) between 1 and 120),
  artist_name text not null check (char_length(trim(artist_name)) between 1 and 120),
  song_link text check (song_link is null or song_link = '' or song_link ~* '^https?://.+'),
  shoutout text check (shoutout is null or char_length(trim(shoutout)) <= 240),
  upvotes integer not null default 0 check (upvotes >= 0),
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists playlist_submissions_submitter_key_uidx on public.playlist_submissions (submitter_key) where submitter_key is not null;
create index if not exists playlist_submissions_created_at_idx on public.playlist_submissions (created_at desc);
create index if not exists playlist_submissions_approved_idx on public.playlist_submissions (is_approved, upvotes desc, created_at desc);

alter table public.playlist_submissions enable row level security;
revoke all on table public.playlist_submissions from public, anon, authenticated;
grant select, insert on table public.playlist_submissions to anon;
grant select, insert, update, delete on table public.playlist_submissions to authenticated;
grant usage, select on sequence public.playlist_submissions_id_seq to anon, authenticated;

create policy "Anyone can view approved playlist songs and shoutouts" on public.playlist_submissions for select to anon using (is_approved = true);
create policy "Authenticated users view approved or admins view all playlist songs" on public.playlist_submissions for select to authenticated using (is_approved = true or (select private.is_admin()));
create policy "Visitors can submit one song to the IBA playlist" on public.playlist_submissions for insert to anon, authenticated with check (char_length(trim(submitter_name)) >= 2 and char_length(trim(batch_number)) >= 1 and char_length(trim(song_title)) >= 1 and char_length(trim(artist_name)) >= 1 and upvotes = 0 and is_approved = true);
create policy "Admins can update playlist submissions" on public.playlist_submissions for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can delete playlist submissions" on public.playlist_submissions for delete to authenticated using ((select private.is_admin()));

create table if not exists public.playlist_upvotes (
  id bigint generated always as identity primary key,
  submission_id bigint not null references public.playlist_submissions(id) on delete cascade,
  voter_token text not null check (char_length(voter_token) between 8 and 80),
  created_at timestamptz not null default now(),
  unique (submission_id, voter_token)
);

create index if not exists playlist_upvotes_submission_id_idx on public.playlist_upvotes (submission_id);
alter table public.playlist_upvotes enable row level security;
revoke all on table public.playlist_upvotes from public, anon, authenticated;
grant insert on table public.playlist_upvotes to anon, authenticated;
grant select, delete on table public.playlist_upvotes to authenticated;
grant usage, select on sequence public.playlist_upvotes_id_seq to anon, authenticated;

create policy "Visitors can upvote approved playlist songs" on public.playlist_upvotes for insert to anon, authenticated with check (char_length(voter_token) between 8 and 80 and exists (select 1 from public.playlist_submissions ps where ps.id = submission_id and ps.is_approved = true));
create policy "Admins can view playlist upvotes" on public.playlist_upvotes for select to authenticated using ((select private.is_admin()));

create or replace function private.sync_playlist_upvotes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT') then
    update public.playlist_submissions set upvotes = upvotes + 1 where id = new.submission_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.playlist_submissions set upvotes = greatest(upvotes - 1, 0) where id = old.submission_id;
    return old;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_playlist_upvotes() from public, anon, authenticated;
create trigger playlist_upvotes_sync after insert or delete on public.playlist_upvotes for each row execute function private.sync_playlist_upvotes();
