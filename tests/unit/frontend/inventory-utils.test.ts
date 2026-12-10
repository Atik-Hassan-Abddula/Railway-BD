import { describe, expect, it } from "vitest";
import type { RouteRecord } from "@/types/route.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { TrainRecord } from "@/types/train.types";
import type {
  InventoryAvailabilitySummary,
  InventoryGenerationResult,
  JourneyInventoryRecord,
} from "@/types/journey-inventory.types";
import {
  INVENTORY_STATUS_OPTIONS,
  RESERVED_SEATS_EXPLANATION,
  buildAvailabilityPath,
  buildInventoryListPath,
  createLatestRequestGuard,
  describeAvailability,
  describeGenerationResult,
  formatJourneyDate,
  generationInputsChanged,
  generationSubmitAllowed,
  initialInventoryListState,
  inventoryEmptyMessage,
  inventoryErrorKind,
  inventoryListReducer,
  inventoryReservedSeats,
  isScheduleEligibleForGeneration,
  journeyDateForSchedule,
  journeyDateKeyFromIso,
  scheduleOptionLabel,
  validateGenerationForm,
} from "@/components/inventory/inventory-utils";

const SCHEDULE_ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60719";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f6071a";

const schedule: ScheduleRecord = {
  _id: SCHEDULE_ID,
  trainId: TRAIN_ID,
  routeId: ROUTE_ID,
  departureAt: "2030-01-01T04:00:00.000Z",
  arrivalAt: "2030-01-01T10:00:00.000Z",
  status: "SCHEDULED",
  isActive: true,
};

const train: TrainRecord = { _id: TRAIN_ID, code: "SUBORNO", name: "Suborno Express" };
const route: RouteRecord = { _id: ROUTE_ID, name: "Dhaka - Chattogram", code: "DAC-CTG" };

const inventory: JourneyInventoryRecord = {
  _id: "inventory-1",
  scheduleId: SCHEDULE_ID,
  journeyDate: "2029-12-31T18:00:00.000Z",
  totalSeats: 80,
  availableSeats: 65,
  status: "OPEN",
};

const availability: InventoryAvailabilitySummary = {
  scheduleId: SCHEDULE_ID,
  journeyDate: "2030-01-01",
  totalSeats: 80,
  availableSeats: 65,
  reservedSeats: 15,
  status: "OPEN",
};

describe("inventory API paths", () => {
  it("builds the bare list endpoint", () => {
    expect(buildInventoryListPath()).toBe("/api/v1/journey-inventory");
  });

  it("serializes list filters", () => {
    expect(
      buildInventoryListPath({
        page: 2,
        limit: 20,
        scheduleId: SCHEDULE_ID,
        journeyDate: "2030-01-01",
        status: "OPEN",
      }),
    ).toBe(
      `/api/v1/journey-inventory?page=2&limit=20&scheduleId=${SCHEDULE_ID}&journeyDate=2030-01-01&status=OPEN`,
    );
  });

  it("omits blank filters", () => {
    expect(buildInventoryListPath({ scheduleId: "", status: undefined })).toBe(
      "/api/v1/journey-inventory",
    );
  });

  it("builds the availability path with the exact backend params", () => {
    expect(buildAvailabilityPath({ scheduleId: SCHEDULE_ID, journeyDate: "2030-01-01" })).toBe(
      `/api/v1/journey-inventory/availability?scheduleId=${SCHEDULE_ID}&journeyDate=2030-01-01`,
    );
  });
});

describe("inventory response handling", () => {
  it("derives reserved seats from the stored counters", () => {
    expect(inventoryReservedSeats(inventory)).toBe(15);
    expect(inventoryReservedSeats({ totalSeats: 10, availableSeats: 10 })).toBe(0);
  });

  it("formats the journey date in Asia/Dhaka", () => {
    expect(formatJourneyDate(inventory.journeyDate)).toBe("01 Jan 2030");
    expect(formatJourneyDate("bad")).toBe("—");
    expect(formatJourneyDate(null)).toBe("—");
  });

  it("converts an ISO instant to the Dhaka journey date key", () => {
    expect(journeyDateKeyFromIso(inventory.journeyDate)).toBe("2030-01-01");
    expect(journeyDateKeyFromIso("2030-01-01T18:30:00.000Z")).toBe("2030-01-02");
    expect(journeyDateKeyFromIso("bad")).toBe("");
    expect(journeyDateKeyFromIso(null)).toBe("");
  });

  it("derives the journey date of a schedule", () => {
    expect(journeyDateForSchedule(schedule)).toBe("2030-01-01");
    expect(journeyDateForSchedule(null)).toBe("");
  });

  it("lists the three backend statuses", () => {
    expect(INVENTORY_STATUS_OPTIONS.map((option) => option.value)).toEqual([
      "OPEN",
      "CLOSED",
      "SOLD_OUT",
    ]);
  });
});

