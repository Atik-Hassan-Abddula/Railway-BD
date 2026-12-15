import { z } from "zod";
import { objectIdSchema, paginationSchema, searchSchema } from "@/validations/common.schema";

export const passengerListQuerySchema = paginationSchema.merge(searchSchema).extend({
  status: z.enum(["active", "inactive"]).optional(),
  registeredFrom: z.coerce.date().optional(),
  registeredTo: z.coerce.date().optional(),
});

export const passengerStatusSchema = z.object({
  isActive: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const passengerIdParamSchema = z.object({
  id: objectIdSchema,
});

export const passengerDetailsQuerySchema = z.object({});

export type PassengerListQuery = z.infer<typeof passengerListQuerySchema>;
export type PassengerStatusInput = z.infer<typeof passengerStatusSchema>;
export type PassengerDetailsQuery = z.infer<typeof passengerDetailsQuerySchema>;
