import { z } from "zod";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const SEAT_TYPES = [
  "WINDOW",
  "AISLE",
  "MIDDLE",
  "BERTH_LOWER",
  "BERTH_UPPER",
  "OTHER",
] as const;

export const createSeatSchema = z.object({
  coachId: objectIdSchema,
  seatNumber: z.string().trim().min(1).max(20),
  seatType: z.enum(SEAT_TYPES).optional(),
  order: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateSeatSchema = createSeatSchema.partial();

export const seatListQuerySchema = paginationSchema.extend({
  coachId: objectIdSchema.optional(),
});

export type CreateSeatInput = z.infer<typeof createSeatSchema>;
export type UpdateSeatInput = z.infer<typeof updateSeatSchema>;
export type SeatListQuery = z.infer<typeof seatListQuerySchema>;
