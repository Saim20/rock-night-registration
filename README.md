# Rock Night 2027 — IBA, University of Dhaka

Official registration, lineup, song showcase, community playlist, and organizer control panel for **Rock Night 2027** (IBA BBA students, University of Dhaka), built with **Next.js 16 (App Router + TypeScript)** and **Supabase**.

## Features

- **Frictionless Student RSVP (No Account Required)**: Students simply enter their **Name**, **Email or Phone**, **IBA Batch Number**, and **Facebook Profile Link** (so organizers can invite/approve them into the private Facebook Group). After registering, they get a warm confirmation with a direct link to the private Facebook group.
- **Privacy-Safe Live Attendance & Batch Roll Call**: Trigger-maintained public summary tables show total confirmed attendees, batch turnout bars, and first-name-only check-ins while keeping emails, phone numbers, and Facebook links strictly locked behind admin-only RLS.
- **3 Performing Bands + Artist Info + Dedicated Song Pages**:
  - `/bands` — Full 3-band lineup overview
  - `/bands/[slug]` — Dedicated artist bio, genre, stage slot, band members, social links, and song catalog
  - `/songs/[slug]` — Dedicated song pages with lyrics, story/liner notes, BPM, key, and instant playback
- **Persistent Global Audio Player (Admin-Controlled Default Song)**: Plays the admin-selected default track across every page. Supports both real uploaded MP3/audio files (via Supabase Storage or URL) and a built-in Web Audio API rock riff synth preview when MP3 files aren't uploaded yet.
- **IBA Rock Night 2027 Playlist & Hype Shoutout Wall**: Each student can submit **1 song** to the official IBA playlist + leave a shoutout and upvote other picks.
- **Interactive Stage Effects**: Live countdown timer, Web Audio overdriven power-chord Guitar Amp & Shred widget, Stage Lights toggle, and floating Lighters Up mode.
- **Organizer Admin Panel (`/admin`)**:
  - Switch the site's **default playing song** from any of the 3 bands in 1 click
  - Edit event name, date/time (updates countdown), venue, and **Private Facebook Group URL**
  - View all registrants, click straight to their Facebook profiles, track "Added to FB Group" status, and export CSV
  - Edit all 3 bands, members, photos, and song pages (including MP3 uploads to Supabase Storage)
  - Moderate and copy the IBA community playlist tracklist

## Getting Started

1. Ensure `.env.local` has your Supabase URL and Publishable Key (already configured for project `moojqfxnwjaknvhygsbd`):
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://moojqfxnwjaknvhygsbd.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
2. Run locally:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` (and `/admin` for the organizer control room).

## Adding Additional Organizer Admins

Sign up another organizer in Supabase Auth (Dashboard -> Authentication -> Users) and run:
```sql
insert into private.admin_users (user_id, email)
select id, email from auth.users where email = 'co-organizer@example.com'
on conflict (user_id) do nothing;
```
