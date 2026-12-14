import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors } from "@/lib/api-errors";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiClient", () => {
  it("unwraps the success envelope and its meta", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({
          success: true,
          data: [{ _id: "train-1", code: "T1" }],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }),
      ),
    );

    const result = await apiClient.get<{ _id: string }[]>("/api/v1/trains");

    expect(result.data).toEqual([{ _id: "train-1", code: "T1" }]);
    expect(result.meta).toMatchObject({ total: 1 });
  });

  it("keeps the backend message for a 409 conflict", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          {
            success: false,
            error: {
              code: "CONFLICT",
              message: "Train cannot be deleted while coaches or schedules reference it",
            },
          },
          409,
        ),
      ),
    );

    const error = await apiClient.delete("/api/v1/trains?id=x").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 409,
      code: "CONFLICT",
      message: "Train cannot be deleted while coaches or schedules reference it",
    });
  });

  it("uses a safe fallback when the error response is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>bad gateway</html>", { status: 502 })),
    );

    const error = await apiClient.get("/api/v1/trains").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).message).toBe("Something went wrong on the server.");
    expect((error as ApiClientError).code).toBe("HTTP_502");
  });

  it("maps network failures to a safe typed error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const error = await apiClient.get("/api/v1/trains").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).code).toBe("NETWORK_ERROR");
    expect((error as ApiClientError).message).not.toContain("fetch failed");
  });

  it("sends JSON bodies for mutations", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { _id: "train-1" } }));
    vi.stubGlobal("fetch", fetchMock);

    await apiClient.patch("/api/v1/trains?id=train-1", { name: "Updated" });

    const [, init] = fetchMock.mock.calls[0];
    expect(init?.method).toBe("PATCH");
    expect(init?.body).toBe(JSON.stringify({ name: "Updated" }));
  });

  it("passes an Idempotency-Key header with a POST", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { _id: "booking-1" } }));
    vi.stubGlobal("fetch", fetchMock);

    await apiClient.post(
      "/api/v1/bookings",
      { scheduleId: "schedule-1" },
      { headers: { "Idempotency-Key": "key-12345678" } },
    );

    const [, init] = fetchMock.mock.calls[0];
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ "Idempotency-Key": "key-12345678" });
  });

  it("maps an explicit request timeout to a safe timeout error", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              const error = new Error("Aborted");
              error.name = "AbortError";
              reject(error);
            });
          }),
      ),
    );

    const pending = apiClient.post("/api/v1/chat", { messages: [] }, { timeoutMs: 35_000 });
    const rejection = expect(pending).rejects.toMatchObject({
      name: "ApiClientError",
      status: 0,
      code: "TIMEOUT_ERROR",
      message: expect.stringMatching(/too long|সময়/i),
    });
    await vi.advanceTimersByTimeAsync(35_000);

    await rejection;
    vi.useRealTimers();
  });
});

describe("getFieldErrors", () => {
  it("maps backend Zod issues to field messages", () => {
    const error = new ApiClientError("Request validation failed", {
      status: 422,
      code: "VALIDATION_ERROR",
      details: [
        { path: ["code"], message: "Too small: expected string to have >=2 characters" },
        { path: ["name"], message: "Invalid input: expected string" },
      ],
    });

    expect(getFieldErrors(error)).toEqual({
      code: "Too small: expected string to have >=2 characters",
      name: "Invalid input: expected string",
    });
  });

  it("ignores errors that are not API validation errors", () => {
    expect(getFieldErrors(new Error("boom"))).toEqual({});
    expect(
      getFieldErrors(new ApiClientError("conflict", { status: 409, code: "CONFLICT" })),
    ).toEqual({});
  });
});
