import { describe, expect, it } from "vitest";
import {
  buildCoachDetailsPath,
  buildCoachListPath,
  buildSeatCountPath,
  buildCoachPayload,
  coachFormValuesFromRecord,
  coachTypeLabel,
  validateCoachForm,
  type CoachFormValues,
} from "@/components/coaches/coach-utils";

const validValues: CoachFormValues = {
  trainId: "64b7f0c2a1b2c3d4e5f60718",
  code: " c1 ",
  coachType: "AC_CHAIR",
  capacity: "12",
  order: "1",
  isActive: true,
};

describe("validateCoachForm", () => {
  it("accepts a valid coach", () => {
    expect(validateCoachForm(validValues)).toEqual({});
  });

  it("requires a train, code, capacity and order", () => {
    const errors = validateCoachForm({
      ...validValues,
      trainId: "",
      code: " ",
      capacity: "",
      order: "",
    });

    expect(errors).toMatchObject({
      trainId: "Select a train.",
      code: "Coach code is required.",
      capacity: "Seat capacity is required.",
      order: "Coach order is required.",
    });
  });

  it("enforces the backend capacity bounds", () => {
    expect(validateCoachForm({ ...validValues, capacity: "0" })).toMatchObject({
      capacity: expect.stringContaining("between 1 and 500"),
    });
    expect(validateCoachForm({ ...validValues, capacity: "501" })).toMatchObject({
      capacity: expect.stringContaining("between 1 and 500"),
    });
    expect(validateCoachForm({ ...validValues, capacity: "2.5" })).toMatchObject({
      capacity: expect.stringContaining("whole number"),
    });
  });

  it("refuses capacity below the existing seat count", () => {
    expect(validateCoachForm({ ...validValues, capacity: "4" }, { seatCount: 8 }))
      .toMatchObject({
        capacity: "Capacity cannot be lower than the 8 existing seats.",
      });
  });

  it("rejects a negative order and an overlong code", () => {
    const errors = validateCoachForm({
      ...validValues,
      code: "X".repeat(21),
      order: "-1",
    });

    expect(errors.code).toContain("at most 20");
    expect(errors.order).toContain("0 or more");
  });
});

describe("coach form helpers", () => {
  it("normalizes the mutation payload", () => {
    expect(buildCoachPayload(validValues)).toEqual({
      trainId: "64b7f0c2a1b2c3d4e5f60718",
      code: "C1",
      coachType: "AC_CHAIR",
      capacity: 12,
      order: 1,
      isActive: true,
    });
  });

  it("builds initial values from a record and safe defaults", () => {
    expect(
      coachFormValuesFromRecord({
        _id: "coach-1",
        trainId: "train-1",
        code: "C1",
        coachType: "SLEEPER",
        capacity: 20,
        order: 3,
        isActive: false,
      }),
    ).toEqual({
      trainId: "train-1",
      code: "C1",
      coachType: "SLEEPER",
      capacity: "20",
      order: "3",
      isActive: false,
    });

    expect(coachFormValuesFromRecord(null)).toMatchObject({
      trainId: "",
      code: "",
      coachType: "NON_AC_CHAIR",
      isActive: true,
    });
  });

  it("labels known and unknown coach classes", () => {
    expect(coachTypeLabel("AC_CHAIR")).toBe("AC Chair");
    expect(coachTypeLabel("CUSTOM_CLASS")).toBe("Custom Class");
    expect(coachTypeLabel(null)).toBe("Unspecified");
  });

  it("builds the existing API paths", () => {
    expect(buildCoachListPath({ page: 2, limit: 10, trainId: "train-1" })).toBe(
      "/api/v1/coaches?page=2&limit=10&trainId=train-1",
    );
    expect(buildCoachDetailsPath("coach-1")).toBe("/api/v1/coaches?id=coach-1");
    expect(buildSeatCountPath("coach-1")).toBe(
      "/api/v1/seats?coachId=coach-1&limit=1",
    );
  });
});
