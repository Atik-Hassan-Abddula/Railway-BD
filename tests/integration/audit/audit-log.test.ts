import { beforeEach, describe, expect, it, vi } from "vitest";

const { auditCreateMock, auditFindMock, auditCountMock, requirePermissionMock } = vi.hoisted(
  () => ({
    auditCreateMock: vi.fn(),
    auditFindMock: vi.fn(),
    auditCountMock: vi.fn(),
    requirePermissionMock: vi.fn(),
  }),
);

vi.mock("@/models/audit-log.model", () => ({
  AuditLogModel: {
    create: auditCreateMock,
    find: auditFindMock,
    countDocuments: auditCountMock,
  },
}));

vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/lib/session", () => ({
  requirePermission: requirePermissionMock,
}));

import { NextRequest } from "next/server";
import { PERMISSIONS } from "@/config/permissions.config";
import { ForbiddenError } from "@/lib/api-error";
import { auditLogRepository } from "@/repositories/audit-log.repository";
import { auditLogService } from "@/services/audit-log.service";
import * as auditRoute from "@/app/api/v1/audit-logs/route";

const leanMock = vi.fn();
const limitMock = vi.fn(() => ({ lean: leanMock }));
const skipMock = vi.fn(() => ({ limit: limitMock }));
const sortMock = vi.fn(() => ({ skip: skipMock }));

beforeEach(() => {
  auditFindMock.mockReturnValue({ sort: sortMock });
  auditCountMock.mockResolvedValue(0);
  leanMock.mockResolvedValue([]);
  auditCreateMock.mockResolvedValue({ _id: "audit-1" });
});

describe("audit log read authorization", () => {
  it("requires AUDIT_READ", async () => {
    requirePermissionMock.mockRejectedValue(new ForbiddenError());

    const response = await auditRoute.GET(
      new NextRequest("http://localhost/api/v1/audit-logs"),
    );

    expect(response.status).toBe(403);
    expect(requirePermissionMock).toHaveBeenCalledWith(PERMISSIONS.AUDIT_READ);
    expect(auditFindMock).not.toHaveBeenCalled();
  });

  it("returns paginated records to an authorized caller", async () => {
    requirePermissionMock.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
    auditCountMock.mockResolvedValue(1);
    leanMock.mockResolvedValue([
      { _id: "audit-1", action: "USER_ROLE_ASSIGNED", entityType: "USER" },
    ]);

    const response = await auditRoute.GET(
      new NextRequest(
        "http://localhost/api/v1/audit-logs?page=2&limit=5&entityType=USER",
      ),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.meta).toMatchObject({ page: 2, limit: 5, total: 1 });

    expect(auditFindMock).toHaveBeenCalledWith({ entityType: "USER" });
    expect(sortMock).toHaveBeenCalledWith({ createdAt: -1 });
    expect(skipMock).toHaveBeenCalledWith(5);
    expect(limitMock).toHaveBeenCalledWith(5);
  });
});

describe("audit records are append-only", () => {
  it("exposes no route that modifies or deletes audit records", () => {
    expect(auditRoute.GET).toBeTypeOf("function");
    expect(auditRoute).not.toHaveProperty("POST");
    expect(auditRoute).not.toHaveProperty("PATCH");
    expect(auditRoute).not.toHaveProperty("PUT");
    expect(auditRoute).not.toHaveProperty("DELETE");
  });

  it("exposes no repository update or delete method", () => {
    expect(auditLogRepository).not.toHaveProperty("updateById");
    expect(auditLogRepository).not.toHaveProperty("deleteById");
    expect(auditLogRepository).not.toHaveProperty("deleteMany");
  });
});

describe("audit metadata sanitization", () => {
  it("redacts credentials, tokens and gateway secrets before persisting", async () => {
    await auditLogService.record({
      actorId: "super-1",
      actorRole: "SUPER_ADMIN",
      action: "USER_ROLE_ASSIGNED",
      entityType: "USER",
      entityId: "user-1",
      metadata: {
        password: "p@ssw0rd",
        token: "tok_123",
        val_id: "val-secret",
        cardType: "VISA",
        newRole: "ADMIN",
        nested: { authorization: "Bearer abc", stationIds: ["station-1"] },
      },
    });

    const stored = auditCreateMock.mock.calls[0][0];
    expect(stored.metadata).toEqual({
      password: "[redacted]",
      token: "[redacted]",
      val_id: "[redacted]",
      cardType: "[redacted]",
      newRole: "ADMIN",
      nested: { authorization: "[redacted]", stationIds: ["station-1"] },
    });

    const serialized = JSON.stringify(stored);
    expect(serialized).not.toContain("p@ssw0rd");
    expect(serialized).not.toContain("tok_123");
    expect(serialized).not.toContain("val-secret");
    expect(serialized).not.toContain("Bearer abc");
  });

  it("bounds oversized metadata strings and arrays", async () => {
    await auditLogService.record({
      actorId: "super-1",
      actorRole: "SUPER_ADMIN",
      action: "USER_ROLE_ASSIGNED",
      entityType: "USER",
      metadata: {
        note: "x".repeat(500),
        ids: Array.from({ length: 50 }, (_, index) => `id-${index}`),
      },
    });

    const stored = auditCreateMock.mock.calls[0][0];
    expect((stored.metadata as { note: string }).note).toHaveLength(201);
    expect((stored.metadata as { ids: string[] }).ids).toHaveLength(20);
  });
});
