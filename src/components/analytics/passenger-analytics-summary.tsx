import type { PassengerAnalyticsData } from "@/components/analytics/passenger-analytics-utils";
import {
  formatBdt,
  formatCount,
} from "@/components/analytics/analytics-utils";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

type CardTone = "blue" | "emerald" | "amber" | "slate";

const TONES: Record<CardTone, { card: string; accent: string; value: string }> = {
  blue: {
    card: "border-white/10 bg-slate-900/60",
    accent: "bg-blue-500/70",
    value: "text-white",
  },
  emerald: {
    card: "border-emerald-500/25 bg-emerald-500/[0.04]",
    accent: "bg-emerald-400/80",
    value: "text-emerald-200",
  },
  amber: {
    card: "border-amber-500/25 bg-amber-500/[0.04]",
    accent: "bg-amber-400/80",
    value: "text-amber-200",
  },
  slate: {
    card: "border-white/10 bg-slate-900/60",
    accent: "bg-slate-500/60",
    value: "text-slate-100",
  },
};

interface PassengerMetricProps {
  label: string;
  value: string;
  hint: string;
  tone?: CardTone;
  tag?: { label: string; tone: BadgeTone };
}

function PassengerMetric({
  label,
  value,
  hint,
  tone = "blue",
  tag,
}: PassengerMetricProps) {
  const styles = TONES[tone];

  return (
    <div className={cn("relative overflow-hidden rounded-xl border p-4", styles.card)}>
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-0.5", styles.accent)}
      />
      <dt className="flex items-start justify-between gap-2 text-xs font-medium text-slate-400">
        <span>{label}</span>
        {tag ? <Badge tone={tag.tone}>{tag.label}</Badge> : null}
      </dt>
      <dd>
        <span
          className={cn(
            "mt-2 block break-words text-2xl font-semibold tracking-tight tabular-nums",
            styles.value,
          )}
        >
          {value}
        </span>
        <span className="mt-1 block text-[11px] leading-5 text-slate-400">
          {hint}
        </span>
      </dd>
    </div>
  );
}

export function PassengerAnalyticsSummary({
  summary,
}: {
  summary: PassengerAnalyticsData["summary"];
}) {
  return (
    <section aria-labelledby="passenger-summary-heading" className="space-y-3">
      <div>
        <h2
          id="passenger-summary-heading"
          className="text-sm font-semibold uppercase tracking-wider text-slate-400"
        >
          Your account at a glance
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Server-calculated totals for your own bookings, payments and refunds.
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <PassengerMetric
          label="Total bookings"
          value={formatCount(summary.ownBookings)}
          hint="Valid bookings on your account."
        />
        <PassengerMetric
          label="Traveller-journeys"
          value={formatCount(summary.ownTravellerJourneys)}
          hint="Passengers across your bookings — not unique people."
          tone="slate"
        />
        <PassengerMetric
          label="Total booking value"
          value={formatBdt(summary.ownBookingValue)}
          hint="Stored value of your valid bookings. This is not the amount paid."
          tag={{ label: "Not paid", tone: "slate" }}
        />
        <PassengerMetric
          label="Total paid amount"
          value={formatBdt(summary.ownPaidAmount)}
          hint="PAID payments on your account, including captures still being applied."
          tone="emerald"
          tag={{ label: "Paid", tone: "green" }}
        />
        <PassengerMetric
          label="Pending payment amount"
          value={formatBdt(summary.ownPendingPayment)}
          hint="Valid pending bookings without a PAID payment."
          tone="amber"
          tag={{ label: "Not paid", tone: "amber" }}
        />
        <PassengerMetric
          label="Processed refund amount"
          value={formatBdt(summary.ownProcessedRefunds)}
          hint={`${formatCount(summary.ownProcessedRefundCount)} refund${
            summary.ownProcessedRefundCount === 1 ? "" : "s"
          } reached PROCESSED.`}
          tone="slate"
          tag={{ label: "Refunded", tone: "slate" }}
        />
        <PassengerMetric
          label="Approved refund liability"
          value={formatBdt(summary.ownApprovedRefundLiability)}
          hint={`${formatCount(summary.ownApprovedRefundCount)} approved refund${
            summary.ownApprovedRefundCount === 1 ? "" : "s"
          } awaiting processing. Not deducted from paid.`}
          tone="amber"
          tag={{ label: "Liability", tone: "amber" }}
        />
        <PassengerMetric
          label="Net spend"
          value={formatBdt(summary.ownNetSpend)}
          hint="Total paid minus processed refunds. Approved refund liability is not deducted."
          tone="emerald"
          tag={{ label: "After refunds", tone: "green" }}
        />
      </dl>

      <p className="rounded-lg border border-white/10 bg-slate-900/40 px-4 py-3 text-xs leading-5 text-slate-400">
        <span className="font-medium text-slate-200">Money interpretation:</span>{" "}
        Total booking value is not money paid. Net spend is total paid minus
        processed refunds; approved refund liability is a separate outstanding
        obligation and is never added to or subtracted from net spend here.
        Pending payment amounts are not collected money.
      </p>
    </section>
  );
}
