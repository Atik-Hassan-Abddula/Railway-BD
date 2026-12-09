import { Types } from "mongoose";
import { NotFoundError } from "@/lib/api-error";
import { bookingRepository } from "@/repositories/booking.repository";
import type {
  CreatePassengerInput,
  PassengerListQuery,
  UpdatePassengerInput,
} from "@/validations/passenger.schema";

export const passengerService = {
  async list(userId: string, query: PassengerListQuery) {
    return bookingRepository.listPassengers({ ...query, userId });
  },

  async getById(userId: string, id: string) {
    const passenger = await bookingRepository.findPassengerById(id);
    if (!passenger || passenger.userId !== userId) throw new NotFoundError("Passenger");
    return passenger;
  },

  async create(userId: string, input: CreatePassengerInput) {
    const { bookingId, ...rest } = input;
    return bookingRepository.createPassengers([
      {
        ...rest,
        userId,
        ...(bookingId ? { bookingId: new Types.ObjectId(bookingId) } : {}),
      },
    ]);
  },

  async update(userId: string, id: string, input: UpdatePassengerInput) {
    const passenger = await bookingRepository.findPassengerById(id);
    if (!passenger || passenger.userId !== userId) throw new NotFoundError("Passenger");
    // TODO: block edits once the passenger belongs to a confirmed booking.
    const { bookingId, ...rest } = input;
    return bookingRepository.updatePassenger(id, {
      ...rest,
      ...(bookingId ? { bookingId: new Types.ObjectId(bookingId) } : {}),
    });
  },

  async remove(userId: string, id: string) {
    const passenger = await bookingRepository.findPassengerById(id);
    if (!passenger || passenger.userId !== userId) throw new NotFoundError("Passenger");
    // TODO: block deletion once the passenger belongs to a confirmed booking.
    return bookingRepository.deletePassenger(id);
  },
};
