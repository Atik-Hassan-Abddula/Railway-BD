import { describe, expect, it } from "vitest";
import type { RouteStopRecord } from "@/types/route.types";
import type { RouteRecord } from "@/types/route.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { TrainRecord } from "@/types/train.types";
import {
  availableRouteOptions,
  availableTrainOptions,
  buildScheduleListPath,
  buildSchedulePayload,
  deriveStopTimes,
  dhakaLocalInputToIso,
  formatScheduleDateTime,
  isoToDhakaLocalInput,
  isRouteInactive,
  isTrainInactive,
  scheduleFormValuesFromRecord,
  validateScheduleForm,
  type ScheduleFormValues,
} from "@/components/schedules/schedule-utils";

const STATION_A = "64b7f0c2a1b2c3d4e5f60718";
const STATION_B = "64b7f0c2a1b2c3d4e5f60719";

const NOW = new Date("2029-01-01T00:00:00Z");

const validValues: ScheduleFormValues = {
  trainId: "train-1",
  routeId: "route-1",
  departureAt: "2030-01-01T10:00",
  arrivalAt: "2030-01-01T16:00",
  fareMultiplier: "1",
  status: "SCHEDULED",
  isActive: true,
};

const routeStops: RouteStopRecord[] = [
  {
    stationId: STATION_A,
    sequence: 1,
    distanceKm: 0,
    arrivalOffsetMinutes: 0,
    departureOffsetMinutes: 0,
  },
  {
    stationId: STATION_B,
    sequence: 2,
    distanceKm: 100,
    arrivalOffsetMinutes: 120,
    departureOffsetMinutes: 125,
  },
];

describe("Asia/Dhaka datetime conversion", () => {
  it("converts Dhaka wall time to the matching UTC instant", () => {
    expect(dhakaLocalInputToIso("2030-01-01T10:00")).toBe("2030-01-01T04:00:00.000Z");
    expect(dhakaLocalInputToIso("2030-01-01T00:00")).toBe("2029-12-31T18:00:00.000Z");
  });

  it("round-trips an ISO instant back to a datetime-local value", () => {
    expect(isoToDhakaLocalInput("2030-01-01T04:00:00.000Z")).toBe("2030-01-01T10:00");
  });

  it("rejects malformed and impossible datetimes", () => {
    for (const value of [
      "",
      "2030-01-01",
      "2030-02-30T10:00",
      "2030-13-01T10:00",
      "2030-01-01T25:00",
      "not-a-date",
    ]) {
      expect(dhakaLocalInputToIso(value)).toBeNull();
    }
  });

  it("returns empty strings for missing or invalid ISO input", () => {
    expect(isoToDhakaLocalInput("not-a-date")).toBe("");
    expect(isoToDhakaLocalInput(null)).toBe("");
    expect(isoToDhakaLocalInput(undefined)).toBe("");
  });

  it("formats Dhaka times and handles missing values", () => {
    expect(formatScheduleDateTime("2030-01-01T04:00:00.000Z")).toContain("10:00");
    expect(formatScheduleDateTime(null)).toBe("—");
    expect(formatScheduleDateTime("bad")).toBe("—");
  });
});

describe("buildScheduleListPath", () => {
  it("returns the bare endpoint without params", () => {
    expect(buildScheduleListPath()).toBe("/api/v1/schedules");
  });

  it("serializes every supported filter", () => {
    expect(
      buildScheduleListPath({
        page: 2,
        limit: 20,
        trainId: "train-1",
        routeId: "route-1",
        status: "DELAYED",
        date: "2030-01-01",
      }),
    ).toBe(
      "/api/v1/schedules?page=2&limit=20&trainId=train-1&routeId=route-1&status=DELAYED&date=2030-01-01",
    );
  });

  it("omits empty filters", () => {
    expect(buildScheduleListPath({ trainId: "", status: undefined })).toBe(
      "/api/v1/schedules",
    );
  });
});

