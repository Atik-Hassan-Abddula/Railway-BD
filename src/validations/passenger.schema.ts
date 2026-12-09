import { z } from "zod";
import { objectIdSchema, paginationSchema } from "@/validations/common.schema";

export const createPassengerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  age: z.coerce.number().int().min(0).max(120),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  passengerType: z.enum(["ADULT", "CHILD", "STUDENT"]).optional(),
  idType: z.enum(["NID", "PASSPORT", "BIRTH_CERTIFICATE", "NONE"]).optional(),
  idNumber: z.string().trim().max(50).optional(),
  bookingId: objectIdSchema.optional(),
});

export const updatePassengerSchema = createPassengerSchema.partial();

export const passengerListQuerySchema = paginationSchema.extend({
  bookingId: objectIdSchema.optional(),
});

export type CreatePassengerInput = z.infer<typeof createPassengerSchema>;
export type UpdatePassengerInput = z.infer<typeof updatePassengerSchema>;
export type PassengerListQuery = z.infer<typeof passengerListQuerySchema>;
