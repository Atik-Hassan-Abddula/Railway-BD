"use client";

import { useState, type FormEvent } from "react";
import type { FieldErrors } from "@/lib/api-errors";
import type { CoachMutationInput, CoachRecord } from "@/types/coach.types";
import type { TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  MAX_COACH_BASE_FARE,
  buildCoachPayload,
  coachFormValuesFromRecord,
  coachTypeLabel,
  validateCoachForm,
} from "@/components/coaches/coach-utils";

export interface CoachFormProps {
  initial?: CoachRecord | null;
  trains: TrainRecord[];
  coachTypes: string[];
  seatCount?: number;
  submitting: boolean;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (input: CoachMutationInput) => void;
}

export function CoachForm({
  initial,
  trains,
  coachTypes,
  seatCount = 0,
  submitting,
  error,
  fieldErrors,
  onSubmit,
}: CoachFormProps) {
  const [values, setValues] = useState(() => coachFormValuesFromRecord(initial));
  const [localErrors, setLocalErrors] = useState<FieldErrors>({});

  const trainOptions = trains.map((train) => ({
    value: train._id,
    label: `${train.name} (${train.code})`,
  }));
  if (initial?.trainId && !trains.some((train) => train._id === initial.trainId)) {
    trainOptions.unshift({
      value: initial.trainId,
      label: "Current train (not in the loaded list)",
    });
  }

  function update<K extends keyof typeof values>(key: K, value: (typeof values)[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setLocalErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateCoachForm(values, { seatCount });
    setLocalErrors(errors);
    if (Object.keys(errors).length > 0) return;
    onSubmit(buildCoachPayload(values));
  }

  const errorFor = (field: keyof typeof values) =>
    localErrors[field] ?? fieldErrors[field];

  return (
    <form id="coach-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}

      <Select
        label="Train"
        name="trainId"
        required
        value={values.trainId}
        onChange={(event) => update("trainId", event.target.value)}
        options={trainOptions}
        placeholder="Select a train"
        error={errorFor("trainId")}
        disabled={submitting}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Coach code / number"
          name="code"
          required
          maxLength={20}
          value={values.code}
          onChange={(event) => update("code", event.target.value)}
          error={errorFor("code")}
          hint="Stored uppercase, unique per train."
          placeholder="e.g. C1"
          disabled={submitting}
        />
        <Select
          label="Coach class / type"
          name="coachType"
          value={values.coachType}
          onChange={(event) => update("coachType", event.target.value)}
          options={coachTypes.map((value) => ({
            value,
            label: coachTypeLabel(value),
          }))}
          error={errorFor("coachType")}
          disabled={submitting}
        />
        <Input
          label="Seat capacity"
          name="capacity"
          type="number"
          min={1}
          max={500}
          required
          value={values.capacity}
          onChange={(event) => update("capacity", event.target.value)}
          error={errorFor("capacity")}
          hint={
            (seatCount > 0
              ? `${seatCount} seats already exist; capacity cannot go below that.`
              : "1-500 seats.") +
            " Seats are generated separately from Coach Details."
          }
          disabled={submitting}
        />
        <Input
          label="Coach order"
          name="order"
          type="number"
          min={0}
          value={values.order}
          onChange={(event) => update("order", event.target.value)}
          error={errorFor("order")}
          hint="Display order within the train."
          disabled={submitting}
        />
      </div>

      <Input
        label="Base Fare per Seat (BDT)"
        name="baseFare"
        type="number"
        min={0}
        max={MAX_COACH_BASE_FARE}
        step="0.01"
        value={values.baseFare}
        onChange={(event) => update("baseFare", event.target.value)}
        error={errorFor("baseFare")}
        hint="Optional. Overrides only the distance/minimum base; Fare Rule reservation charge, VAT and schedule multiplier still apply. Leave empty to use Fare Rules."
        placeholder="e.g. 800"
        disabled={submitting}
      />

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
            Inactive coaches stay in history but are hidden from booking seat
            choices.
          </span>
        </span>
      </label>

      {initial ? (
        <p className="text-xs text-slate-500">
          Moving a coach to another train is refused by the server while seats
          exist. Capacity changes are checked against existing seats.
        </p>
      ) : null}
    </form>
  );
}
