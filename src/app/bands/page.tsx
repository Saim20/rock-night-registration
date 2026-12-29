import { getSiteBootstrapData } from "@/lib/data";
import { BandCarousel } from "@/components/BandCarousel";

export const dynamic = "force-dynamic";

export default async function BandsPage() {
  const { bands } = await getSiteBootstrapData();
  return <BandCarousel bands={bands} />;
}
