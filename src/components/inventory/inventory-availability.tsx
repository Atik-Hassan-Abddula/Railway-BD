import type { InventoryAvailabilitySummary } from "@/types/journey-inventory.types";
import { describeAvailability } from "@/components/inventory/inventory-utils";
import { Alert } from "@/components/ui/alert";

export interface InventoryAvailabilityPanelProps {
  summary: InventoryAvailabilitySummary | null;
  loading: boolean;
  error: string | null;
}

export function InventoryAvailabilityPanel({
  summary,
  loading,
  error,
}: InventoryAvailabilityPanelProps) {
  if (loading) {
    return <p className="py-6 text-center text-sm text-slate-400">Loading availability…</p>;
  }

  if (error) return <Alert variant="error">{error}</Alert>;

  if (!summary) return null;

  return (
    <div className="space-y-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        {describeAvailability(summary).map((row) => (
          <div
            key={row.label}
            className="rounded-lg border border-white/10 bg-slate-950/40 p-3"
          >
            <dt className="text-xs text-slate-500">{row.label}</dt>
            <dd className="mt-1 text-sm font-semibold text-white">{row.value}</dd>
            {row.hint ? (
              <p className="mt-1 text-xs leading-5 text-slate-500">{row.hint}</p>
            ) : null}
          </div>
        ))}
      </dl>

      <p className="text-xs text-slate-500">Journey date: {summary.journeyDate}</p>
    </div>
  );
}
