import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAssignedStationIdsMock,
  requirePermissionMock,
  coachFindByIdMock,
  seatListAllByCoachMock,
  seatCreateManyMock,
  routeFindIdsByStationIdsMock,
  scheduleFindTrainIdsByRouteIdsMock,
} = vi.hoisted(() => ({
  getAssignedStationIdsMock: vi.fn(),
  requirePermissionMock: vi.fn(),
  coachFindByIdMock: vi.fn(),
  seatListAllByCoachMock: vi.fn(),
  seatCreateManyMock: vi.fn(),
  routeFindIdsByStationIdsMock: vi.fn(),
  scheduleFindTrainIdsByRouteIdsMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  getAssignedStationIds: getAssignedStationIdsMock,
  requirePermission: requirePermissionMock,
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: { findById: coachFindByIdMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: {
    listAllByCoach: seatListAllByCoachMock,
    createMany: seatCreateManyMock,
  },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findIdsByStationIds: routeFindIdsByStationIdsMock },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { findTrainIdsByRouteIds: scheduleFindTrainIdsByRouteIdsMock },
}));

import { NextRequest } from "next/server";
import { ROLES } from "@/config/roles.config";
import { ConflictError, ForbiddenError } from "@/lib/api-error";
import type { CurrentUser } from "@/lib/session";
import { seatService } from "@/services/seat.service";
import { POST as generateSeats } from "@/app/api/v1/coaches/[id]/seats/generate/route";

const COACH_ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60719";

function makeUser(role: CurrentUser["role"], id = "user-1"): CurrentUser {
  return { id, email: `${role.toLowerCase()}@example.com`, name: role, role, emailVerified: true };
}

const admin = makeUser(ROLES.ADMIN);
const stationManager = makeUser(ROLES.STATION_MANAGER);

function makeCoach(overrides: Record<string, unknown> = {}) {
  return { _id: COACH_ID, trainId: TRAIN_ID, capacity: 3, isActive: true, ...overrides };
}

beforeEach(() => {
  getAssignedStationIdsMock.mockResolvedValue([]);
  coachFindByIdMock.mockResolvedValue(makeCoach());
  seatListAllByCoachMock.mockResolvedValue([]);
  seatCreateManyMock.mockImplementation(async (docs: unknown[]) =>
    docs.map((doc, index) => ({ _id: `seat-${index}`, ...(doc as object) })),
  );
  routeFindIdsByStationIdsMock.mockResolvedValue([]);
  scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([]);
});

describe("seat generation service", () => {
  it("creates only the missing numbered seats", async () => {
    seatListAllByCoachMock.mockResolvedValue([{ seatNumber: "1" }]);

    const result = await seatService.generateForCoach(admin, COACH_ID);

    expect(result).toEqual({ created: 2, skipped: 1 });
    const [docs] = seatCreateManyMock.mock.calls[0];
    expect((docs as { seatNumber: string }[]).map((doc) => doc.seatNumber)).toEqual(["2", "3"]);
  });

  it("preserves existing seats and is idempotent on repeat", async () => {
    seatListAllByCoachMock.mockResolvedValue([
      { seatNumber: "1" },
      { seatNumber: "2" },
      { seatNumber: "3" },
    ]);

    const result = await seatService.generateForCoach(admin, COACH_ID);

    expect(result).toEqual({ created: 0, skipped: 3 });
    expect(seatCreateManyMock).not.toHaveBeenCalled();
  });

  it("accounts for inactive seats when preventing duplicates", async () => {
    seatListAllByCoachMock.mockResolvedValue([{ seatNumber: "1" }, { seatNumber: "2" }]);

    await seatService.generateForCoach(admin, COACH_ID);

    const [docs] = seatCreateManyMock.mock.calls[0];
    expect((docs as { seatNumber: string }[]).map((doc) => doc.seatNumber)).toEqual(["3"]);
  });

  it("rejects an inactive coach", async () => {
    coachFindByIdMock.mockResolvedValue(makeCoach({ isActive: false }));

    await expect(seatService.generateForCoach(admin, COACH_ID)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(seatCreateManyMock).not.toHaveBeenCalled();
  });

  it("lets a station manager generate for a coach on an assigned-station route", async () => {
    getAssignedStationIdsMock.mockResolvedValue(["station-1"]);
    routeFindIdsByStationIdsMock.mockResolvedValue(["route-1"]);
    scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([TRAIN_ID]);

    await expect(seatService.generateForCoach(stationManager, COACH_ID)).resolves.toEqual({
      created: 3,
      skipped: 0,
    });
  });

  it("rejects a station manager outside the coach's station scope", async () => {
    getAssignedStationIdsMock.mockResolvedValue(["station-1"]);
    routeFindIdsByStationIdsMock.mockResolvedValue(["route-1"]);
    scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue(["train-other"]);

    await expect(seatService.generateForCoach(stationManager, COACH_ID)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(seatCreateManyMock).not.toHaveBeenCalled();
  });

  it("rejects roles that are neither global nor station-scoped", async () => {
    await expect(
      seatService.generateForCoach(makeUser(ROLES.PASSENGER), COACH_ID),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("reports a concurrent generation from the persisted state", async () => {
    seatListAllByCoachMock
      .mockResolvedValueOnce([{ seatNumber: "1" }])
      .mockResolvedValue([{ seatNumber: "1" }, { seatNumber: "2" }, { seatNumber: "3" }]);
    seatCreateManyMock.mockRejectedValue(
      Object.assign(new Error("E11000 duplicate key"), {
        code: 11000,
        result: { insertedCount: 0 },
      }),
    );

    const result = await seatService.generateForCoach(admin, COACH_ID);

    expect(result).toEqual({ created: 0, skipped: 3 });
  });

  it("fails clearly when a concurrent generation leaves the coach incomplete", async () => {
    seatListAllByCoachMock
      .mockResolvedValueOnce([])
      .mockResolvedValue([{ seatNumber: "1" }]);
    seatCreateManyMock.mockRejectedValue(
      Object.assign(new Error("E11000 duplicate key"), { code: 11000 }),
    );

    await expect(seatService.generateForCoach(admin, COACH_ID)).rejects.toBeInstanceOf(
      ConflictError,
    );
  });
});

describe("seat generation route", () => {
  function generateRequest(id: string) {
    return new NextRequest(`http://localhost/api/v1/coaches/${id}/seats/generate`, {
      method: "POST",
    });
  }
  const contextFor = (id: string) => ({ params: Promise.resolve({ id }) });

  it("requires SEAT_MANAGE", async () => {
    requirePermissionMock.mockRejectedValueOnce(new ForbiddenError());

    const response = await generateSeats(generateRequest(COACH_ID), contextFor(COACH_ID));

    expect(response.status).toBe(403);
    expect(requirePermissionMock).toHaveBeenCalledWith("seat:manage");
  });

  it("rejects an invalid coach id", async () => {
    requirePermissionMock.mockResolvedValueOnce(admin);

    const response = await generateSeats(
      generateRequest("not-an-object-id"),
      contextFor("not-an-object-id"),
    );

    expect(response.status).toBe(422);
  });

  it("returns the created count", async () => {
    requirePermissionMock.mockResolvedValueOnce(admin);

    const response = await generateSeats(generateRequest(COACH_ID), contextFor(COACH_ID));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data).toEqual({ created: 3, skipped: 0 });
  });
});
