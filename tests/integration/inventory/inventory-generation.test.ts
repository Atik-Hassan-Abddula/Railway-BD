import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requirePermissionMock,
  scheduleFindByIdMock,
  trainFindByIdMock,
  coachListByTrainMock,
  seatListByCoachMock,
  inventoryFindByScheduleAndDateMock,
  inventoryCreateMock,
} = vi.hoisted(() => ({
  requirePermissionMock: vi.fn(),
  scheduleFindByIdMock: vi.fn(),
  trainFindByIdMock: vi.fn(),
  coachListByTrainMock: vi.fn(),
  seatListByCoachMock: vi.fn(),
  inventoryFindByScheduleAndDateMock: vi.fn(),
  inventoryCreateMock: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ requirePermission: requirePermissionMock }));
vi.mock("@/repositories/schedule.repository", () => ({
  scheduleRepository: { findById: scheduleFindByIdMock },
}));
vi.mock("@/repositories/train.repository", () => ({
  trainRepository: { findById: trainFindByIdMock },
}));
vi.mock("@/repositories/coach.repository", () => ({
  coachRepository: { listByTrain: coachListByTrainMock },
}));
vi.mock("@/repositories/seat.repository", () => ({
  seatRepository: { listByCoach: seatListByCoachMock },
}));
vi.mock("@/repositories/journey-inventory.repository", () => ({
  journeyInventoryRepository: {
    findByScheduleAndDate: inventoryFindByScheduleAndDateMock,
    create: inventoryCreateMock,
  },
}));

import { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/api-error";
import { toDateKey } from "@/utils/date-time";
import { journeyInventoryService } from "@/services/journey-inventory.service";
import { POST as generateInventory } from "@/app/api/v1/journey-inventory/generate/route";
import { GET as getAvailability } from "@/app/api/v1/journey-inventory/availability/route";

const SCHEDULE_ID = "64b7f0c2a1b2c3d4e5f60718";
const TRAIN_ID = "64b7f0c2a1b2c3d4e5f60719";
const ROUTE_ID = "64b7f0c2a1b2c3d4e5f6071a";
const JOURNEY_DATE = "2030-01-01";
const DEPARTURE = new Date("2030-01-01T10:00:00+06:00");
const JOURNEY_DATE_START = new Date("2030-01-01T00:00:00+06:00");

const schedule = {
  _id: SCHEDULE_ID,
  trainId: TRAIN_ID,
  routeId: ROUTE_ID,
  departureAt: DEPARTURE,
  arrivalAt: new Date("2030-01-01T16:00:00+06:00"),
  status: "SCHEDULED",
  isActive: true,
  fareMultiplier: 1,
};

const existingInventory = {
  _id: "inventory-1",
  scheduleId: SCHEDULE_ID,
  journeyDate: JOURNEY_DATE_START,
  totalSeats: 100,
  availableSeats: 42,
  status: "CLOSED",
};

function seats(count: number, prefix: string) {
  return Array.from({ length: count }, (_, index) => ({ _id: `${prefix}-${index + 1}` }));
}

function request(method: string, path: string, body?: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
  });
}

function generateInput(overrides: Record<string, unknown> = {}) {
  return { scheduleId: SCHEDULE_ID, journeyDate: JOURNEY_DATE, ...overrides };
}

beforeEach(() => {
  requirePermissionMock.mockReset().mockResolvedValue({
    id: "admin-1",
    email: "admin@example.com",
    name: "Admin",
    role: "ADMIN",
    emailVerified: true,
  });
  scheduleFindByIdMock.mockReset().mockResolvedValue(schedule);
  trainFindByIdMock
    .mockReset()
    .mockResolvedValue({ _id: TRAIN_ID, isActive: true, status: "ACTIVE" });
  coachListByTrainMock
    .mockReset()
    .mockResolvedValue([{ _id: "coach-1" }, { _id: "coach-2" }]);
  seatListByCoachMock
    .mockReset()
    .mockImplementation(async (coachId: string) =>
      coachId === "coach-1" ? seats(40, "a") : seats(20, "b"),
    );
  inventoryFindByScheduleAndDateMock.mockReset().mockResolvedValue(null);
  inventoryCreateMock.mockReset().mockImplementation(async (data: Record<string, unknown>) => ({
    _id: "inventory-1",
    ...data,
  }));
});