describe("scheduleFormValuesFromRecord", () => {
  it("maps a record into Dhaka-local form values", () => {
    const record: ScheduleRecord = {
      _id: "schedule-1",
      trainId: "train-1",
      routeId: "route-1",
      departureAt: "2030-01-01T04:00:00.000Z",
      arrivalAt: "2030-01-01T10:00:00.000Z",
      fareMultiplier: 1.5,
      status: "DELAYED",
      isActive: false,
    };

    expect(scheduleFormValuesFromRecord(record)).toEqual({
      trainId: "train-1",
      routeId: "route-1",
      departureAt: "2030-01-01T10:00",
      arrivalAt: "2030-01-01T16:00",
      fareMultiplier: "1.5",
      status: "DELAYED",
      isActive: false,
    });
  });

  it("uses safe defaults for a new schedule", () => {
    expect(scheduleFormValuesFromRecord(null)).toEqual({
      trainId: "",
      routeId: "",
      departureAt: "",
      arrivalAt: "",
      fareMultiplier: "1",
      status: "SCHEDULED",
      isActive: true,
    });
  });
});

describe("validateScheduleForm", () => {
  it("accepts a valid future schedule", () => {
    expect(validateScheduleForm(validValues, { routeStops, now: NOW })).toEqual({});
  });

  it("requires a train, a route and valid datetimes", () => {
    expect(
      validateScheduleForm(
        { ...validValues, trainId: "", routeId: "", departureAt: "", arrivalAt: "bad" },
        { now: NOW },
      ),
    ).toMatchObject({
      trainId: "Select a train.",
      routeId: "Select a route.",
      departureAt: "Departure date and time is required.",
      arrivalAt: "Enter a valid arrival date and time.",
    });
  });

  it("requires arrival to be after departure", () => {
    expect(
      validateScheduleForm(
        { ...validValues, arrivalAt: "2030-01-01T10:00" },
        { routeStops, now: NOW },
      ),
    ).toMatchObject({ arrivalAt: "Arrival must be after departure." });
  });

  it("rejects a schedule shorter than the route duration", () => {
    expect(
      validateScheduleForm(
        { ...validValues, arrivalAt: "2030-01-01T12:00" },
        { routeStops, now: NOW },
      ),
    ).toMatchObject({
      arrivalAt: "Arrival must be at least 125 minutes after departure (route duration).",
    });
  });

  it("rejects a past departure for a new schedule", () => {
    expect(
      validateScheduleForm(
        {
          ...validValues,
          departureAt: "2020-01-01T10:00",
          arrivalAt: "2020-01-01T16:00",
        },
        { now: NOW },
      ),
    ).toMatchObject({ departureAt: "Departure must be in the future." });
  });

  it("keeps an unchanged historical departure editable", () => {
    const initial: ScheduleRecord = {
      _id: "historical",
      trainId: "train-1",
      routeId: "route-1",
      departureAt: "2020-01-01T04:00:00.000Z",
      arrivalAt: "2020-01-01T10:00:00.000Z",
      status: "SCHEDULED",
      fareMultiplier: 1,
      isActive: true,
    };

    expect(
      validateScheduleForm(
        {
          ...validValues,
          departureAt: "2020-01-01T10:00",
          arrivalAt: "2020-01-01T16:00",
        },
        { now: NOW, routeStops, initial },
      ),
    ).toEqual({});
  });

  it("bounds the fare multiplier to the backend range", () => {
    for (const fareMultiplier of ["", "abc", "0", "10.1"]) {
      expect(
        validateScheduleForm({ ...validValues, fareMultiplier }, { now: NOW }),
      ).toHaveProperty("fareMultiplier");
    }
    expect(
      validateScheduleForm({ ...validValues, fareMultiplier: "0.1" }, { now: NOW }),
    ).toEqual({});
  });
});

describe("buildSchedulePayload", () => {
  it("builds the exact backend payload", () => {
    expect(buildSchedulePayload(validValues)).toEqual({
      trainId: "train-1",
      routeId: "route-1",
      departureAt: "2030-01-01T04:00:00.000Z",
      arrivalAt: "2030-01-01T10:00:00.000Z",
      fareMultiplier: 1,
      status: "SCHEDULED",
      isActive: true,
    });
  });

  it("returns null instead of sending invalid datetimes or references", () => {
    expect(buildSchedulePayload({ ...validValues, departureAt: "" })).toBeNull();
    expect(buildSchedulePayload({ ...validValues, arrivalAt: "bad" })).toBeNull();
    expect(buildSchedulePayload({ ...validValues, routeId: "" })).toBeNull();
    expect(buildSchedulePayload({ ...validValues, fareMultiplier: "abc" })).toBeNull();
  });
});

