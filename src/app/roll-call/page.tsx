import { getSiteBootstrapData } from "@/lib/data";
import { BatchRollCall } from "@/components/BatchRollCall";

export const dynamic = "force-dynamic";

export default async function RollCallPage({
  searchParams,
}: {
  searchParams: Promise<{ update?: string }>;
}) {
  const [{ settings, rollcall, recentCheckins }, resolvedParams] =
    await Promise.all([getSiteBootstrapData(), searchParams]);

  return (
    <BatchRollCall
      initialRollcall={rollcall}
      initialRecentCheckins={recentCheckins}
      facebookGroupName={
        settings?.facebook_group_name ??
        "IBA DU Rock Night 2027 — Official Private Group"
      }
      facebookGroupUrl={
        settings?.facebook_group_url ??
        "https://www.facebook.com/groups/iba-du-rock-night-2027"
      }
      venue={settings?.venue ?? "IBA Courtyard & Auditorium, University of Dhaka"}
      venueMapUrl={settings?.venue_map_url ?? null}
      initialUpdateMode={resolvedParams?.update === "1"}
    />
  );
}
