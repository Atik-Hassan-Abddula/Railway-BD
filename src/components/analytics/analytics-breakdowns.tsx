import { AnalyticsEmptyState } from "@/components/analytics/analytics-states";
import {
  bookingStatusTone,
  formatBdt,
  formatCount,
  formatStatusLabel,
  paymentStatusTone,
  statusColor,
} from "@/components/analytics/analytics-utils";
import type { BookingStatus } from "@/constants/booking-status";
import type { PaymentStatus } from "@/constants/payment-status";
import { Badge } from "@/components/ui/badge";

export interface BreakdownRow {
  key: string;
  label: string;
  count: number;
  secondary: number;
  amount: number;
}

export interface BreakdownPanelProps {
  title: string;
  description: string;
  rows: BreakdownRow[];
  secondaryLabel: string;
  emptyMessage: string;
  barClassName: string;
}

export function BreakdownPanel({
  title,
  description,
  rows,
  secondaryLabel,
  emptyMessage,
  barClassName,
}: BreakdownPanelProps) {
  const maxCount = Math.max(1, ...rows.map((row) => row.count));

  return (
    <article className="flex h-full flex-col rounded-xl border border-white/10 bg-slate-900/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        {rows.length > 0 ? <Badge tone="blue">Top {rows.length}</Badge> : null}
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 flex-1">
          <AnalyticsEmptyState message={emptyMessage} />
        </div>
      ) : (
        <ol className="mt-5 space-y-4">
          {rows.map((row) => {
            const width = Math.max(0, Math.min(100, (row.count / maxCount) * 100));
            return (
              <li key={row.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate text-sm font-medium text-slate-200">
                    {row.label || "Unassigned"}
                  </p>
                  <p className="shrink-0 text-sm font-semibold text-white tabular-nums">
                    {formatCount(row.count)}
                  </p>
                </div>
                <div
                  className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full rounded-full ${barClassName}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                  <span>
                    {formatCount(row.secondary)} {secondaryLabel}
                  </span>
                  <span className="tabular-nums">{formatBdt(row.amount)}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <p className="mt-4 border-t border-white/5 pt-3 text-[11px] leading-5 text-slate-400">
        Booking value is the sum of booking totals in this breakdown, not collected
        revenue.
      </p>
    </article>
  );
}

export interface StatusBreakdownRow {
  status: string;
  count: number;
  amount: number;
}

export interface StatusBreakdownPanelProps {
  title: string;
  description: string;
  kind: "booking" | "payment";
  rows: StatusBreakdownRow[];
  emptyMessage: string;
}

const DONUT_SIZE = 132;
const DONUT_STROKE = 16;
const DONUT_RADIUS = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_CENTER = DONUT_SIZE / 2;

export function StatusBreakdownPanel({
  title,
  description,
  kind,
  rows,
  emptyMessage,
}: StatusBreakdownPanelProps) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const unit = kind === "booking" ? "bookings" : "payments";
  const shares = rows.map((row) => (total > 0 ? (row.count / total) * 100 : 0));
  const segments = rows.map((row, index) => ({
    row,
    share: shares[index],
    offset: shares.slice(0, index).reduce((sum, share) => sum + share, 0),
  }));

  return (
    <article className="flex h-full flex-col rounded-xl border border-white/10 bg-slate-900/60 p-5">
      <div>
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="mt-1 text-xs text-slate-400">{description}</p>
      </div>

      {rows.length === 0 ? (
        <div className="mt-4 flex-1">
          <AnalyticsEmptyState message={emptyMessage} />
        </div>
      ) : (
        <>
          <p className="sr-only">
            Total {formatCount(total)} {unit} across {rows.length} statuses.
          </p>
          <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative shrink-0">
              <svg
                width={DONUT_SIZE}
                height={DONUT_SIZE}
                viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}
                aria-hidden="true"
              >
                <circle
                  cx={DONUT_CENTER}
                  cy={DONUT_CENTER}
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-500/20"
                  strokeWidth={DONUT_STROKE}
                />
                {segments.map(({ row, share, offset }) => (
                  <circle
                    key={row.status}
                    cx={DONUT_CENTER}
                    cy={DONUT_CENTER}
                    r={DONUT_RADIUS}
                    fill="none"
                    stroke={statusColor(row.status)}
                    strokeWidth={DONUT_STROKE}
                    pathLength={100}
                    strokeDasharray={`${share} ${100 - share}`}
                    strokeDashoffset={-offset}
                    transform={`rotate(-90 ${DONUT_CENTER} ${DONUT_CENTER})`}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-semibold text-white tabular-nums">
                  {formatCount(total)}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  {unit}
                </span>
              </div>
            </div>

            <ul className="w-full min-w-0 space-y-2.5">
              {rows.map((row) => (
                <li
                  key={row.status}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: statusColor(row.status) }}
                    />
                    <Badge
                      tone={
                        kind === "booking"
                          ? bookingStatusTone(row.status as BookingStatus)
                          : paymentStatusTone(row.status as PaymentStatus)
                      }
                    >
                      {formatStatusLabel(row.status)}
                    </Badge>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold text-slate-100 tabular-nums">
                      {formatCount(row.count)}
                    </span>
                    <span className="block text-[10px] text-slate-400 tabular-nums">
                      {formatBdt(row.amount)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <p className="mt-4 border-t border-white/5 pt-3 text-[11px] leading-5 text-slate-400">
        {kind === "booking"
          ? "Booking value is the sum of booking totals by current status; it is not collected revenue."
          : "Payment value sums attempts by status. Only PAID amounts contribute to gross paid revenue."}
      </p>
    </article>
  );
}
