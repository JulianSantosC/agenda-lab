import { ActivityView } from "../activity-view";

export const dynamic = "force-dynamic";

export default async function AvailabilityPage({ params }: {
  params: Promise<{ laboratoryId: string; activityId: string }>;
}) {
  const today = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(new Date());
  return <ActivityView {...await params} today={today} />;
}
