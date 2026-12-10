import { isValidDateKey } from "@/utils/date-time";
import type {
  PublicAvailability,
  PublicAvailabilityStatus,
  PublicFareSummary,
} from "@/types/public-search.types";

/** Minimal reader so this works with URLSearchParams and Next's ReadonlyURLSearchParams. */
export interface SearchParamReader {
  get(key: string): string | null;
}

export interface PublicSearchQuery {
  fromStationId: string;
  toStationId: string;
  date: string;
  page: number;
}

/** Validates the `/search` URL. Returns null for an incomplete/unsafe query. */
export function parsePublicSearchQuery(
  reader: SearchParamReader,
): PublicSearchQuery | null {
  const fromStationId = reader.get("fromStationId")?.trim() ?? "";
  const toStationId = reader.get("toStationId")?.trim() ?? "";
  const date = reader.get("date")?.trim() ?? "";
  const pageValue = reader.get("page");
  const page = pageValue === null || pageValue === "" ? 1 : Number(pageValue);

  if (!fromStationId || !toStationId || fromStationId === toStationId) return null;
  if (!isValidDateKey(date)) return null;
  if (!Number.isInteger(page) || page < 1) return null;

  return { fromStationId, toStationId, date, page };
}

export function buildPublicStationListPath(
  params: { page?: number; limit?: number; search?: string } = {},
): string {
  const searchParams = new URLSearchParams();
  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));
  if (params.search?.trim()) searchParams.set("search", params.search.trim());

  const query = searchParams.toString();
  return query ? `/api/v1/public/stations?${query}` : "/api/v1/public/stations";
}

export function buildPublicScheduleSearchPath(params: {
  fromStationId: string;
  toStationId: string;
  date: string;
  page?: number;
  limit?: number;
}): string {
  const searchParams = new URLSearchParams({
    fromStationId: params.fromStationId,
    toStationId: params.toStationId,
    date: params.date,
  });
  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));

  return `/api/v1/public/schedules?${searchParams.toString()}`;
}

/** URL of the passenger search results page. */
export function buildTrainSearchPagePath(params: {
  fromStationId: string;
  toStationId: string;
  date: string;
  page?: number;
}): string {
  const searchParams = new URLSearchParams({
    fromStationId: params.fromStationId,
    toStationId: params.toStationId,
    date: params.date,
  });
  if (params.page !== undefined) searchParams.set("page", String(params.page));

  return `/search?${searchParams.toString()}`;
}

export const AVAILABILITY_LABELS: Record<PublicAvailabilityStatus, string> = {
  AVAILABLE: "Seats available",
  SOLD_OUT: "Sold out",
  CLOSED: "Booking closed",
  NOT_AVAILABLE: "Inventory not open",
};

export function availabilityTone(
  status: PublicAvailabilityStatus,
): "green" | "amber" | "slate" {
  if (status === "AVAILABLE") return "green";
  if (status === "SOLD_OUT") return "amber";
  return "slate";
}

/** Explains the whole-journey count without implying segment availability. */
export function availabilityDetail(availability: PublicAvailability): string {
  switch (availability.status) {
    case "AVAILABLE":
      return availability.availableSeats !== null && availability.totalSeats !== null
        ? `${availability.availableSeats} of ${availability.totalSeats} seats available (whole journey)`
        : "Seats available (whole journey)";
    case "SOLD_OUT":
      return "No seats available (whole journey)";
    case "CLOSED":
      return "Inventory is closed for booking";
    default:
      return "Inventory has not been opened for this departure";
  }
}

export function formatFare(fare: PublicFareSummary | null): string {
  return fare ? `BDT ${fare.perPassenger} per passenger` : "Fare unavailable";
}
