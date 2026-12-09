import { Types } from "mongoose";
import { BOOKING_STATUSES } from "@/constants/booking-status";
import { ConflictError, NotFoundError } from "@/lib/api-error";
import { bookingRepository } from "@/repositories/booking.repository";
import type {
  CreatePassengerInput,
  PassengerListQuery,
  UpdatePassengerInput,
} from "@/validations/passenger.schema";

/**
 * A passenger may only be attached to (or edited through) a booking that
 * belongs to the current user and is still editable (PENDING).
 * A booking owned by someone else is reported as not found to avoid leaking
 * its existence.
 */
async function assertBookingEditable(userId: string, bookingId: string): Promise<void> {
  const booking = await bookingRepository.findByIdForUser(bookingId, userId);
  if (!booking) throw new NotFoundError("Booking");

  if (booking.status !== BOOKING_STATUSES.PENDING) {
    throw new ConflictError(
      `Passengers can only be changed while the booking is pending (current status: ${booking.status})`,
    );
  }
}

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

    if (bookingId) {
      await assertBookingEditable(userId, bookingId);
    }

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

    const { bookingId, ...rest } = input;
    const currentBookingId = passenger.bookingId ? String(passenger.bookingId) : null;

    if (currentBookingId) {
      await assertBookingEditable(userId, currentBookingId);

      if (bookingId && bookingId !== currentBookingId) {
        throw new ConflictError(
          "A passenger attached to a booking cannot be moved to another booking",
        );
      }
    } else if (bookingId) {
      await assertBookingEditable(userId, bookingId);
    }

    return bookingRepository.updatePassenger(id, {
      ...rest,
      ...(!currentBookingId && bookingId
        ? { bookingId: new Types.ObjectId(bookingId) }
        : {}),
    });
  },

  async remove(userId: string, id: string) {
    const passenger = await bookingRepository.findPassengerById(id);
    if (!passenger || passenger.userId !== userId) throw new NotFoundError("Passenger");

    if (passenger.bookingId) {
      throw new ConflictError(
        "A passenger attached to a booking cannot be deleted directly. Cancel the booking instead.",
      );
    }

    return bookingRepository.deletePassenger(id);
  },
};
