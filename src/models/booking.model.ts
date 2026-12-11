import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { BOOKING_STATUS_VALUES } from "@/constants/booking-status";
import { PAYMENT_STATUS_VALUES } from "@/constants/payment-status";

/**
 * Immutable price evidence for one selected seat. Later Coach/FareRule changes
 * never rewrite it, and payment/refund flows keep using booking.totalAmount.
 */
const fareSnapshotSchema = new Schema(
  {
    seatId: { type: Schema.Types.ObjectId, ref: "Seat", required: true },
    coachId: { type: Schema.Types.ObjectId, ref: "Coach", required: true },
    coachCode: { type: String, trim: true },
    coachType: { type: String, trim: true },
    baseAmount: { type: Number, required: true, min: 0 },
    reservationCharge: { type: Number, required: true, min: 0 },
    vatPercent: { type: Number, required: true, min: 0 },
    multiplier: { type: Number, required: true, min: 0 },
    perSeatAmount: { type: Number, required: true, min: 0 },
    fareRuleId: { type: String, trim: true },
    fareSource: {
      type: String,
      enum: ["COACH_BASE_FARE", "FARE_RULE"],
      required: true,
    },
    calculatedAt: { type: Date, required: true },
  },
  { _id: false },
);

export type BookingFareSnapshot = InferSchemaType<typeof fareSnapshotSchema>;

const bookingSchema = new Schema(
  {
    /** Human-readable unique reference, e.g. RB-20261209-K4M2Q. */
    reference: { type: String, required: true, unique: true, trim: true },
    /** Better Auth user id (the auth database is separate from app models). */
    userId: { type: String, required: true, index: true },
    /** Optional client-supplied key that makes booking creation idempotent. */
    idempotencyKey: { type: String, trim: true },
    /** SHA-256 of the canonical request; guards reuse of the key. */
    idempotencyFingerprint: { type: String, trim: true },
    /**
     * Operation id of the inventory hold backing this booking. The hold
     * marker on JourneyInventory is the durable record used to recover an
     * interrupted creation (crash between decrement and reservation insert).
     */
    creationOperationId: { type: String, trim: true },
    /**
     * HOLDING until passengers, reservations and their ids are all durable;
     * RECOVERING while a stale creation is being dismantled; COMPLETE after
     * commit. Missing on legacy bookings and treated as complete.
     */
    creationState: {
      type: String,
      enum: ["HOLDING", "RECOVERING", "COMPLETE"],
      default: "COMPLETE",
    },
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
    /** Per-seat pricing evidence captured when the booking was created. */
    fareSnapshot: { type: [fareSnapshotSchema], default: undefined },
    status: { type: String, enum: BOOKING_STATUS_VALUES, default: "PENDING" },
    paymentStatus: { type: String, enum: PAYMENT_STATUS_VALUES, default: "PENDING" },
    expiresAt: { type: Date },
    confirmedAt: { type: Date },
    expiredAt: { type: Date },
    cancelledAt: { type: Date },
    cancellationReason: { type: String, trim: true },
  },
  { timestamps: true, collection: "bookings" },
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ status: 1, expiresAt: 1 });
bookingSchema.index({ scheduleId: 1, journeyDate: 1 });
// Recovery looks up the booking created by an interrupted operation.
bookingSchema.index(
  { creationOperationId: 1 },
  { partialFilterExpression: { creationOperationId: { $type: "string" } } },
);
bookingSchema.index({ status: 1, creationState: 1, createdAt: 1 });
// A user can only reuse an idempotency key for the same booking. The partial
// filter keeps every booking without a key out of the index.
bookingSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
    name: "booking_user_idempotency_unique",
  },
);

export type Booking = InferSchemaType<typeof bookingSchema>;

export const BookingModel: Model<Booking> =
  (models.Booking as Model<Booking> | undefined) ?? model<Booking>("Booking", bookingSchema);