describe("deriveStopTimes", () => {
  it("derives times from offsets in sequence order", () => {
    const preview = deriveStopTimes("2030-01-01T10:00", [routeStops[1], routeStops[0]]);

    expect(preview).toHaveLength(2);
    expect(preview[0]).toMatchObject({
      stationId: STATION_A,
      sequence: 1,
      isFirst: true,
      isLast: false,
      arrivalAt: "2030-01-01T04:00:00.000Z",
      departureAt: "2030-01-01T04:00:00.000Z",
    });
    expect(preview[1]).toMatchObject({
      stationId: STATION_B,
      sequence: 2,
      isFirst: false,
      isLast: true,
      arrivalAt: "2030-01-01T06:00:00.000Z",
      departureAt: "2030-01-01T06:05:00.000Z",
    });
  });

  it("keeps missing offsets null and never invents times", () => {
    const preview = deriveStopTimes("2030-01-01T10:00", [
      { stationId: STATION_A, sequence: 1, distanceKm: 0 },
    ]);

    expect(preview[0]).toMatchObject({
      arrivalOffsetMinutes: null,
      departureOffsetMinutes: null,
      arrivalAt: null,
      departureAt: null,
    });
  });

  it("keeps offsets when the departure time is not set", () => {
    const preview = deriveStopTimes("", routeStops);

    expect(preview[1]).toMatchObject({
      arrivalOffsetMinutes: 120,
      departureOffsetMinutes: 125,
      arrivalAt: null,
      departureAt: null,
    });
  });
});

describe("datetime seconds preservation", () => {
  const record: ScheduleRecord = {
    _id: "schedule-seconds",
    trainId: "train-1",
    routeId: "route-1",
    departureAt: "2030-01-01T04:00:45.000Z",
    arrivalAt: "2030-01-01T10:30:20.000Z",
    fareMultiplier: 1,
    status: "SCHEDULED",
    isActive: true,
  };
  const values = scheduleFormValuesFromRecord(record);

  it("preserves both original ISO instants when nothing changed", () => {
    const payload = buildSchedulePayload(values, record);

    expect(payload?.departureAt).toBe(record.departureAt);
    expect(payload?.arrivalAt).toBe(record.arrivalAt);
  });

  it("preserves departure seconds during an unrelated edit", () => {
    const payload = buildSchedulePayload({ ...values, fareMultiplier: "1.5" }, record);

    expect(payload?.departureAt).toBe(record.departureAt);
  });

  it("preserves arrival seconds during an unrelated edit", () => {
    const payload = buildSchedulePayload({ ...values, status: "DELAYED" }, record);

    expect(payload?.arrivalAt).toBe(record.arrivalAt);
  });

  it("converts a changed departure to the correct instant", () => {
    const payload = buildSchedulePayload({ ...values, departureAt: "2030-01-01T11:00" }, record);

    expect(payload?.departureAt).toBe("2030-01-01T05:00:00.000Z");
  });

  it("converts a changed arrival to the correct instant", () => {
    const payload = buildSchedulePayload({ ...values, arrivalAt: "2030-01-01T17:30" }, record);

    expect(payload?.arrivalAt).toBe("2030-01-01T11:30:00.000Z");
  });

  it("preserves a historical schedule's instants on an unrelated edit", () => {
    const historical: ScheduleRecord = {
      ...record,
      departureAt: "2020-01-01T04:00:45.000Z",
      arrivalAt: "2020-01-01T10:30:20.000Z",
    };
    const historicalValues = scheduleFormValuesFromRecord(historical);
    const payload = buildSchedulePayload(
      { ...historicalValues, fareMultiplier: "2" },
      historical,
    );

    expect(payload?.departureAt).toBe(historical.departureAt);
    expect(payload?.arrivalAt).toBe(historical.arrivalAt);
    expect(
      validateScheduleForm(
        { ...historicalValues, fareMultiplier: "2" },
        { initial: historical, routeStops, now: NOW },
      ),
    ).toEqual({});
  });
});

