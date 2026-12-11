import { describe, expect, it } from "vitest";
import {
  buildCoachDetailsPath,
  buildCoachListPath,
  buildSeatCountPath,
  buildCoachPayload,
  coachFormValuesFromRecord,
  coachSeatSummary,
  coachTypeLabel,
  validateCoachForm,
  type CoachFormValues,
} from "@/components/coaches/coach-utils";

const validValues: CoachFormValues = {
  trainId: "64b7f0c2a1b2c3d4e5f60718",
  code: " c1 ",
  coachType: "AC_CHAIR",
  capacity: "12",
  baseFare: "800",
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

  it("validates the optional base fare bounds", () => {
    expect(validateCoachForm({ ...validValues, baseFare: "" })).toEqual({});
    expect(validateCoachForm({ ...validValues, baseFare: "-1" })).toMatchObject({
      baseFare: expect.stringContaining("between 0"),
    });
    expect(validateCoachForm({ ...validValues, baseFare: "1000001" })).toMatchObject({
      baseFare: expect.stringContaining("between 0"),
    });
    expect(validateCoachForm({ ...validValues, baseFare: "not-a-number" })).toMatchObject({
      baseFare: "Enter a valid BDT amount.",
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

describe("coachSeatSummary", () => {
  it("distinguishes capacity from generated seats", () => {
    expect(coachSeatSummary(10, 0)).toEqual({
      label: "0/10",
      capacity: 10,
      generated: 0,
      needsGeneration: true,
      complete: false,
      overCapacity: false,
    });
    expect(coachSeatSummary(10, 10)).toMatchObject({
      label: "10/10",
      needsGeneration: false,
      complete: true,
    });
    expect(coachSeatSummary(2, 0)).toMatchObject({ label: "0/2", needsGeneration: true });
    expect(coachSeatSummary(2, 2)).toMatchObject({ label: "2/2", complete: true });
  });

  it("never turns an unknown count into zero", () => {
    expect(coachSeatSummary(10, null)).toMatchObject({
      label: "Unavailable",
      generated: null,
      complete: false,
    });
  });

  it("flags over-capacity data without hiding it", () => {
    expect(coachSeatSummary(10, 12)).toMatchObject({
      label: "12/10",
      overCapacity: true,
      complete: true,
    });
  });
});

describe("coach form helpers", () => {
  it("submits capacity 2 and 10 unchanged", () => {
    expect(buildCoachPayload({ ...validValues, capacity: "2" }).capacity).toBe(2);
    expect(buildCoachPayload({ ...validValues, capacity: "10" }).capacity).toBe(10);
  });
  it("normalizes the mutation payload", () => {
    expect(buildCoachPayload(validValues)).toEqual({
      trainId: "64b7f0c2a1b2c3d4e5f60718",
      code: "C1",
      coachType: "AC_CHAIR",
      capacity: 12,
      baseFare: 800,
      order: 1,
      isActive: true,
    });
  });

  it("clears the override with null when the base fare is empty", () => {
    expect(buildCoachPayload({ ...validValues, baseFare: "" }).baseFare).toBeNull();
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
      baseFare: "",
      order: "3",
      isActive: false,
    });

    expect(
      coachFormValuesFromRecord({
        _id: "coach-2",
        trainId: "train-1",
        code: "C2",
        capacity: 10,
        baseFare: 950,
      }).baseFare,
    ).toBe("950");

    expect(coachFormValuesFromRecord(null)).toMatchObject({
      trainId: "",
      code: "",
      coachType: "NON_AC_CHAIR",
      baseFare: "",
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
