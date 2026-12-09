import { z } from "zod";
import { objectIdSchema, paginationSchema, phoneSchema, searchSchema } from "@/validations/common.schema";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: phoneSchema.optional(),
  address: z.string().trim().max(300).optional(),
});

export const assignStationsSchema = z.object({
  stationIds: z.array(objectIdSchema).max(50),
});

export const userListQuerySchema = paginationSchema.merge(searchSchema);

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AssignStationsInput = z.infer<typeof assignStationsSchema>;
export type UserListQuery = z.infer<typeof userListQuerySchema>;
