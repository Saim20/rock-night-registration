-- Add numeric roll_number to registrations, enforce single-number BBA batch format,
-- unique (batch_number, roll_number) per registration, and combined (roll_number + contact) login identity.

create or replace function private.normalize_batch_number(raw text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  cleaned text := trim(coalesce(raw, ''));
  m text[];
  batch_num integer;
begin
  if cleaned = '' then
    return '';
  end if;
  m := regexp_match(cleaned, '^(?:bba\s*[-#]?\s*)?0*([1-9][0-9]{0,2})$', 'i');
  if m is null then
    return '';
  end if;
  batch_num := m[1]::integer;
  return 'BBA ' || batch_num::text;
end;
$$;

revoke all on function private.normalize_batch_number(text) from public, anon, authenticated;

create or replace function private.identity_hash(p_roll integer, p_contact text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(
    sha256(
      convert_to(
        p_roll::text || ':' || private.normalize_contact(p_contact),
        'utf8'
      )
    ),
    'hex'
  );
$$;

revoke all on function private.identity_hash(integer, text) from public, anon, authenticated;

alter table public.registrations
  add column if not exists roll_number integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'registrations_roll_number_check'
      and conrelid = 'public.registrations'::regclass
  ) then
    alter table public.registrations
      add constraint registrations_roll_number_check
      check (roll_number is null or roll_number between 1 and 99999);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'registrations_batch_number_format_check'
      and conrelid = 'public.registrations'::regclass
  ) then
    alter table public.registrations
      add constraint registrations_batch_number_format_check
      check (batch_number ~ '^BBA [1-9][0-9]{0,2}$');
  end if;
end $$;

create unique index if not exists registrations_batch_roll_uidx
  on public.registrations (batch_number, roll_number)
  where roll_number is not null;

drop index if exists public.registrations_batch_number_idx;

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
    and facebook_url ~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com)/.+$'
    and added_to_fb_group = false
  );

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'registration_identities'
      and column_name = 'contact_hash'
  ) then
    alter table public.registration_identities
      rename column contact_hash to identity_hash;
  end if;
end $$;

delete from public.registration_identities;

insert into public.registration_identities (identity_hash, registration_id, display_name, batch_number, updated_at)
select
  private.identity_hash(r.roll_number, r.contact),
  r.id,
  r.full_name,
  r.batch_number,
  now()
from public.registrations r
where r.roll_number is not null;

drop policy if exists "Anyone can look up non-PII identity by hashed phone or email" on public.registration_identities;
drop policy if exists "Anyone can look up non-PII identity by hashed roll and contact" on public.registration_identities;
create policy "Anyone can look up non-PII identity by hashed roll and contact"
  on public.registration_identities for select
  to anon, authenticated
  using (true);

create or replace function private.handle_registration_upsert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(new.full_name, ''));
  v_norm text := private.normalize_contact(new.contact);
  v_batch text := private.normalize_batch_number(new.batch_number);
  v_roll integer := new.roll_number;
  v_fb text := trim(coalesce(new.facebook_url, ''));
  v_by_contact public.registrations%rowtype;
  v_by_roll public.registrations%rowtype;
  v_found_contact boolean := false;
  v_found_roll boolean := false;
begin
  if v_batch = '' then
    raise exception 'INVALID_BATCH: Batch number must be a single positive number (e.g. 31, 32, 33).';
  end if;

  if v_roll is null or v_roll < 1 or v_roll > 99999 then
    raise exception 'INVALID_ROLL: Roll number must be a positive number (e.g. 1, 15, 112).';
  end if;

  if v_norm = '' then
    raise exception 'INVALID_CONTACT: Enter a valid mobile number or email address.';
  end if;

  select *
  into v_by_contact
  from public.registrations
  where contact_normalized = v_norm
     or private.normalize_contact(contact) = v_norm
  limit 1;
  v_found_contact := found;

  select *
  into v_by_roll
  from public.registrations
  where batch_number = v_batch
    and roll_number = v_roll
  limit 1;
  v_found_roll := found;

  if v_found_roll and (not v_found_contact or v_by_roll.id <> v_by_contact.id) then
    raise exception 'ROLL_TAKEN: % Roll % is already registered. Use the phone or email you registered with to update your details.', v_batch, v_roll;
  end if;

  if v_found_contact then
    if (
      v_by_contact.full_name is distinct from v_name
      or v_by_contact.batch_number is distinct from v_batch
      or v_by_contact.roll_number is distinct from v_roll
      or v_by_contact.facebook_url is distinct from v_fb
      or v_by_contact.contact is distinct from v_norm
    ) then
      update public.registrations
      set
        full_name = v_name,
        contact = v_norm,
        batch_number = v_batch,
        roll_number = v_roll,
        facebook_url = v_fb,
        added_to_fb_group = case
          when v_by_contact.facebook_url is distinct from v_fb then false
          else v_by_contact.added_to_fb_group
        end
      where id = v_by_contact.id;
    end if;

    return null;
  end if;

  new.full_name := v_name;
  new.contact := v_norm;
  new.batch_number := v_batch;
  new.roll_number := v_roll;
  new.facebook_url := v_fb;
  return new;
