import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { TrainModel, type Train } from "@/models/train.model";
import { buildPaginatedResult, getSkip, searchFilter } from "@/repositories/base.repository";

interface TrainListParams {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  trainType?: string;
}

export const trainRepository = {
  async list(params: TrainListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Train> = {};
    const regex = searchFilter(params.search);
    if (regex) filter.$or = [{ name: regex }, { code: regex }];
    if (params.status) filter.status = params.status as Train["status"];
    if (params.trainType) filter.trainType = params.trainType as Train["trainType"];

    const [items, total] = await Promise.all([
      TrainModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      TrainModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return TrainModel.findById(id).lean();
  },

  async findByCode(code: string) {
    await connectToDatabase();
    return TrainModel.findOne({ code: code.toUpperCase() }).lean();
  },

  /** IDs of trains whose name or code matches a public search term. */
  async findIdsBySearch(search: string) {
    await connectToDatabase();
    const regex = searchFilter(search);
    if (!regex) return [];
    const trains = await TrainModel.find({ $or: [{ name: regex }, { code: regex }] })
      .select("_id")
      .limit(500)
      .lean();
    return trains.map((train) => String(train._id));
  },

  /** IDs of trains eligible for public service (inactive trains excluded). */
  async findActiveIds() {
    await connectToDatabase();
    const ids = await TrainModel.distinct("_id", {
      isActive: { $ne: false },
      status: { $ne: "INACTIVE" },
    });
    return ids.map(String);
  },

  async findByIds(ids: string[]) {
    await connectToDatabase();
    if (ids.length === 0) return [];
    return TrainModel.find({ _id: { $in: ids } }).lean();
  },

  async create(data: Partial<Train>) {
    await connectToDatabase();
    return TrainModel.create(data);
  },

  async updateById(id: string, data: Partial<Train>) {
    await connectToDatabase();
    return TrainModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return TrainModel.findByIdAndDelete(id).lean();
  },
};
