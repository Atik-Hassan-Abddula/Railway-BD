import { describe, expect, it } from "vitest";
import type { CreateBookingInput } from "@/validations/booking.schema";
import { bookingRequestFingerprint } from "@/utils/booking-fingerprint";

function request(overrides: Partial<CreateBookingInput> = {}): CreateBookingInput {
  return {
    scheduleId: "64B7F0C2A1B2C3D4E5F60718",
    journeyDate: "2030-01-01",
    fromStationId: "64b7f0c2a1b2c3d4e5f60719",
    toStationId: "64b7f0c2a1b2c3d4e5f6071a",
    passengers: [{ name: "Rahim", age: 30, gender: "MALE" }],
    contactName: "Contact Person",
    contactPhone: "01712345678",
    ...overrides,
  };
}

describe("bookingRequestFingerprint", () => {
  it("is a deterministic sha-256 hex digest", () => {
    const first = bookingRequestFingerprint(request());

    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(bookingRequestFingerprint(request())).toBe(first);
  });

  it("normalizes ObjectId and email casing", () => {
    const normalized = request({ contactEmail: "user@example.com" });
    const mixedCase = request({
      scheduleId: "64b7f0c2a1b2c3d4e5f60718",
      contactEmail: "User@Example.com",
    });

    expect(bookingRequestFingerprint(mixedCase)).toBe(
      bookingRequestFingerprint(normalized),
    );
  });

  it("treats omitted passenger defaults as their persisted values", () => {
    const omitted = request();
    const explicit = request({
      passengers: [
        {
          name: "Rahim",
          age: 30,
          gender: "MALE",
          passengerType: "ADULT",
          idType: "NONE",
        },
      ],
    });

    expect(bookingRequestFingerprint(explicit)).toBe(
      bookingRequestFingerprint(omitted),
    );
  });

  it("changes when any passenger field changes", () => {
    const base = bookingRequestFingerprint(request());
    const variants: Partial<CreateBookingInput>[] = [
      { passengers: [{ name: "Karim", age: 30, gender: "MALE" }] },
      { passengers: [{ name: "Rahim", age: 31, gender: "MALE" }] },
      { passengers: [{ name: "Rahim", age: 30, gender: "FEMALE" }] },
      {
        passengers: [
          { name: "Rahim", age: 30, gender: "MALE", passengerType: "STUDENT" },
        ],
      },
      {
        passengers: [
          { name: "Rahim", age: 30, gender: "MALE", idType: "NID", idNumber: "123" },
        ],
      },
    ];

    for (const variant of variants) {
      expect(bookingRequestFingerprint(request(variant))).not.toBe(base);
    }
  });

  it("changes when the seat selection or its order changes", () => {
    const noSeats = bookingRequestFingerprint(request());
    const one = bookingRequestFingerprint(
      request({ selectedSeatIds: ["64b7f0c2a1b2c3d4e5f6071b"] }),
    );
    const two = bookingRequestFingerprint(
      request({
        selectedSeatIds: [
          "64b7f0c2a1b2c3d4e5f6071b",
          "64b7f0c2a1b2c3d4e5f6071c",
        ],
      }),
    );
    const reversed = bookingRequestFingerprint(
      request({
        selectedSeatIds: [
          "64b7f0c2a1b2c3d4e5f6071c",
          "64b7f0c2a1b2c3d4e5f6071b",
        ],
      }),
    );

    // Seat order is semantic (seat i belongs to passenger i), so it is kept.
    expect(new Set([noSeats, one, two, reversed]).size).toBe(4);
  });

  it("changes with contact, schedule, date and station fields", () => {
    const base = bookingRequestFingerprint(request());
    const variants: Partial<CreateBookingInput>[] = [
      { contactName: "Other Person" },
      { contactPhone: "01812345678" },
      { contactEmail: "other@example.com" },
      { scheduleId: "64b7f0c2a1b2c3d4e5f6071b" },
      { journeyDate: "2030-01-02" },
      { fromStationId: "64b7f0c2a1b2c3d4e5f6071b" },
      { toStationId: "64b7f0c2a1b2c3d4e5f6071c" },
    ];

    for (const variant of variants) {
      expect(bookingRequestFingerprint(request(variant))).not.toBe(base);
    }
  });
});