end;
$$;

revoke all on function private.handle_registration_upsert() from public, anon, authenticated;

create or replace function private.sync_registration_stats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  if (tg_op = 'INSERT') then
    insert into public.attendance_rollcall (batch_number, attendee_count, updated_at)
    values (new.batch_number, 1, now())
    on conflict (batch_number)
    do update set attendee_count = public.attendance_rollcall.attendee_count + 1, updated_at = now();

    insert into public.recent_checkins (registration_id, first_name, batch_number, created_at)
    values (new.id, split_part(trim(new.full_name), ' ', 1), new.batch_number, new.created_at)
    on conflict (registration_id) do nothing;

    if new.roll_number is not null then
      v_hash := private.identity_hash(new.roll_number, new.contact);
      insert into public.registration_identities (identity_hash, registration_id, display_name, batch_number, updated_at)
      values (v_hash, new.id, new.full_name, new.batch_number, now())
      on conflict (registration_id) do update
      set identity_hash = excluded.identity_hash,
          display_name = excluded.display_name,
          batch_number = excluded.batch_number,
          updated_at = now();
    end if;

    return new;
  elsif (tg_op = 'DELETE') then
    update public.attendance_rollcall
    set attendee_count = greatest(attendee_count - 1, 0), updated_at = now()
    where batch_number = old.batch_number;

    delete from public.attendance_rollcall
    where batch_number = old.batch_number and attendee_count = 0;

    return old;
  elsif (tg_op = 'UPDATE') then
    if (old.batch_number is distinct from new.batch_number) then
      update public.attendance_rollcall
      set attendee_count = greatest(attendee_count - 1, 0), updated_at = now()
      where batch_number = old.batch_number;

      delete from public.attendance_rollcall
      where batch_number = old.batch_number and attendee_count = 0;

      insert into public.attendance_rollcall (batch_number, attendee_count, updated_at)
      values (new.batch_number, 1, now())
      on conflict (batch_number)
      do update set attendee_count = public.attendance_rollcall.attendee_count + 1, updated_at = now();
    end if;

    update public.recent_checkins
    set first_name = split_part(trim(new.full_name), ' ', 1),
        batch_number = new.batch_number
    where registration_id = new.id;

    if new.roll_number is not null then
      v_hash := private.identity_hash(new.roll_number, new.contact);
      insert into public.registration_identities (identity_hash, registration_id, display_name, batch_number, updated_at)
      values (v_hash, new.id, new.full_name, new.batch_number, now())
      on conflict (registration_id) do update
      set identity_hash = excluded.identity_hash,
          display_name = excluded.display_name,
          batch_number = excluded.batch_number,
          updated_at = now();
    else
      delete from public.registration_identities
      where registration_id = new.id;
    end if;

    update public.student_song_requests
    set requested_by_name = new.full_name,
        requested_by_batch = new.batch_number
    where registration_id = new.id;

    update public.playlist_submissions
    set submitter_name = new.full_name,
        batch_number = new.batch_number
    where registration_id = new.id;

    return new;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_registration_stats() from public, anon, authenticated;

alter table public.student_song_requests
  add column if not exists submitter_roll_lookup integer;

alter table public.student_song_request_upvotes
  add column if not exists voter_roll_lookup integer;

alter table public.playlist_submissions
  add column if not exists submitter_roll_lookup integer;

alter table public.playlist_upvotes
  add column if not exists voter_roll_lookup integer;

create or replace function private.attach_registration_to_student_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm text := private.normalize_contact(new.submitter_contact_lookup);
  v_roll integer := new.submitter_roll_lookup;
  v_reg public.registrations%rowtype;
begin
  if v_norm = '' or v_roll is null or v_roll < 1 then
    raise exception 'NOT_REGISTERED: Sign in with your registered roll number and phone or email first.';
  end if;

  select *
  into v_reg
  from public.registrations
  where (contact_normalized = v_norm or private.normalize_contact(contact) = v_norm)
    and roll_number = v_roll
  limit 1;

  if not found then
    raise exception 'NOT_REGISTERED: Please register on the Roll Call page first using this roll number and phone or email.';
  end if;

  new.registration_id := v_reg.id;
  new.requested_by_name := v_reg.full_name;
  new.requested_by_batch := v_reg.batch_number;
  new.submitter_contact_lookup := null;
  new.submitter_roll_lookup := null;
  return new;
end;
$$;

revoke all on function private.attach_registration_to_student_request() from public, anon, authenticated;

create or replace function private.attach_registration_to_student_upvote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm text := private.normalize_contact(new.voter_contact_lookup);
  v_roll integer := new.voter_roll_lookup;
  v_reg public.registrations%rowtype;
