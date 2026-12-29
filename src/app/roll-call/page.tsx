import { getSiteBootstrapData } from "@/lib/data";
import { BatchRollCall } from "@/components/BatchRollCall";

export const dynamic = "force-dynamic";

export default async function RollCallPage() {
  const { rollcall, recentCheckins } = await getSiteBootstrapData();
  return <BatchRollCall rollcall={rollcall} recentCheckins={recentCheckins} />;
}
