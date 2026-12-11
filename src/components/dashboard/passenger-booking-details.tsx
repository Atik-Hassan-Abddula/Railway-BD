"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { BookingRecord } from "@/types/booking.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

function statusTone(status: string): BadgeTone {
  if (status === "CONFIRMED") return "green";
  if (status === "PENDING" || status === "PAYMENT_REVIEW") return "amber";
  if (status === "CANCELLED" || status === "EXPIRED") return "red";
  return "slate";
}

function asDateKey(value: unknown): string {
  if (!value) return "—";
  const raw = value instanceof Date ? value.toISOString() : String(value);
  return raw.slice(0, 10);
}

export function PassengerBookingDetails({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<BookingRecord>(`/api/v1/bookings?id=${bookingId}&details=true`)
      .then((result) => {
        if (ignore) return;
        setBooking(result.data);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push(
            `/login?next=${encodeURIComponent(`/dashboard/bookings/${bookingId}`)}`,
          );
          return;
        }
        setError(caught instanceof Error ? caught.message : "Could not load this booking.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [bookingId, reloadToken, router]);

  async function cancelBooking() {
    if (!booking) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await apiClient.patch<BookingRecord>(`/api/v1/bookings?id=${bookingId}`, {
        reason: "Cancelled by passenger",
      });
      setCancelOpen(false);
      setLoading(true);
      setReloadToken((token) => token + 1);
    } catch (caught) {
      setCancelError(caught instanceof Error ? caught.message : "Could not cancel the booking.");
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
        Loading booking…
      </p>
    );
  }

  if (error || !booking) {
    return (
      <div className="space-y-3">
        <Alert variant="error">{error ?? "This booking could not be found."}</Alert>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setReloadToken((token) => token + 1);
            }}
          >
            Try again
          </Button>
          <Link
            href="/dashboard"
            className="inline-flex h-8 items-center rounded-lg border border-white/10 px-3 text-xs text-slate-200 hover:bg-white/5"
          >
            ← My bookings
          </Link>
        </div>
      </div>
    );
  }

  const cancellable = booking.status === "PENDING" && booking.paymentStatus !== "PAID";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/dashboard" className="text-xs text-blue-400 hover:text-blue-300">
            ← My bookings
          </Link>
          <h1 className="mt-1 font-mono text-2xl font-semibold text-white">
            {booking.reference}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Journey {asDateKey(booking.journeyDate)} · created{" "}
            {booking.createdAt ? formatScheduleDateTime(booking.createdAt) : "—"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone={statusTone(booking.status)}>{booking.status}</Badge>
          <Badge tone={booking.paymentStatus === "PAID" ? "green" : "slate"}>
            Payment {booking.paymentStatus}
          </Badge>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Train</p>
          <p className="mt-1 font-semibold text-white">
            {booking.train?.name ?? "—"}{" "}
            {booking.train?.code ? (
              <span className="font-mono text-xs text-blue-300">{booking.train.code}</span>
            ) : null}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Route</p>
          <p className="mt-1 text-sm text-slate-200">{booking.route?.name ?? "—"}</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Boarding</p>
          <p className="mt-1 text-sm text-slate-200">
            {booking.fromStation?.name ?? "—"}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-500">Destination</p>
          <p className="mt-1 text-sm text-slate-200">{booking.toStation?.name ?? "—"}</p>
        </div>
      </div>

      <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5">
        <h2 className="text-base font-semibold text-white">Journey</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Departure</dt>
            <dd className="text-slate-200">
              {booking.journey?.departureAt
                ? formatScheduleDateTime(booking.journey.departureAt)
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Arrival</dt>
            <dd className="text-slate-200">
              {booking.journey?.arrivalAt
                ? formatScheduleDateTime(booking.journey.arrivalAt)
                : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Hold expires</dt>
            <dd className="text-slate-200">
              {booking.expiresAt ? formatScheduleDateTime(String(booking.expiresAt)) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Total amount</dt>
            <dd className="font-semibold text-white">BDT {booking.totalAmount}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5">
        <h2 className="text-base font-semibold text-white">
          Passengers and seats
          {booking.passengerCount !== undefined ? (
            <span className="ml-2 text-xs font-normal text-slate-400">
              {booking.passengerCount} passenger{booking.passengerCount === 1 ? "" : "s"}
            </span>
          ) : null}
        </h2>
        {booking.seatAssignments && booking.seatAssignments.length > 0 ? (
          <ul className="mt-3 divide-y divide-white/5">
            {booking.seatAssignments.map((seat) => (
              <li
                key={seat.seatId}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <span className="text-slate-200">
                  {seat.passengerName ?? "Passenger"} · {seat.coachCode ?? "Coach"}{" "}
                  {seat.seatNumber ?? seat.seatId}
                </span>
                <span className="text-xs text-slate-400">
                  {seat.coachType?.replaceAll("_", " ") ?? ""} · {seat.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-400">No seat assignments recorded.</p>
        )}
      </section>

      <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-5">
        <h2 className="text-base font-semibold text-white">Contact</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Name</dt>
            <dd className="text-slate-200">{booking.contactName ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone</dt>
            <dd className="text-slate-200">{booking.contactPhone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="text-slate-200">{booking.contactEmail ?? "—"}</dd>
          </div>
        </dl>
      </section>

      {cancelError ? <Alert variant="error">{cancelError}</Alert> : null}

      {cancellable ? (
        <Button variant="danger" onClick={() => setCancelOpen(true)}>
          Cancel booking
        </Button>
      ) : booking.status === "PENDING" ? (
        <p className="text-xs text-slate-500">
          This booking can no longer be cancelled online in its current state.
        </p>
      ) : null}

      <ConfirmDialog
        open={cancelOpen}
        title="Cancel this booking?"
        description={
          <p>
            Seat holds will be released. This cannot be undone. Paid bookings cannot
            be cancelled here.
          </p>
        }
        confirmLabel="Cancel booking"
        loading={cancelling}
        error={cancelError}
        onConfirm={() => void cancelBooking()}
        onClose={() => setCancelOpen(false)}
      />
    </div>
  );
}
