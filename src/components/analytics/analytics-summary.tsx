import type { AdminAnalyticsData } from "@/components/analytics/analytics-utils";
import { formatBdt, formatCount } from "@/components/analytics/analytics-utils";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

type CardTone = "blue" | "emerald" | "amber" | "red" | "slate";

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
  red: {
    card: "border-red-500/20 bg-red-500/[0.03]",
    accent: "bg-red-500/70",
    value: "text-red-200",
  },
  slate: {
    card: "border-white/10 bg-slate-900/60",
    accent: "bg-slate-500/60",
    value: "text-slate-100",
  },
};

interface MetricCardProps {
  label: string;
  value: string;
  hint: string;
  tone?: CardTone;
  tag?: { label: string; tone: BadgeTone };
}

function MetricCard({ label, value, hint, tone = "blue", tag }: MetricCardProps) {
  const styles = TONES[tone];

  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-xl border p-4",
        styles.card,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-0.5", styles.accent)}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-slate-400">{label}</p>
        {tag ? <Badge tone={tag.tone}>{tag.label}</Badge> : null}
      </div>
      <p
        className={cn(
          "mt-2 break-words text-2xl font-semibold tracking-tight tabular-nums",
          styles.value,
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-slate-400">{hint}</p>
    </article>
  );
}

export interface AnalyticsSummaryProps {
  summary: AdminAnalyticsData["summary"];
  refundSummary: AdminAnalyticsData["refundSummary"];
}

export function AnalyticsSummary({ summary, refundSummary }: AnalyticsSummaryProps) {
  return (
    <section aria-labelledby="analytics-summary-heading" className="space-y-3">
      <div>
        <h2
          id="analytics-summary-heading"
          className="text-sm font-semibold uppercase tracking-wider text-slate-400"
        >
          Executive summary
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Server-calculated values for the applied scope. Counts and BDT amounts
          measure different things and are not interchangeable.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Total valid bookings"
          value={formatCount(summary.totalValidBookings)}
          hint="Completed or legacy bookings; HOLDING and RECOVERING are excluded."
          tone="blue"
        />
        <MetricCard
          label="Confirmed bookings"
          value={formatCount(summary.confirmedBookings)}
          hint="Bookings currently in CONFIRMED or COMPLETED status."
          tone="blue"
        />
        <MetricCard
          label="Traveller-journeys"
          value={formatCount(summary.travellerJourneys)}
          hint="Passengers across valid bookings — not unique people."
          tone="slate"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Gross paid amount"
          value={formatBdt(summary.grossPaidAmount)}
          hint="PAID payments, including captures not yet applied to a booking."
          tone="blue"
          tag={{ label: "Actual cash", tone: "blue" }}
        />
        <MetricCard
          label="Net collected amount"
          value={formatBdt(summary.netCollectedAmount)}
          hint="Collected money remaining after processed refunds."
          tone="emerald"
          tag={{ label: "Collected", tone: "green" }}
        />
        <MetricCard
          label="Pending payment amount"
          value={formatBdt(summary.pendingPaymentAmount)}
          hint="Valid, unexpired PENDING bookings without a PAID payment."
          tone="amber"
          tag={{ label: "Not collected", tone: "amber" }}
        />
        <MetricCard
          label="Processed refund amount"
          value={formatBdt(summary.processedRefundAmount)}
          hint={`${formatCount(refundSummary.processedCount)} refunds reached PROCESSED.`}
          tone="slate"
          tag={{ label: "Refunded", tone: "slate" }}
        />
        <MetricCard
          label="Approved refund liability"
          value={formatBdt(summary.approvedRefundLiability)}
          hint={`${formatCount(refundSummary.approvedCount)} approved refunds awaiting processing. Not collected money.`}
          tone="amber"
          tag={{ label: "Liability", tone: "amber" }}
        />
        <MetricCard
          label="Failed payment attempts"
          value={formatCount(summary.failedPaymentAttempts)}
          hint="Payment attempts with FAILED status."
          tone="red"
          tag={{ label: "Risk", tone: "red" }}
        />
      </div>

      <p className="rounded-lg border border-white/10 bg-slate-900/40 px-4 py-3 text-xs leading-5 text-slate-400">
        <span className="font-medium text-slate-300">Money interpretation:</span>{" "}
        Net collected is gross paid minus processed refunds. Approved refund
        liability is an outstanding obligation and is not part of net collected.
        Pending payment amounts are not collected money.
      </p>
    </section>
  );
}