describe("inventory generation", () => {
  it("creates one inventory document from the active seat capacity", async () => {
    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result.created).toBe(true);
    expect(coachListByTrainMock).toHaveBeenCalledWith(TRAIN_ID);
    expect(seatListByCoachMock).toHaveBeenCalledWith("coach-1");
    expect(seatListByCoachMock).toHaveBeenCalledWith("coach-2");

    const [data] = inventoryCreateMock.mock.calls[0];
    expect(String(data.scheduleId)).toBe(SCHEDULE_ID);
    expect(data.journeyDate).toEqual(JOURNEY_DATE_START);
    expect(data).toMatchObject({
      totalSeats: 60,
      availableSeats: 60,
      status: "OPEN",
    });
  });

  it("uses the actual active coach/seat lists for capacity", async () => {
    seatListByCoachMock.mockImplementation(async (coachId: string) =>
      coachId === "coach-1" ? seats(10, "a") : seats(5, "b"),
    );

    await journeyInventoryService.generateForSchedule(generateInput());

    const [data] = inventoryCreateMock.mock.calls[0];
    expect(data.totalSeats).toBe(15);
    expect(data.availableSeats).toBe(15);
  });

  it("returns existing inventory without modification", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(existingInventory);

    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result).toEqual({ created: false, inventory: existingInventory });
    expect(inventoryCreateMock).not.toHaveBeenCalled();
  });

  it("preserves existing availableSeats", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(existingInventory);

    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result.inventory.availableSeats).toBe(42);
  });

  it("preserves existing totalSeats", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(existingInventory);

    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result.inventory.totalSeats).toBe(100);
  });

  it("preserves existing status", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(existingInventory);

    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result.inventory.status).toBe("CLOSED");
  });

  it("recovers from a duplicate-key race by returning the winning document", async () => {
    inventoryFindByScheduleAndDateMock
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingInventory);
    inventoryCreateMock.mockRejectedValueOnce(
      Object.assign(new Error("duplicate"), { code: 11000 }),
    );

    const result = await journeyInventoryService.generateForSchedule(
      generateInput(),
    );

    expect(result.created).toBe(false);
    expect(result.inventory).toEqual(existingInventory);
  });

  it("is safe for simultaneous duplicate generation", async () => {
    let stored: Record<string, unknown> | null = null;
    inventoryFindByScheduleAndDateMock.mockImplementation(async () => stored);
    inventoryCreateMock.mockImplementation(async (data: Record<string, unknown>) => {
      if (stored) throw Object.assign(new Error("duplicate"), { code: 11000 });
      stored = { _id: "inventory-1", ...data };
      return stored;
    });

    const [first, second] = await Promise.all([
      journeyInventoryService.generateForSchedule(generateInput()),
      journeyInventoryService.generateForSchedule(generateInput()),
    ]);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(stored).toMatchObject({ totalSeats: 60, availableSeats: 60 });
  });

  it("rejects a missing schedule", async () => {
    scheduleFindByIdMock.mockResolvedValueOnce(null);

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a journey date that does not match the departure day", async () => {
    await expect(
      journeyInventoryService.generateForSchedule(
        generateInput({ journeyDate: "2030-01-02" }),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a cancelled schedule", async () => {
    scheduleFindByIdMock.mockResolvedValueOnce({ ...schedule, status: "CANCELLED" });

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/cancelled/);
  });

  it("rejects an inactive schedule", async () => {
    scheduleFindByIdMock.mockResolvedValueOnce({ ...schedule, isActive: false });

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/inactive/);
  });

  it("rejects a schedule that already departed", async () => {
    const past = new Date(Date.now() - 60_000);
    scheduleFindByIdMock.mockResolvedValueOnce({ ...schedule, departureAt: past });

    await expect(
      journeyInventoryService.generateForSchedule(
        generateInput({ journeyDate: toDateKey(past) }),
      ),
    ).rejects.toThrow(/already departed/);
  });

  it("rejects a missing train", async () => {
    trainFindByIdMock.mockResolvedValueOnce(null);

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects an inactive train", async () => {
    trainFindByIdMock.mockResolvedValueOnce({
      _id: TRAIN_ID,
      isActive: false,
      status: "ACTIVE",
    });

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/inactive/);
  });

  it("rejects a train with no active coaches", async () => {
    coachListByTrainMock.mockResolvedValueOnce([]);

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/No active coaches/);
  });

  it("rejects a train with no active seats", async () => {
    seatListByCoachMock.mockResolvedValue([]);

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/No active seats/);
  });

  it("rejects a configured capacity above the backend limit", async () => {
    // Only `.length` is read, so a length-only test double is enough here.
    seatListByCoachMock.mockResolvedValue({ length: 100_001 });

    await expect(
      journeyInventoryService.generateForSchedule(generateInput()),
    ).rejects.toThrow(/cannot exceed/);
  });
});

