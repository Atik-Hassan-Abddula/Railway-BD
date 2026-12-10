"use client";

import { useState, type FormEvent } from "react";
import type { FieldErrors } from "@/lib/api-errors";
import type { StationMutationInput, StationRecord } from "@/types/station.types";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";

export interface StationFormProps {
  initial?: StationRecord | null;
  submitting: boolean;
  error: string | null;
  fieldErrors: FieldErrors;
  onSubmit: (input: StationMutationInput) => void;
}

export function StationForm({
  initial,
  submitting,
  error,
  fieldErrors,
  onSubmit,
}: StationFormProps) {
  const [code, setCode] = useState(initial?.code ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const [division, setDivision] = useState(initial?.division ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit({ code, name, district, division, address, contactPhone, isActive });
  }

  return (
    <form id="station-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error ? <Alert variant="error">{error}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Station code"
          name="code"
          required
          minLength={2}
          maxLength={10}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={fieldErrors.code}
          hint="2-10 characters, stored uppercase."
          placeholder="e.g. DHAKA"
          disabled={submitting}
        />
        <Input
          label="Station name"
          name="name"
          required
          minLength={2}
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
          placeholder="e.g. Dhaka Kamalapur"
          disabled={submitting}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="District"
          name="district"
          maxLength={100}
          value={district}
          onChange={(event) => setDistrict(event.target.value)}
          error={fieldErrors.district}
          placeholder="e.g. Dhaka"
          disabled={submitting}
        />
        <Input
          label="Division"
          name="division"
          maxLength={100}
          value={division}
          onChange={(event) => setDivision(event.target.value)}
          error={fieldErrors.division}
          placeholder="e.g. Dhaka"
          disabled={submitting}
        />
      </div>

      <Input
        label="Contact phone"
        name="contactPhone"
        type="tel"
        inputMode="tel"
        maxLength={20}
        value={contactPhone}
        onChange={(event) => setContactPhone(event.target.value)}
        error={fieldErrors.contactPhone}
        hint="Bangladeshi mobile number, e.g. 01712345678. Leave blank to keep it unset."
        placeholder="01712345678"
        disabled={submitting}
      />

      <div className="space-y-1.5">
        <label htmlFor="station-address" className="block text-sm font-medium text-slate-200">
          Address
        </label>
        <textarea
          id="station-address"
          name="address"
          rows={3}
          maxLength={300}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          disabled={submitting}
          placeholder="Optional street address of the station."
          className="w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60"
        />
        {fieldErrors.address ? (
          <p className="text-xs text-red-400">{fieldErrors.address}</p>
        ) : null}
      </div>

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
            Inactive stations are kept for history but can be hidden from operations.
          </span>
        </span>
      </label>
    </form>
  );
}
