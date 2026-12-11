import { z } from "zod";
import { BOOKING_STATUS_VALUES } from "@/constants/booking-status";
import { dateKeySchema, objectIdSchema, paginationSchema, phoneSchema } from "@/validations/common.schema";

export const bookingPassengerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  age: z.coerce.number().int().min(0).max(120),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  passengerType: z.enum(["ADULT", "CHILD", "STUDENT"]).optional(),
  idType: z.enum(["NID", "PASSPORT", "BIRTH_CERTIFICATE", "NONE"]).optional(),
  idNumber: z.string().trim().max(50).optional(),
});

export const createBookingSchema = z
  .object({
    scheduleId: objectIdSchema,
    journeyDate: dateKeySchema,
    fromStationId: objectIdSchema,
    toStationId: objectIdSchema,
    /**
     * Optional explicit seat selection, one per passenger. When omitted the
     * service keeps the existing automatic allocation for internal callers.
     */
    selectedSeatIds: z.array(objectIdSchema).min(1).max(6).optional(),
    passengers: z.array(bookingPassengerSchema).min(1).max(6),
    contactName: z.string().trim().min(2).max(100),
    contactPhone: phoneSchema,
    contactEmail: z.string().trim().toLowerCase().pipe(z.email()).optional(),
  })
  .refine((data) => data.fromStationId !== data.toStationId, {
    message: "Boarding and destination stations must differ",
    path: ["toStationId"],
  })
  .refine(
    (data) =>
      !data.selectedSeatIds || data.selectedSeatIds.length === data.passengers.length,
    {
      message: "Select exactly one seat per passenger",
      path: ["selectedSeatIds"],
    },
  )
  .refine(
    (data) =>
      !data.selectedSeatIds ||
      new Set(data.selectedSeatIds).size === data.selectedSeatIds.length,
    {
      message: "Selected seats must be unique",
      path: ["selectedSeatIds"],
    },
  );

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, "Idempotency key must be at least 8 characters")
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/, "Invalid idempotency key");

export const bookingListQuerySchema = paginationSchema.extend({
  status: z.enum(BOOKING_STATUS_VALUES).optional(),
  all: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export type BookingPassengerInput = z.infer<typeof bookingPassengerSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
