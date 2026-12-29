-- Add band visibility control and expand Supabase Storage audio upload support
alter table public.bands
  add column if not exists is_visible boolean not null default true;

create index if not exists bands_visible_order_idx
  on public.bands (is_visible, display_order asc, id asc);

drop policy if exists "Anyone can view bands" on public.bands;

create policy "Public can view visible bands"
  on public.bands for select
  to anon
  using (is_visible = true);

create policy "Authenticated view visible bands or admins view all"
  on public.bands for select
  to authenticated
  using (is_visible = true or (select private.is_admin()));

drop policy if exists "Anyone can view songs" on public.songs;

create policy "Public can view songs of visible bands"
  on public.songs for select
  to anon
  using (
    exists (
      select 1 from public.bands b
      where b.id = band_id and b.is_visible = true
    )
  );

create policy "Authenticated view visible band songs or admins view all"
  on public.songs for select
  to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.bands b
      where b.id = band_id and b.is_visible = true
    )
  );

update storage.buckets
set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = array[
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/ogg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/webm',
    'audio/flac',
    'audio/x-flac',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml'
  ]
where id = 'band-media';
