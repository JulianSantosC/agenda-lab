import { ActivityView } from "./activity-view";

export default async function ActivityPage({ params }: {
  params: Promise<{ laboratoryId: string; activityId: string }>;
}) {
  return <ActivityView {...await params} />;
}
