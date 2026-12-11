import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Locks a seat for a booking. One row per seat per journey; the status moves
 * HELD -> CONFIRMED or HELD -> EXPIRED/RELEASED.
 *
 * Expired HELD rows are removed by an explicit cleanup job (never by TTL
 * alone), because removing a row must also restore journey inventory.
 */
const seatReservationSchema = new Schema(
  {
    journeyInventoryId: {
      type: Schema.Types.ObjectId,
      ref: "JourneyInventory",
      required: true,
    },
    seatId: { type: Schema.Types.ObjectId, ref: "Seat", required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    passengerId: { type: Schema.Types.ObjectId, ref: "Passenger" },
    /** Creation operation, so recovery can find partially inserted rows. */
    operationId: { type: String, trim: true },
    status: {
      type: String,
      enum: ["HELD", "CONFIRMED", "RELEASED", "EXPIRED"],
      default: "HELD",
    },
    expiresAt: { type: Date },
  },
  { timestamps: true, collection: "seat_reservations" },
);

seatReservationSchema.index({ journeyInventoryId: 1, seatId: 1 }, { unique: true });
seatReservationSchema.index({ bookingId: 1 });
seatReservationSchema.index({ operationId: 1, status: 1 });
// Expired holds are cleaned explicitly (see booking.service.ts) so inventory
// can be restored. A TTL index would silently delete rows without adjusting
// JourneyInventory.availableSeats.
seatReservationSchema.index({ status: 1, expiresAt: 1 });

export type SeatReservation = InferSchemaType<typeof seatReservationSchema>;

export const SeatReservationModel: Model<SeatReservation> =
  (models.SeatReservation as Model<SeatReservation> | undefined) ??
  model<SeatReservation>("SeatReservation", seatReservationSchema);
