import { describe, expect, it } from "vitest";
import { ApiClientError } from "@/lib/api-client";
import type { RouteRecord } from "@/types/route.types";
import {
  areRouteStopsEqual,
  buildRouteListPath,
  buildRoutePayload,
  buildRouteStops,
  createEmptyStop,
  draftsFromStops,
  getRouteFieldErrors,
  routeStopSummary,
  stopsFromRecord,
  validateRouteStops,
  type RouteStopDraft,
} from "@/components/routes/route-utils";

const STATION_A = "64b7f0c2a1b2c3d4e5f60718";
const STATION_B = "64b7f0c2a1b2c3d4e5f60719";
const STATION_C = "64b7f0c2a1b2c3d4e5f6071a";

function draft(overrides: Partial<RouteStopDraft> = {}): RouteStopDraft {
  return {
    key: "stop-1",
    stationId: STATION_A,
    distanceKm: "0",
    arrivalOffsetMinutes: "",
    departureOffsetMinutes: "",
    haltMinutes: "",
    ...overrides,
  };
}

const route: RouteRecord = {
  _id: "route-1",
  name: "Dhaka - Chattogram",
  code: "DAC-CTG",
  stops: [
    { stationId: STATION_A, sequence: 1, distanceKm: 0 },
    { stationId: STATION_B, sequence: 2, distanceKm: 120 },
  ],
  totalDistanceKm: 120,
  isActive: true,
};

describe("buildRouteListPath", () => {
  it("returns the bare endpoint without params", () => {
    expect(buildRouteListPath()).toBe("/api/v1/routes");
  });

  it("serializes pagination and search", () => {
    expect(buildRouteListPath({ page: 2, limit: 20, search: " dhaka " })).toBe(
      "/api/v1/routes?page=2&limit=20&search=dhaka",
    );
  });

  it("supports the station filter and drops blank text", () => {
    expect(buildRouteListPath({ stationId: STATION_A, search: "  " })).toBe(
      `/api/v1/routes?stationId=${STATION_A}`,
    );
  });
});

describe("buildRouteStops", () => {
  it("assigns sequences from the visible order and parses numbers", () => {
    expect(
      buildRouteStops([
        draft({ distanceKm: "0" }),
        draft({
          key: "stop-2",
          stationId: STATION_B,
          distanceKm: "120",
          arrivalOffsetMinutes: "30",
          departureOffsetMinutes: "35",
        }),
      ]),
    ).toEqual([
      { stationId: STATION_A, sequence: 1, distanceKm: 0 },
      {
        stationId: STATION_B,
        sequence: 2,
        distanceKm: 120,
        arrivalOffsetMinutes: 30,
        departureOffsetMinutes: 35,
      },
    ]);
  });

  it("omits blank optional offsets", () => {
    const [stop] = buildRouteStops([draft()]);
    expect(stop).not.toHaveProperty("arrivalOffsetMinutes");
    expect(stop).not.toHaveProperty("departureOffsetMinutes");
  });
});

