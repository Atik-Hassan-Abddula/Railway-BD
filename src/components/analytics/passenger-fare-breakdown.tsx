import { formatBdt } from "@/components/analytics/analytics-utils";
import type { BookingRecord } from "@/types/booking.types";

function stationLabel(
  station: BookingRecord["fromStation"],
  fallback: string,
): string {
  if (!station) return fallback;
  return station.code ? `${station.name} (${station.code})` : station.name;
}

/**
 * Read-only presentation of the immutable fare snapshot returned by the
 * ownership-checked booking details endpoint. VAT is stored as a rate, so no
 * VAT amount is derived here and no current fare rules are applied.
 */
export function PassengerFareBreakdown({ booking }: { booking: BookingRecord }) {
  const hasFareLines = Boolean(booking.fareSnapshot?.length);

  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-slate-950/40 p-3 sm:p-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
        Stations and stored fare
      </h4>

      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-100">
        <span className="font-medium">
          {stationLabel(booking.fromStation, "Origin unavailable")}
        </span>
        <span aria-hidden="true" className="text-slate-500">
          →
        </span>
        <span className="sr-only">to</span>
        <span className="font-medium">
          {stationLabel(booking.toStation, "Destination unavailable")}
        </span>
      </p>

      {booking.train || booking.route ? (
        <p className="mt-1 text-xs text-slate-400">
          {booking.train ? (
            <>
              {booking.train.name}
              {booking.train.code ? (
                <span className="ml-1 font-mono text-[11px] text-blue-300">
                  {booking.train.code}
                </span>
              ) : null}
            </>
          ) : null}
          {booking.train && booking.route ? " · " : null}
          {booking.route ? booking.route.name : null}
        </p>
      ) : null}

      <h5 className="mt-4 text-xs font-semibold text-slate-300">
        Per-seat fare snapshot
      </h5>

      {hasFareLines ? (
        <>
          <ul className="mt-2 space-y-3">
            {booking.fareSnapshot?.map((line, index) => {
              const seat = booking.seatAssignments?.find(
                (assignment) => assignment.seatId === line.seatId,
              );

              return (
                <li
                  key={`${line.seatId}-${index}`}
                  className="rounded-lg border border-white/10 bg-slate-900/60 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-slate-200">
                      {line.coachCode ?? seat?.coachCode ?? "Coach"} · seat{" "}
                      {seat?.seatNumber ?? line.seatId}
                      {seat?.passengerName ? (
                        <span className="text-slate-400"> · {seat.passengerName}</span>
                      ) : null}
                    </p>
                    <p className="font-semibold text-white tabular-nums">
                      {formatBdt(line.perSeatAmount)}
                    </p>
                  </div>

                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs text-slate-400 sm:grid-cols-2">
                    <div className="flex justify-between gap-2">
                      <dt>Base fare</dt>
                      <dd className="text-slate-200 tabular-nums">
                        {formatBdt(line.baseAmount)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Reservation charge</dt>
                      <dd className="text-slate-200 tabular-nums">
                        {formatBdt(line.reservationCharge)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>VAT rate</dt>
                      <dd className="text-slate-200 tabular-nums">
                        {line.vatPercent}%
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Schedule multiplier</dt>
                      <dd className="text-slate-200 tabular-nums">
                        {line.multiplier}×
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Fare source</dt>
                      <dd className="text-slate-200">
                        {line.fareSource === "COACH_BASE_FARE"
                          ? "Coach base fare"
                          : "Fare rule"}
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-sm">
            <span className="text-slate-400">Booking total (stored)</span>
            <span className="text-base font-semibold text-white tabular-nums">
              {formatBdt(booking.totalAmount)}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-5 text-slate-400">
            Captured when the booking was created; never recalculated from current
            fare rules. The snapshot stores VAT as a rate, not a separate VAT
            amount.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-400">
            Per-seat fare details were not recorded for this booking.
          </p>
          <div className="mt-2 flex items-center justify-between rounded-lg bg-slate-900/60 px-3 py-2 text-sm">
            <span className="text-slate-400">Stored booking total</span>
            <span className="font-semibold text-white tabular-nums">
              {formatBdt(booking.totalAmount)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
