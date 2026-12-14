import { redirect } from "next/navigation";
import { ROLES } from "@/config/roles.config";
import { getCurrentUser } from "@/lib/session";
import { PassengerAnalyticsDashboard } from "@/components/analytics/passenger-analytics-dashboard";

export const instant = false;

export default async function PassengerAnalyticsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent("/dashboard/analytics")}`);
  }
  // Analytics for a passenger's own account only; staff use the admin workspace.
  if (user.role !== ROLES.PASSENGER) redirect("/admin");

  return <PassengerAnalyticsDashboard userName={user.name} />;
}
