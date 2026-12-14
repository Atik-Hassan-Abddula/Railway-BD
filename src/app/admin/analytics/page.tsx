import { redirect } from "next/navigation";
import { AnalyticsDashboard } from "@/components/analytics/analytics-dashboard";
import { PERMISSIONS } from "@/config/permissions.config";
import { GLOBAL_ROLES } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";

export const instant = false;

export default async function AdminAnalyticsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Mirror the API guard: global role + ANALYTICS_READ_ALL. The admin layout
  // only filters out passengers, so this page must not assume every visitor is
  // authorized to read global financial analytics.
  if (
    !GLOBAL_ROLES.includes(user.role) ||
    !hasPermission(user.role, PERMISSIONS.ANALYTICS_READ_ALL)
  ) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Access denied</h1>
        <p className="mt-1 text-sm text-slate-400">
          You do not have permission to view global analytics.
        </p>
      </section>
    );
  }

  return <AnalyticsDashboard />;
}
