import { describe, expect, it } from "vitest";
import {
  ANALYTICS_MAX_RANGE_DAYS,
  EMPTY_ANALYTICS_FILTERS,
  analyticsScopeLabel,
  buildAdminAnalyticsPath,
  filtersEqual,
  formatAsOf,
  formatAxisNumber,
  formatBdt,
  formatCount,
  formatDateKey,
  formatDateKeyShort,
  formatStatusLabel,
  hasAnalyticsFilterErrors,
  hasAnalyticsFilters,
  inclusiveDayCount,
  normalizeAnalyticsFilters,
  validateAnalyticsFilters,
  type AnalyticsFilters,
} from "@/components/analytics/analytics-utils";

const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60718";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f60719";

function filters(overrides: Partial<AnalyticsFilters> = {}): AnalyticsFilters {
  return { ...EMPTY_ANALYTICS_FILTERS, ...overrides };
}

describe("analytics number and date formatting", () => {
  it("uses South Asian grouping with Latin digits", () => {
    expect(formatCount(1234567)).toBe("12,34,567");
    expect(formatCount(0)).toBe("0");
    expect(formatCount(Number.NaN)).toBe("0");
  });

  it("formats BDT amounts without losing paisa", () => {
    expect(formatBdt(0)).toBe("BDT 0");
    expect(formatBdt(1234567.5)).toBe("BDT 12,34,567.5");
    expect(formatBdt(-2500)).toBe("-BDT 2,500");
    expect(formatBdt(Number.POSITIVE_INFINITY)).toBe("BDT 0");
  });

  it("uses lakh and crore labels for chart axes", () => {
    expect(formatAxisNumber(125000)).toBe("1.25L");
    expect(formatAxisNumber(120000)).toBe("1.2L");
    expect(formatAxisNumber(15000000)).toBe("1.5Cr");
    expect(formatAxisNumber(1500)).toBe("1.5k");
    expect(formatAxisNumber(12)).toBe("12");
  });

  it("renders the API timestamp in Asia/Dhaka", () => {
    expect(formatAsOf("2026-12-14T10:05:00.000Z")).toBe(
      "14 Dec 2026, 04:05 pm (Asia/Dhaka)",
    );
    expect(formatAsOf("not-a-date")).toBe("Unavailable");
  });

  it("formats daily date keys and the unknown bucket", () => {
    expect(formatDateKey("2026-01-01")).toBe("01 Jan 2026");
    expect(formatDateKeyShort("2026-01-01")).toBe("01 Jan");
    expect(formatDateKey("UNKNOWN")).toBe("Unknown");
    expect(formatDateKeyShort("UNKNOWN")).toBe("Unknown");
  });

  it("turns status codes into readable labels", () => {
    expect(formatStatusLabel("PAYMENT_REVIEW")).toBe("Payment review");
    expect(formatStatusLabel("PAID")).toBe("Paid");
    expect(formatStatusLabel("SOME_NEW_STATUS")).toBe("Some New Status");
  });
});

describe("analytics date filter validation", () => {
  it("accepts no dates and a complete ordered range", () => {
    expect(validateAnalyticsFilters(filters())).toEqual({});
    expect(
      validateAnalyticsFilters(filters({ from: "2026-01-01", to: "2026-01-31" })),
    ).toEqual({});
  });

  it("requires both dates together", () => {
    expect(validateAnalyticsFilters(filters({ from: "2026-01-01" })).to).toBe(
      "Choose a To date to use a date range.",
    );
    expect(validateAnalyticsFilters(filters({ to: "2026-01-31" })).from).toBe(
      "Choose a From date to use a date range.",
    );
  });

  it("rejects reversed, invalid and overlong ranges", () => {
    expect(
      validateAnalyticsFilters(filters({ from: "2026-02-01", to: "2026-01-01" })).to,
    ).toBe("To date must be on or after the From date.");

    expect(
      validateAnalyticsFilters(filters({ from: "2026-02-30", to: "2026-03-01" })).from,
    ).toBe("Enter a valid From date.");

    const overlong = validateAnalyticsFilters(
      filters({ from: "2026-01-01", to: "2027-01-02" }),
    );
    expect(overlong.to).toBe(
      `Date range cannot exceed ${ANALYTICS_MAX_RANGE_DAYS} days.`,
    );
    expect(hasAnalyticsFilterErrors(overlong)).toBe(true);
  });

  it("counts inclusive days and allows the 366-day boundary", () => {
    expect(inclusiveDayCount("2026-01-01", "2026-01-01")).toBe(1);
    expect(inclusiveDayCount("2026-01-01", "2027-01-01")).toBe(366);
    expect(
      validateAnalyticsFilters(filters({ from: "2026-01-01", to: "2027-01-01" })).to,
    ).toBeUndefined();
    expect(inclusiveDayCount("bad", "2026-01-01")).toBe(0);
  });
});

describe("analytics query construction", () => {
  it("returns the bare admin endpoint without filters", () => {
    expect(buildAdminAnalyticsPath()).toBe("/api/v1/analytics/admin");
  });

  it("serializes the supported date, train and route filters", () => {
    expect(
      buildAdminAnalyticsPath(
        filters({
          from: "2026-01-01",
          to: "2026-01-31",
          trainId: TRAIN_ID,
          routeId: ROUTE_ID,
        }),
      ),
    ).toBe(
      `/api/v1/analytics/admin?from=2026-01-01&to=2026-01-31&trainId=${TRAIN_ID}&routeId=${ROUTE_ID}`,
    );
  });

  it("trims text and drops a one-sided date range", () => {
    const normalized = normalizeAnalyticsFilters(
      filters({ from: " 2026-01-01 ", to: " 2026-01-31 ", trainId: TRAIN_ID }),
    );
    expect(normalized).toMatchObject({
      from: "2026-01-01",
      to: "2026-01-31",
      trainId: TRAIN_ID,
    });
    expect(buildAdminAnalyticsPath(filters({ from: "2026-01-01" }))).toBe(
      "/api/v1/analytics/admin",
    );
  });

  it("detects changes and active filters", () => {
    expect(hasAnalyticsFilters(filters())).toBe(false);
    expect(hasAnalyticsFilters(filters({ routeId: ROUTE_ID }))).toBe(true);
    expect(filtersEqual(filters({ trainId: TRAIN_ID }), filters({ trainId: TRAIN_ID }))).toBe(
      true,
    );
    expect(filtersEqual(filters({ trainId: TRAIN_ID }), filters())).toBe(false);
  });

  it("describes the applied scope with names and fallbacks", () => {
    expect(analyticsScopeLabel(filters())).toBe("All records");
    expect(
      analyticsScopeLabel(
        filters({
          from: "2026-01-01",
          to: "2026-01-31",
          trainId: TRAIN_ID,
          routeId: ROUTE_ID,
        }),
        "Suborno Express",
        "Dhaka – Chattogram",
      ),
    ).toBe(
      "01 Jan 2026 – 31 Jan 2026 · Train: Suborno Express · Route: Dhaka – Chattogram",
    );
    expect(analyticsScopeLabel(filters({ trainId: TRAIN_ID }))).toBe(
      "Train: selected",
    );
    expect(analyticsScopeLabel(filters({ from: "2026-01-01" }))).toBe(
      "Incomplete date range",
    );
  });
});
