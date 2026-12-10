import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { SeatModel, type Seat } from "@/models/seat.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

export const seatRepository = {
  async list(params: { page: number; limit: number; coachId?: string; coachIds?: string[] }) {
    await connectToDatabase();
    const filter: QueryFilter<Seat> = {};
    if (params.coachId) filter.coachId = params.coachId;
    if (params.coachIds) filter.coachId = { $in: params.coachIds };

    const [items, total] = await Promise.all([
      SeatModel.find(filter)
        .sort({ coachId: 1, order: 1, seatNumber: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      SeatModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return SeatModel.findById(id).lean();
  },

  async findByIds(ids: string[]) {
    await connectToDatabase();
    return SeatModel.find({ _id: { $in: ids } }).lean();
  },

  async findByCoachAndNumber(coachId: string, seatNumber: string) {
    await connectToDatabase();
    return SeatModel.findOne({ coachId, seatNumber }).lean();
  },

  async listByCoach(coachId: string) {
    await connectToDatabase();
    return SeatModel.find({ coachId, isActive: true }).sort({ order: 1 }).lean();
  },

  /** Every seat of a coach, including inactive ones (number uniqueness). */
  async listAllByCoach(coachId: string) {
    await connectToDatabase();
    return SeatModel.find({ coachId }).sort({ order: 1 }).lean();
  },

  async countByCoachId(coachId: string) {
    await connectToDatabase();
    return SeatModel.countDocuments({ coachId });
  },

  async create(data: Partial<Seat>) {
    await connectToDatabase();
    return SeatModel.create(data);
  },

  async createMany(docs: Partial<Seat>[]) {
    await connectToDatabase();
    // Unordered so every non-duplicate is attempted; the caller interprets
    // the bulk result instead of trusting a partial insert.
    return SeatModel.insertMany(docs, { ordered: false });
  },

  async updateById(id: string, data: Partial<Seat>) {
    await connectToDatabase();
    return SeatModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return SeatModel.findByIdAndDelete(id).lean();
  },
};