describe("validateRouteStops", () => {
  it("accepts two valid stops with zero distance", () => {
    expect(
      validateRouteStops([draft(), draft({ key: "stop-2", stationId: STATION_B })]),
    ).toEqual({});
  });

  it("requires at least two stops", () => {
    expect(validateRouteStops([draft()])).toMatchObject({
      stops: "A route needs at least two stops",
    });
  });

  it("rejects duplicate stations", () => {
    const errors = validateRouteStops([
      draft(),
      draft({ key: "stop-2", stationId: STATION_A }),
    ]);
    expect(errors["stops.1.stationId"]).toBe("A station can only appear once per route");
  });

  it("requires a station on every stop", () => {
    const errors = validateRouteStops([
      draft({ stationId: "" }),
      draft({ key: "stop-2", stationId: STATION_B }),
    ]);
    expect(errors["stops.0.stationId"]).toBe("Select a station");
  });

  it("rejects missing, negative or non-numeric distances", () => {
    expect(
      validateRouteStops([draft({ distanceKm: "" }), draft({ key: "s2", stationId: STATION_B })])[
        "stops.0.distanceKm"
      ],
    ).toBe("Distance is required");
    expect(
      validateRouteStops([draft({ distanceKm: "-1" }), draft({ key: "s2", stationId: STATION_B })])[
        "stops.0.distanceKm"
      ],
    ).toBe("Distance must be 0 or more");
    expect(
      validateRouteStops([draft({ distanceKm: "abc" }), draft({ key: "s2", stationId: STATION_B })])[
        "stops.0.distanceKm"
      ],
    ).toBe("Distance must be 0 or more");
  });

  it("rejects negative or fractional time offsets but accepts whole numbers", () => {
    expect(
      validateRouteStops([
        draft({ arrivalOffsetMinutes: "-1", departureOffsetMinutes: "1.5" }),
        draft({ key: "s2", stationId: STATION_B }),
      ]),
    ).toMatchObject({
      "stops.0.arrivalOffsetMinutes": "Arrival offset must be a whole number of 0 or more",
      "stops.0.departureOffsetMinutes": "Departure offset must be a whole number of 0 or more",
    });

    expect(
      validateRouteStops([
        draft({ arrivalOffsetMinutes: "0", departureOffsetMinutes: "90" }),
        draft({ key: "s2", stationId: STATION_B }),
      ]),
    ).toEqual({});
  });
});

describe("stop comparison", () => {
  it("treats a round-tripped route as unchanged", () => {
    const drafts = draftsFromStops(route.stops ?? []);
    expect(areRouteStopsEqual(buildRouteStops(drafts), stopsFromRecord(route))).toBe(true);
  });

  it("detects reordering and value changes", () => {
    const initial = stopsFromRecord(route);
    expect(
      areRouteStopsEqual(
        buildRouteStops([
          draft({ stationId: STATION_B, distanceKm: "120" }),
          draft({ key: "s2", stationId: STATION_A, distanceKm: "0" }),
        ]),
        initial,
      ),
    ).toBe(false);

    expect(
      areRouteStopsEqual(
        buildRouteStops([
          draft({ distanceKm: "0" }),
          draft({ key: "s2", stationId: STATION_B, distanceKm: "121" }),
        ]),
        initial,
      ),
    ).toBe(false);
  });
});

describe("buildRoutePayload", () => {
  it("sends all create fields and normalizes the code", () => {
    const payload = buildRoutePayload({
      name: "  Dhaka - Chattogram ",
      code: " dac-ctg ",
      isActive: true,
      totalDistanceKm: "120",
      drafts: [draft(), draft({ key: "s2", stationId: STATION_B, distanceKm: "120" })],
    });

    expect(payload).toEqual({
      name: "Dhaka - Chattogram",
      code: "DAC-CTG",
      isActive: true,
      totalDistanceKm: 120,
      stops: [
        { stationId: STATION_A, sequence: 1, distanceKm: 0 },
        { stationId: STATION_B, sequence: 2, distanceKm: 120 },
      ],
    });
  });

  it("omits a blank code and total distance on create", () => {
    const payload = buildRoutePayload({
      name: "Route",
      code: " ",
      isActive: false,
      totalDistanceKm: "",
      drafts: [draft(), draft({ key: "s2", stationId: STATION_B })],
    });

    expect(payload).not.toHaveProperty("code");
    expect(payload).not.toHaveProperty("totalDistanceKm");
    expect(payload.isActive).toBe(false);
  });

  it("omits unchanged stops so a rename does not trip the schedule guard", () => {
    const payload = buildRoutePayload({
      name: "Renamed route",
      code: route.code ?? "",
      isActive: true,
      totalDistanceKm: "120",
      drafts: draftsFromStops(route.stops ?? []),
      initial: route,
    });

    expect(payload).toEqual({ name: "Renamed route", code: "DAC-CTG", isActive: true });
  });

  it("includes changed stops and lets the backend recompute the distance", () => {
    const payload = buildRoutePayload({
      name: route.name,
      code: route.code ?? "",
      isActive: true,
      totalDistanceKm: "",
      drafts: [
        draft({ distanceKm: "0" }),
        draft({ key: "s2", stationId: STATION_C, distanceKm: "90" }),
      ],
      initial: route,
    });

    expect(payload.stops).toEqual([
      { stationId: STATION_A, sequence: 1, distanceKm: 0 },
      { stationId: STATION_C, sequence: 2, distanceKm: 90 },
    ]);
    expect(payload).not.toHaveProperty("totalDistanceKm");
  });

  it("includes a total distance only when it changed", () => {
    const changed = buildRoutePayload({
      name: route.name,
      code: route.code ?? "",
      isActive: true,
      totalDistanceKm: "150",
      drafts: draftsFromStops(route.stops ?? []),
      initial: route,
    });
    expect(changed.totalDistanceKm).toBe(150);

    const cleared = buildRoutePayload({
      name: route.name,
      code: route.code ?? "",
      isActive: true,
      totalDistanceKm: "",
      drafts: draftsFromStops(route.stops ?? []),
      initial: route,
    });
    expect(cleared).not.toHaveProperty("totalDistanceKm");
  });
});

