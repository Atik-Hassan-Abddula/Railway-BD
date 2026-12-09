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
    refundedAmount: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: "payments" },
);

paymentSchema.index({ bookingId: 1, createdAt: -1 });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1 });

export type Payment = InferSchemaType<typeof paymentSchema>;

export const PaymentModel: Model<Payment> =
  (models.Payment as Model<Payment> | undefined) ?? model<Payment>("Payment", paymentSchema);
