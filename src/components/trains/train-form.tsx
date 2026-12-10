"use client";

import { useState, type FormEvent } from "react";
import { TRAIN_STATUS_VALUES, TRAIN_TYPE_VALUES } from "@/constants/train-status";
import type { FieldErrors } from "@/lib/api-errors";
import type { TrainMutationInput, TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export function humanize(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export interface TrainFormProps {
  initial?: TrainRecord | null;
  submitting: boolean;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (input: TrainMutationInput) => void;
}

export function TrainForm({
  initial,
  submitting,
  error,
  fieldErrors,
  onSubmit,
}: TrainFormProps) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [trainType, setTrainType] = useState(initial?.trainType ?? TRAIN_TYPE_VALUES[0]);
  const [status, setStatus] = useState(initial?.status ?? TRAIN_STATUS_VALUES[0]);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [description, setDescription] = useState(initial?.description ?? "");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      trainType,
      status,
      isActive,
      description: description.trim(),
    });
  }

  return (
    <form id="train-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Train code"
          name="code"
          required
          minLength={2}
          maxLength={20}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={fieldErrors.code}
          hint="2-20 characters, stored uppercase."
          placeholder="e.g. SUBORNO"
          disabled={submitting}
        />
        <Select
          label="Train type"
          name="trainType"
          value={trainType}
          onChange={(event) => setTrainType(event.target.value)}
          options={TRAIN_TYPE_VALUES.map((value) => ({
            value,
            label: humanize(value),
          }))}
          error={fieldErrors.trainType}
          disabled={submitting}
        />
      </div>

      <Input
        label="Train name"
        name="name"
        required
        minLength={2}
        maxLength={150}
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldErrors.name}
        placeholder="e.g. Suborno Express"
        disabled={submitting}
      />

      <Select
        label="Status"
        name="status"
        value={status}
        onChange={(event) => setStatus(event.target.value)}
        options={TRAIN_STATUS_VALUES.map((value) => ({
          value,
          label: humanize(value),
        }))}
        error={fieldErrors.status}
        disabled={submitting}
      />

      <label className="flex items-start gap-3 rounded-lg border border-white/10 bg-slate-950/40 px-3 py-2.5">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          disabled={submitting}
          className="mt-0.5 h-4 w-4 rounded border-white/20 bg-slate-900 text-blue-500 focus:ring-blue-500"
        />
        <span>
          <span className="block text-sm font-medium text-slate-200">Active</span>
          <span className="block text-xs text-slate-500">
            Inactive trains are kept for history but can be hidden from operations.
          </span>
        </span>
      </label>

      <div className="space-y-1.5">
        <label htmlFor="description" className="block text-sm font-medium text-slate-200">
          Description
        </label>
        <textarea
          id="description"
          name="description"
          rows={3}
          maxLength={500}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          disabled={submitting}
          placeholder="Optional notes about this train."
          className="w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60"
        />
        {fieldErrors.description ? (
          <p className="text-xs text-red-400">{fieldErrors.description}</p>
        ) : null}
      </div>
    </form>
  );
}
