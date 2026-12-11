import { describe, expect, it } from "vitest";
import {
  buildPriceBreakdown,
  type PriceSeatInfo,
} from "@/components/booking/booking-price";

const seats = new Map<string, PriceSeatInfo>([
  [
    "seat-1",
    {
      coachId: "coach-a",
      coachCode: "C1",
      coachType: "AC_CHAIR",
      seatNumber: "1",
      fare: 450,
    },
  ],
  [
    "seat-2",
    {
      coachId: "coach-a",
      coachCode: "C1",
      coachType: "AC_CHAIR",
      seatNumber: "2",
      fare: 450,
    },
  ],
  [
    "seat-3",
    {
      coachId: "coach-b",
      coachCode: "S1",
      coachType: "SLEEPER",
      seatNumber: "7",
      fare: 700,
    },
  ],
  [
    "seat-4",
    {
      coachId: "coach-c",
      coachCode: "S2",
      coachType: "SLEEPER",
      seatNumber: "8",
      fare: 950,
    },
  ],
  [
    "seat-5",
    {
      coachId: "coach-d",
      coachCode: "S3",
      coachType: "SLEEPER",
      seatNumber: "9",
      fare: null,
    },
  ],
]);

describe("buildPriceBreakdown", () => {
  it("prices each selected seat from its own coach and sums the total", () => {
    const result = buildPriceBreakdown(["seat-1", "seat-3"], seats);

    expect(result.lines).toEqual([
      {
        seatId: "seat-1",
        coachId: "coach-a",
        seatNumber: "1",
        coachCode: "C1",
        coachType: "AC_CHAIR",
        fare: 450,
      },
      {
        seatId: "seat-3",
        coachId: "coach-b",
        seatNumber: "7",
        coachCode: "S1",
        coachType: "SLEEPER",
        fare: 700,
      },
    ]);
    expect(result.total).toBe(1150);
    expect(result.complete).toBe(true);
    expect(result.passengerCount).toBe(2);
  });

  it("supports two coaches of the same class with different fares", () => {
    const result = buildPriceBreakdown(["seat-3", "seat-4"], seats);

    expect(result.lines.map((line) => line.coachType)).toEqual([
      "SLEEPER",
      "SLEEPER",
    ]);
    expect(result.lines.map((line) => line.fare)).toEqual([700, 950]);
    expect(result.total).toBe(1650);
    expect(result.complete).toBe(true);
  });

  it("marks the selection incomplete when a coach has no available fare", () => {
    const result = buildPriceBreakdown(["seat-1", "seat-5"], seats);

    expect(result.total).toBe(450);
    expect(result.complete).toBe(false);
    expect(result.lines[1].fare).toBeNull();
  });

  it("updates the total immediately when a seat is deselected", () => {
    const withBoth = buildPriceBreakdown(["seat-1", "seat-3"], seats);
    const afterDeselect = buildPriceBreakdown(["seat-1"], seats);

    expect(withBoth.total).toBe(1150);
    expect(afterDeselect.total).toBe(450);
    expect(afterDeselect.lines).toHaveLength(1);
  });

  it("treats an unknown seat as unpriced instead of guessing", () => {
    const result = buildPriceBreakdown(["missing"], seats);

    expect(result.lines[0]).toMatchObject({
      seatId: "missing",
      coachCode: "Coach",
      coachType: "UNKNOWN",
      fare: null,
    });
    expect(result.total).toBe(0);
    expect(result.complete).toBe(false);
  });

  it("is empty (not complete) when no seat is selected", () => {
    const result = buildPriceBreakdown([], seats);

    expect(result).toEqual({
      lines: [],
      total: 0,
      complete: false,
      passengerCount: 0,
    });
  });
});
