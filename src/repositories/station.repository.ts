import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { StationModel, type Station } from "@/models/station.model";
import { buildPaginatedResult, getSkip, searchFilter } from "@/repositories/base.repository";

interface StationListParams {
  page: number;
  limit: number;
  search?: string;
  district?: string;
  isActive?: boolean;
  ids?: string[];
}

export const stationRepository = {
  async list(params: StationListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Station> = {};
    const regex = searchFilter(params.search);
    if (regex) filter.$or = [{ name: regex }, { code: regex }, { district: regex }];
    if (params.district) filter.district = params.district;
    if (params.isActive !== undefined) filter.isActive = params.isActive;
    if (params.ids) filter._id = { $in: params.ids };

    const [items, total] = await Promise.all([
      StationModel.find(filter)
        .sort({ name: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      StationModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return StationModel.findById(id).lean();
  },

  async findByCode(code: string) {
    await connectToDatabase();
    return StationModel.findOne({ code: code.toUpperCase() }).lean();
  },

  async findByIds(ids: string[]) {
    await connectToDatabase();
    return StationModel.find({ _id: { $in: ids } }).lean();
  },

  /**
   * Public catalogue projection: active stations only, and only display
   * fields (no address, phone or administrative data).
   */
  async listPublic(params: { page: number; limit: number; search?: string }) {
    await connectToDatabase();
    const filter: QueryFilter<Station> = { isActive: { $ne: false } };
    const regex = searchFilter(params.search);
    if (regex) filter.$or = [{ name: regex }, { code: regex }, { district: regex }];

    const [items, total] = await Promise.all([
      StationModel.find(filter)
        .select("code name district division")
        .sort({ name: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      StationModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async create(data: Partial<Station>) {
    await connectToDatabase();
    return StationModel.create(data);
  },

  async updateById(id: string, data: Partial<Station>) {
    await connectToDatabase();
    return StationModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return StationModel.findByIdAndDelete(id).lean();
  },
};
