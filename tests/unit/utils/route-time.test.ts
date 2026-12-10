import { describe, expect, it } from "vitest";
import { routeDurationMinutes } from "@/utils/route-time";

describe("routeDurationMinutes", () => {
  it("returns null when no stop declares an offset", () => {
    expect(routeDurationMinutes([])).toBeNull();
    expect(routeDurationMinutes([{}, { arrivalOffsetMinutes: null }])).toBeNull();
  });

  it("uses the longest declared arrival or departure offset", () => {
    expect(
      routeDurationMinutes([
        { arrivalOffsetMinutes: 0, departureOffsetMinutes: 0 },
        { arrivalOffsetMinutes: 120, departureOffsetMinutes: 125 },
      ]),
    ).toBe(125);
  });

  it("handles a zero duration and ignores non-finite values", () => {
    expect(routeDurationMinutes([{ arrivalOffsetMinutes: 0 }])).toBe(0);
    expect(
      routeDurationMinutes([
        { arrivalOffsetMinutes: Number.NaN, departureOffsetMinutes: 30 },
      ]),
    ).toBe(30);
  });

  it("is order-independent", () => {
    expect(
      routeDurationMinutes([{ arrivalOffsetMinutes: 90 }, { departureOffsetMinutes: 30 }]),
    ).toBe(90);
  });
});
