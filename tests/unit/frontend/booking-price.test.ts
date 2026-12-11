import { describe, expect, it } from "vitest";
import {
  buildPriceBreakdown,
  type PriceSeatInfo,
} from "@/components/booking/booking-price";

const seats = new Map<string, PriceSeatInfo>([
  ["seat-1", { coachCode: "C1", coachType: "AC_CHAIR", seatNumber: "1" }],
  ["seat-2", { coachCode: "C1", coachType: "AC_CHAIR", seatNumber: "2" }],
  ["seat-3", { coachCode: "S1", coachType: "SLEEPER", seatNumber: "7" }],
]);

describe("buildPriceBreakdown", () => {
  it("prices each selected seat by its coach class and sums the total", () => {
    const result = buildPriceBreakdown(["seat-1", "seat-3"], seats, {
      AC_CHAIR: 450,
      SLEEPER: 700,
    });

    expect(result.lines).toEqual([
      {
        seatId: "seat-1",
        seatNumber: "1",
        coachCode: "C1",
        coachType: "AC_CHAIR",
        fare: 450,
      },
      {
        seatId: "seat-3",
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

  it("never invents a fare for a class without a rule", () => {
    const result = buildPriceBreakdown(["seat-1", "seat-3"], seats, {
      AC_CHAIR: 450,
      SLEEPER: null,
    });

    expect(result.total).toBe(450);
    expect(result.complete).toBe(false);
    expect(result.lines[1].fare).toBeNull();
  });

  it("treats an unknown seat as unpriced instead of guessing", () => {
    const result = buildPriceBreakdown(["missing"], seats, { AC_CHAIR: 450 });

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
    const result = buildPriceBreakdown([], seats, { AC_CHAIR: 450 });

    expect(result).toEqual({
      lines: [],
      total: 0,
      complete: false,
      passengerCount: 0,
    });
  });
});
