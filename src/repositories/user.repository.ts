import { connectToDatabase } from "@/lib/mongodb";
import { UserProfileModel } from "@/models/user.model";
import { buildPaginatedResult, getSkip, searchFilter } from "@/repositories/base.repository";

export interface UserProfileUpdate {
  phone?: string;
  address?: string;
  lastLoginAt?: Date;
  isActive?: boolean;
}

export const userRepository = {
  async findByAuthUserId(authUserId: string) {
    await connectToDatabase();
    return UserProfileModel.findOne({ authUserId }).lean();
  },

  async upsertByAuthUserId(authUserId: string, data: UserProfileUpdate) {
    await connectToDatabase();
    return UserProfileModel.findOneAndUpdate(
      { authUserId },
      { $set: data, $setOnInsert: { authUserId } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
  },

  async assignStations(authUserId: string, stationIds: string[]) {
    await connectToDatabase();
    return UserProfileModel.findOneAndUpdate(
      { authUserId },
      { $set: { stationIds }, $setOnInsert: { authUserId } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
  },

  async list(params: { page: number; limit: number; search?: string }) {
    await connectToDatabase();
    const regex = searchFilter(params.search);
    const filter = regex ? { $or: [{ authUserId: regex }, { phone: regex }] } : {};

    const [items, total] = await Promise.all([
      UserProfileModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(getSkip(params.page, params.limit))
        .limit(params.limit)
        .lean(),
      UserProfileModel.countDocuments(filter),
    ]);

    return buildPaginatedResult(items, total, params.page, params.limit);
  },
};
