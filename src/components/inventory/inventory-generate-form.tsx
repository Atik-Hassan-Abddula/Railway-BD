"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { FieldErrors } from "@/lib/api-errors";
import type {
  InventoryGenerationResult,
} from "@/types/journey-inventory.types";
import type { RouteRecord } from "@/types/route.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { TrainRecord } from "@/types/train.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  INVENTORY_STATUS_LABELS,
  describeGenerationResult,
  formatJourneyDate,
  generationInputsChanged,
  generationSubmitAllowed,
  inventoryReservedSeats,
  isScheduleEligibleForGeneration,
  journeyDateForSchedule,
  scheduleOptionLabel,
  validateGenerationForm,
  type GenerationFormValues,
} from "@/components/inventory/inventory-utils";

export interface InventoryGenerateFormProps {
  schedules: ScheduleRecord[];
  trains: TrainRecord[];
  routes: RouteRecord[];
  referencesLoading: boolean;
  referencesError: string | null;
  generating: boolean;
  result: InventoryGenerationResult | null;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (values: GenerationFormValues) => void;
  onCancel: () => void;
  /** Clears a previous generation result/error when the inputs change. */
  onClearResult: () => void;
}

export function InventoryGenerateForm({
  schedules,
  trains,
  routes,
  referencesLoading,
  referencesError,
  generating,
  result,
  error,
  fieldErrors,
  onSubmit,
  onCancel,
  onClearResult,
}: InventoryGenerateFormProps) {
  const [scheduleId, setScheduleId] = useState("");
  const [journeyDate, setJourneyDate] = useState("");
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});

  const errors = { ...fieldErrors, ...clientErrors };
  const trainById = new Map(trains.map((train) => [train._id, train]));
  const routeById = new Map(routes.map((route) => [route._id, route]));
  const eligibleSchedules = schedules.filter((schedule) =>
    isScheduleEligibleForGeneration(schedule),
  );
  const selectedSchedule = schedules.find((schedule) => schedule._id === scheduleId) ?? null;
  const selectedTrain = selectedSchedule
    ? trainById.get(selectedSchedule.trainId)
    : undefined;
  const selectedRoute = selectedSchedule ? routeById.get(selectedSchedule.routeId) : undefined;

  const canSubmit = generationSubmitAllowed({ scheduleId, journeyDate }, generating);
  const feedback = result ? describeGenerationResult(result) : null;

  function handleScheduleChange(value: string) {
    const nextJourneyDate = journeyDateForSchedule(
      schedules.find((item) => item._id === value),
    );
    if (
      generationInputsChanged(
        { scheduleId, journeyDate },
        { scheduleId: value, journeyDate: nextJourneyDate },
      )
    ) {
      onClearResult();
    }
    setScheduleId(value);
    setJourneyDate(nextJourneyDate);
    setClientErrors({});
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    const validation = validateGenerationForm(
      { scheduleId, journeyDate },
      selectedSchedule,
    );
    setClientErrors(validation);
    if (Object.keys(validation).length > 0) return;

    onSubmit({ scheduleId, journeyDate });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate aria-busy={generating}>
      {error ? <Alert variant="error">{error}</Alert> : null}
      {referencesError ? <Alert variant="error">{referencesError}</Alert> : null}

      <Select
        label="Schedule"
        name="scheduleId"
        value={scheduleId}
        onChange={(event) => handleScheduleChange(event.target.value)}
        options={eligibleSchedules.map((schedule) => ({
          value: schedule._id,
          label: scheduleOptionLabel(
            schedule,
            trainById.get(schedule.trainId),
            routeById.get(schedule.routeId),
          ),
        }))}
        placeholder={
          referencesLoading
            ? "Loading schedules…"
            : eligibleSchedules.length === 0
              ? "No eligible schedules"
              : "Select a schedule"
        }
        error={errors.scheduleId}
        disabled={generating || referencesLoading || eligibleSchedules.length === 0}
      />

      {!referencesLoading && eligibleSchedules.length === 0 ? (
        <p className="text-xs text-slate-500">
          No future, active schedules are available.{" "}
          <Link
            href="/admin/schedules"
            className="font-medium text-blue-400 hover:text-blue-300"
          >
            Create a schedule
          </Link>{" "}
          first.
        </p>
      ) : null}

      {selectedSchedule ? (
        <div className="rounded-lg border border-white/10 bg-slate-950/40 p-3 text-xs text-slate-400">
          <p className="text-sm font-medium text-white">
            {selectedTrain?.name ?? `Train ${selectedSchedule.trainId.slice(-6)}`}
            {selectedRoute ? ` · ${selectedRoute.name}` : ""}
          </p>
          <p className="mt-1">
            Departure: {formatScheduleDateTime(selectedSchedule.departureAt)}
          </p>
          <p className="mt-0.5">
            Journey date (Asia/Dhaka): {journeyDateForSchedule(selectedSchedule)}
          </p>
        </div>
      ) : null}

      <Input
        label="Journey date"
        name="journeyDate"
        type="date"
        value={journeyDate}
        onChange={(event) => {
          const next = event.target.value;
          if (
            generationInputsChanged(
              { scheduleId, journeyDate },
              { scheduleId, journeyDate: next },
            )
          ) {
            onClearResult();
          }
          setJourneyDate(next);
          setClientErrors({});
        }}
        error={errors.journeyDate}
        hint="Must match the schedule's Asia/Dhaka departure date."
        disabled={generating || !scheduleId}
      />

      {feedback ? (
        <div className="space-y-3">
          <Alert variant={feedback.tone}>
            <span className="font-semibold">{feedback.title}.</span> {feedback.message}
          </Alert>

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Total", value: result?.inventory.totalSeats },
              { label: "Available", value: result?.inventory.availableSeats },
              {
                label: "Reserved",
                value: result ? inventoryReservedSeats(result.inventory) : undefined,
              },
              {
                label: "Status",
                value: INVENTORY_STATUS_LABELS[result?.inventory.status ?? "OPEN"],
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-white/10 bg-slate-950/40 p-2.5"
              >
                <dt className="text-[11px] uppercase tracking-wide text-slate-500">
                  {item.label}
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-white">{item.value}</dd>
              </div>
            ))}
          </dl>

          {result ? (
            <p className="text-xs text-slate-500">
              Journey date: {formatJourneyDate(result.inventory.journeyDate)}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={generating}>
          Cancel
        </Button>
        <Button type="submit" loading={generating} disabled={!canSubmit}>
          Generate inventory
        </Button>
      </div>
    </form>
  );
}
