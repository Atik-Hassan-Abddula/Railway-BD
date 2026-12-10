import Link from "next/link";
import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";

export const instant = false;

export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">Welcome back, {user.name}.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {hasPermission(user.role, PERMISSIONS.TRAIN_MANAGE) ? (
          <Link
            href="/admin/trains"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Train management</h2>
            <p className="mt-1 text-sm text-slate-400">
              Create, edit and remove trains in the rolling-stock fleet.
            </p>
            <span className="mt-4 inline-block text-xs font-medium text-blue-400 group-hover:text-blue-300">
              Open →
            </span>
          </Link>
        ) : null}

        {hasPermission(user.role, PERMISSIONS.STATION_MANAGE) ? (
          <Link
            href="/admin/stations"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Station management</h2>
            <p className="mt-1 text-sm text-slate-400">
              Create, edit and remove stations across the railway network.
            </p>
            <span className="mt-4 inline-block text-xs font-medium text-blue-400 group-hover:text-blue-300">
              Open →
            </span>
          </Link>
        ) : null}

        {hasPermission(user.role, PERMISSIONS.ROUTE_MANAGE) ? (
          <Link
            href="/admin/routes"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Route management</h2>
            <p className="mt-1 text-sm text-slate-400">
              Build ordered station stops and maintain route distances.
            </p>
            <span className="mt-4 inline-block text-xs font-medium text-blue-400 group-hover:text-blue-300">
              Open →
            </span>
          </Link>
        ) : null}

        {hasPermission(user.role, PERMISSIONS.SCHEDULE_MANAGE) ? (
          <Link
            href="/admin/schedules"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Schedule management</h2>
            <p className="mt-1 text-sm text-slate-400">
              Publish departures with train, route, fare and status details.
            </p>
            <span className="mt-4 inline-block text-xs font-medium text-blue-400 group-hover:text-blue-300">
              Open →
            </span>
          </Link>
        ) : null}

        {hasPermission(user.role, PERMISSIONS.INVENTORY_READ) ? (
          <Link
            href="/admin/journey-inventory"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Journey inventory</h2>
            <p className="mt-1 text-sm text-slate-400">
              Generate and inspect seat inventory for each scheduled departure.
            </p>
            <span className="mt-4 inline-block text-xs font-medium text-blue-400 group-hover:text-blue-300">
              Open →
            </span>
          </Link>
        ) : null}

        <div className="rounded-xl border border-dashed border-white/10 p-5">
          <h2 className="text-sm font-semibold text-slate-300">More modules coming soon</h2>
          <p className="mt-1 text-sm text-slate-500">
            Coaches and seats will appear here in later phases.
          </p>
        </div>
      </div>
    </div>
  );
}
