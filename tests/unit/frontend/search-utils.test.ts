import { describe, expect, it } from "vitest";
import type { PublicAvailability } from "@/types/public-search.types";
import {
  AVAILABILITY_LABELS,
  availabilityDetail,
  availabilityTone,
  buildPublicScheduleSearchPath,
  buildPublicStationListPath,
  buildTrainSearchPagePath,
  formatFare,
  parsePublicSearchQuery,
} from "@/components/search/search-utils";

const FROM_ID = "64b7f0c2a1b2c3d4e5f60718";
const TO_ID = "64b7f0c2a1b2c3d4e5f60719";

function availability(
  overrides: Partial<PublicAvailability> = {},
): PublicAvailability {
  return {
    scope: "WHOLE_JOURNEY",
    status: "AVAILABLE",
    totalSeats: 80,
    availableSeats: 12,
    ...overrides,
  };
}

describe("parsePublicSearchQuery", () => {
  it("parses a complete query", () => {
    const parsed = parsePublicSearchQuery(
      new URLSearchParams({
        fromStationId: FROM_ID,
        toStationId: TO_ID,
        date: "2030-01-01",
        page: "2",
      }),
    );

    expect(parsed).toEqual({
      fromStationId: FROM_ID,
      toStationId: TO_ID,
      date: "2030-01-01",
      page: 2,
    });
  });

  it("defaults to page 1", () => {
    const parsed = parsePublicSearchQuery(
      new URLSearchParams({
        fromStationId: FROM_ID,
        toStationId: TO_ID,
        date: "2030-01-01",
      }),
    );
    expect(parsed?.page).toBe(1);
  });

  it("rejects incomplete, identical-station and impossible-date queries", () => {
    expect(parsePublicSearchQuery(new URLSearchParams({}))).toBeNull();
    expect(
      parsePublicSearchQuery(
        new URLSearchParams({
          fromStationId: FROM_ID,
          toStationId: FROM_ID,
          date: "2030-01-01",
        }),
      ),
    ).toBeNull();
    expect(
      parsePublicSearchQuery(
        new URLSearchParams({
          fromStationId: FROM_ID,
          toStationId: TO_ID,
          date: "2030-02-30",
        }),
      ),
    ).toBeNull();
  });

  it("rejects invalid page values", () => {
    const base = { fromStationId: FROM_ID, toStationId: TO_ID, date: "2030-01-01" };
    expect(
      parsePublicSearchQuery(new URLSearchParams({ ...base, page: "0" })),
    ).toBeNull();
    expect(
      parsePublicSearchQuery(new URLSearchParams({ ...base, page: "1.5" })),
    ).toBeNull();
    expect(
      parsePublicSearchQuery(new URLSearchParams({ ...base, page: "abc" })),
    ).toBeNull();
  });
});

describe("public API path builders", () => {
  it("builds the station catalogue path", () => {
    expect(buildPublicStationListPath()).toBe("/api/v1/public/stations");
    expect(buildPublicStationListPath({ page: 2, limit: 100, search: " dhaka " })).toBe(
      "/api/v1/public/stations?page=2&limit=100&search=dhaka",
    );
    expect(buildPublicStationListPath({ search: "   " })).toBe("/api/v1/public/stations");
  });

  it("builds the schedule search path with the exact backend params", () => {
    expect(
      buildPublicScheduleSearchPath({
        fromStationId: FROM_ID,
        toStationId: TO_ID,
        date: "2030-01-01",
        page: 2,
        limit: 20,
      }),
    ).toBe(
      `/api/v1/public/schedules?fromStationId=${FROM_ID}&toStationId=${TO_ID}&date=2030-01-01&page=2&limit=20`,
    );
  });

  it("builds the passenger search page path", () => {
    expect(
      buildTrainSearchPagePath({
        fromStationId: FROM_ID,
        toStationId: TO_ID,
        date: "2030-01-01",
      }),
    ).toBe(`/search?fromStationId=${FROM_ID}&toStationId=${TO_ID}&date=2030-01-01`);

    expect(
      buildTrainSearchPagePath({
        fromStationId: FROM_ID,
        toStationId: TO_ID,
        date: "2030-01-01",
        page: 3,
      }),
    ).toContain("page=3");
  });
});

describe("availability presentation", () => {
  it("labels every backend status", () => {
    expect(Object.keys(AVAILABILITY_LABELS).sort()).toEqual([
      "AVAILABLE",
      "CLOSED",
      "NOT_AVAILABLE",
      "SOLD_OUT",
    ]);
  });

  it("maps statuses to badge tones", () => {
    expect(availabilityTone("AVAILABLE")).toBe("green");
    expect(availabilityTone("SOLD_OUT")).toBe("amber");
    expect(availabilityTone("CLOSED")).toBe("slate");
    expect(availabilityTone("NOT_AVAILABLE")).toBe("slate");
  });

  it("describes availability as whole-journey", () => {
    expect(availabilityDetail(availability())).toBe(
      "12 of 80 seats available (whole journey)",
    );
    expect(
      availabilityDetail(availability({ availableSeats: null, totalSeats: null })),
    ).toBe("Seats available (whole journey)");
    expect(availabilityDetail(availability({ status: "SOLD_OUT" }))).toBe(
      "No seats available (whole journey)",
    );
    expect(availabilityDetail(availability({ status: "CLOSED" }))).toBe(
      "Inventory is closed for booking",
    );
    expect(availabilityDetail(availability({ status: "NOT_AVAILABLE" }))).toBe(
      "Inventory has not been opened for this departure",
    );
  });

  it("formats fares per passenger and handles a missing fare", () => {
    expect(formatFare({ perPassenger: 450, currency: "BDT" })).toBe(
      "BDT 450 per passenger",
    );
    expect(formatFare(null)).toBe("Fare unavailable");
  });
});
