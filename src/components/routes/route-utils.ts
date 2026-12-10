import { ApiClientError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/api-errors";
import type {
  RouteMutationInput,
  RouteRecord,
  RouteStopInput,
  RouteStopRecord,
} from "@/types/route.types";

export interface RouteListParams {
  page?: number;
  limit?: number;
  search?: string;
  stationId?: string;
}

/** Editable stop row. Numeric fields stay strings while the user types. */
export interface RouteStopDraft {
  key: string;
  stationId: string;
  distanceKm: string;
  arrivalOffsetMinutes: string;
  departureOffsetMinutes: string;
  haltMinutes: string;
}

export interface RoutePayloadSource {
  name: string;
  code: string;
  isActive: boolean;
  totalDistanceKm: string;
  drafts: RouteStopDraft[];
  initial?: RouteRecord | null;
}

/** Builds the `/api/v1/routes` list URL from the supported query params. */
export function buildRouteListPath(params: RouteListParams = {}): string {
  const searchParams = new URLSearchParams();

  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));

  const search = params.search?.trim();
  if (search) searchParams.set("search", search);

  if (params.stationId) searchParams.set("stationId", params.stationId);

  const query = searchParams.toString();
  return query ? `/api/v1/routes?${query}` : "/api/v1/routes";
}

export function createEmptyStop(key: string): RouteStopDraft {
  return {
    key,
    stationId: "",
    distanceKm: "",
    arrivalOffsetMinutes: "",
    departureOffsetMinutes: "",
    // Left blank on purpose: the backend model default (0) applies on save.
    haltMinutes: "",
  };
}

/** Converts persisted stops (sorted by sequence) into editable drafts. */
export function draftsFromStops(stops: RouteStopRecord[]): RouteStopDraft[] {
  return [...stops]
    .sort((a, b) => a.sequence - b.sequence)
    .map((stop) => ({
      key: `stop-${stop.sequence}-${stop.stationId}`,
      stationId: stop.stationId,
      distanceKm: String(stop.distanceKm),
      arrivalOffsetMinutes:
        stop.arrivalOffsetMinutes === undefined ? "" : String(stop.arrivalOffsetMinutes),
      departureOffsetMinutes:
        stop.departureOffsetMinutes === undefined ? "" : String(stop.departureOffsetMinutes),
      haltMinutes: stop.haltMinutes === undefined ? "" : String(stop.haltMinutes),
    }));
}

/** Persisted stops in the canonical shape used for change detection. */
export function stopsFromRecord(route: RouteRecord): RouteStopInput[] {
  return [...(route.stops ?? [])]
    .sort((a, b) => a.sequence - b.sequence)
    .map((stop) => ({
      stationId: stop.stationId,
      sequence: stop.sequence,
      distanceKm: stop.distanceKm,
      ...(stop.arrivalOffsetMinutes === undefined
        ? {}
        : { arrivalOffsetMinutes: stop.arrivalOffsetMinutes }),
      ...(stop.departureOffsetMinutes === undefined
        ? {}
        : { departureOffsetMinutes: stop.departureOffsetMinutes }),
      ...(stop.haltMinutes === undefined ? {} : { haltMinutes: stop.haltMinutes }),
    }));
}

/**
 * Converts drafts into the API stop payload. The sequence always follows the
 * visible order (1..N), which satisfies the backend's positive/unique rule.
 */
export function buildRouteStops(drafts: RouteStopDraft[]): RouteStopInput[] {
  return drafts.map((draft, index) => {
    const stop: RouteStopInput = {
      stationId: draft.stationId,
      sequence: index + 1,
      distanceKm: Number(draft.distanceKm),
    };

    const arrival = draft.arrivalOffsetMinutes.trim();
    if (arrival) stop.arrivalOffsetMinutes = Number(arrival);

    const departure = draft.departureOffsetMinutes.trim();
    if (departure) stop.departureOffsetMinutes = Number(departure);

    const halt = draft.haltMinutes.trim();
    if (halt) stop.haltMinutes = Number(halt);

    return stop;
  });
}

function stopSignature(stop: RouteStopInput): string {
  return [
    stop.stationId,
    stop.sequence,
    stop.distanceKm,
    stop.arrivalOffsetMinutes ?? "",
    stop.departureOffsetMinutes ?? "",
    stop.haltMinutes ?? "",
  ].join("|");
}

