import { redirect } from "next/navigation";
import { ROLES } from "@/config/roles.config";
import { getCurrentUser } from "@/lib/session";
import { PassengerDashboard } from "@/components/dashboard/passenger-dashboard";

export const instant = false;

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent("/dashboard")}`);
  }
  // Staff have their own workspace; this dashboard is passenger-facing.
  if (user.role !== ROLES.PASSENGER) redirect("/admin");

  return <PassengerDashboard user={{ name: user.name, email: user.email }} />;
}
