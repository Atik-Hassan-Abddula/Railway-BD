import type { QueryFilter, UpdateQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { PaymentModel, type Payment } from "@/models/payment.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface PaymentListParams {
  page: number;
  limit: number;
  status?: string;
  bookingId?: string;
  userId?: string;
}

export const paymentRepository = {
  async create(data: Partial<Payment>) {
    await connectToDatabase();
    return PaymentModel.create(data);
  },

  async findById(id: string) {
    await connectToDatabase();
    return PaymentModel.findById(id).lean();
  },

  async findByTransactionId(transactionId: string) {
    await connectToDatabase();
    return PaymentModel.findOne({ transactionId }).lean();
  },

  async findByBookingId(bookingId: string) {
    await connectToDatabase();
    return PaymentModel.findOne({ bookingId }).sort({ createdAt: -1 }).lean();
  },

  async findByValId(valId: string) {
    await connectToDatabase();
    return PaymentModel.findOne({ valId }).lean();
  },

  /**
   * Claims a payment for completion exactly once. Concurrent callbacks for
   * the same payment cannot both win this update.
   */
  async markPaidIfNotPaid(id: string, update: UpdateQuery<Payment>) {
    await connectToDatabase();
    return PaymentModel.findOneAndUpdate(
      { _id: id, status: { $ne: "PAID" } },
      update,
      { new: true, runValidators: true },
    ).lean();
  },

  /** Updates a payment without ever overwriting a PAID state. */
  async updateIfNotPaid(id: string, update: UpdateQuery<Payment>) {
    await connectToDatabase();
    return PaymentModel.findOneAndUpdate(
      { _id: id, status: { $ne: "PAID" } },
      update,
      { new: true, runValidators: true },
    ).lean();
  },

  async incrementApplyAttempts(id: string) {
    await connectToDatabase();
    return PaymentModel.findByIdAndUpdate(
      id,
      { $inc: { applyAttempts: 1 } },
      { new: true },
    ).lean();
  },

  /**
   * Marks a PAID payment as APPLIED exactly once. The status condition
   * guarantees a payment can never be downgraded by this update.
   */
  async markAppliedIfPaid(id: string, appliedAt: Date) {
    await connectToDatabase();
    return PaymentModel.findOneAndUpdate(
      { _id: id, status: "PAID", appliedAt: null },
      { $set: { appliedAt, lastApplyError: null } },
      { new: true, runValidators: true },
    ).lean();
  },

  /** Records a sanitized application error without changing the status. */
  async recordApplyError(id: string, message: string) {
    await connectToDatabase();
    return PaymentModel.findOneAndUpdate(
      { _id: id, status: "PAID", appliedAt: null },
      { $set: { lastApplyError: message.slice(0, 300) } },
      { new: true },
    ).lean();
  },

  /** Reuses a recently created gateway session instead of opening a new one. */
  async findReusableInitiated(bookingId: string, since: Date) {
    await connectToDatabase();
    return PaymentModel.findOne({
      bookingId,
      status: "INITIATED",
      gatewayPageUrl: { $ne: null },
      createdAt: { $gte: since },
    })
      .sort({ createdAt: -1 })
      .lean();
  },

  async list(params: PaymentListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Payment> = {};
    if (params.status) filter.status = params.status as Payment["status"];
    if (params.bookingId) filter.bookingId = params.bookingId;
    if (params.userId) filter.userId = params.userId;

    const [items, total] = await Promise.all([
      PaymentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      PaymentModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async updateById(id: string, update: UpdateQuery<Payment>) {
    await connectToDatabase();
    return PaymentModel.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
  },

  async updateByTransactionId(transactionId: string, update: UpdateQuery<Payment>) {
    await connectToDatabase();
    return PaymentModel.findOneAndUpdate({ transactionId }, update, {
      new: true,
      runValidators: true,
    }).lean();
  },
};
