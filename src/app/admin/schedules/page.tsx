import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { ScheduleManagement } from "@/components/schedules/schedule-management";

export const instant = false;

export default async function SchedulesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!hasPermission(user.role, PERMISSIONS.SCHEDULE_MANAGE)) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Access denied</h1>
        <p className="mt-1 text-sm text-slate-400">
          You do not have permission to manage schedules.
        </p>
      </section>
    );
  }

  return <ScheduleManagement />;
}
