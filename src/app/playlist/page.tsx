import { getSiteBootstrapData } from "@/lib/data";
import { PlaylistWall } from "@/components/PlaylistWall";

export const dynamic = "force-dynamic";

export default async function PlaylistPage() {
  const { playlist } = await getSiteBootstrapData();
  return <PlaylistWall initialItems={playlist} />;
}
