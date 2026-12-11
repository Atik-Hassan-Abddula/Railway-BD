import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/config/permissions.config";
import { hasPermission } from "@/lib/permissions";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { BookingFlow } from "@/components/booking/booking-flow";
import { objectIdSchema } from "@/validations/common.schema";

export const instant = false;

export const metadata: Metadata = { title: "Book a ticket" };

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ scheduleId: string }>;
  searchParams: Promise<{
    journeyDate?: string;
    fromStationId?: string;
    toStationId?: string;
  }>;
}) {
  const { scheduleId } = await params;
  const query = await searchParams;

  const returnParams = new URLSearchParams();
  if (query.journeyDate) returnParams.set("journeyDate", query.journeyDate);
  if (query.fromStationId) returnParams.set("fromStationId", query.fromStationId);
  if (query.toStationId) returnParams.set("toStationId", query.toStationId);
  const returnPath = `/book/${scheduleId}${returnParams.size ? `?${returnParams.toString()}` : ""}`;

  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnPath)}`);

  const validId = objectIdSchema.safeParse(scheduleId).success;
  const canBook = hasPermission(user.role, PERMISSIONS.BOOKING_CREATE);

  return (
    <PublicShell footer={false}>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-4xl">
          {!canBook ? (
            <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
              <h1 className="text-lg font-semibold text-white">Access denied</h1>
              <p className="mt-1 text-sm text-slate-400">
                Your role does not allow creating bookings.
              </p>
            </section>
          ) : validId ? (
            <BookingFlow
              scheduleId={scheduleId}
              initial={{
                journeyDate: query.journeyDate,
                fromStationId: query.fromStationId,
                toStationId: query.toStationId,
              }}
            />
          ) : (
            <p className="text-sm text-slate-400">This train id is not valid.</p>
          )}
        </div>
      </main>
    </PublicShell>
  );
}
