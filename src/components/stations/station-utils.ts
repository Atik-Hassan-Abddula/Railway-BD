import { PERMISSIONS } from "@/config/permissions.config";
import { GLOBAL_ROLES, type Role } from "@/config/roles.config";
import { hasPermission } from "@/lib/permissions";
import type { StationMutationInput } from "@/types/station.types";

export interface StationCapabilities {
  /** Edit/delete: admins globally, station managers only for assigned stations. */
  canManage: boolean;
  /** Create: the backend requires a global role (ADMIN/SUPER_ADMIN). */
  canCreate: boolean;
}

export interface StationListParams {
  page?: number;
  limit?: number;
  search?: string;
  district?: string;
  isActive?: boolean;
}

/**
 * Mirrors the backend guard for stations: POST is global-only, while
 * PATCH/DELETE are allowed for station managers on their assigned stations.
 * The station list is already scoped by the API for scoped roles.
 */
export function getStationCapabilities(role: Role): StationCapabilities {
  const canManage = hasPermission(role, PERMISSIONS.STATION_MANAGE);
  return {
    canManage,
    canCreate: canManage && GLOBAL_ROLES.includes(role),
  };
}

/**
 * Creates a clean payload for the station schemas: trims text, stores the
 * code uppercase and drops an empty phone (the backend regex rejects "").
 * Empty district/division/address are kept so an edit can clear them.
 */
export function normalizeStationInput(input: StationMutationInput): StationMutationInput {
  const normalized: StationMutationInput = {
    code: input.code.trim().toUpperCase(),
    name: input.name.trim(),
    district: (input.district ?? "").trim(),
    division: (input.division ?? "").trim(),
    address: (input.address ?? "").trim(),
    isActive: input.isActive ?? true,
  };

  const contactPhone = (input.contactPhone ?? "").trim();
  if (contactPhone) normalized.contactPhone = contactPhone;

  return normalized;
}

/** Builds the `/api/v1/stations` list URL from the supported query params. */
export function buildStationListPath(params: StationListParams = {}): string {
  const searchParams = new URLSearchParams();

  if (params.page !== undefined) searchParams.set("page", String(params.page));
  if (params.limit !== undefined) searchParams.set("limit", String(params.limit));

  const search = params.search?.trim();
  if (search) searchParams.set("search", search);

  const district = params.district?.trim();
  if (district) searchParams.set("district", district);

  if (params.isActive !== undefined) searchParams.set("isActive", String(params.isActive));

  const query = searchParams.toString();
  return query ? `/api/v1/stations?${query}` : "/api/v1/stations";
}
