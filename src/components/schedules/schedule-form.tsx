"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { FieldErrors } from "@/lib/api-errors";
import { routeDurationMinutes } from "@/utils/route-time";
import type { RouteRecord } from "@/types/route.types";
import type {
  ScheduleMutationInput,
  ScheduleRecord,
  ScheduleStatus,
} from "@/types/schedule.types";
import type { StationRecord } from "@/types/station.types";
import type { TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ScheduleStopPreview } from "@/components/schedules/schedule-stop-preview";
import {
  SCHEDULE_STATUS_OPTIONS,
  availableRouteOptions,
  availableTrainOptions,
  buildSchedulePayload,
  deriveStopTimes,
  dhakaLocalInputToIso,
  scheduleFormValuesFromRecord,
  validateScheduleForm,
  type ScheduleFormValues,
} from "@/components/schedules/schedule-utils";

export interface ScheduleFormProps {
  initial?: ScheduleRecord | null;
  trains: TrainRecord[];
  routes: RouteRecord[];
  stations: StationRecord[];
  referencesLoading: boolean;
  referencesError: string | null;
  submitting: boolean;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (input: ScheduleMutationInput) => void;
}

export function ScheduleForm({
  initial,
  trains,
  routes,
  stations,
  referencesLoading,
  referencesError,
  submitting,
  error,
  fieldErrors,
  onSubmit,
}: ScheduleFormProps) {
  const [values, setValues] = useState<ScheduleFormValues>(() =>
    scheduleFormValuesFromRecord(initial),
  );
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const errors = { ...fieldErrors, ...clientErrors };
  const selectedRoute = routes.find((route) => route._id === values.routeId);
  const routeStops = selectedRoute?.stops ?? [];
  const routeMinutes = selectedRoute ? routeDurationMinutes(routeStops) : null;
  const stopPreview = deriveStopTimes(values.departureAt, routeStops);
  const stationNames = new Map(stations.map((station) => [station._id, station.name]));

  function update<K extends keyof ScheduleFormValues>(
    key: K,
    value: ScheduleFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setClientErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const validation = validateScheduleForm(values, {
      routeStops,
      initial,
    });
    setClientErrors(validation);
    if (Object.keys(validation).length > 0) return;

    const payload = buildSchedulePayload(values, initial);
    if (!payload) {
      setClientErrors({
        departureAt: "Enter a valid departure date and time.",
        arrivalAt: "Enter a valid arrival date and time.",
      });
      return;
    }

    onSubmit(payload);
  }

  const trainOptions = availableTrainOptions(trains, initial?.trainId);
  const routeOptions = availableRouteOptions(routes, initial?.routeId);

  const trainPlaceholder = referencesLoading
    ? "Loading trains…"
    : trains.length === 0
      ? "No trains available"
      : trainOptions.length === 0
        ? "No active trains available"
        : "Select a train";
  const routePlaceholder = referencesLoading
    ? "Loading routes…"
    : routes.length === 0
      ? "No routes available"
      : routeOptions.length === 0
        ? "No active routes available"
        : "Select a route";

  const departureIso = dhakaLocalInputToIso(values.departureAt);
  const arrivalIso = dhakaLocalInputToIso(values.arrivalAt);
  let durationWarning = false;
  if (routeMinutes !== null && departureIso && arrivalIso) {
    durationWarning =
      new Date(arrivalIso).getTime() - new Date(departureIso).getTime() <
      routeMinutes * 60_000;
  }

  return (
    <form id="schedule-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {referencesError ? <Alert variant="error">{referencesError}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Train"
          name="trainId"
          value={values.trainId}
          onChange={(event) => update("trainId", event.target.value)}
          options={trainOptions}
          placeholder={trainPlaceholder}
          error={errors.trainId}
          disabled={submitting || referencesLoading || trainOptions.length === 0}
        />
        <Select
          label="Route"
          name="routeId"
          value={values.routeId}
          onChange={(event) => update("routeId", event.target.value)}
          options={routeOptions}
          placeholder={routePlaceholder}
          error={errors.routeId}
          disabled={submitting || referencesLoading || routeOptions.length === 0}
        />
      </div>

      {!referencesLoading && trainOptions.length === 0 ? (
        <p className="text-xs text-slate-500">
          {trains.length === 0 ? "No trains available." : "No active trains available."}{" "}
          <Link href="/admin/trains" className="font-medium text-blue-400 hover:text-blue-300">
            Manage trains
          </Link>{" "}
          first.
        </p>
      ) : null}
      {!referencesLoading && routeOptions.length === 0 ? (
        <p className="text-xs text-slate-500">
          {routes.length === 0 ? "No routes available." : "No active routes available."}{" "}
          <Link href="/admin/routes" className="font-medium text-blue-400 hover:text-blue-300">
            Manage routes
          </Link>{" "}
          first.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Departure (Asia/Dhaka)"
          name="departureAt"
          type="datetime-local"
          value={values.departureAt}
          onChange={(event) => update("departureAt", event.target.value)}
          error={errors.departureAt}
          hint="Asia/Dhaka time (UTC+6)."
          disabled={submitting}
        />
        <Input
          label="Arrival (Asia/Dhaka)"
          name="arrivalAt"
          type="datetime-local"
          value={values.arrivalAt}
          onChange={(event) => update("arrivalAt", event.target.value)}
          error={errors.arrivalAt}
          hint="Must be after the departure time."
          disabled={submitting}
        />
      </div>

      {durationWarning ? (
        <p className="text-xs text-amber-300">
          The schedule is shorter than this route&apos;s duration ({routeMinutes} min).
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Fare multiplier"
          name="fareMultiplier"
          type="number"
          min={0.1}
          max={10}
          step="0.1"
          inputMode="decimal"
          value={values.fareMultiplier}
          onChange={(event) => update("fareMultiplier", event.target.value)}
          error={errors.fareMultiplier}
          hint="Between 0.1 and 10. Defaults to 1."
          disabled={submitting}
        />
        <Select
          label="Status"
          name="status"
          value={values.status}
          onChange={(event) => update("status", event.target.value as ScheduleStatus)}
          options={SCHEDULE_STATUS_OPTIONS}
          error={errors.status}
          disabled={submitting}
        />
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5">
        <input
          type="checkbox"
          checked={values.isActive}
          onChange={(event) => update("isActive", event.target.checked)}
          disabled={submitting}
          className="mt-0.5 h-4 w-4 rounded border-white/20 bg-slate-900 text-blue-500 focus:ring-blue-500"
        />
        <span>
          <span className="block text-sm font-medium text-slate-200">Active</span>
          <span className="block text-xs text-slate-500">
            Inactive schedules are kept for history but are ignored by overlap checks
            and can be hidden from operations.
          </span>
        </span>
      </label>

      <section className="space-y-3" aria-labelledby="schedule-stops-heading">
        <div>
          <h2 id="schedule-stops-heading" className="text-sm font-semibold text-white">
            Station-wise time preview
          </h2>
          <p className="text-xs text-slate-500">
            Derived from the selected route&apos;s stop offsets and your departure time.
            Missing offsets are shown as &quot;Not provided&quot;.
          </p>
        </div>
        <ScheduleStopPreview
          stops={stopPreview}
          stationNames={stationNames}
          routeMinutes={routeMinutes}
        />
      </section>
    </form>
  );
}
