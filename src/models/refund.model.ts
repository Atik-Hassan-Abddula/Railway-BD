import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const refundSchema = new Schema(
  {
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true },
    userId: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, trim: true },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "PROCESSED", "FAILED"],
      default: "PENDING",
    },
    providerRefundId: { type: String, trim: true },
    processedBy: { type: String, trim: true },
    processedAt: { type: Date },
    notes: { type: String, trim: true },
  },
  { timestamps: true, collection: "refunds" },
);

refundSchema.index({ paymentId: 1 });
refundSchema.index({ status: 1, createdAt: -1 });

export type Refund = InferSchemaType<typeof refundSchema>;

export const RefundModel: Model<Refund> =
  (models.Refund as Model<Refund> | undefined) ?? model<Refund>("Refund", refundSchema);
