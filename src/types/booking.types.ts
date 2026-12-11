/** Passenger-facing booking shapes returned by `/api/v1/bookings`. */

export type BookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CANCELLED"
  | "EXPIRED"
  | "COMPLETED"
  | "REFUNDED"
  | "PAYMENT_REVIEW";

export type PaymentStatus =
  | "PENDING"
  | "INITIATED"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "REFUNDED";

export interface BookingSeatAssignment {
  passengerId: string | null;
  passengerName: string | null;
  seatId: string;
  seatNumber: string | null;
  coachId: string | null;
  coachCode: string | null;
  coachType: string | null;
  status: string;
}

export interface BookingFareSnapshot {
  seatId: string;
  coachId: string;
  coachCode?: string | null;
  coachType?: string | null;
  baseAmount: number;
  reservationCharge: number;
  vatPercent: number;
  multiplier: number;
  perSeatAmount: number;
  fareRuleId?: string | null;
  fareSource: "COACH_BASE_FARE" | "FARE_RULE";
  calculatedAt?: string;
}

export interface BookingRecord {
  _id: string;
  reference: string;
  userId?: string;
  scheduleId: string;
  journeyDate: string;
  fromStationId: string;
  toStationId: string;
  passengerIds?: string[];
  seatReservationIds?: string[];
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  totalAmount: number;
  /** Immutable per-seat pricing captured at booking creation. */
  fareSnapshot?: BookingFareSnapshot[];
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  expiresAt?: string | null;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
  // Additive details returned by `?details=true`.
  train?: { _id: string; name: string; code: string; trainType: string | null } | null;
  route?: { _id: string; name: string; code: string | null } | null;
  fromStation?: { _id: string; name: string; code: string } | null;
  toStation?: { _id: string; name: string; code: string } | null;
  journey?: { departureAt: string; arrivalAt: string } | null;
  passengerCount?: number;
  seatAssignments?: BookingSeatAssignment[];
}

export interface BookingPassengerPayload {
  name: string;
  age: number;
  gender: "MALE" | "FEMALE" | "OTHER";
  passengerType?: "ADULT" | "CHILD" | "STUDENT";
  idType?: "NID" | "PASSPORT" | "BIRTH_CERTIFICATE" | "NONE";
  idNumber?: string;
}

export interface CreateBookingPayload {
  scheduleId: string;
  journeyDate: string;
  fromStationId: string;
  toStationId: string;
  selectedSeatIds: string[];
  passengers: BookingPassengerPayload[];
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
}

export interface PassengerProfile {
  _id?: string;
  authUserId: string;
  phone?: string;
  address?: string;
  stationIds?: string[];
  isActive?: boolean;
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt?: string;
}
