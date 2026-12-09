import { z } from "zod";
import { paginationSchema, searchSchema } from "@/validations/common.schema";

export const createStationSchema = z.object({
  code: z.string().trim().min(2).max(10).toUpperCase(),
  name: z.string().trim().min(2).max(150),
  district: z.string().trim().max(100).optional(),
  division: z.string().trim().max(100).optional(),
  address: z.string().trim().max(300).optional(),
  contactPhone: z
    .string()
    .trim()
    .regex(/^(\+?880|0)1[3-9]\d{8}$/, "Invalid Bangladeshi phone number")
    .optional(),
  isActive: z.boolean().optional(),
});

export const updateStationSchema = createStationSchema.partial();

export const stationListQuerySchema = paginationSchema.merge(searchSchema).extend({
  district: z.string().trim().max(100).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateStationInput = z.infer<typeof createStationSchema>;
export type UpdateStationInput = z.infer<typeof updateStationSchema>;
export type StationListQuery = z.infer<typeof stationListQuerySchema>;
