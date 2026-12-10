/** Shape returned by `/api/v1/stations` (JSON, not the Mongoose document). */
export interface StationRecord {
  _id: string;
  code: string;
  name: string;
  district?: string;
  division?: string;
  address?: string;
  contactPhone?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields accepted by the station create/update schemas. */
export interface StationMutationInput {
  code: string;
  name: string;
  district?: string;
  division?: string;
  address?: string;
  contactPhone?: string;
  isActive?: boolean;
}
