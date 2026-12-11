import type { QueryFilter } from "mongoose";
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
    const filter: QueryFilter<Route> = {};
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

  async findByIds(ids: string[]) {
    await connectToDatabase();
    if (ids.length === 0) return [];
    return RouteModel.find({ _id: { $in: ids } }).lean();
  },

  /** Active routes containing both stations (order is checked by the service). */
  async findByStationPair(fromStationId: string, toStationId: string) {
    await connectToDatabase();
    return RouteModel.find({
      isActive: { $ne: false },
      "stops.stationId": { $all: [fromStationId, toStationId] },
    }).lean();
  },

  /** Route IDs that include at least one of the given stations. */
  async findIdsByStationIds(stationIds: string[]) {
    await connectToDatabase();
    if (stationIds.length === 0) return [];
    const routes = await RouteModel.find({ "stops.stationId": { $in: stationIds } })
      .select("_id")
      .lean();
    return routes.map((route) => String(route._id));
  },

  async countByStationId(stationId: string) {
    await connectToDatabase();
    return RouteModel.countDocuments({ "stops.stationId": stationId });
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
