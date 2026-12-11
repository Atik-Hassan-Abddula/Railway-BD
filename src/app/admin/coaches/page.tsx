import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { GLOBAL_ROLES } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { CoachManagement } from "@/components/coaches/coach-management";
import { COACH_TYPES } from "@/validations/coach.schema";

export const instant = false;

export default async function CoachesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  if (!hasPermission(user.role, PERMISSIONS.COACH_READ)) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Access denied</h1>
        <p className="mt-1 text-sm text-slate-400">
          You do not have permission to view coaches.
        </p>
      </section>
    );
  }

  // Coach mutations are global fleet operations in the backend guard.
  const canManage =
    GLOBAL_ROLES.includes(user.role) &&
    hasPermission(user.role, PERMISSIONS.COACH_MANAGE);

  return (
    <CoachManagement
      coachTypes={[...COACH_TYPES]}
      canManage={canManage}
      canGenerateSeats={hasPermission(user.role, PERMISSIONS.SEAT_MANAGE)}
    />
  );
}
