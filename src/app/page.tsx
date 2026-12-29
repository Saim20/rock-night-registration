import { getSiteBootstrapData } from "@/lib/data";
import { JoinQuest } from "@/components/JoinQuest";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { settings, rollcall } = await getSiteBootstrapData();
  const totalGoing = rollcall.reduce((acc, r) => acc + r.attendee_count, 0);

  return (
    <JoinQuest
      eventName={settings?.event_name ?? "Rock Night 2027"}
      eventSubtitle={
        settings?.event_subtitle?.trim() ||
        "Close the slides, bring your batch, and come lose your voice with us."
      }
      eventDate={settings?.event_date ?? "2027-02-19T18:30:00+06:00"}
      venue={settings?.venue ?? "IBA Courtyard & Auditorium, University of Dhaka"}
      facebookGroupName={
        settings?.facebook_group_name ??
        "IBA DU Rock Night 2027 — Official Private Group"
      }
      facebookGroupUrl={
        settings?.facebook_group_url ??
        "https://www.facebook.com/groups/iba-du-rock-night-2027"
      }
      initialTotalGoing={totalGoing}
    />
  );
}
