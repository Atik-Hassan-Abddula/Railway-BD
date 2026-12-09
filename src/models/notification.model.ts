import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const notificationSchema = new Schema(
  {
    /** Better Auth user id. Empty for broadcast notifications. */
    userId: { type: String, index: true },
    channel: { type: String, enum: ["EMAIL", "SMS", "IN_APP"], default: "IN_APP" },
    type: {
      type: String,
      enum: [
        "GENERAL",
        "BOOKING_CONFIRMED",
        "BOOKING_CANCELLED",
        "PAYMENT_SUCCESS",
        "PAYMENT_FAILED",
        "REFUND_UPDATE",
      ],
      default: "GENERAL",
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ["PENDING", "SENT", "FAILED", "READ"], default: "PENDING" },
    readAt: { type: Date },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: "notifications" },
);

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ status: 1 });

export type Notification = InferSchemaType<typeof notificationSchema>;

export const NotificationModel: Model<Notification> =
  (models.Notification as Model<Notification> | undefined) ??
  model<Notification>("Notification", notificationSchema);
