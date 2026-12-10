import type { FieldErrors } from "@/lib/api-errors";
import { BD_TIME_ZONE, isValidDateKey, toDateKey } from "@/utils/date-time";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import type { ApiMeta } from "@/types/api.types";
import type { RouteRecord } from "@/types/route.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { TrainRecord } from "@/types/train.types";
import type {
  InventoryAvailabilitySummary,
  InventoryGenerationResult,
  InventoryListParams,
  InventoryStatus,
  JourneyInventoryRecord,
} from "@/types/journey-inventory.types";

export const INVENTORY_STATUSES: readonly InventoryStatus[] = [
  "OPEN",
  "CLOSED",
  "SOLD_OUT",
];

export const INVENTORY_STATUS_LABELS: Record<InventoryStatus, string> = {
  OPEN: "Open",
  CLOSED: "Closed",
  SOLD_OUT: "Sold out",
};

export const INVENTORY_STATUS_OPTIONS = INVENTORY_STATUSES.map((value) => ({
  value,
  label: INVENTORY_STATUS_LABELS[value],
}));

export const RESERVED_SEATS_EXPLANATION =
  "Reserved seats include both HELD (temporary holds) and CONFIRMED reservations - not confirmed bookings only.";

export interface GenerationFormValues {
  scheduleId: string;
  journeyDate: string;
}

export interface AvailabilityRow {
  label: string;
  value: string;
  hint?: string;
}

export interface GenerationFeedback {
  tone: "success" | "info";
  title: string;
  message: string;
}

export type InventoryErrorKind = "unauthorized" | "forbidden" | "error";

/** Builds the `/api/v1/journey-inventory` list URL. */
export function buildInventoryListPath(params: InventoryListParams = {}): string {
  const searchParams = new URLSearchParams();

  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));
  if (params.scheduleId) searchParams.set("scheduleId", params.scheduleId);
  if (params.journeyDate) searchParams.set("journeyDate", params.journeyDate);
  if (params.status) searchParams.set("status", params.status);

  const query = searchParams.toString();
  return query ? `/api/v1/journey-inventory?${query}` : "/api/v1/journey-inventory";
}

/** Builds the availability summary URL with the exact backend params. */
export function buildAvailabilityPath(params: {
  scheduleId: string;
  journeyDate: string;
}): string {
  const searchParams = new URLSearchParams({
    scheduleId: params.scheduleId,
    journeyDate: params.journeyDate,
  });
  return `/api/v1/journey-inventory/availability?${searchParams.toString()}`;
}

export function inventoryReservedSeats(
  inventory: Pick<JourneyInventoryRecord, "totalSeats" | "availableSeats">,
): number {
  return inventory.totalSeats - inventory.availableSeats;
}

/** ISO instant -> Asia/Dhaka date key (`YYYY-MM-DD`), or "". */
export function journeyDateKeyFromIso(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return toDateKey(date);
}

/** The journey date a schedule departure belongs to (Asia/Dhaka). */
export function journeyDateForSchedule(schedule?: ScheduleRecord | null): string {
  return schedule ? journeyDateKeyFromIso(schedule.departureAt) : "";
}

/** Displays an inventory journey date (ISO instant) in Asia/Dhaka. */
export function formatJourneyDate(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BD_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Human-readable schedule option using real API data only. */
export function scheduleOptionLabel(
  schedule: ScheduleRecord,
  train?: TrainRecord | null,
  route?: RouteRecord | null,
): string {
  return [
    train ? `${train.name} (${train.code})` : `Train ${schedule.trainId.slice(-6)}`,
    route ? route.name : `Route ${schedule.routeId.slice(-6)}`,
    formatScheduleDateTime(schedule.departureAt),
  ].join(" · ");
}

/**
 * Mirrors the backend generation guards that can be evaluated from a schedule
 * record: not cancelled, not inactive and not departed. Train eligibility is
 * checked by the backend and is not known here.
 */
export function isScheduleEligibleForGeneration(
  schedule: ScheduleRecord,
  now: Date = new Date(),
): boolean {
  if (schedule.status === "CANCELLED") return false;
  if (schedule.isActive === false) return false;

  const departure = new Date(schedule.departureAt);
  return !Number.isNaN(departure.getTime()) && departure.getTime() > now.getTime();
}

export function validateGenerationForm(
  values: GenerationFormValues,
  schedule?: ScheduleRecord | null,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!values.scheduleId) errors.scheduleId = "Select a schedule.";
  if (!values.journeyDate) {
    errors.journeyDate = "Journey date is required.";
  } else if (!isValidDateKey(values.journeyDate)) {
    errors.journeyDate = "Enter a valid journey date.";
  } else if (schedule && journeyDateForSchedule(schedule) !== values.journeyDate) {
    errors.journeyDate = "Journey date must match the schedule departure date.";
  }

  return errors;
}

