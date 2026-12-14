import type { AdminAnalyticsData } from "@/components/analytics/analytics-utils";
import { formatBdt, formatCount } from "@/components/analytics/analytics-utils";
import { Badge } from "@/components/ui/badge";
import { AlertIcon } from "@/components/ui/icons";

interface ReconciliationIndicator {
  label: string;
  count: number;
  amount: number | null;
  hint: string;
}

export interface AnalyticsReconciliationProps {
  indicators: AdminAnalyticsData["paymentReconciliation"];
}

export function AnalyticsReconciliation({ indicators }: AnalyticsReconciliationProps) {
  const items: ReconciliationIndicator[] = [
    {
      label: "Paid but unapplied",
      count: indicators.paidButUnappliedCount,
      amount: indicators.paidButUnappliedAmount,
      hint: "PAID captures that have not been applied to their booking yet.",
    },
    {
      label: "Review required",
      count: indicators.reviewRequiredCount,
      amount: indicators.reviewRequiredAmount,
      hint: "Payments flagged by the gateway or rules for manual review.",
    },
    {
      label: "Captured but not PAID",
      count: indicators.capturedButNotPaidCount,
      amount: indicators.capturedButNotPaidAmount,
      hint: "Capture evidence exists, but the payment did not reach PAID.",
    },
    {
      label: "Payment-review bookings",
      count: indicators.paymentReviewBookingCount,
      amount: null,
      hint: "Bookings parked in PAYMENT_REVIEW for manual reconciliation.",
    },
  ];

  const hasIndicators = items.some((item) => item.count > 0);

  return (
    <section
      aria-labelledby="analytics-reconciliation-heading"
      className="rounded-xl border border-white/10 bg-slate-900/60 p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2
            id="analytics-reconciliation-heading"
            className="text-sm font-semibold text-white"
          >
            Payment reconciliation
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Operational signals for captured money that may need manual attention.
            They are not separate revenue.
          </p>
        </div>
        <Badge tone={hasIndicators ? "amber" : "green"}>
          {hasIndicators ? "Review" : "No indicators"}
        </Badge>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-lg border border-white/10 bg-slate-950/30 p-4"
          >
            <p className="text-xs font-medium text-slate-400">{item.label}</p>
            <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
              {formatCount(item.count)}
            </p>
            {item.amount !== null ? (
              <p className="mt-0.5 text-xs font-medium text-amber-200 tabular-nums">
                {formatBdt(item.amount)}
              </p>
            ) : (
              <p className="mt-0.5 text-xs font-medium text-slate-400">bookings</p>
            )}
            <p className="mt-2 text-[11px] leading-5 text-slate-400">{item.hint}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-xs leading-5 text-amber-200">
        <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <span className="font-semibold">These indicators can overlap.</span> A
          payment may appear in more than one queue. PAID amounts are already
          included in gross paid, while captured-but-not-PAID money is not. Never
          add these counts or amounts together, and do not treat them as additional
          revenue.
        </p>
      </div>
    </section>
  );
}
