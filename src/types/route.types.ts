/** A stop as returned by `/api/v1/routes` (ObjectId already serialized). */
export interface RouteStopRecord {
  stationId: string;
  sequence: number;
  distanceKm: number;
  arrivalOffsetMinutes?: number;
  departureOffsetMinutes?: number;
  haltMinutes?: number;
}

/** Shape returned by `/api/v1/routes` (JSON, not the Mongoose document). */
export interface RouteRecord {
  _id: string;
  name: string;
  code?: string;
  stops?: RouteStopRecord[];
  totalDistanceKm?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/** Fields accepted by the route stop schema. */
export interface RouteStopInput {
  stationId: string;
  sequence: number;
  distanceKm: number;
  arrivalOffsetMinutes?: number;
  departureOffsetMinutes?: number;
  haltMinutes?: number;
}

/** Fields accepted by the route create/update schemas. */
export interface RouteMutationInput {
  name: string;
  code?: string;
  stops?: RouteStopInput[];
  totalDistanceKm?: number;
  isActive?: boolean;
}
