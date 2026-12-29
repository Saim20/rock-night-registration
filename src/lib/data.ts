import { createClient } from "@/lib/supabase/server";
import type {
  AttendanceRollcall,
  Band,
  BandWithSongs,
  PlaylistSubmission,
  RecentCheckin,
  SiteSettings,
  Song,
  SongWithBand,
  StudentSongRequest,
} from "@/lib/supabase/database.types";

export async function getSiteBootstrapData(): Promise<{
  settings: SiteSettings | null;
  bands: BandWithSongs[];
  songs: SongWithBand[];
  defaultSong: SongWithBand | null;
  rollcall: AttendanceRollcall[];
  recentCheckins: RecentCheckin[];
  playlist: PlaylistSubmission[];
  studentRequests: StudentSongRequest[];
}> {
  const supabase = await createClient();

  const [
    settingsRes,
    bandsRes,
    songsRes,
    rollcallRes,
    checkinsRes,
    playlistRes,
    studentReqRes,
  ] = await Promise.all([
    supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
    supabase
      .from("bands")
      .select("*")
      .eq("is_visible", true)
      .order("display_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("songs")
      .select("*")
      .order("track_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("attendance_rollcall")
      .select("*")
      .order("batch_number", { ascending: true }),
    supabase
      .from("recent_checkins")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("playlist_submissions")
      .select("*")
      .eq("is_approved", true)
      .order("upvotes", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("student_song_requests")
      .select("*")
      .eq("is_approved", true)
      .order("upvotes", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const rawBands: Band[] = bandsRes.data ?? [];
  const rawSongs: Song[] = songsRes.data ?? [];
  const bandMap = new Map<number, Band>(rawBands.map((b) => [b.id, b]));

  const bands: BandWithSongs[] = rawBands.map((band) => ({
    ...band,
    songs: rawSongs.filter((s) => s.band_id === band.id),
  }));

  const songs: SongWithBand[] = rawSongs
    .map((song) => {
      const band = bandMap.get(song.band_id);
      if (!band) return null;
      return {
        ...song,
        band: {
          id: band.id,
          slug: band.slug,
          name: band.name,
          genre: band.genre,
          accent_color: band.accent_color,
          stage_slot: band.stage_slot,
          image_url: band.image_url,
        },
      };
    })
    .filter((s): s is SongWithBand => s !== null);

  const settings = settingsRes.data ?? null;
  const defaultSong =
    songs.find((s) => s.id === settings?.default_song_id) ?? songs[0] ?? null;

  return {
    settings,
    bands,
    songs,
    defaultSong,
    rollcall: rollcallRes.data ?? [],
    recentCheckins: checkinsRes.data ?? [],
    playlist: playlistRes.data ?? [],
    studentRequests: studentReqRes.data ?? [],
  };
}

export async function getBandBySlug(slug: string): Promise<BandWithSongs | null> {
  const supabase = await createClient();
  const { data: band } = await supabase
    .from("bands")
    .select("*")
    .eq("slug", slug)
    .eq("is_visible", true)
    .maybeSingle();

  if (!band) return null;

  const { data: songs } = await supabase
    .from("songs")
    .select("*")
    .eq("band_id", band.id)
    .order("track_order", { ascending: true })
    .order("id", { ascending: true });

  return {
    ...band,
    songs: songs ?? [],
  };
}

export async function getSongBySlug(slug: string): Promise<{
  song: SongWithBand;
  band: Band;
  bandSongs: Song[];
  isDefaultSong: boolean;
} | null> {
  const supabase = await createClient();
  const { data: song } = await supabase
    .from("songs")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();

  if (!song) return null;

  const [bandRes, bandSongsRes, settingsRes] = await Promise.all([
    supabase
      .from("bands")
      .select("*")
      .eq("id", song.band_id)
      .eq("is_visible", true)
      .maybeSingle(),
    supabase
      .from("songs")
      .select("*")
      .eq("band_id", song.band_id)
      .order("track_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("site_settings")
      .select("default_song_id")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (!bandRes.data) return null;
  const band = bandRes.data;

  return {
    song: {
      ...song,
      band: {
        id: band.id,
        slug: band.slug,
        name: band.name,
        genre: band.genre,
        accent_color: band.accent_color,
        stage_slot: band.stage_slot,
        image_url: band.image_url,
      },
    },
    band,
    bandSongs: bandSongsRes.data ?? [],
    isDefaultSong: settingsRes.data?.default_song_id === song.id,
  };
}
