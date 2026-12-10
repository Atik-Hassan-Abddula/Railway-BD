import { ConflictError, NotFoundError } from "@/lib/api-error";
import { bookingRepository } from "@/repositories/booking.repository";
import { routeRepository } from "@/repositories/route.repository";
import { stationRepository } from "@/repositories/station.repository";
import { userRepository } from "@/repositories/user.repository";
import type {
  CreateStationInput,
  StationListQuery,
  UpdateStationInput,
} from "@/validations/station.schema";

export const stationService = {
  async list(query: StationListQuery, scopeIds: string[] | null = null) {
    return stationRepository.list({
      ...query,
      ...(scopeIds ? { ids: scopeIds } : {}),
    });
  },

  async getById(id: string) {
    const station = await stationRepository.findById(id);
    if (!station) throw new NotFoundError("Station");
    return station;
  },

  async create(input: CreateStationInput) {
    const existing = await stationRepository.findByCode(input.code);
    if (existing) throw new ConflictError(`A station with code "${input.code}" already exists`);
    return stationRepository.create(input);
  },

  async update(id: string, input: UpdateStationInput) {
    const station = await stationRepository.findById(id);
    if (!station) throw new NotFoundError("Station");

    if (input.code) {
      const byCode = await stationRepository.findByCode(input.code);
      if (byCode && String(byCode._id) !== id) {
        throw new ConflictError(`A station with code "${input.code}" already exists`);
      }
    }

    return stationRepository.updateById(id, input);
  },

  async remove(id: string) {
    const station = await stationRepository.findById(id);
    if (!station) throw new NotFoundError("Station");

    // Routes, bookings and staff assignments all reference the station.
    const [routes, bookings, profiles] = await Promise.all([
      routeRepository.countByStationId(id),
      bookingRepository.countByStationId(id),
      userRepository.countByStationId(id),
    ]);
    if (routes > 0 || bookings > 0 || profiles > 0) {
      throw new ConflictError(
        "Station cannot be deleted while routes, bookings or user assignments reference it",
      );
    }

    return stationRepository.deleteById(id);
  },
};
