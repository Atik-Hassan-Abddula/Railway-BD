import { describe, expect, it } from "vitest";
import { createBookingSchema } from "@/validations/booking.schema";
import { registerSchema } from "@/validations/auth.schema";
import {
  dateKeySchema,
  objectIdSchema,
  paginationSchema,
  phoneSchema,
} from "@/validations/common.schema";
import { createFareRuleSchema } from "@/validations/fare-rule.schema";
import { initiatePaymentSchema } from "@/validations/payment.schema";
import { scheduleListQuerySchema } from "@/validations/schedule.schema";

const ID_A = "64b7f0c2a1b2c3d4e5f60718";
const ID_B = "64b7f0c2a1b2c3d4e5f60719";
const ID_C = "64b7f0c2a1b2c3d4e5f6071a";

describe("common schemas", () => {
  it("accepts a 24-char hex ObjectId and rejects everything else", () => {
    expect(objectIdSchema.safeParse(ID_A).success).toBe(true);
    for (const value of ["", "abc", "zzzzzzzzzzzzzzzzzzzzzzzz", 123]) {
      expect(objectIdSchema.safeParse(value).success).toBe(false);
    }
  });

  it("accepts real calendar dates only", () => {
    expect(dateKeySchema.safeParse("2024-02-29").success).toBe(true);
    expect(dateKeySchema.safeParse("2026-12-09").success).toBe(true);
    for (const value of ["2026-02-29", "2026-99-99", "2026-13-01", "2026-00-10", "09-12-2026"]) {
      expect(dateKeySchema.safeParse(value).success).toBe(false);
    }
  });

  it("validates Bangladeshi phone numbers", () => {
    expect(phoneSchema.safeParse("01712345678").success).toBe(true);
    expect(phoneSchema.safeParse("+8801712345678").success).toBe(true);
    expect(phoneSchema.safeParse("0171234567").success).toBe(false);
    expect(phoneSchema.safeParse("not-a-phone").success).toBe(false);
  });

  it("coerces pagination and caps the page size", () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationSchema.parse({ page: "2", limit: "50" })).toEqual({ page: 2, limit: 50 });
    expect(paginationSchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(paginationSchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("booking schema", () => {
  const validPassenger = {
    name: "Test Passenger",
    age: 30,
    gender: "MALE",
  };
  const validBooking = {
    scheduleId: ID_A,
    journeyDate: "2026-12-09",
    fromStationId: ID_B,
    toStationId: ID_C,
    passengers: [validPassenger],
    contactName: "Test Contact",
    contactPhone: "01712345678",
  };

  it("accepts a valid booking request", () => {
    expect(createBookingSchema.safeParse(validBooking).success).toBe(true);
  });

  it("rejects the same boarding and destination station", () => {
    expect(
      createBookingSchema.safeParse({ ...validBooking, toStationId: ID_B }).success,
    ).toBe(false);
  });

  it("rejects empty or oversized passenger lists", () => {
    expect(createBookingSchema.safeParse({ ...validBooking, passengers: [] }).success).toBe(false);
    expect(
      createBookingSchema.safeParse({
        ...validBooking,
        passengers: Array.from({ length: 7 }, () => validPassenger),
      }).success,
    ).toBe(false);
  });

  it("rejects an impossible journey date", () => {
    expect(
      createBookingSchema.safeParse({ ...validBooking, journeyDate: "2026-99-99" }).success,
    ).toBe(false);
  });

  it("strips client-supplied price and snapshot fields", () => {
    const parsed = createBookingSchema.parse({
      ...validBooking,
      totalAmount: 1,
      perPassenger: 1,
      fareSnapshot: [{ perSeatAmount: 1 }],
    });

    expect(parsed).not.toHaveProperty("totalAmount");
    expect(parsed).not.toHaveProperty("perPassenger");
    expect(parsed).not.toHaveProperty("fareSnapshot");
  });
});

describe("fare rule schema", () => {
  const validRule = {
    name: "Base fare",
    baseRatePerKm: 1.5,
    effectiveFrom: "2026-01-01",
  };

  it("accepts a valid rule", () => {
    expect(createFareRuleSchema.safeParse(validRule).success).toBe(true);
  });

  it("rejects an end date before the start date", () => {
    expect(
      createFareRuleSchema.safeParse({
        ...validRule,
        effectiveTo: "2025-12-31",
      }).success,
    ).toBe(false);
  });

  it("rejects negative rates and invalid VAT", () => {
    expect(createFareRuleSchema.safeParse({ ...validRule, baseRatePerKm: -1 }).success).toBe(false);
    expect(createFareRuleSchema.safeParse({ ...validRule, vatPercent: 101 }).success).toBe(false);
  });
});

describe("other domain schemas", () => {
  it("payment initiation requires an ObjectId", () => {
    expect(initiatePaymentSchema.safeParse({ bookingId: ID_A }).success).toBe(true);
    expect(initiatePaymentSchema.safeParse({ bookingId: "nope" }).success).toBe(false);
  });

  it("registration rejects mismatched passwords", () => {
    expect(
      registerSchema.safeParse({
        name: "Test User",
        email: "test@example.com",
        password: "password123",
        confirmPassword: "password124",
      }).success,
    ).toBe(false);
  });

  it("schedule query rejects impossible dates", () => {
    expect(scheduleListQuerySchema.safeParse({ date: "2026-12-09" }).success).toBe(true);
    expect(scheduleListQuerySchema.safeParse({ date: "2026-99-99" }).success).toBe(false);
  });
});
