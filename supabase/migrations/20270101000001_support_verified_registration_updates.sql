-- Allow verified students to update their own registration (including changing phone/email
-- and keeping their existing Facebook profile link when left blank) via transient lookup columns,
-- matching the existing no-public-SECURITY-DEFINER trigger architecture.

alter table public.registrations
  add column if not exists previous_roll_lookup integer,
  add column if not exists previous_contact_lookup text;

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
  v_prev_roll integer := new.previous_roll_lookup;
  v_prev_contact text := private.normalize_contact(coalesce(new.previous_contact_lookup, ''));
  v_existing public.registrations%rowtype;
  v_by_contact public.registrations%rowtype;
  v_by_roll public.registrations%rowtype;
  v_found_contact boolean := false;
  v_found_roll boolean := false;
  v_effective_fb text;
begin
  -- Wipe transient lookup columns immediately so they are never persisted
  new.previous_roll_lookup := null;
  new.previous_contact_lookup := null;

  if char_length(v_name) < 2 then
    raise exception 'INVALID_NAME: Enter your full name (at least 2 characters).';
  end if;

  if v_batch = '' then
    raise exception 'INVALID_BATCH: Select a valid IBA BBA batch.';
  end if;

  if v_roll is null or v_roll < 1 or v_roll > 99999 then
    raise exception 'INVALID_ROLL: Roll number must be a positive number (e.g. 1, 15, 112).';
  end if;

  if v_norm = '' or char_length(v_norm) < 5 then
    raise exception 'INVALID_CONTACT: Enter a valid mobile number or email address.';
  end if;

  -- Branch 1: Verified self-update from an existing check-in session
  if v_prev_roll is not null and v_prev_contact <> '' then
    select *
    into v_existing
    from public.registrations
    where roll_number = v_prev_roll
      and (
        contact_normalized = v_prev_contact
        or private.normalize_contact(contact) = v_prev_contact
      )
    limit 1;

    if not found then
      raise exception 'NOT_REGISTERED: Could not verify your previous check-in. Please register again.';
    end if;

    -- Ensure the new contact does not belong to a different registration
    if exists (
      select 1
      from public.registrations r
      where r.id <> v_existing.id
        and (
          r.contact_normalized = v_norm
          or private.normalize_contact(r.contact) = v_norm
        )
    ) then
      raise exception 'CONTACT_TAKEN: This phone number or email is already used by another registration.';
    end if;

    -- Ensure the new (batch, roll) does not belong to a different registration
    if exists (
      select 1
      from public.registrations r
      where r.id <> v_existing.id
        and r.batch_number = v_batch
        and r.roll_number = v_roll
    ) then
      raise exception 'ROLL_TAKEN: % Roll % is already registered by another student.', v_batch, v_roll;
    end if;

    if v_fb = '' then
      v_effective_fb := v_existing.facebook_url;
    else
      if v_fb !~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)/.+$' then
        raise exception 'INVALID_FACEBOOK_URL: Paste a valid Facebook profile link.';
      end if;
      v_effective_fb := v_fb;
    end if;

    if (
      v_existing.full_name is distinct from v_name
      or v_existing.contact is distinct from v_norm
      or v_existing.batch_number is distinct from v_batch
      or v_existing.roll_number is distinct from v_roll
      or v_existing.facebook_url is distinct from v_effective_fb
    ) then
      update public.registrations
      set
        full_name = v_name,
        contact = v_norm,
        batch_number = v_batch,
        roll_number = v_roll,
        facebook_url = v_effective_fb,
        added_to_fb_group = case
          when v_existing.facebook_url is distinct from v_effective_fb then false
          else v_existing.added_to_fb_group
        end
      where id = v_existing.id;
    end if;

    return null;
  end if;

  -- Branch 2: New registration (or re-submission with the same phone/email)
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
    raise exception 'ROLL_TAKEN: % Roll % is already registered. If that is you, use the same phone or email you registered with.', v_batch, v_roll;
  end if;

  if v_found_contact then
    if v_fb = '' then
      v_effective_fb := v_by_contact.facebook_url;
    else
      if v_fb !~* '^https?://(www\.|m\.|mbasic\.|web\.)?(facebook\.com|fb\.com|fb\.me)/.+$' then
        raise exception 'INVALID_FACEBOOK_URL: Paste a valid Facebook profile link.';
      end if;
      v_effective_fb := v_fb;
    end if;

    if (
      v_by_contact.full_name is distinct from v_name
      or v_by_contact.batch_number is distinct from v_batch
      or v_by_contact.roll_number is distinct from v_roll
      or v_by_contact.facebook_url is distinct from v_effective_fb
      or v_by_contact.contact is distinct from v_norm
    ) then
      update public.registrations
      set
        full_name = v_name,
        contact = v_norm,
        batch_number = v_batch,
        roll_number = v_roll,
        facebook_url = v_effective_fb,
        added_to_fb_group = case
          when v_by_contact.facebook_url is distinct from v_effective_fb then false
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
      v_hash := null;
      delete from public.registration_identities
      where registration_id = new.id;
    end if;

    update public.student_song_requests
    set requested_by_name = new.full_name,
        requested_by_batch = new.batch_number
    where registration_id = new.id;

    update public.playlist_submissions
    set submitter_name = new.full_name,
        batch_number = new.batch_number,
        submitter_key = coalesce(v_hash, submitter_key)
    where registration_id = new.id;

    return new;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_registration_stats() from public, anon, authenticated;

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
    and previous_roll_lookup is null
    and previous_contact_lookup is null
  );