/** Blocks duplicate submissions while a generation request is in flight. */
export function generationSubmitAllowed(
  values: GenerationFormValues,
  generating: boolean,
): boolean {
  return !generating && Boolean(values.scheduleId) && isValidDateKey(values.journeyDate);
}

export function describeGenerationResult(
  result: InventoryGenerationResult,
): GenerationFeedback {
  const { inventory } = result;

  if (result.created) {
    return {
      tone: "success",
      title: "Inventory created",
      message: `${inventory.totalSeats} seats are now available for this departure.`,
    };
  }

  const status = inventory.status ?? "OPEN";
  return {
    tone: "info",
    title: "Inventory already exists",
    message: `Existing inventory was returned unchanged: ${inventory.availableSeats} of ${inventory.totalSeats} seats available, status ${INVENTORY_STATUS_LABELS[status]}. Nothing was regenerated.`,
  };
}

export function describeAvailability(
  summary: InventoryAvailabilitySummary,
): AvailabilityRow[] {
  return [
    { label: "Total seats", value: String(summary.totalSeats) },
    { label: "Available seats", value: String(summary.availableSeats) },
    {
      label: "Reserved seats",
      value: String(summary.reservedSeats),
      hint: RESERVED_SEATS_EXPLANATION,
    },
    { label: "Status", value: INVENTORY_STATUS_LABELS[summary.status] ?? summary.status },
  ];
}

export function inventoryEmptyMessage(hasFilters: boolean): string {
  return hasFilters
    ? "No inventory matches these filters."
    : "No journey inventory has been generated yet.";
}

export function inventoryErrorKind(status?: number): InventoryErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  return "error";
}

/**
 * Identity token for the latest async request. Older responses compare their
 * token with the current one and are discarded, so a slow request can never
 * overwrite a newer selection (and closing a view invalidates it).
 */
export interface LatestRequestGuard {
  begin(): number;
  isCurrent(token: number): boolean;
  invalidate(): void;
}

export function createLatestRequestGuard(): LatestRequestGuard {
  let current = 0;

  return {
    begin() {
      current += 1;
      return current;
    },
    isCurrent(token) {
      return token === current;
    },
    invalidate() {
      current += 1;
    },
  };
}

/** True when a form change invalidates a previously displayed generation result. */
export function generationInputsChanged(
  previous: GenerationFormValues,
  next: GenerationFormValues,
): boolean {
  return (
    previous.scheduleId !== next.scheduleId ||
    previous.journeyDate !== next.journeyDate
  );
}

/**
 * Inventory list state. A new request hides previous rows while loading, and
 * a failure clears them so old rows are never shown under new filters.
 */
export interface InventoryListState {
  loading: boolean;
  error: string | null;
  records: JourneyInventoryRecord[];
  meta?: ApiMeta;
}

export const initialInventoryListState: InventoryListState = {
  loading: true,
  error: null,
  records: [],
};

export type InventoryListAction =
  | { type: "request" }
  | { type: "success"; records: JourneyInventoryRecord[]; meta?: ApiMeta }
  | { type: "failure"; message: string };

export function inventoryListReducer(
  state: InventoryListState,
  action: InventoryListAction,
): InventoryListState {
  switch (action.type) {
    case "request":
      return { loading: true, error: null, records: [] };
    case "success":
      return {
        loading: false,
        error: null,
        records: action.records,
        meta: action.meta,
      };
    case "failure":
      return { loading: false, error: action.message, records: [] };
    default:
      return state;
  }
}