begin
  if v_norm = '' or v_roll is null or v_roll < 1 then
    raise exception 'NOT_REGISTERED: Sign in with your registered roll number and phone or email to upvote.';
  end if;

  select *
  into v_reg
  from public.registrations
  where (contact_normalized = v_norm or private.normalize_contact(contact) = v_norm)
    and roll_number = v_roll
  limit 1;

  if not found then
    raise exception 'NOT_REGISTERED: Please register on the Roll Call page first to upvote.';
  end if;

  new.registration_id := v_reg.id;
  new.voter_token := 'registered-user-' || v_reg.id::text;
  new.voter_contact_lookup := null;
  new.voter_roll_lookup := null;
  return new;
end;
$$;

revoke all on function private.attach_registration_to_student_upvote() from public, anon, authenticated;

create or replace function private.attach_registration_to_playlist_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm text := private.normalize_contact(new.submitter_contact_lookup);
  v_roll integer := new.submitter_roll_lookup;
  v_reg public.registrations%rowtype;
begin
  if v_norm = '' or v_roll is null or v_roll < 1 then
    raise exception 'NOT_REGISTERED: Sign in with your registered roll number and phone or email first.';
  end if;

  select *
  into v_reg
  from public.registrations
  where (contact_normalized = v_norm or private.normalize_contact(contact) = v_norm)
    and roll_number = v_roll
  limit 1;

  if not found then
    raise exception 'NOT_REGISTERED: Please register on the Roll Call page first using this roll number and phone or email.';
  end if;

  new.registration_id := v_reg.id;
  new.submitter_name := v_reg.full_name;
  new.batch_number := v_reg.batch_number;
  new.submitter_key := private.identity_hash(v_reg.roll_number, v_reg.contact);
  new.submitter_contact_lookup := null;
  new.submitter_roll_lookup := null;
  return new;
end;
$$;

revoke all on function private.attach_registration_to_playlist_submission() from public, anon, authenticated;

create or replace function private.attach_registration_to_playlist_upvote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_norm text := private.normalize_contact(new.voter_contact_lookup);
  v_roll integer := new.voter_roll_lookup;
  v_reg public.registrations%rowtype;
begin
  if v_norm = '' or v_roll is null or v_roll < 1 then
    raise exception 'NOT_REGISTERED: Sign in with your registered roll number and phone or email to upvote.';
  end if;

  select *
  into v_reg
  from public.registrations
  where (contact_normalized = v_norm or private.normalize_contact(contact) = v_norm)
    and roll_number = v_roll
  limit 1;

  if not found then
    raise exception 'NOT_REGISTERED: Please register on the Roll Call page first to upvote.';
  end if;

  new.registration_id := v_reg.id;
  new.voter_token := 'registered-user-' || v_reg.id::text;
  new.voter_contact_lookup := null;
  new.voter_roll_lookup := null;
  return new;
end;
$$;

revoke all on function private.attach_registration_to_playlist_upvote() from public, anon, authenticated;

drop policy if exists "Registered visitors can submit a student stage song request" on public.student_song_requests;
create policy "Registered visitors can submit a student stage song request"
  on public.student_song_requests for insert
  to anon, authenticated
  with check (
    registration_id is not null
    and submitter_contact_lookup is null
    and submitter_roll_lookup is null
    and char_length(trim(song_title)) >= 1
    and char_length(trim(original_artist)) >= 1
    and upvotes = 0
    and status = 'open'
    and is_approved = true
  );

drop policy if exists "Registered visitors can upvote approved student song requests" on public.student_song_request_upvotes;
create policy "Registered visitors can upvote approved student song requests"
  on public.student_song_request_upvotes for insert
  to anon, authenticated
  with check (
    registration_id is not null
    and voter_contact_lookup is null
    and voter_roll_lookup is null
    and exists (
      select 1
      from public.student_song_requests sr
      where sr.id = student_song_request_upvotes.request_id
        and sr.is_approved = true
    )
  );

drop policy if exists "Registered visitors can submit one song to the IBA playlist" on public.playlist_submissions;
create policy "Registered visitors can submit one song to the IBA playlist"
  on public.playlist_submissions for insert
  to anon, authenticated
  with check (
    registration_id is not null
    and submitter_contact_lookup is null
    and submitter_roll_lookup is null
    and char_length(trim(song_title)) >= 1
    and char_length(trim(artist_name)) >= 1
    and upvotes = 0
    and is_approved = true
  );

drop policy if exists "Registered visitors can upvote approved playlist songs" on public.playlist_upvotes;
create policy "Registered visitors can upvote approved playlist songs"
  on public.playlist_upvotes for insert
  to anon, authenticated
  with check (
    registration_id is not null
    and voter_contact_lookup is null
    and voter_roll_lookup is null
    and exists (
      select 1
      from public.playlist_submissions ps
      where ps.id = playlist_upvotes.submission_id
        and ps.is_approved = true
    )
  );
