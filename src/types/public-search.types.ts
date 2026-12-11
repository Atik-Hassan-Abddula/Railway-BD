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

/** One departure on the public all-trains board. */
export interface PublicTrainSchedule {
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
  departureAt: string;
  arrivalAt: string;
  origin: PublicStopSummary;
  destination: PublicStopSummary;
  stopsCount: number;
  durationMinutes: number | null;
  fare: PublicFareSummary | null;
  availability: PublicAvailability;
  scheduleStatus: string;
}

export interface PublicTrainScheduleStop {
  station: { _id: string; name: string; code: string };
  sequence: number;
  distanceKm: number;
  arrivalAt: string | null;
  departureAt: string | null;
}

export type PublicSeatStatus = "AVAILABLE" | "HELD" | "CONFIRMED" | "UNAVAILABLE";

export interface PublicCoachSeat {
  _id: string;
  seatNumber: string;
  seatType: string;
  status: PublicSeatStatus;
}

export type PublicCoachFareStatus = "AVAILABLE" | "UNAVAILABLE";
export type PublicCoachFareSource = "COACH_BASE_FARE" | "FARE_RULE";

export interface PublicCoachMap {
  _id: string;
  code: string;
  coachType: string;
  capacity: number;
  seats: PublicCoachSeat[];
  /** Authoritative per-seat fare for this coach, or null when unavailable. */
  farePerSeat: number | null;
  fareStatus: PublicCoachFareStatus;
  fareSource: PublicCoachFareSource | null;
}

/** Public, read-only seat map and journey details for one departure. */
export interface PublicTrainScheduleDetails {
  scheduleId: string;
  journeyDate: string;
  departureAt: string;
  arrivalAt: string;
  scheduleStatus: string;
  fareMultiplier: number;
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
    totalDistanceKm: number;
    stops: PublicTrainScheduleStop[];
  };
  from: PublicTrainScheduleStop;
  to: PublicTrainScheduleStop;
  distanceKm: number;
  inventory: {
    totalSeats: number;
    availableSeats: number;
    status: string;
  } | null;
  coaches: PublicCoachMap[];
  /**
   * Backward-compatible class summary. A class is null when any coach of that
   * class has no fare or when coaches of the same class have different fares.
   * New clients should read `coaches[].farePerSeat`.
   */
  faresByCoachType: Record<string, number | null>;
}
