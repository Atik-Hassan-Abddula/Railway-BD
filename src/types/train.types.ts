/** Shape returned by `/api/v1/trains` (JSON, not the Mongoose document). */
export interface TrainRecord {
  _id: string;
  code: string;
  name: string;
  trainType?: string;
  status?: string;
  isActive?: boolean;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields accepted by the train create/update schemas. */
export interface TrainMutationInput {
  code: string;
  name: string;
  trainType?: string;
  status?: string;
  isActive?: boolean;
  description?: string;
}
