import { createHash } from "node:crypto";
import type { CreateBookingInput } from "@/validations/booking.schema";

/**
 * Deterministic fingerprint of everything that defines a booking request.
 *
 * Canonicalization rules:
 * - Object keys are written in a fixed order (JSON preserves insertion order).
 * - ObjectIds are lowercased.
 * - Omitted optional passenger fields are normalized to the values the service
 *   actually persists (`ADULT`, `NONE`, no id number), and a missing email is
 *   `null`, so semantically identical requests hash identically.
 * - `selectedSeatIds` keeps its order: seat i is assigned to passenger i.
 */
export function bookingRequestFingerprint(input: CreateBookingInput): string {
  const canonical = {
    scheduleId: input.scheduleId.toLowerCase(),
    journeyDate: input.journeyDate,
    fromStationId: input.fromStationId.toLowerCase(),
    toStationId: input.toStationId.toLowerCase(),
    selectedSeatIds: input.selectedSeatIds
      ? input.selectedSeatIds.map((id) => id.toLowerCase())
      : null,
    passengers: input.passengers.map((passenger) => ({
      name: passenger.name,
      age: passenger.age,
      gender: passenger.gender,
      passengerType: passenger.passengerType ?? "ADULT",
      idType: passenger.idType ?? "NONE",
      idNumber: passenger.idNumber ?? null,
    })),
    contactName: input.contactName,
    contactPhone: input.contactPhone,
    contactEmail: input.contactEmail?.toLowerCase() ?? null,
  };

  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