describe("inventory generation route", () => {
  it("rejects an invalid schedule ObjectId", async () => {
    const response = await generateInventory(
      request("POST", "/api/v1/journey-inventory/generate", {
        scheduleId: "not-an-id",
        journeyDate: JOURNEY_DATE,
      }),
    );

    expect(response.status).toBe(422);
    expect(scheduleFindByIdMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid journeyDate", async () => {
    const response = await generateInventory(
      request("POST", "/api/v1/journey-inventory/generate", {
        scheduleId: SCHEDULE_ID,
        journeyDate: "2030-02-30",
      }),
    );

    expect(response.status).toBe(422);
    expect(scheduleFindByIdMock).not.toHaveBeenCalled();
  });

  it("rejects an unauthorized request", async () => {
    requirePermissionMock.mockRejectedValueOnce(new ForbiddenError());

    const response = await generateInventory(
      request("POST", "/api/v1/journey-inventory/generate", generateInput()),
    );

    expect(response.status).toBe(403);
    expect(requirePermissionMock).toHaveBeenCalledWith(PERMISSIONS.INVENTORY_MANAGE);
    expect(scheduleFindByIdMock).not.toHaveBeenCalled();
  });

  it("returns 201 when inventory is created", async () => {
    const response = await generateInventory(
      request("POST", "/api/v1/journey-inventory/generate", generateInput()),
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.created).toBe(true);
  });

  it("returns 200 with the existing inventory", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(existingInventory);

    const response = await generateInventory(
      request("POST", "/api/v1/journey-inventory/generate", generateInput()),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.created).toBe(false);
    expect(body.data.inventory.availableSeats).toBe(42);
  });
});

describe("inventory availability", () => {
  it("summarizes the stored counters without exposing reservations", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue({
      ...existingInventory,
      availableSeats: 45,
      totalSeats: 60,
      status: "OPEN",
    });

    await expect(
      journeyInventoryService.getAvailability({
        scheduleId: SCHEDULE_ID,
        journeyDate: JOURNEY_DATE,
      }),
    ).resolves.toEqual({
      scheduleId: SCHEDULE_ID,
      journeyDate: JOURNEY_DATE,
      totalSeats: 60,
      availableSeats: 45,
      reservedSeats: 15,
      status: "OPEN",
    });
  });

  it("returns 404 for missing inventory", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue(null);

    await expect(
      journeyInventoryService.getAvailability({
        scheduleId: SCHEDULE_ID,
        journeyDate: JOURNEY_DATE,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("serves the availability summary through its route", async () => {
    inventoryFindByScheduleAndDateMock.mockResolvedValue({
      ...existingInventory,
      totalSeats: 60,
      availableSeats: 45,
      status: "OPEN",
    });

    const response = await getAvailability(
      request(
        "GET",
        `/api/v1/journey-inventory/availability?scheduleId=${SCHEDULE_ID}&journeyDate=${JOURNEY_DATE}`,
      ),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toMatchObject({ totalSeats: 60, availableSeats: 45, reservedSeats: 15 });
    expect(requirePermissionMock).toHaveBeenCalledWith(PERMISSIONS.INVENTORY_READ);
  });
});
