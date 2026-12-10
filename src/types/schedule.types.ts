/** Schedule statuses accepted by the backend enum. */
export type ScheduleStatus = "SCHEDULED" | "DELAYED" | "CANCELLED" | "COMPLETED";

/** Shape returned by `/api/v1/schedules` (JSON, not the Mongoose document). */
export interface ScheduleRecord {
  _id: string;
  trainId: string;
  routeId: string;
  departureAt: string;
  arrivalAt: string;
  status?: ScheduleStatus;
  fareMultiplier?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields accepted by the schedule create/update schemas. */
export interface ScheduleMutationInput {
  trainId: string;
  routeId: string;
  departureAt: string;
  arrivalAt: string;
  fareMultiplier?: number;
  status?: ScheduleStatus;
  isActive?: boolean;
}

/** Supported `/api/v1/schedules` list query params. */
export interface ScheduleListParams {
  page?: number;
  limit?: number;
  trainId?: string;
  routeId?: string;
  status?: ScheduleStatus;
  /** Departure day in Asia/Dhaka (`YYYY-MM-DD`). */
  date?: string;
}
