import { z } from "zod";
import { dateKeySchema, objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const INVENTORY_STATUSES = ["OPEN", "CLOSED", "SOLD_OUT"] as const;

export const createJourneyInventorySchema = z.object({
  scheduleId: objectIdSchema,
  journeyDate: dateKeySchema,
  totalSeats: z.coerce.number().int().min(1).max(100_000).optional(),
  baseFare: z.coerce.number().min(0).max(10_000_000).optional(),
  status: z.enum(INVENTORY_STATUSES).optional(),
});

export const updateJourneyInventorySchema = z
  .object({
    totalSeats: z.coerce.number().int().min(1).max(100_000).optional(),
    baseFare: z.coerce.number().min(0).max(10_000_000).optional(),
    status: z.enum(INVENTORY_STATUSES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "At least one field is required");

export const journeyInventoryListQuerySchema = paginationSchema.extend({
  scheduleId: objectIdSchema.optional(),
  journeyDate: dateKeySchema.optional(),
  status: z.enum(INVENTORY_STATUSES).optional(),
});

export const generateJourneyInventorySchema = z.object({
  scheduleId: objectIdSchema,
  journeyDate: dateKeySchema,
});

export const inventoryAvailabilityQuerySchema = z.object({
  scheduleId: objectIdSchema,
  journeyDate: dateKeySchema,
});

export type CreateJourneyInventoryInput = z.infer<typeof createJourneyInventorySchema>;
export type UpdateJourneyInventoryInput = z.infer<typeof updateJourneyInventorySchema>;
export type JourneyInventoryListQuery = z.infer<typeof journeyInventoryListQuerySchema>;
export type GenerateJourneyInventoryInput = z.infer<typeof generateJourneyInventorySchema>;
export type InventoryAvailabilityQuery = z.infer<typeof inventoryAvailabilityQuerySchema>;