describe("inactive reference options", () => {
  const trains: TrainRecord[] = [
    { _id: "t-active", code: "TA", name: "Active Train", isActive: true, status: "ACTIVE" },
    { _id: "t-flag", code: "TF", name: "Flag Inactive", isActive: false, status: "ACTIVE" },
    { _id: "t-status", code: "TS", name: "Status Inactive", isActive: true, status: "INACTIVE" },
    {
      _id: "t-maint",
      code: "TM",
      name: "Maintenance Train",
      isActive: true,
      status: "MAINTENANCE",
    },
  ];

  const routes: RouteRecord[] = [
    { _id: "r-active", name: "Active Route", isActive: true },
    { _id: "r-inactive", name: "Inactive Route", isActive: false },
  ];

  it("matches the backend inactive rules, including MAINTENANCE", () => {
    expect(isTrainInactive(trains[1])).toBe(true);
    expect(isTrainInactive(trains[2])).toBe(true);
    expect(isTrainInactive(trains[0])).toBe(false);
    // The backend only rejects INACTIVE/false, not MAINTENANCE.
    expect(isTrainInactive(trains[3])).toBe(false);
    expect(isRouteInactive(routes[1])).toBe(true);
    expect(isRouteInactive(routes[0])).toBe(false);
  });

  it("does not offer inactive trains for a new schedule", () => {
    expect(availableTrainOptions(trains).map((option) => option.value)).toEqual([
      "t-active",
      "t-maint",
    ]);
  });

  it("keeps an existing unchanged inactive train selectable and labelled", () => {
    const options = availableTrainOptions(trains, "t-flag");

    expect(options.map((option) => option.value)).toContain("t-flag");
    expect(options.find((option) => option.value === "t-flag")?.label).toContain("inactive");
  });

  it("does not offer inactive routes for a new schedule", () => {
    expect(availableRouteOptions(routes).map((option) => option.value)).toEqual(["r-active"]);
  });

  it("keeps an existing unchanged inactive route selectable and labelled", () => {
    const options = availableRouteOptions(routes, "r-inactive");

    expect(options.map((option) => option.value)).toContain("r-inactive");
    expect(options.find((option) => option.value === "r-inactive")?.label).toContain("inactive");
  });
});

describe("legacy duration validation", () => {
  const legacy: ScheduleRecord = {
    _id: "legacy",
    trainId: "train-1",
    routeId: "route-1",
    departureAt: "2030-01-01T04:00:00.000Z",
    arrivalAt: "2030-01-01T05:00:00.000Z",
    status: "SCHEDULED",
    fareMultiplier: 1,
    isActive: true,
  };
  const legacyValues = scheduleFormValuesFromRecord(legacy);
  const context = { routeStops, initial: legacy, now: NOW };

  it("still rejects a new schedule with insufficient duration", () => {
    expect(
      validateScheduleForm(
        { ...validValues, arrivalAt: "2030-01-01T12:00" },
        { routeStops, now: NOW },
      ),
    ).toMatchObject({
      arrivalAt: "Arrival must be at least 125 minutes after departure (route duration).",
    });
  });

  it("rejects changing the departure when the duration is insufficient", () => {
    const errors = validateScheduleForm(
      { ...legacyValues, departureAt: "2030-01-01T10:30" },
      context,
    );
    expect(errors.arrivalAt).toMatch(/route duration/);
  });

  it("rejects changing the arrival when the duration is insufficient", () => {
    const errors = validateScheduleForm(
      { ...legacyValues, arrivalAt: "2030-01-01T10:30" },
      context,
    );
    expect(errors.arrivalAt).toMatch(/route duration/);
  });

  it("rejects changing the route when the duration is insufficient", () => {
    const errors = validateScheduleForm({ ...legacyValues, routeId: "route-2" }, context);
    expect(errors.arrivalAt).toMatch(/route duration/);
  });

  it("does not block fare-only edits of a legacy schedule", () => {
    expect(validateScheduleForm({ ...legacyValues, fareMultiplier: "1.5" }, context)).toEqual(
      {},
    );
  });

  it("does not block status-only edits", () => {
    expect(validateScheduleForm({ ...legacyValues, status: "DELAYED" }, context)).toEqual({});
  });

  it("does not block active-state-only edits", () => {
    expect(validateScheduleForm({ ...legacyValues, isActive: false }, context)).toEqual({});
  });

  it("still rejects arrival before departure regardless of context", () => {
    expect(
      validateScheduleForm({ ...legacyValues, arrivalAt: "2030-01-01T09:00" }, context),
    ).toMatchObject({ arrivalAt: "Arrival must be after departure." });
  });
});
