import type { FilterQuery, UpdateQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { BookingModel, type Booking } from "@/models/booking.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

interface BookingListParams {
  page: number;
  limit: number;
  status?: string;
  userId?: string;
}

export const bookingRepository = {
  async create(data: Partial<Booking>) {
    await connectToDatabase();
    return BookingModel.create(data);
  },

  async findById(id: string) {
    await connectToDatabase();
    return BookingModel.findById(id).lean();
  },

  async findByReference(reference: string) {
    await connectToDatabase();
    return BookingModel.findOne({ reference }).lean();
  },

  async findByIdForUser(id: string, userId: string) {
    await connectToDatabase();
    return BookingModel.findOne({ _id: id, userId }).lean();
  },

  async list(params: BookingListParams) {
    await connectToDatabase();
    const filter: FilterQuery<Booking> = {};
    if (params.status) filter.status = params.status;
    if (params.userId) filter.userId = params.userId;

    const [items, total] = await Promise.all([
      BookingModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      BookingModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async updateById(id: string, update: UpdateQuery<Booking>) {
    await connectToDatabase();
    return BookingModel.findByIdAndUpdate(id, update, { new: true, runValidators: true }).lean();
  },

  async findExpiredPending(now: Date = new Date()) {
    await connectToDatabase();
    return BookingModel.find({ status: "PENDING", expiresAt: { $lte: now } }).lean();
  },
};
