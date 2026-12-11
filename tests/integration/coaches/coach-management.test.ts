import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireAuthenticatedUserMock,
  requireGlobalPermissionMock,
  getStationScopeIdsMock,
  coachFindByIdMock,
  coachFindByTrainAndCodeMock,
  coachListMock,
  coachCreateMock,
  coachUpdateMock,
  coachDeleteMock,
  trainFindByIdMock,
  seatCountByCoachMock,
  routeFindIdsByStationIdsMock,
  scheduleFindTrainIdsByRouteIdsMock,
} = vi.hoisted(() => ({
  requireAuthenticatedUserMock: vi.fn(),
  requireGlobalPermissionMock: vi.fn(),
  getStationScopeIdsMock: vi.fn(),
  coachFindByIdMock: vi.fn(),
  coachFindByTrainAndCodeMock: vi.fn(),
  coachListMock: vi.fn(),
  coachCreateMock: vi.fn(),
  coachUpdateMock: vi.fn(),
  coachDeleteMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  seatCountByCoachMock: vi.fn(),
  routeFindIdsByStationIdsMock: vi.fn(),
  scheduleFindTrainIdsByRouteIdsMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAuthenticatedUser: requireAuthenticatedUserMock,
  requireGlobalPermission: requireGlobalPermissionMock,
  getStationScopeIds: getStationScopeIdsMock,
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: {
    findById: coachFindByIdMock,
    findByTrainAndCode: coachFindByTrainAndCodeMock,
    list: coachListMock,
    create: coachCreateMock,
    updateById: coachUpdateMock,
    deleteById: coachDeleteMock,
  },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: { countByCoachId: seatCountByCoachMock },
}));
vi.mock("@/repositories/route.repository", () => ({
  routeRepository: { findIdsByStationIds: routeFindIdsByStationIdsMock },
}));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { findTrainIdsByRouteIds: scheduleFindTrainIdsByRouteIdsMock },
}));

import { NextRequest } from "next/server";
import { ROLES } from "@/config/roles.config";
import { PERMISSIONS } from "@/config/permissions.config";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/api-error";
import { hasPermission } from "@/lib/permissions";
import type { CurrentUser } from "@/lib/session";
import { coachService } from "@/services/coach.service";
import { createCoachSchema } from "@/validations/coach.schema";
import { GET, POST } from "@/app/api/v1/coaches/route";

const COACH_ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60719";
const OTHER_TRAIN_ID = "64b7f0c2a1b2c3d4e5f6071a";

const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@example.com",
  name: "Admin",
  role: ROLES.ADMIN,
  emailVerified: true,
};

function coach(overrides: Record<string, unknown> = {}) {
  return {
    _id: COACH_ID,
    trainId: TRAIN_ID,
    code: "C1",
    coachType: "AC_CHAIR",
    capacity: 10,
    baseFare: 800,
    order: 1,
    isActive: true,
    ...overrides,
  };
}

beforeEach(() => {
  for (const mock of [
    requireAuthenticatedUserMock,
    requireGlobalPermissionMock,
    getStationScopeIdsMock,
    coachFindByIdMock,
    coachFindByTrainAndCodeMock,
    coachListMock,
    coachCreateMock,
    coachUpdateMock,
    coachDeleteMock,
    trainFindByIdMock,
    seatCountByCoachMock,
    routeFindIdsByStationIdsMock,
    scheduleFindTrainIdsByRouteIdsMock,
  ]) {
    mock.mockReset();
  }

  requireAuthenticatedUserMock.mockResolvedValue(admin);
  requireGlobalPermissionMock.mockResolvedValue(admin);
  getStationScopeIdsMock.mockResolvedValue(null);
  coachFindByIdMock.mockResolvedValue(coach());
  coachFindByTrainAndCodeMock.mockResolvedValue(null);
  coachListMock.mockResolvedValue({
    items: [coach()],
    meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });
  coachCreateMock.mockImplementation(async (data: Record<string, unknown>) => ({
    _id: COACH_ID,
    ...data,
  }));
  coachUpdateMock.mockResolvedValue(coach({ capacity: 12 }));
  coachDeleteMock.mockResolvedValue(coach());
  trainFindByIdMock.mockResolvedValue({ _id: TRAIN_ID });
  seatCountByCoachMock.mockResolvedValue(0);
  routeFindIdsByStationIdsMock.mockResolvedValue([]);
  scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([]);
});

