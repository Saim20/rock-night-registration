-- Add Student Stage Song Requests for IBA student performers (with upvotes)
create table if not exists public.student_song_requests (
  id bigint generated always as identity primary key,
  song_title text not null check (char_length(trim(song_title)) between 1 and 120),
  original_artist text not null check (char_length(trim(original_artist)) between 1 and 120),
  requested_by_name text not null check (char_length(trim(requested_by_name)) between 2 and 80),
  requested_by_batch text not null check (char_length(trim(requested_by_batch)) between 1 and 40),
  performer_suggestion text check (performer_suggestion is null or char_length(trim(performer_suggestion)) <= 120),
  vibe_note text check (vibe_note is null or char_length(trim(vibe_note)) <= 180),
  upvotes integer not null default 0 check (upvotes >= 0),
  status text not null default 'open' check (status in ('open', 'shortlisted', 'performed')),
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists student_song_requests_rank_idx
  on public.student_song_requests (is_approved, upvotes desc, created_at desc);

alter table public.student_song_requests enable row level security;
revoke all on table public.student_song_requests from public, anon, authenticated;
grant select, insert on table public.student_song_requests to anon;
grant select, insert, update, delete on table public.student_song_requests to authenticated;
grant usage, select on sequence public.student_song_requests_id_seq to anon, authenticated;

create policy "Anyone can view approved student stage song requests" on public.student_song_requests for select to anon using (is_approved = true);
create policy "Authenticated users view approved or admins view all student requests" on public.student_song_requests for select to authenticated using (is_approved = true or (select private.is_admin()));
create policy "Visitors can submit a student stage song request" on public.student_song_requests for insert to anon, authenticated with check (char_length(trim(song_title)) >= 1 and char_length(trim(original_artist)) >= 1 and char_length(trim(requested_by_name)) >= 2 and char_length(trim(requested_by_batch)) >= 1 and upvotes = 0 and status = 'open' and is_approved = true);
create policy "Admins can update student song requests" on public.student_song_requests for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins can delete student song requests" on public.student_song_requests for delete to authenticated using ((select private.is_admin()));

create table if not exists public.student_song_request_upvotes (
  id bigint generated always as identity primary key,
  request_id bigint not null references public.student_song_requests(id) on delete cascade,
  voter_token text not null check (char_length(voter_token) between 8 and 80),
  created_at timestamptz not null default now(),
  unique (request_id, voter_token)
);

create index if not exists student_song_request_upvotes_request_id_idx on public.student_song_request_upvotes (request_id);
alter table public.student_song_request_upvotes enable row level security;
revoke all on table public.student_song_request_upvotes from public, anon, authenticated;
grant insert on table public.student_song_request_upvotes to anon, authenticated;
grant select, delete on table public.student_song_request_upvotes to authenticated;
grant usage, select on sequence public.student_song_request_upvotes_id_seq to anon, authenticated;

create policy "Visitors can upvote approved student song requests" on public.student_song_request_upvotes for insert to anon, authenticated with check (char_length(voter_token) between 8 and 80 and exists (select 1 from public.student_song_requests sr where sr.id = request_id and sr.is_approved = true));
create policy "Admins can view student request upvotes" on public.student_song_request_upvotes for select to authenticated using ((select private.is_admin()));

create or replace function private.sync_student_request_upvotes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT') then
    update public.student_song_requests set upvotes = upvotes + 1 where id = new.request_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.student_song_requests set upvotes = greatest(upvotes - 1, 0) where id = old.request_id;
    return old;
  end if;
  return null;
end;
$$;

revoke all on function private.sync_student_request_upvotes() from public, anon, authenticated;
create trigger student_song_request_upvotes_sync after insert or delete on public.student_song_request_upvotes for each row execute function private.sync_student_request_upvotes();
