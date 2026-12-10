import { describe, expect, it } from "vitest";
import { ROLES } from "@/config/roles.config";
import {
  buildStationListPath,
  getStationCapabilities,
  normalizeStationInput,
} from "@/components/stations/station-utils";

describe("getStationCapabilities", () => {
  it("lets admins create and manage stations", () => {
    for (const role of [ROLES.ADMIN, ROLES.SUPER_ADMIN]) {
      expect(getStationCapabilities(role)).toEqual({ canManage: true, canCreate: true });
    }
  });

  it("lets station managers manage their assigned stations without creating new ones", () => {
    expect(getStationCapabilities(ROLES.STATION_MANAGER)).toEqual({
      canManage: true,
      canCreate: false,
    });
  });

  it("keeps ticket checkers and passengers read-only", () => {
    for (const role of [ROLES.TICKET_CHECKER, ROLES.PASSENGER]) {
      expect(getStationCapabilities(role)).toEqual({ canManage: false, canCreate: false });
    }
  });
});

describe("normalizeStationInput", () => {
  it("trims text and stores the code uppercase", () => {
    expect(
      normalizeStationInput({
        code: "  dhaka  ",
        name: "  Dhaka Kamalapur ",
        district: " Dhaka ",
        division: " Dhaka ",
        address: " Kamalapur ",
        isActive: false,
      }),
    ).toEqual({
      code: "DHAKA",
      name: "Dhaka Kamalapur",
      district: "Dhaka",
      division: "Dhaka",
      address: "Kamalapur",
      isActive: false,
    });
  });

  it("drops an empty contact phone so the backend regex does not reject it", () => {
    const payload = normalizeStationInput({
      code: "DHAKA",
      name: "Dhaka",
      contactPhone: "   ",
    });
    expect(payload).not.toHaveProperty("contactPhone");
  });

  it("keeps a provided contact phone", () => {
    const payload = normalizeStationInput({
      code: "DHAKA",
      name: "Dhaka",
      contactPhone: " 01712345678 ",
    });
    expect(payload.contactPhone).toBe("01712345678");
  });

  it("defaults isActive to true", () => {
    expect(normalizeStationInput({ code: "DHAKA", name: "Dhaka" }).isActive).toBe(true);
  });
});

describe("buildStationListPath", () => {
  it("returns the bare endpoint without params", () => {
    expect(buildStationListPath()).toBe("/api/v1/stations");
  });

  it("serializes pagination, search and the active filter", () => {
    expect(
      buildStationListPath({ page: 2, limit: 20, search: " dhaka ", isActive: true }),
    ).toBe("/api/v1/stations?page=2&limit=20&search=dhaka&isActive=true");
  });

  it("omits blank text filters", () => {
    expect(buildStationListPath({ search: "   ", district: "" })).toBe("/api/v1/stations");
  });

  it("includes the district filter and a false active filter", () => {
    expect(buildStationListPath({ district: "Chattogram", isActive: false })).toBe(
      "/api/v1/stations?district=Chattogram&isActive=false",
    );
  });
});
