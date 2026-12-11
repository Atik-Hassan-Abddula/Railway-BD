import Link from "next/link";
import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { ROLES } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { bookingRepository } from "@/repositories/booking.repository";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { stationRepository } from "@/repositories/station.repository";
import { trainRepository } from "@/repositories/train.repository";
import { userRepository } from "@/repositories/user.repository";

export const instant = false;

interface SystemOverview {
  trains: number;
  stations: number;
  routes: number;
  schedules: number;
  bookings: number;
  inventory: number;
  users: number;
  paymentReview: number;
}

/** Real collection totals for the Super Admin overview. */
async function loadOverview(): Promise<SystemOverview> {
  const page = { page: 1, limit: 1 };
  const [
    trains,
    stations,
    routes,
    schedules,
    bookings,
    inventory,
    users,
    paymentReview,
  ] = await Promise.all([
    trainRepository.list(page),
    stationRepository.list(page),
    routeRepository.list(page),
    scheduleRepository.list(page),
    bookingRepository.list(page),
    journeyInventoryRepository.list(page),
    userRepository.list(page),
    bookingRepository.list({ ...page, status: "PAYMENT_REVIEW" }),
  ]);

  return {
    trains: trains.meta.total,
    stations: stations.meta.total,
    routes: routes.meta.total,
    schedules: schedules.meta.total,
    bookings: bookings.meta.total,
    inventory: inventory.meta.total,
    users: users.meta.total,
    paymentReview: paymentReview.meta.total,
  };
}

export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const overview = user.role === ROLES.SUPER_ADMIN ? await loadOverview() : null;
  const overviewItems = overview
    ? [
        ["Trains", overview.trains],
        ["Stations", overview.stations],
        ["Routes", overview.routes],
        ["Schedules", overview.schedules],
        ["Bookings", overview.bookings],
        ["Inventory records", overview.inventory],
        ["User profiles", overview.users],
      ] as const
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">Welcome back, {user.name}.</p>
      </div>

      {overview ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              System overview
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Live totals from the railway database.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {overviewItems.map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-white/10 bg-slate-900/60 p-4"
              >
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-semibold text-white">{value}</p>
              </div>
            ))}
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
              <p className="text-xs text-amber-300/80">Bookings needing payment review</p>
              <p className="mt-1 text-2xl font-semibold text-amber-200">
                {overview.paymentReview}
              </p>
            </div>
          </div>
        </section>
      ) : null}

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

        {hasPermission(user.role, PERMISSIONS.COACH_READ) ? (
          <Link
            href="/admin/coaches"
            className="group rounded-xl border border-white/10 bg-slate-900/60 p-5 transition-colors hover:border-blue-500/30 hover:bg-slate-900"
          >
            <h2 className="text-sm font-semibold text-white">Coach management</h2>
            <p className="mt-1 text-sm text-slate-400">
              Configure coaches, seat capacity, activation and seat generation.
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
            Additional operational modules will appear here as they are rolled out.
          </p>
        </div>
      </div>
    </div>
  );
}