describe("coach service - create", () => {
  it("creates a coach for an existing train", async () => {
    const result = await coachService.create({
      trainId: TRAIN_ID,
      code: "C9",
      coachType: "AC_CHAIR",
      capacity: 10,
      baseFare: 800,
    });

    expect(trainFindByIdMock).toHaveBeenCalledWith(TRAIN_ID);
    const [data] = coachCreateMock.mock.calls[0];
    expect(String(data.trainId)).toBe(TRAIN_ID);
    expect(data).toMatchObject({
      code: "C9",
      coachType: "AC_CHAIR",
      capacity: 10,
      baseFare: 800,
    });
    expect(result._id).toBe(COACH_ID);
  });

  it("rejects a duplicate coach code on the same train", async () => {
    coachFindByTrainAndCodeMock.mockResolvedValue({ _id: "other" });

    await expect(
      coachService.create({ trainId: TRAIN_ID, code: "C1", capacity: 10 }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(coachCreateMock).not.toHaveBeenCalled();
  });

  it("rejects a coach for a nonexistent train", async () => {
    trainFindByIdMock.mockResolvedValue(null);

    await expect(
      coachService.create({ trainId: TRAIN_ID, code: "C2", capacity: 10 }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(coachCreateMock).not.toHaveBeenCalled();
  });
});

describe("coach service - read", () => {
  it("lists coaches belonging to a train", async () => {
    const result = await coachService.list({ page: 1, limit: 20, trainId: TRAIN_ID });

    expect(coachListMock).toHaveBeenCalledWith(
      expect.objectContaining({ trainId: TRAIN_ID }),
    );
    expect(result.items).toHaveLength(1);
  });

  it("returns empty scoped results when the train is outside the user's stations", async () => {
    routeFindIdsByStationIdsMock.mockResolvedValue(["route-1"]);
    scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([OTHER_TRAIN_ID]);

    const result = await coachService.list(
      { page: 1, limit: 20, trainId: TRAIN_ID },
      ["station-1"],
    );

    expect(result.items).toEqual([]);
    expect(coachListMock).not.toHaveBeenCalled();
  });

  it("gets coach details by id", async () => {
    await expect(coachService.getById(COACH_ID)).resolves.toMatchObject({
      _id: COACH_ID,
    });
  });

  it("reports a missing coach", async () => {
    coachFindByIdMock.mockResolvedValue(null);
    await expect(coachService.getById(COACH_ID)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("forbids a station-scoped user from reading an unrelated coach", async () => {
    routeFindIdsByStationIdsMock.mockResolvedValue(["route-1"]);
    scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([OTHER_TRAIN_ID]);

    await expect(
      coachService.getById(COACH_ID, ["station-1"]),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows a station-scoped user to read a coach on their route", async () => {
    routeFindIdsByStationIdsMock.mockResolvedValue(["route-1"]);
    scheduleFindTrainIdsByRouteIdsMock.mockResolvedValue([TRAIN_ID]);

    await expect(
      coachService.getById(COACH_ID, ["station-1"]),
    ).resolves.toMatchObject({ _id: COACH_ID });
  });
});

describe("coach service - update", () => {
  it("updates coach information", async () => {
    await coachService.update(COACH_ID, { capacity: 12 });

    expect(coachUpdateMock).toHaveBeenCalledWith(
      COACH_ID,
      expect.objectContaining({ capacity: 12 }),
    );
  });

  it("activates and deactivates a coach through the update payload", async () => {
    await coachService.update(COACH_ID, { isActive: false });

    expect(coachUpdateMock).toHaveBeenCalledWith(
      COACH_ID,
      expect.objectContaining({ isActive: false }),
    );
  });

  it("updates the Admin coach baseFare", async () => {
    await coachService.update(COACH_ID, { baseFare: 950 });

    expect(coachUpdateMock).toHaveBeenCalledWith(
      COACH_ID,
      expect.objectContaining({ baseFare: 950 }),
    );
  });

  it("rejects capacity below the existing seat count", async () => {
    seatCountByCoachMock.mockResolvedValue(8);

    await expect(
      coachService.update(COACH_ID, { capacity: 4 }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(coachUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects moving a coach to another train while seats exist", async () => {
    seatCountByCoachMock.mockResolvedValue(2);

    await expect(
      coachService.update(COACH_ID, { trainId: OTHER_TRAIN_ID }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(coachUpdateMock).not.toHaveBeenCalled();
  });

  it("rejects a duplicate code after the update", async () => {
    coachFindByTrainAndCodeMock.mockResolvedValue({ _id: "other" });

    await expect(
      coachService.update(COACH_ID, { code: "C1" }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(coachUpdateMock).not.toHaveBeenCalled();
  });
});

describe("coach baseFare validation", () => {
  const base = { trainId: TRAIN_ID, code: "C1", capacity: 10 };

  it("accepts a finite non-negative amount, null and omission", () => {
    expect(createCoachSchema.safeParse({ ...base, baseFare: 800 }).success).toBe(true);
    expect(createCoachSchema.safeParse({ ...base, baseFare: "950" }).success).toBe(true);
    expect(createCoachSchema.safeParse({ ...base, baseFare: null }).success).toBe(true);
    expect(createCoachSchema.safeParse(base).success).toBe(true);
  });

  it("rejects negative, non-finite and excessive amounts", () => {
    for (const baseFare of [-1, Infinity, "not-a-number", 1_000_001]) {
      expect(createCoachSchema.safeParse({ ...base, baseFare }).success).toBe(false);
    }
  });
});

describe("coach routes", () => {
  function request(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
  ): NextRequest {
    return new NextRequest(`http://localhost${path}`, {
      method,
      ...(body
        ? {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
  }

  it("serves coach details through GET ?id=", async () => {
    const response = await GET(request("GET", `/api/v1/coaches?id=${COACH_ID}`));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data._id).toBe(COACH_ID);
    expect(body.data.baseFare).toBe(800);
  });

  it("rejects an invalid coach id", async () => {
    const response = await GET(request("GET", "/api/v1/coaches?id=not-an-id"));
    expect(response.status).toBe(422);
  });

  it("denies a passenger the coach-management operation", async () => {
    requireGlobalPermissionMock.mockRejectedValueOnce(new ForbiddenError());

    expect(hasPermission(ROLES.PASSENGER, PERMISSIONS.COACH_MANAGE)).toBe(false);

    const response = await POST(
      request("POST", "/api/v1/coaches", {
        trainId: TRAIN_ID,
        code: "C2",
        capacity: 10,
      }),
    );

    expect(response.status).toBe(403);
    expect(coachCreateMock).not.toHaveBeenCalled();
  });

  it("maps a duplicate-key race to a safe 409", async () => {
    coachCreateMock.mockRejectedValueOnce(
      Object.assign(new Error("E11000 duplicate key"), { code: 11000 }),
    );

    const response = await POST(
      request("POST", "/api/v1/coaches", {
        trainId: TRAIN_ID,
        code: "C3",
        capacity: 10,
      }),
    );

    expect(response.status).toBe(409);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("E11000");
  });
});
