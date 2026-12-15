import { redirect } from "next/navigation";
import { GLOBAL_ROLES } from "@/config/roles.config";
import { PERMISSIONS } from "@/config/permissions.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { PassengerManagement } from "@/components/passengers/passenger-management";

export const instant = false;

export default async function PassengersPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const allowed = hasPermission(user.role, PERMISSIONS.USER_MANAGE) && GLOBAL_ROLES.includes(user.role);
  if (!allowed) {
    return (
      <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
        <h1 className="text-lg font-semibold text-white">Access denied</h1>
        <p className="mt-1 text-sm text-slate-400">
          You do not have permission to manage passengers.
        </p>
      </section>
    );
  }

  return <PassengerManagement />;
}
