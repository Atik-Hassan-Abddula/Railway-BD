import type { QueryFilter, UpdateQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { RefundModel, type Refund } from "@/models/refund.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface RefundListParams {
  page: number;
  limit: number;
  status?: string;
  userId?: string;
}

export const refundRepository = {
  async create(data: Partial<Refund>) {
    await connectToDatabase();
    return RefundModel.create(data);
  },

  async findById(id: string) {
    await connectToDatabase();
    return RefundModel.findById(id).lean();
  },

  async findByBookingId(bookingId: string) {
    await connectToDatabase();
    return RefundModel.findOne({ bookingId }).sort({ createdAt: -1 }).lean();
  },

  async list(params: RefundListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Refund> = {};
    if (params.status) filter.status = params.status as Refund["status"];
    if (params.userId) filter.userId = params.userId;

    const [items, total] = await Promise.all([
      RefundModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      RefundModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async updateById(id: string, update: UpdateQuery<Refund>) {
    await connectToDatabase();
    return RefundModel.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
  },
};
