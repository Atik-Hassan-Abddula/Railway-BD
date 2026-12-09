import { connectToDatabase } from "@/lib/mongodb";
import { NotificationModel } from "@/models/notification.model";
import { NotFoundError } from "@/lib/api-error";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

export interface CreateNotificationInput {
  userId?: string;
  channel?: "EMAIL" | "SMS" | "IN_APP";
  type?:
    | "GENERAL"
    | "BOOKING_CONFIRMED"
    | "BOOKING_CANCELLED"
    | "PAYMENT_SUCCESS"
    | "PAYMENT_FAILED"
    | "REFUND_UPDATE";
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export const notificationService = {
  /**
   * Persists a notification. Delivery (email/SMS) is not configured yet, so
   * the record stays PENDING instead of pretending it was sent.
   */
  async create(input: CreateNotificationInput) {
    await connectToDatabase();
    return NotificationModel.create({
      ...input,
      channel: input.channel ?? "IN_APP",
      type: input.type ?? "GENERAL",
      status: "PENDING",
    });
  },

  async listForUser(userId: string, params: { page: number; limit: number }) {
    await connectToDatabase();
    const filter = { userId };
    const [items, total] = await Promise.all([
      NotificationModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      NotificationModel.countDocuments(filter),
    ]);
    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async markAsRead(userId: string, id: string) {
    await connectToDatabase();
    const notification = await NotificationModel.findOneAndUpdate(
      { _id: id, userId },
      { $set: { status: "READ", readAt: new Date() } },
      { new: true },
    ).lean();
    if (!notification) throw new NotFoundError("Notification");
    return notification;
  },
};
