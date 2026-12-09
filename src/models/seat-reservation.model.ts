import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Locks a seat for a booking. One row per seat per journey; the status moves
 * HELD -> CONFIRMED or HELD -> EXPIRED/RELEASED.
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
seatReservationSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: "HELD" } },
);

export type SeatReservation = InferSchemaType<typeof seatReservationSchema>;

export const SeatReservationModel: Model<SeatReservation> =
  (models.SeatReservation as Model<SeatReservation> | undefined) ??
  model<SeatReservation>("SeatReservation", seatReservationSchema);
