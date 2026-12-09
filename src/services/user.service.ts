import { connectToDatabase } from "@/lib/mongodb";
import { StationModel } from "@/models/station.model";
import { ValidationError } from "@/lib/api-error";
import { stationRepository } from "@/repositories/station.repository";
import { userRepository } from "@/repositories/user.repository";
import type { AssignStationsInput, UpdateProfileInput, UserListQuery } from "@/validations/user.schema";

export const userService = {
  async getProfile(authUserId: string) {
    return userRepository.findByAuthUserId(authUserId);
  },

  async updateProfile(authUserId: string, input: UpdateProfileInput) {
    return userRepository.upsertByAuthUserId(authUserId, input);
  },

  async listUsers(query: UserListQuery) {
    return userRepository.list(query);
  },

  async assignStations(authUserId: string, input: AssignStationsInput) {
    const uniqueIds = [...new Set(input.stationIds)];
    const stations = await stationRepository.findByIds(uniqueIds);
    if (stations.length !== uniqueIds.length) {
      throw new ValidationError("One or more stations do not exist");
    }
    return userRepository.assignStations(authUserId, uniqueIds);
  },

  /** Ensures a profile row exists for a Better Auth user. */
  async ensureProfile(authUserId: string) {
    await connectToDatabase();
    return userRepository.upsertByAuthUserId(authUserId, {});
  },

  /** Station-scoped access check used by managers/checkers. */
  async getAssignedStations(authUserId: string) {
    const profile = await userRepository.findByAuthUserId(authUserId);
    if (!profile?.stationIds?.length) return [];
    return StationModel.find({ _id: { $in: profile.stationIds } }).lean();
  },
};
