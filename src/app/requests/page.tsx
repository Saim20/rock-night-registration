import { getSiteBootstrapData } from "@/lib/data";
import { StudentRequestsBoard } from "@/components/StudentRequestsBoard";

export const dynamic = "force-dynamic";

export default async function StudentRequestsPage() {
  const { studentRequests } = await getSiteBootstrapData();
  return <StudentRequestsBoard initialRequests={studentRequests} />;
}
