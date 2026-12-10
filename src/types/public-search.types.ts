/** Types for the anonymous `/api/v1/public/*` endpoints. */

export type PublicAvailabilityStatus =
  | "AVAILABLE"
  | "SOLD_OUT"
  | "CLOSED"
  | "NOT_AVAILABLE";

/** Inventory is a whole-journey pool, never segment-specific. */
export interface PublicAvailability {
  scope: "WHOLE_JOURNEY";
  status: PublicAvailabilityStatus;
  totalSeats: number | null;
  availableSeats: number | null;
}

export interface PublicFareSummary {
  perPassenger: number;
  currency: string;
}

export interface PublicStationSummary {
  _id: string;
  code: string;
  name: string;
  district?: string;
  division?: string;
}

export interface PublicStopSummary {
  station: { _id: string; name: string; code: string };
  sequence: number;
  /** ISO instant, or null when the route has no offset for this stop. */
  departureAt?: string | null;
  arrivalAt?: string | null;
}

export interface PublicScheduleResult {
  scheduleId: string;
  train: {
    _id: string;
    name: string;
    code: string;
    trainType: string | null;
  };
  route: {
    _id: string;
    name: string;
    code: string | null;
  };
  journeyDate: string;
  from: PublicStopSummary;
  to: PublicStopSummary;
  durationMinutes: number | null;
  fare: PublicFareSummary | null;
  availability: PublicAvailability;
  scheduleStatus: string;
}
