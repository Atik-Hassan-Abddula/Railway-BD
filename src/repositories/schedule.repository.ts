import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { ScheduleModel, type Schedule } from "@/models/schedule.model";
import { buildPaginatedResult, getSkip } from "@/repositories/base.repository";
import { addDays, parseDateKey } from "@/utils/date-time";

interface ScheduleListParams {
  page: number;
  limit: number;
  trainId?: string;
  routeId?: string;
  routeIds?: string[];
  status?: string;
  date?: string;
}

export const scheduleRepository = {
  async list(params: ScheduleListParams) {
    await connectToDatabase();
    const filter: QueryFilter<Schedule> = {};
    if (params.trainId) filter.trainId = params.trainId;
    if (params.routeId) filter.routeId = params.routeId;
    if (params.routeIds) filter.routeId = { $in: params.routeIds };
    if (params.status) filter.status = params.status as Schedule["status"];
    if (params.date) {
      const dayStart = parseDateKey(params.date);
      filter.departureAt = { $gte: dayStart, $lt: addDays(dayStart, 1) };
    }

    const [items, total] = await Promise.all([
      ScheduleModel.find(filter)
        .sort({ departureAt: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      ScheduleModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },

  async findById(id: string) {
    await connectToDatabase();
    return ScheduleModel.findById(id).lean();
  },

  /**
   * Schedules of the same train whose [departureAt, arrivalAt) window
   * overlaps the given one. Cancelled or explicitly inactive schedules do not
   * block a slot; the edited schedule itself is excluded on updates.
   *
   * NOTE: this deployment uses standalone MongoDB (no transactions), and
   * MongoDB has no range-exclusion constraint. The service check is therefore
   * best-effort: two concurrent writes can both pass it. The residual race is
   * documented rather than hidden.
   */
  async findOverlapping(
    trainId: string,
    departureAt: Date,
    arrivalAt: Date,
    excludeId?: string,
  ) {
    await connectToDatabase();
    const filter: QueryFilter<Schedule> = {
      trainId,
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: { $lt: arrivalAt },
      arrivalAt: { $gt: departureAt },
    };
    if (excludeId) filter._id = { $ne: excludeId };
    return ScheduleModel.findOne(filter).lean();
  },

  async countByTrainId(trainId: string) {
    await connectToDatabase();
    return ScheduleModel.countDocuments({ trainId });
  },

  async countByRouteId(routeId: string) {
    await connectToDatabase();
    return ScheduleModel.countDocuments({ routeId });
  },

  /** Distinct train IDs used by schedules on the given routes. */
  async findTrainIdsByRouteIds(routeIds: string[]) {
    await connectToDatabase();
    if (routeIds.length === 0) return [];
    const trainIds = await ScheduleModel.distinct("trainId", {
      routeId: { $in: routeIds },
      isActive: true,
    });
    return trainIds.map(String);
  },

  async create(data: Partial<Schedule>) {
    await connectToDatabase();
    return ScheduleModel.create(data);
  },

  async updateById(id: string, data: Partial<Schedule>) {
    await connectToDatabase();
    return ScheduleModel.findByIdAndUpdate(id, data, { new: true, runValidators: true }).lean();
  },

  async deleteById(id: string) {
    await connectToDatabase();
    return ScheduleModel.findByIdAndDelete(id).lean();
  },
};
