import { createClient } from "@/lib/supabase/server";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();

  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  const email = typeof claims?.email === "string" ? claims.email : null;

  if (!email) {
    return (
      <AdminDashboard
        initialSignedInEmail={null}
        initialIsAdmin={false}
        initialData={null}
      />
    );
  }

  const [settingsRes, bandsRes, songsRes, regsRes, plRes, studentReqRes] =
    await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("bands")
        .select("*")
        .order("display_order", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("songs")
        .select("*")
        .order("band_id", { ascending: true })
        .order("track_order", { ascending: true }),
      supabase
        .from("registrations")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("playlist_submissions")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("student_song_requests")
        .select("*")
        .order("upvotes", { ascending: false })
        .order("created_at", { ascending: false }),
    ]);

  const isAdmin = !regsRes.error;

  return (
    <AdminDashboard
      initialSignedInEmail={email}
      initialIsAdmin={isAdmin}
      initialData={
        isAdmin
          ? {
              settings: settingsRes.data ?? null,
              bands: bandsRes.data ?? [],
              songs: songsRes.data ?? [],
              registrations: regsRes.data ?? [],
              playlist: plRes.data ?? [],
              studentRequests: studentReqRes.data ?? [],
            }
          : null
      }
    />
  );
}
