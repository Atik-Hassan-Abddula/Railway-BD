"use client";

import type {
  AnalyticsFilterErrors,
  AnalyticsFilters,
} from "@/components/analytics/analytics-utils";
import { hasAnalyticsFilters } from "@/components/analytics/analytics-utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, type SelectOption } from "@/components/ui/select";

export interface AnalyticsFiltersProps {
  values: AnalyticsFilters;
  applied: AnalyticsFilters;
  errors: AnalyticsFilterErrors;
  loading: boolean;
  trainOptions: SelectOption[];
  routeOptions: SelectOption[];
  referencesLoading: boolean;
  referencesError: string | null;
  appliedScope: string;
  onChange: (field: keyof AnalyticsFilters, value: string) => void;
  onApply: () => void;
  onClear: () => void;
  onRetryReferences: () => void;
}

export function AnalyticsFiltersForm({
  values,
  applied,
  errors,
  loading,
  trainOptions,
  routeOptions,
  referencesLoading,
  referencesError,
  appliedScope,
  onChange,
  onApply,
  onClear,
  onRetryReferences,
}: AnalyticsFiltersProps) {
  return (
    <section
      aria-labelledby="analytics-filters-heading"
      className="rounded-xl border border-white/10 bg-slate-900/60 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="analytics-filters-heading"
            className="text-sm font-semibold text-white"
          >
            Report filters
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Dates must be used together and cannot span more than 366 days. Each
            dataset uses its own date: booking creation, journey date, payment
            capture, or refund creation.
          </p>
        </div>
        <p className="max-w-full text-xs text-slate-400 sm:max-w-xs sm:text-right">
          Applied scope:{" "}
          <span className="font-medium text-slate-300">{appliedScope}</span>
        </p>
      </div>

      <form
        className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6"
        onSubmit={(event) => {
          event.preventDefault();
          onApply();
        }}
        aria-busy={loading}
      >
        <Input
          label="From date"
          name="analytics-from"
          type="date"
          value={values.from}
          max={values.to || undefined}
          error={errors.from}
          onChange={(event) => onChange("from", event.target.value)}
        />
        <Input
          label="To date"
          name="analytics-to"
          type="date"
          value={values.to}
          min={values.from || undefined}
          error={errors.to}
          onChange={(event) => onChange("to", event.target.value)}
        />
        <Select
          label="Train"
          name="analytics-train"
          value={values.trainId}
          options={trainOptions}
          placeholder={referencesLoading ? "Loading trains…" : "All trains"}
          disabled={referencesLoading}
          onChange={(event) => onChange("trainId", event.target.value)}
        />
        <Select
          label="Route"
          name="analytics-route"
          value={values.routeId}
          options={routeOptions}
          placeholder={referencesLoading ? "Loading routes…" : "All routes"}
          disabled={referencesLoading}
          onChange={(event) => onChange("routeId", event.target.value)}
        />
        <div className="flex items-end gap-2 md:col-span-2 xl:col-span-2">
          <Button type="submit" loading={loading} className="flex-1">
            Apply filters
          </Button>
          <Button
            variant="secondary"
            className="flex-1"
            onClick={onClear}
            disabled={!hasAnalyticsFilters(values) && !hasAnalyticsFilters(applied)}
          >
            Clear filters
          </Button>
        </div>
      </form>

      {referencesError ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Alert variant="error" className="flex-1">
            Train and route filter options could not be loaded. Date filters still
            work. {referencesError}
          </Alert>
          <Button variant="secondary" size="sm" onClick={onRetryReferences}>
            Retry options
          </Button>
        </div>
      ) : null}
    </section>
  );
}