describe("schedule option labels", () => {
  it("uses real train, route and departure data", () => {
    const label = scheduleOptionLabel(schedule, train, route);
    expect(label).toContain("Suborno Express (SUBORNO)");
    expect(label).toContain("Dhaka - Chattogram");
    expect(label).toContain("10:00");
  });

  it("falls back to short ids when references are unavailable", () => {
    const label = scheduleOptionLabel(schedule);
    expect(label).toContain("Train f60719");
    expect(label).toContain("Route f6071a");
  });
});

describe("schedule eligibility", () => {
  const now = new Date("2029-12-31T00:00:00.000Z");

  it("accepts a future active schedule", () => {
    expect(isScheduleEligibleForGeneration(schedule, now)).toBe(true);
  });

  it("rejects cancelled, inactive and departed schedules", () => {
    expect(
      isScheduleEligibleForGeneration({ ...schedule, status: "CANCELLED" }, now),
    ).toBe(false);
    expect(isScheduleEligibleForGeneration({ ...schedule, isActive: false }, now)).toBe(
      false,
    );
    expect(
      isScheduleEligibleForGeneration(schedule, new Date("2030-01-01T04:00:00.000Z")),
    ).toBe(false);
    expect(
      isScheduleEligibleForGeneration(schedule, new Date("2030-01-02T00:00:00.000Z")),
    ).toBe(false);
  });
});

describe("generation form validation", () => {
  it("requires both fields", () => {
    expect(validateGenerationForm({ scheduleId: "", journeyDate: "" })).toEqual({
      scheduleId: "Select a schedule.",
      journeyDate: "Journey date is required.",
    });
  });

  it("rejects an impossible date", () => {
    expect(
      validateGenerationForm({ scheduleId: SCHEDULE_ID, journeyDate: "2030-02-30" }),
    ).toMatchObject({ journeyDate: "Enter a valid journey date." });
  });

  it("requires the journey date to match the schedule", () => {
    expect(
      validateGenerationForm(
        { scheduleId: SCHEDULE_ID, journeyDate: "2030-01-02" },
        schedule,
      ),
    ).toMatchObject({
      journeyDate: "Journey date must match the schedule departure date.",
    });
  });

  it("accepts a matching future date", () => {
    expect(
      validateGenerationForm(
        { scheduleId: SCHEDULE_ID, journeyDate: "2030-01-01" },
        schedule,
      ),
    ).toEqual({});
  });
});

describe("duplicate submission prevention", () => {
  const values = { scheduleId: SCHEDULE_ID, journeyDate: "2030-01-01" };

  it("blocks submission while generating", () => {
    expect(generationSubmitAllowed(values, true)).toBe(false);
  });

  it("blocks submission when fields are incomplete", () => {
    expect(generationSubmitAllowed({ scheduleId: "", journeyDate: "2030-01-01" }, false)).toBe(
      false,
    );
    expect(generationSubmitAllowed({ scheduleId: SCHEDULE_ID, journeyDate: "" }, false)).toBe(
      false,
    );
  });

  it("allows a complete idle submission", () => {
    expect(generationSubmitAllowed(values, false)).toBe(true);
  });
});

describe("generation feedback", () => {
  it("reports a newly created inventory", () => {
    const result: InventoryGenerationResult = { created: true, inventory };
    expect(describeGenerationResult(result)).toMatchObject({
      tone: "success",
      title: "Inventory created",
    });
  });

  it("reports an existing inventory without implying regeneration", () => {
    const result: InventoryGenerationResult = { created: false, inventory };
    const feedback = describeGenerationResult(result);

    expect(feedback.tone).toBe("info");
    expect(feedback.title).toBe("Inventory already exists");
    expect(feedback.message).toContain("65 of 80");
    expect(feedback.message).toContain("Nothing was regenerated");
  });
});

describe("availability summary", () => {
  it("renders the backend summary values", () => {
    expect(describeAvailability(availability)).toEqual([
      { label: "Total seats", value: "80" },
      { label: "Available seats", value: "65" },
      {
        label: "Reserved seats",
        value: "15",
        hint: RESERVED_SEATS_EXPLANATION,
      },
      { label: "Status", value: "Open" },
    ]);
  });

  it("explains that reserved includes HELD and CONFIRMED", () => {
    const reserved = describeAvailability(availability).find(
      (row) => row.label === "Reserved seats",
    );

    expect(reserved?.hint).toContain("HELD");
    expect(reserved?.hint).toContain("CONFIRMED");
    expect(reserved?.hint).toContain("not confirmed bookings only");
  });
});

