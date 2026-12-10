/** Inventory statuses accepted by the backend enum. */
export type InventoryStatus = "OPEN" | "CLOSED" | "SOLD_OUT";

/** Shape returned by `/api/v1/journey-inventory` (JSON). */
export interface JourneyInventoryRecord {
  _id: string;
  scheduleId: string;
  /** ISO instant at Asia/Dhaka midnight of the departure day. */
  journeyDate: string;
  totalSeats: number;
  availableSeats: number;
  baseFare?: number;
  status?: InventoryStatus;
  createdAt?: string;
  updatedAt?: string;
}

/** `POST /api/v1/journey-inventory/generate` result. */
export interface InventoryGenerationResult {
  created: boolean;
  inventory: JourneyInventoryRecord;
}

/** `GET /api/v1/journey-inventory/availability` result. */
export interface InventoryAvailabilitySummary {
  scheduleId: string;
  /** `YYYY-MM-DD` journey date key. */
  journeyDate: string;
  totalSeats: number;
  availableSeats: number;
  /** Includes HELD and CONFIRMED reservations. */
  reservedSeats: number;
  status: InventoryStatus;
}

export interface InventoryListParams {
  page?: number;
  limit?: number;
  scheduleId?: string;
  journeyDate?: string;
  status?: InventoryStatus;
}
