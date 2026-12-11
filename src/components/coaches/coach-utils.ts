import type { FieldErrors } from "@/lib/api-errors";
import type { CoachMutationInput, CoachRecord } from "@/types/coach.types";

/** Mirrors the backend Coach.baseFare upper bound. */
export const MAX_COACH_BASE_FARE = 1_000_000;

export const COACH_TYPE_LABELS: Record<string, string> = {
  AC_CHAIR: "AC Chair",
  AC_SLEEPER: "AC Sleeper",
  NON_AC_CHAIR: "Non-AC Chair",
  SLEEPER: "Sleeper",
  FIRST_CLASS: "First Class",
  OTHER: "Other",
};

export function coachTypeLabel(value?: string | null): string {
  if (!value) return "Unspecified";
  return (
    COACH_TYPE_LABELS[value] ??
    value
      .toLowerCase()
      .split("_")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

export function buildCoachListPath(params: {
  page?: number;
  limit?: number;
  trainId?: string;
} = {}): string {
  const query = new URLSearchParams();
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.limit !== undefined) query.set("limit", String(params.limit));
  if (params.trainId) query.set("trainId", params.trainId);
  const suffix = query.toString();
  return suffix ? `/api/v1/coaches?${suffix}` : "/api/v1/coaches";
}

export function buildCoachDetailsPath(id: string): string {
  return `/api/v1/coaches?id=${encodeURIComponent(id)}`;
}

export function buildSeatCountPath(coachId: string): string {
  return `/api/v1/seats?coachId=${encodeURIComponent(coachId)}&limit=1`;
}

export interface CoachSeatSummary {
  label: string;
  capacity: number;
  generated: number | null;
  needsGeneration: boolean;
  complete: boolean;
  overCapacity: boolean;
}

/**
 * Separates the configured seat capacity from the seats that actually exist.
 * `generated === null` means the count could not be loaded - never "0".
 */
export function coachSeatSummary(
  capacity: number,
  generated: number | null | undefined,
): CoachSeatSummary {
  const safeCapacity = Math.max(0, capacity);
  if (generated === null || generated === undefined) {
    return {
      label: "Unavailable",
      capacity: safeCapacity,
      generated: null,
      needsGeneration: true,
      complete: false,
      overCapacity: false,
    };
  }

  return {
    label: `${generated}/${safeCapacity}`,
    capacity: safeCapacity,
    generated,
    needsGeneration: generated < safeCapacity,
    complete: generated >= safeCapacity,
    overCapacity: generated > safeCapacity,
  };
}

export interface CoachFormValues {
  trainId: string;
  code: string;
  coachType: string;
  capacity: string;
  baseFare: string;
  order: string;
  isActive: boolean;
}

export function coachFormValuesFromRecord(
  record?: CoachRecord | null,
): CoachFormValues {
  return {
    trainId: record?.trainId ?? "",
    code: record?.code ?? "",
    coachType: record?.coachType ?? "NON_AC_CHAIR",
    capacity: record ? String(record.capacity) : "",
    baseFare: record?.baseFare !== undefined && record?.baseFare !== null
      ? String(record.baseFare)
      : "",
    order: String(record?.order ?? 0),
    isActive: record?.isActive ?? true,
  };
}

/**
 * Client-side mirror of the backend rules. The API remains authoritative;
 * this only avoids obviously invalid submissions.
 */
export function validateCoachForm(
  values: CoachFormValues,
  options: { seatCount?: number } = {},
): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.trainId) errors.trainId = "Select a train.";

  const code = values.code.trim();
  if (!code) errors.code = "Coach code is required.";
  else if (code.length > 20) errors.code = "Coach code must be at most 20 characters.";

  const capacity = Number(values.capacity);
  if (values.capacity.trim() === "" || Number.isNaN(capacity)) {
    errors.capacity = "Seat capacity is required.";
  } else if (!Number.isInteger(capacity) || capacity < 1 || capacity > 500) {
    errors.capacity = "Seat capacity must be a whole number between 1 and 500.";
  } else if (options.seatCount !== undefined && capacity < options.seatCount) {
    errors.capacity = `Capacity cannot be lower than the ${options.seatCount} existing seats.`;
  }

  if (values.baseFare.trim() !== "") {
    const baseFare = Number(values.baseFare);
    if (!Number.isFinite(baseFare)) {
      errors.baseFare = "Enter a valid BDT amount.";
    } else if (baseFare < 0 || baseFare > MAX_COACH_BASE_FARE) {
      errors.baseFare = `Base fare must be between 0 and ${MAX_COACH_BASE_FARE} BDT.`;
    }
  }

  const order = Number(values.order);
  if (values.order.trim() === "" || Number.isNaN(order)) {
    errors.order = "Coach order is required.";
  } else if (!Number.isInteger(order) || order < 0) {
    errors.order = "Coach order must be a whole number of 0 or more.";
  }

  return errors;
}

export function buildCoachPayload(values: CoachFormValues): CoachMutationInput {
  return {
    trainId: values.trainId,
    code: values.code.trim().toUpperCase(),
    coachType: values.coachType,
    capacity: Number(values.capacity),
    // An empty field clears the override (null); it never assigns a price.
    baseFare: values.baseFare.trim() === "" ? null : Number(values.baseFare),
    order: Number(values.order),
    isActive: values.isActive,
  };
}
