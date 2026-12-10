import type { FieldErrors } from "@/lib/api-errors";
import { BD_TIME_ZONE } from "@/utils/date-time";
import { routeDurationMinutes } from "@/utils/route-time";
import type { RouteRecord, RouteStopRecord } from "@/types/route.types";
import type { TrainRecord } from "@/types/train.types";
import type {
  ScheduleListParams,
  ScheduleMutationInput,
  ScheduleRecord,
  ScheduleStatus,
} from "@/types/schedule.types";

/** Bangladesh has a single fixed offset and no daylight saving. */
const BD_UTC_OFFSET = "+06:00";

export const SCHEDULE_STATUSES: readonly ScheduleStatus[] = [
  "SCHEDULED",
  "DELAYED",
  "CANCELLED",
  "COMPLETED",
];

export const SCHEDULE_STATUS_LABELS: Record<ScheduleStatus, string> = {
  SCHEDULED: "Scheduled",
  DELAYED: "Delayed",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
};

export const SCHEDULE_STATUS_OPTIONS = SCHEDULE_STATUSES.map((value) => ({
  value,
  label: SCHEDULE_STATUS_LABELS[value],
}));

/** Builds the `/api/v1/schedules` list URL from the supported query params. */
export function buildScheduleListPath(params: ScheduleListParams = {}): string {
  const searchParams = new URLSearchParams();

  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));
  if (params.trainId) searchParams.set("trainId", params.trainId);
  if (params.routeId) searchParams.set("routeId", params.routeId);
  if (params.status) searchParams.set("status", params.status);
  if (params.date) searchParams.set("date", params.date);

  const query = searchParams.toString();
  return query ? `/api/v1/schedules?${query}` : "/api/v1/schedules";
}

function dhakaParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const result: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") result[part.type] = part.value;
  }
  return result;
}

/** ISO instant -> `datetime-local` value in Asia/Dhaka (or "" when invalid). */
export function isoToDhakaLocalInput(iso?: string | Date | null): string {
  if (!iso) return "";
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const parts = dhakaParts(date);
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/**
 * `datetime-local` value interpreted as Asia/Dhaka wall time -> ISO instant.
 * Returns null for malformed or impossible dates (e.g. 2030-02-30).
 */
export function dhakaLocalInputToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const [, year, month, day, hour, minute] = match;
  const date = new Date(
    `${year}-${month}-${day}T${hour}:${minute}:00${BD_UTC_OFFSET}`,
  );
  if (Number.isNaN(date.getTime())) return null;

  // Reject values the Date parser normalized (e.g. month 13 or day 30 in Feb).
  if (isoToDhakaLocalInput(date) !== `${year}-${month}-${day}T${hour}:${minute}`) {
    return null;
  }

  return date.toISOString();
}

/** Human-readable Asia/Dhaka date and time, or an em dash when unavailable. */
export function formatScheduleDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BD_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export interface ScheduleFormValues {
  trainId: string;
  routeId: string;
  /** `datetime-local` values in Asia/Dhaka wall time. */
  departureAt: string;
  arrivalAt: string;
  fareMultiplier: string;
  status: ScheduleStatus;
  isActive: boolean;
}

export function scheduleFormValuesFromRecord(
  record?: ScheduleRecord | null,
): ScheduleFormValues {
  return {
    trainId: record?.trainId ?? "",
    routeId: record?.routeId ?? "",
    departureAt: isoToDhakaLocalInput(record?.departureAt),
    arrivalAt: isoToDhakaLocalInput(record?.arrivalAt),
    fareMultiplier: String(record?.fareMultiplier ?? 1),
    status: record?.status ?? "SCHEDULED",
    isActive: record?.isActive ?? true,
  };
}

export interface ScheduleValidationContext {
  routeStops?: readonly RouteStopRecord[];
  /** Existing record when editing; enables change-aware validation. */
  initial?: ScheduleRecord | null;
  now?: Date;
}

export interface ReferenceOption {
  value: string;
  label: string;
}

/** Mirrors the backend rule: `isActive: false` or status INACTIVE. */
export function isTrainInactive(
  train: Pick<TrainRecord, "isActive" | "status">,
): boolean {
  return train.isActive === false || train.status === "INACTIVE";
}

export function isRouteInactive(route: Pick<RouteRecord, "isActive">): boolean {
  return route.isActive === false;
}

/**
 * Active references only, plus the currently referenced record (which may be
 * inactive) so an unrelated edit of a historical schedule stays possible.
 * MAINTENANCE trains remain selectable, matching the backend rule.
 */
export function availableTrainOptions(
  trains: readonly TrainRecord[],
  currentId?: string | null,
): ReferenceOption[] {
  return trains
    .filter((train) => train._id === currentId || !isTrainInactive(train))
    .map((train) => ({
      value: train._id,
      label: `${train.name} (${train.code})${isTrainInactive(train) ? " – inactive" : ""}`,
    }));
}

export function availableRouteOptions(
  routes: readonly RouteRecord[],
  currentId?: string | null,
): ReferenceOption[] {
  return routes
    .filter((route) => route._id === currentId || !isRouteInactive(route))
    .map((route) => ({
      value: route._id,
      label: `${route.code ? `${route.name} (${route.code})` : route.name}${
        isRouteInactive(route) ? " – inactive" : ""
      }`,
    }));
}