describe("error and empty states", () => {
  it("classifies unauthorized, forbidden and generic errors", () => {
    expect(inventoryErrorKind(401)).toBe("unauthorized");
    expect(inventoryErrorKind(403)).toBe("forbidden");
    expect(inventoryErrorKind(500)).toBe("error");
    expect(inventoryErrorKind(undefined)).toBe("error");
  });

  it("uses filter-aware empty messages", () => {
    expect(inventoryEmptyMessage(false)).toBe(
      "No journey inventory has been generated yet.",
    );
    expect(inventoryEmptyMessage(true)).toBe("No inventory matches these filters.");
  });
});

describe("latest request guard", () => {
  it("lets only the newest request update the view", () => {
    const guard = createLatestRequestGuard();
    const slowA = guard.begin();
    const fastB = guard.begin();

    expect(guard.isCurrent(slowA)).toBe(false);
    expect(guard.isCurrent(fastB)).toBe(true);
  });

  it("invalidates a pending request when the view closes", () => {
    const guard = createLatestRequestGuard();
    const request = guard.begin();

    guard.invalidate();

    expect(guard.isCurrent(request)).toBe(false);
  });

  it("prevents an older failed request from overwriting the latest success", () => {
    const guard = createLatestRequestGuard();
    const slowA = guard.begin();
    const fastB = guard.begin();

    let summary: string | null = null;
    if (guard.isCurrent(fastB)) summary = "B";
    if (guard.isCurrent(slowA)) summary = "A error";

    expect(summary).toBe("B");
  });

  it("keeps loading state owned by the active request", () => {
    const guard = createLatestRequestGuard();
    const slowA = guard.begin();
    const fastB = guard.begin();

    let loading = true;
    // A finishes while B is still active: it must not clear B's loading.
    if (guard.isCurrent(slowA)) loading = false;
    expect(loading).toBe(true);

    // B finishes: only now may loading clear.
    if (guard.isCurrent(fastB)) loading = false;
    expect(loading).toBe(false);
  });
});

describe("inventory list state", () => {
  const meta = { page: 1, limit: 20, total: 1, totalPages: 1 };

  it("starts a new request in loading state without previous rows", () => {
    const success = inventoryListReducer(initialInventoryListState, {
      type: "success",
      records: [inventory],
      meta,
    });
    expect(success).toMatchObject({ loading: false, records: [inventory], meta });

    expect(inventoryListReducer(success, { type: "request" })).toEqual({
      loading: true,
      error: null,
      records: [],
    });
  });

  it("clears old rows when a filtered request fails", () => {
    const success = inventoryListReducer(initialInventoryListState, {
      type: "success",
      records: [inventory],
      meta,
    });
    const failed = inventoryListReducer(success, {
      type: "failure",
      message: "Could not load inventory.",
    });

    expect(failed).toEqual({
      loading: false,
      error: "Could not load inventory.",
      records: [],
    });
  });

  it("shows the correct rows after a successful retry", () => {
    const failed = inventoryListReducer(initialInventoryListState, {
      type: "failure",
      message: "Boom",
    });
    const retried = inventoryListReducer(failed, {
      type: "success",
      records: [inventory],
      meta,
    });

    expect(retried).toMatchObject({
      loading: false,
      error: null,
      records: [inventory],
      meta,
    });
  });
});

describe("generation result invalidation", () => {
  const values = { scheduleId: SCHEDULE_ID, journeyDate: "2030-01-01" };

  it("detects a schedule change", () => {
    expect(
      generationInputsChanged(values, { ...values, scheduleId: "other-schedule" }),
    ).toBe(true);
  });

  it("detects a journey date change", () => {
    expect(
      generationInputsChanged(values, { ...values, journeyDate: "2030-01-02" }),
    ).toBe(true);
  });

  it("does not invalidate a result for identical values", () => {
    expect(generationInputsChanged(values, { ...values })).toBe(false);
  });

  it("keeps a new result visible until a relevant input changes", () => {
    const resultVisible = (
      submitted: typeof values,
      current: typeof values,
    ): boolean => !generationInputsChanged(submitted, current);

    expect(resultVisible(values, { ...values })).toBe(true);
    expect(resultVisible(values, { ...values, journeyDate: "2030-01-03" })).toBe(false);
  });
});
