import { randomBytes } from "node:crypto";
import { toDateKey } from "@/utils/date-time";

const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Human-readable booking reference, e.g. `RB-20261209-K4M2Q`.
 * Uniqueness is still enforced by the database index on booking.reference.
 */
export function generateBookingReference(now: Date = new Date()): string {
  const datePart = toDateKey(now).replaceAll("-", "");
  const bytes = randomBytes(5);
  let suffix = "";
  for (const byte of bytes) {
    suffix += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
  }
  return `RB-${datePart}-${suffix}`;
}
