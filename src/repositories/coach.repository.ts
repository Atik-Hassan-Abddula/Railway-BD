import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { CoachModel, type Coach } from "@/models/coach.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";

export const coachRepository = {
  async list(params: { page: number; limit: number; trainId?: string; trainIds?: string[] }) {
    await connectToDatabase();
    const filter: QueryFilter<Coach> = {};
    if (params.trainId) filter.trainId = params.trainId;
    if (params.trainIds) filter.trainId = { $in: params.trainIds };

    const [items, total] = await Promise.all([
      CoachModel.find(filter)
        .sort({ trainId: 1, order: 1, code: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      CoachModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return CoachModel.findById(id).lean();
  },

  async countByTrainId(trainId: string) {
    await connectToDatabase();
    return CoachModel.countDocuments({ trainId });
  },

  async findByTrainAndCode(trainId: string, code: string) {
    await connectToDatabase();
    return CoachModel.findOne({ trainId, code: code.toUpperCase() }).lean();
  },

  async findByIds(ids: string[]) {
    await connectToDatabase();
    if (ids.length === 0) return [];
    return CoachModel.find({ _id: { $in: ids } }).lean();
  },

  async listByTrain(trainId: string) {
    await connectToDatabase();
    return CoachModel.find({ trainId, isActive: true }).sort({ order: 1 }).lean();
  },

  /** Coach IDs belonging to the given trains. */
  async findIdsByTrainIds(trainIds: string[]) {
    await connectToDatabase();
    if (trainIds.length === 0) return [];
    const coaches = await CoachModel.find({ trainId: { $in: trainIds }, isActive: true })
      .select("_id")
      .lean();
    return coaches.map((coach) => String(coach._id));
  },

  async create(data: Partial<Coach>) {
    await connectToDatabase();
    return CoachModel.create(data);
  },

  async updateById(id: string, data: Partial<Coach>) {
    await connectToDatabase();
    return CoachModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return CoachModel.findByIdAndDelete(id).lean();
  },
};
