import { redirect } from "next/navigation";
import { ROLES } from "@/config/roles.config";
import { getCurrentUser } from "@/lib/session";
import { PublicShell } from "@/components/layout/public-shell";
import { PassengerBookingDetails } from "@/components/dashboard/passenger-booking-details";
import { objectIdSchema } from "@/validations/common.schema";

export const instant = false;

export default async function BookingDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) {
    redirect(
      `/login?next=${encodeURIComponent(`/dashboard/bookings/${id}`)}`,
    );
  }
  if (user.role !== ROLES.PASSENGER) redirect("/admin");

  const validId = objectIdSchema.safeParse(id).success;

  return (
    <PublicShell footer={false}>
      <main className="flex-1 bg-slate-950 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-4xl">
          {validId ? (
            <PassengerBookingDetails bookingId={id} />
          ) : (
            <p className="text-sm text-slate-400">This booking id is not valid.</p>
          )}
        </div>
      </main>
    </PublicShell>
  );
}