describe("haltMinutes preservation", () => {
  const routeWithHalts: RouteRecord = {
    _id: "route-2",
    name: "Halt route",
    stops: [
      { stationId: STATION_A, sequence: 1, distanceKm: 0, haltMinutes: 5 },
      { stationId: STATION_B, sequence: 2, distanceKm: 120, haltMinutes: 10 },
    ],
    totalDistanceKm: 120,
    isActive: true,
  };

  function payloadFor(
    drafts: RouteStopDraft[],
    overrides: Partial<Parameters<typeof buildRoutePayload>[0]> = {},
  ) {
    return buildRoutePayload({
      name: routeWithHalts.name,
      code: "",
      isActive: true,
      totalDistanceKm: "",
      drafts,
      initial: routeWithHalts,
      ...overrides,
    });
  }

  it("shows saved halt values when editing", () => {
    expect(draftsFromStops(routeWithHalts.stops ?? []).map((stop) => stop.haltMinutes)).toEqual([
      "5",
      "10",
    ]);
  });

  it("round-trips halt values for unchanged stops", () => {
    expect(buildRouteStops(draftsFromStops(routeWithHalts.stops ?? []))).toEqual([
      { stationId: STATION_A, sequence: 1, distanceKm: 0, haltMinutes: 5 },
      { stationId: STATION_B, sequence: 2, distanceKm: 120, haltMinutes: 10 },
    ]);
  });

  it("keeps halt values attached to their stop when reordering", () => {
    const drafts = draftsFromStops(routeWithHalts.stops ?? []);
    expect(buildRouteStops([drafts[1], drafts[0]])).toEqual([
      { stationId: STATION_B, sequence: 1, distanceKm: 120, haltMinutes: 10 },
      { stationId: STATION_A, sequence: 2, distanceKm: 0, haltMinutes: 5 },
    ]);
  });

  it("omits the stops patch when only the route name changes", () => {
    const payload = payloadFor(draftsFromStops(routeWithHalts.stops ?? []), {
      name: "Renamed route",
    });
    expect(payload).not.toHaveProperty("stops");
  });

  it("preserves halt values when another stop field is edited", () => {
    const drafts = draftsFromStops(routeWithHalts.stops ?? []);
    drafts[0] = { ...drafts[0], distanceKm: "5" };

    const payload = payloadFor(drafts);
    expect(payload.stops?.[0]).toMatchObject({
      stationId: STATION_A,
      distanceKm: 5,
      haltMinutes: 5,
    });
    expect(payload.stops?.[1]).toMatchObject({ stationId: STATION_B, haltMinutes: 10 });
  });

  it("does not send haltMinutes for a newly added stop", () => {
    const drafts = [
      ...draftsFromStops(routeWithHalts.stops ?? []),
      { ...createEmptyStop("new-1"), stationId: STATION_C, distanceKm: "20" },
    ];

    const payload = payloadFor(drafts);
    expect(payload.stops?.[2]).toEqual({
      stationId: STATION_C,
      sequence: 3,
      distanceKm: 20,
    });
  });

  it("removes only the selected stop and keeps the other halt", () => {
    const drafts = draftsFromStops(routeWithHalts.stops ?? []).filter(
      (_, index) => index !== 0,
    );

    const payload = payloadFor(drafts);
    expect(payload.stops).toEqual([
      { stationId: STATION_B, sequence: 1, distanceKm: 120, haltMinutes: 10 },
    ]);
  });

  it("validates halt as a whole non-negative number", () => {
    const invalid = (value: string) =>
      validateRouteStops([
        draft({ haltMinutes: value }),
        draft({ key: "s2", stationId: STATION_B }),
      ])["stops.0.haltMinutes"];

    expect(invalid("-1")).toBe("Halt must be a whole number of 0 or more");
    expect(invalid("1.5")).toBe("Halt must be a whole number of 0 or more");
    expect(invalid("abc")).toBe("Halt must be a whole number of 0 or more");
    expect(
      validateRouteStops([
        draft({ haltMinutes: "15" }),
        draft({ key: "s2", stationId: STATION_B }),
      ]),
    ).toEqual({});
  });
});

