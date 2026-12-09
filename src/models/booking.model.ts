import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { BOOKING_STATUS_VALUES } from "@/constants/booking-status";
import { PAYMENT_STATUS_VALUES } from "@/constants/payment-status";

const bookingSchema = new Schema(
  {
    /** Human-readable unique reference, e.g. RB-20261209-K4M2Q. */
    reference: { type: String, required: true, unique: true, trim: true },
    /** Better Auth user id (the auth database is separate from app models). */
    userId: { type: String, required: true, index: true },
    scheduleId: { type: Schema.Types.ObjectId, ref: "Schedule", required: true },
    journeyDate: { type: Date, required: true },
    fromStationId: { type: Schema.Types.ObjectId, ref: "Station", required: true },
    toStationId: { type: Schema.Types.ObjectId, ref: "Station", required: true },
    passengerIds: [{ type: Schema.Types.ObjectId, ref: "Passenger" }],
    seatReservationIds: [{ type: Schema.Types.ObjectId, ref: "SeatReservation" }],
    contactName: { type: String, trim: true },
    contactPhone: { type: String, trim: true },
    contactEmail: { type: String, trim: true, lowercase: true },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    status: { type: String, enum: BOOKING_STATUS_VALUES, default: "PENDING" },
    paymentStatus: { type: String, enum: PAYMENT_STATUS_VALUES, default: "PENDING" },
    expiresAt: { type: Date },
    confirmedAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true },
  },
  { timestamps: true, collection: "bookings" },
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, expiresAt: 1 });
bookingSchema.index({ scheduleId: 1, journeyDate: 1 });

export type Booking = InferSchemaType<typeof bookingSchema>;

export const BookingModel: Model<Booking> =
  (models.Booking as Model<Booking> | undefined) ?? model<Booking>("Booking", bookingSchema);
