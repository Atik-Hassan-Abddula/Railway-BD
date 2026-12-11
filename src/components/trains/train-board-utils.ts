import { toDateKey } from "@/utils/date-time";

export interface TrainBoardFilters {
  date: string;
  fromStationId?: string;
  toStationId?: string;
  search?: string;
  /** Extends the board beyond the selected day (fallback lists). */
  upcoming?: boolean;
  page?: number;
  limit?: number;
}

/** Today's date in the railway timezone. */
export function defaultJourneyDate(now: Date = new Date()): string {
  return toDateKey(now);
}

export function buildTrainBoardPath(filters: TrainBoardFilters): string {
  const params = new URLSearchParams({ date: filters.date });
  if (filters.fromStationId && filters.toStationId) {
    params.set("fromStationId", filters.fromStationId);
    params.set("toStationId", filters.toStationId);
  }
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.upcoming) params.set("upcoming", "true");
  if (filters.page !== undefined) params.set("page", String(filters.page));
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));
  return `/api/v1/public/train-schedules?${params.toString()}`;
}

export function buildTrainDetailsPath(
  scheduleId: string,
  filters: { journeyDate?: string; fromStationId?: string; toStationId?: string } = {},
): string {
  const params = new URLSearchParams();
  if (filters.journeyDate) params.set("journeyDate", filters.journeyDate);
  if (filters.fromStationId && filters.toStationId) {
    params.set("fromStationId", filters.fromStationId);
    params.set("toStationId", filters.toStationId);
  }
  const query = params.toString();
  return `/api/v1/public/train-schedules/${scheduleId}${query ? `?${query}` : ""}`;
}

export function buildTrainDetailsPagePath(
  scheduleId: string,
  filters: { journeyDate?: string; fromStationId?: string; toStationId?: string } = {},
): string {
  const params = new URLSearchParams();
  if (filters.journeyDate) params.set("journeyDate", filters.journeyDate);
  if (filters.fromStationId && filters.toStationId) {
    params.set("fromStationId", filters.fromStationId);
    params.set("toStationId", filters.toStationId);
  }
  const query = params.toString();
  return `/trains/${scheduleId}${query ? `?${query}` : ""}`;
}

export function buildBookingPagePath(
  scheduleId: string,
  filters: { journeyDate?: string; fromStationId?: string; toStationId?: string } = {},
): string {
  const params = new URLSearchParams();
  if (filters.journeyDate) params.set("journeyDate", filters.journeyDate);
  if (filters.fromStationId && filters.toStationId) {
    params.set("fromStationId", filters.fromStationId);
    params.set("toStationId", filters.toStationId);
  }
  const query = params.toString();
  return `/book/${scheduleId}${query ? `?${query}` : ""}`;
}
