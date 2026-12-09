import { ConflictError, NotFoundError } from "@/lib/api-error";
import { stationRepository } from "@/repositories/station.repository";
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
    // TODO: block deletion when routes, schedules or bookings reference it.
    return stationRepository.deleteById(id);
  },
};