describe("getRouteFieldErrors", () => {
  it("keeps nested stop paths so each stop input can show its message", () => {
    const error = new ApiClientError("Request validation failed", {
      status: 422,
      code: "VALIDATION_ERROR",
      details: [
        { path: ["name"], message: "Too small: expected string to have >=2 characters" },
        { path: ["stops", 0, "stationId"], message: "Invalid MongoDB ObjectId" },
        { path: ["stops", 1, "distanceKm"], message: "Too small: expected number to be >=0" },
        { path: ["stops"], message: "A route needs at least two stops" },
      ],
    });

    expect(getRouteFieldErrors(error)).toEqual({
      name: "Too small: expected string to have >=2 characters",
      "stops.0.stationId": "Invalid MongoDB ObjectId",
      "stops.1.distanceKm": "Too small: expected number to be >=0",
      stops: "A route needs at least two stops",
    });
  });

  it("uses _form for a path-less issue and ignores non-API errors", () => {
    const error = new ApiClientError("Invalid", {
      status: 422,
      code: "VALIDATION_ERROR",
      details: [{ path: [], message: "Invalid input" }],
    });
    expect(getRouteFieldErrors(error)).toEqual({ _form: "Invalid input" });
    expect(getRouteFieldErrors(new Error("boom"))).toEqual({});
  });
});

describe("routeStopSummary", () => {
  const names = new Map([
    [STATION_A, "Dhaka Kamalapur"],
    [STATION_B, "Chattogram"],
  ]);

  it("shows the first and last station", () => {
    expect(routeStopSummary(route, names)).toBe("Dhaka Kamalapur → Chattogram");
  });

  it("returns null while station names are unavailable", () => {
    expect(routeStopSummary(route, new Map())).toBeNull();
  });

  it("handles empty and single-stop routes", () => {
    expect(routeStopSummary({ _id: "r", name: "Empty", stops: [] }, names)).toBe("No stops");
    expect(
      routeStopSummary(
        { _id: "r", name: "One", stops: [{ stationId: STATION_A, sequence: 1, distanceKm: 0 }] },
        names,
      ),
    ).toBe("Dhaka Kamalapur");
  });
});
