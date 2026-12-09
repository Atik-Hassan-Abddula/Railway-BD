import type { FilterQuery } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { RouteModel, type Route } from "@/models/route.model";
import { buildPaginatedResult, getSkip, searchFilter } from "@/repositories/base.repository";

interface RouteListParams {
  page: number;
  limit: number;
  search?: string;
  stationId?: string;
}

export const routeRepository = {
  async list(params: RouteListParams) {
    await connectToDatabase();
    const filter: FilterQuery<Route> = {};
    const regex = searchFilter(params.search);
    if (regex) filter.$or = [{ name: regex }, { code: regex }];
    if (params.stationId) filter["stops.stationId"] = params.stationId;

    const [items, total] = await Promise.all([
      RouteModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      RouteModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return RouteModel.findById(id).lean();
  },

  async create(data: Partial<Route>) {
    await connectToDatabase();
    return RouteModel.create(data);
  },

  async updateById(id: string, data: Partial<Route>) {
    await connectToDatabase();
    return RouteModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return RouteModel.findByIdAndDelete(id).lean();
  },
};
