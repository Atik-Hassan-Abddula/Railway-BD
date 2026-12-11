import { redirect } from "next/navigation";
import { ROLES } from "@/config/roles.config";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { PassengerDashboard } from "@/components/dashboard/passenger-dashboard";

export const instant = false;

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent("/dashboard")}`);
  }
  // Staff have their own workspace; this dashboard is passenger-facing.
  if (user.role !== ROLES.PASSENGER) redirect("/admin");

  return (
    <PublicShell footer={false}>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-5xl">
          <PassengerDashboard user={{ name: user.name, email: user.email }} />
        </div>
      </main>
    </PublicShell>
  );
}