/** Order-sensitive comparison used to avoid sending unchanged stops. */
export function areRouteStopsEqual(a: RouteStopInput[], b: RouteStopInput[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((stop, index) => stopSignature(stop) === stopSignature(b[index]));
}

function isNonNegativeNumber(value: string): boolean {
  if (value.trim() === "") return false;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0;
}

function isNonNegativeInteger(value: string): boolean {
  if (value.trim() === "") return true;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0;
}

/**
 * Client-side mirror of the backend stop rules: at least two stops, unique
 * stations, non-negative distances and whole non-negative time offsets.
 * Sequence uniqueness is guaranteed because sequences are generated 1..N.
 */
export function validateRouteStops(drafts: RouteStopDraft[]): FieldErrors {
  const errors: FieldErrors = {};
  if (drafts.length < 2) errors.stops = "A route needs at least two stops";

  const seen = new Set<string>();
  drafts.forEach((draft, index) => {
    if (!draft.stationId) {
      errors[`stops.${index}.stationId`] = "Select a station";
    } else if (seen.has(draft.stationId)) {
      errors[`stops.${index}.stationId`] = "A station can only appear once per route";
    } else {
      seen.add(draft.stationId);
    }

    if (!isNonNegativeNumber(draft.distanceKm)) {
      errors[`stops.${index}.distanceKm`] =
        draft.distanceKm.trim() === "" ? "Distance is required" : "Distance must be 0 or more";
    }

    if (!isNonNegativeInteger(draft.arrivalOffsetMinutes)) {
      errors[`stops.${index}.arrivalOffsetMinutes`] =
        "Arrival offset must be a whole number of 0 or more";
    }

    if (!isNonNegativeInteger(draft.departureOffsetMinutes)) {
      errors[`stops.${index}.departureOffsetMinutes`] =
        "Departure offset must be a whole number of 0 or more";
    }

    if (!isNonNegativeInteger(draft.haltMinutes)) {
      errors[`stops.${index}.haltMinutes`] = "Halt must be a whole number of 0 or more";
    }
  });

  return errors;
}

/**
 * Builds the mutation payload. On edit, stops (and a total distance equal to
 * the stored one) are omitted unless they changed, so renaming a route that
 * already has schedules does not trip the stops conflict guard.
 */
export function buildRoutePayload(source: RoutePayloadSource): RouteMutationInput {
  const payload: RouteMutationInput = {
    name: source.name.trim(),
    isActive: source.isActive,
  };

  const code = source.code.trim().toUpperCase();
  if (code) payload.code = code;

  const total = source.totalDistanceKm.trim();
  const parsedTotal = total === "" ? undefined : Number(total);
  if (
    parsedTotal !== undefined &&
    (!source.initial || parsedTotal !== source.initial.totalDistanceKm)
  ) {
    payload.totalDistanceKm = parsedTotal;
  }

  const stops = buildRouteStops(source.drafts);
  if (!source.initial || !areRouteStopsEqual(stops, stopsFromRecord(source.initial))) {
    payload.stops = stops;
  }

  return payload;
}

/**
 * Extracts per-field messages from the backend's Zod issue list. Array paths
 * are joined (e.g. `stops.0.stationId`) so stop-level issues reach the right
 * input.
 */
export function getRouteFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiClientError) || !Array.isArray(error.details)) return {};

  const result: FieldErrors = {};
  for (const issue of error.details) {
    if (!issue || typeof issue !== "object") continue;
    const { path, message } = issue as { path?: unknown; message?: unknown };
    if (typeof message !== "string") continue;
    const key =
      Array.isArray(path) && path.length > 0 ? path.map(String).join(".") : "_form";
    if (!result[key]) result[key] = message;
  }
  return result;
}

/** First -> last station names for the list, or null while names load. */
export function routeStopSummary(
  route: RouteRecord,
  stationNames: Map<string, string>,
): string | null {
  const sorted = [...(route.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
  if (sorted.length === 0) return "No stops";

  const names = sorted.map((stop) => stationNames.get(stop.stationId));
  if (names.some((name) => !name)) return null;
  if (names.length === 1) return names[0] ?? null;
  return `${names[0]} → ${names[names.length - 1]}`;
}