export function validateScheduleForm(
  values: ScheduleFormValues,
  context: ScheduleValidationContext = {},
): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.trainId) errors.trainId = "Select a train.";
  if (!values.routeId) errors.routeId = "Select a route.";

  const departureAt = dhakaLocalInputToIso(values.departureAt);
  const arrivalAt = dhakaLocalInputToIso(values.arrivalAt);

  if (!values.departureAt) {
    errors.departureAt = "Departure date and time is required.";
  } else if (!departureAt) {
    errors.departureAt = "Enter a valid departure date and time.";
  }

  if (!values.arrivalAt) {
    errors.arrivalAt = "Arrival date and time is required.";
  } else if (!arrivalAt) {
    errors.arrivalAt = "Enter a valid arrival date and time.";
  }

  const initial = context.initial ?? null;
  const initialDepartureLocal = initial ? isoToDhakaLocalInput(initial.departureAt) : "";
  const initialArrivalLocal = initial ? isoToDhakaLocalInput(initial.arrivalAt) : "";

  // The backend only checks duration when the schedule window or route
  // changes; unrelated edits of legacy schedules must not be blocked.
  const durationRelevant =
    !initial ||
    values.routeId !== initial.routeId ||
    values.departureAt !== initialDepartureLocal ||
    values.arrivalAt !== initialArrivalLocal;

  if (departureAt && arrivalAt) {
    const departure = new Date(departureAt);
    const arrival = new Date(arrivalAt);

    if (arrival.getTime() <= departure.getTime()) {
      errors.arrivalAt = "Arrival must be after departure.";
    } else if (durationRelevant) {
      const routeMinutes = context.routeStops
        ? routeDurationMinutes(context.routeStops)
        : null;
      if (routeMinutes !== null) {
        const scheduleMinutes = Math.floor(
          (arrival.getTime() - departure.getTime()) / 60_000,
        );
        if (scheduleMinutes < routeMinutes) {
          errors.arrivalAt = `Arrival must be at least ${routeMinutes} minutes after departure (route duration).`;
        }
      }
    }

    const now = context.now ?? new Date();
    const unchanged =
      initialDepartureLocal !== "" && initialDepartureLocal === values.departureAt;
    if (departure.getTime() <= now.getTime() && !unchanged) {
      errors.departureAt = "Departure must be in the future.";
    }
  }

  const fareMultiplier = Number(values.fareMultiplier);
  if (values.fareMultiplier.trim() === "" || Number.isNaN(fareMultiplier)) {
    errors.fareMultiplier = "Fare multiplier is required.";
  } else if (fareMultiplier < 0.1 || fareMultiplier > 10) {
    errors.fareMultiplier = "Fare multiplier must be between 0.1 and 10.";
  }

  if (!SCHEDULE_STATUSES.includes(values.status)) {
    errors.status = "Select a valid status.";
  }

  return errors;
}

/**
 * Resolves a datetime-local value. When it still matches the initial record's
 * Dhaka wall time, the exact original instant (including seconds) is reused.
 */
function resolveDatetime(localValue: string, originalIso?: string | null): string | null {
  if (originalIso) {
    const original = new Date(originalIso);
    if (
      !Number.isNaN(original.getTime()) &&
      isoToDhakaLocalInput(original) === localValue
    ) {
      return original.toISOString();
    }
  }
  return dhakaLocalInputToIso(localValue);
}

/** Exact create/update payload, or null when the datetimes are invalid. */
export function buildSchedulePayload(
  values: ScheduleFormValues,
  initial?: ScheduleRecord | null,
): ScheduleMutationInput | null {
  const departureAt = resolveDatetime(values.departureAt, initial?.departureAt);
  const arrivalAt = resolveDatetime(values.arrivalAt, initial?.arrivalAt);
  const fareMultiplier = Number(values.fareMultiplier);

  if (!departureAt || !arrivalAt || !values.trainId || !values.routeId) return null;
  if (Number.isNaN(fareMultiplier)) return null;

  return {
    trainId: values.trainId,
    routeId: values.routeId,
    departureAt,
    arrivalAt,
    fareMultiplier,
    status: values.status,
    isActive: values.isActive,
  };
}

export interface StopTimePreview {
  stationId: string;
  sequence: number;
  arrivalOffsetMinutes: number | null;
  departureOffsetMinutes: number | null;
  /** ISO instants, or null when the offset or departure time is missing. */
  arrivalAt: string | null;
  departureAt: string | null;
  isFirst: boolean;
  isLast: boolean;
}

/**
 * Derives per-stop times from route offsets. Missing offsets stay null - no
 * timing information is ever invented.
 */
export function deriveStopTimes(
  departureAtLocal: string,
  stops: readonly RouteStopRecord[],
): StopTimePreview[] {
  const departureIso = dhakaLocalInputToIso(departureAtLocal);
  const base = departureIso ? new Date(departureIso) : null;
  const sorted = [...stops].sort((a, b) => a.sequence - b.sequence);

  function atOffset(offset?: number): string | null {
    if (!base || typeof offset !== "number") return null;
    return new Date(base.getTime() + offset * 60_000).toISOString();
  }

  return sorted.map((stop, index) => ({
    stationId: stop.stationId,
    sequence: stop.sequence,
    arrivalOffsetMinutes:
      typeof stop.arrivalOffsetMinutes === "number" ? stop.arrivalOffsetMinutes : null,
    departureOffsetMinutes:
      typeof stop.departureOffsetMinutes === "number" ? stop.departureOffsetMinutes : null,
    arrivalAt: atOffset(stop.arrivalOffsetMinutes),
    departureAt: atOffset(stop.departureOffsetMinutes),
    isFirst: index === 0,
    isLast: index === sorted.length - 1,
  }));
}
