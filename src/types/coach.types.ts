/** Coach shapes returned by `/api/v1/coaches`. */
export interface CoachRecord {
  _id: string;
  trainId: string;
  code: string;
  coachType?: string;
  capacity: number;
  /** Admin-configured base fare per seat in BDT. */
  baseFare?: number | null;
  order?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields accepted by the coach create/update schemas. */
export interface CoachMutationInput {
  trainId: string;
  code: string;
  coachType?: string;
  capacity: number;
  baseFare?: number | null;
  order?: number;
  isActive?: boolean;
}

export interface CoachSeatGenerationResult {
  created: number;
  skipped: number;
}

/** Minimal seat row used to count seats per coach. */
export interface CoachSeatRow {
  _id: string;
  coachId: string;
  seatNumber: string;
  seatType?: string;
  order?: number;
  isActive?: boolean;
}
