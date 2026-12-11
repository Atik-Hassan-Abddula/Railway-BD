import type { QueryFilter } from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { ScheduleModel, type Schedule } from "@/models/schedule.model";
import { buildPaginatedResult, emptyPaginatedResult, getSkip } from "@/repositories/base.repository";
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

/** Lean rows carry `_id` at runtime even though the inferred schema omits it. */
type PublicScheduleRow = Schedule & { _id: unknown };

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
   * Public, read-only departure search for a Dhaka journey day.
   * Cancelled/inactive schedules are excluded, as are departures before
   * `now`. `dayStart`/`dayEnd` are the Asia/Dhaka day boundaries.
   */
  async listPublic(params: {
    page: number;
    limit: number;
    routeIds: string[];
    trainIds: string[];
    dayStart: Date;
    dayEnd: Date;
    now?: Date;
  }) {
    await connectToDatabase();
    if (params.routeIds.length === 0 || params.trainIds.length === 0) {
      return emptyPaginatedResult<PublicScheduleRow>(params.page, params.limit);
    }

    const now = params.now ?? new Date();
    const notBefore = params.dayStart.getTime() > now.getTime() ? params.dayStart : now;
    const filter: QueryFilter<Schedule> = {
      routeId: { $in: params.routeIds },
      trainId: { $in: params.trainIds },
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: { $gte: notBefore, $lt: params.dayEnd },
    };

    const [items, total] = await Promise.all([
      ScheduleModel.find(filter)
        .sort({ departureAt: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      ScheduleModel.countDocuments(filter),
    ]);

    // Lean documents carry `_id` at runtime even though the inferred schema
    // type omits it, so the public row type states it explicitly.
    return buildPaginatedResult<PublicScheduleRow>(
      items as PublicScheduleRow[],
      total,
      params.page,
      params.limit,
    );
  },

  /**
   * Public all-trains board. Unlike `listPublic` it does not require a station
   * pair: `routeIds`/`trainIds` are optional filters, and an explicitly empty
   * array means "no matches".
   */
  async listPublicBoard(params: {
    page: number;
    limit: number;
    routeIds?: string[];
    trainIds?: string[];
    dayStart: Date;
    /** `null` means "all later dates" (next-available fallback). */
    dayEnd: Date | null;
    now?: Date;
  }) {
    await connectToDatabase();
    if (params.routeIds?.length === 0 || params.trainIds?.length === 0) {
      return emptyPaginatedResult<PublicScheduleRow>(params.page, params.limit);
    }

    const now = params.now ?? new Date();
    const notBefore = params.dayStart.getTime() > now.getTime() ? params.dayStart : now;
    const filter: QueryFilter<Schedule> = {
      status: { $ne: "CANCELLED" },
      isActive: { $ne: false },
      departureAt: params.dayEnd
        ? { $gte: notBefore, $lt: params.dayEnd }
        : { $gte: notBefore },
    };
    if (params.routeIds) filter.routeId = { $in: params.routeIds };
    if (params.trainIds) filter.trainId = { $in: params.trainIds };

    const [items, total] = await Promise.all([
      ScheduleModel.find(filter)
        .sort({ departureAt: 1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      ScheduleModel.countDocuments(filter),
    ]);

    return buildPaginatedResult<PublicScheduleRow>(
      items as PublicScheduleRow[],
      total,
      params.page,
      params.limit,
    );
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
