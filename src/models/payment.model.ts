import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { PAYMENT_STATUS_VALUES } from "@/constants/payment-status";

const paymentSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    userId: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "BDT", uppercase: true },
    provider: { type: String, enum: ["SSLCOMMERZ"], default: "SSLCOMMERZ" },
    status: { type: String, enum: PAYMENT_STATUS_VALUES, default: "PENDING" },
    /** SSLCommerz `tran_id` - unique per payment attempt. */
    transactionId: { type: String, unique: true, sparse: true, trim: true },
    gatewayPageUrl: { type: String, trim: true },
    valId: { type: String, trim: true, unique: true, sparse: true },
    bankTransactionId: { type: String, trim: true },
    cardType: { type: String, trim: true },
    gatewayResponse: { type: Schema.Types.Mixed },
    paidAt: { type: Date },
    /** Set only after booking + seat reservations were verified as confirmed. */
    appliedAt: { type: Date },
    applyAttempts: { type: Number, min: 0, default: 0 },
    /** Sanitized description of the last failed application attempt. */
    lastApplyError: { type: String, trim: true, maxlength: 300 },
    /**
     * Set when a validated capture cannot be applied automatically. The
     * payment stays PAID; a human must refund or fulfil it.
     */
    reviewRequired: { type: Boolean, default: false },
    reviewReason: { type: String, trim: true, maxlength: 300 },
    reviewedAt: { type: Date },
    /** Evidence that the gateway validated this capture (even if a duplicate PAID blocked it). */
    capturedAt: { type: Date },
    refundedAmount: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: "payments" },
);

paymentSchema.index({ bookingId: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1 });
// Supports finding PAID payments that still need to be applied to a booking.
paymentSchema.index({ status: 1, appliedAt: 1 });
paymentSchema.index({ status: 1, appliedAt: 1, reviewRequired: 1 });
// At most one PAID payment per booking, enforced by MongoDB even under
// concurrent callbacks. Non-PAID attempts are not constrained.
paymentSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PAID" },
    name: "payment_booking_paid_unique",
  },
);

export type Payment = InferSchemaType<typeof paymentSchema>;

export const PaymentModel: Model<Payment> =
  (models.Payment as Model<Payment> | undefined) ?? model<Payment>("Payment", paymentSchema);
