import { z } from "zod";
import { ASSIGNABLE_ROLES } from "@/config/roles.config";
import { objectIdSchema, paginationSchema, phoneSchema, searchSchema } from "@/validations/common.schema";

export const updateProfileSchema = z.object({
  phone: phoneSchema.optional(),
  address: z.string().trim().max(300).optional(),
});

/**
 * Administrative role assignment. SUPER_ADMIN is not part of the enum, so it
 * is rejected before reaching the service.
 */
export const assignRoleSchema = z.object({
  userId: objectIdSchema,
  role: z.enum(ASSIGNABLE_ROLES),
  stationIds: z.array(objectIdSchema).max(50).optional(),
});

export type AssignRoleInput = z.infer<typeof assignRoleSchema>;

export const assignStationsSchema = z.object({
  stationIds: z.array(objectIdSchema).max(50),
});

/** Admin-only station assignment for a specific user. */
export const adminAssignStationsSchema = assignStationsSchema.extend({
  authUserId: z.string().trim().min(1),
});

export const userListQuerySchema = paginationSchema.merge(searchSchema);

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AssignStationsInput = z.infer<typeof assignStationsSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
