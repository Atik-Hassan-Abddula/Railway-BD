import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  listStationsMock,
  searchSchedulesMock,
  getCurrentUserMock,
  findConversationMock,
  listRecentMessagesMock,
  createConversationMock,
  appendMessagesMock,
  touchConversationMock,
  buildMemoryContextMock,
  captureMemoryMock,
} = vi.hoisted(() => ({
  listStationsMock: vi.fn(),
  searchSchedulesMock: vi.fn(),
  getCurrentUserMock: vi.fn(),
  findConversationMock: vi.fn(),
  listRecentMessagesMock: vi.fn(),
  createConversationMock: vi.fn(),
  appendMessagesMock: vi.fn(),
  touchConversationMock: vi.fn(),
  buildMemoryContextMock: vi.fn(),
  captureMemoryMock: vi.fn(),
}));

vi.mock("@/services/public-search.service", () => ({
  publicSearchService: {
    listStations: listStationsMock,
    searchSchedules: searchSchedulesMock,
  },
}));

vi.mock("@/lib/session", () => ({
  getCurrentUser: getCurrentUserMock,
}));

vi.mock("@/repositories/chat-conversation.repository", () => ({
  chatConversationRepository: {
    findByIdForUser: findConversationMock,
    listRecentMessages: listRecentMessagesMock,
    create: createConversationMock,
    appendMessages: appendMessagesMock,
    touch: touchConversationMock,
  },
}));

vi.mock("@/services/chat-memory.service", () => ({
  chatMemoryService: {
    buildPromptContext: buildMemoryContextMock,
    captureFromMessage: captureMemoryMock,
  },
}));

import { NextRequest } from "next/server";
import { POST } from "@/app/api/v1/chat/route";
import { logger } from "@/lib/logger";

const VALID_MESSAGES = [{ role: "user", content: "How do I book a ticket?" }];

const FROM_STATION_ID = "64b7f0c2a1b2c3d4e5f60718";
const TO_STATION_ID = "64b7f0c2a1b2c3d4e5f60719";

let requestCounter = 0;

function chatRequest(body: unknown, ip?: string): NextRequest {
  requestCounter += 1;
  return new NextRequest("http://localhost/api/v1/chat", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Unique key per request so the in-memory limiter never leaks between tests.
      "x-forwarded-for": ip ?? `test-client-${requestCounter}`,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function geminiReply(text: string): Response {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function geminiFunctionCall(
  name: string,
  args: Record<string, unknown>,
): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: { parts: [{ functionCall: { name, args } }] },
          finishReason: "STOP",
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function publicScheduleItem(overrides: Record<string, unknown> = {}) {
  return {
    scheduleId: "schedule-1",
    train: {
      _id: "train-1",
      name: "Suborno Express",
      code: "SUBORNO",
      trainType: "INTERCITY",
    },
    route: { _id: "route-1", name: "Dhaka - Chattogram", code: "DAC-CTG" },
    journeyDate: "2030-01-01",
    from: {
      station: { _id: FROM_STATION_ID, name: "Dhaka", code: "DAC" },
      sequence: 1,
      departureAt: "2030-01-01T04:00:00.000Z",
    },
    to: {
      station: { _id: TO_STATION_ID, name: "Chattogram", code: "CTG" },
      sequence: 2,
      arrivalAt: "2030-01-01T10:00:00.000Z",
    },
    durationMinutes: 360,
    fare: { perPassenger: 450, currency: "BDT" },
    availability: {
      scope: "WHOLE_JOURNEY",
      status: "AVAILABLE",
      totalSeats: 80,
      availableSeats: 12,
    },
    scheduleStatus: "SCHEDULED",
    ...overrides,
  };
}

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
  vi.stubEnv("GEMINI_MODEL", "gemini-3.8-flash");
  getCurrentUserMock.mockReset();
  getCurrentUserMock.mockResolvedValue(null);
  listStationsMock.mockReset();
  searchSchedulesMock.mockReset();
  findConversationMock.mockReset();
  findConversationMock.mockResolvedValue(null);
  listRecentMessagesMock.mockReset();
  listRecentMessagesMock.mockResolvedValue([]);
  createConversationMock.mockReset();
  createConversationMock.mockResolvedValue({ _id: "conversation-1" });
  appendMessagesMock.mockReset();
  appendMessagesMock.mockResolvedValue([]);
  touchConversationMock.mockReset();
  touchConversationMock.mockResolvedValue({});
  buildMemoryContextMock.mockReset();
  buildMemoryContextMock.mockResolvedValue("");
  captureMemoryMock.mockReset();
  captureMemoryMock.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("chat route", () => {
  it("returns a Gemini reply and keeps the API key server-side", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("Open the search page to book."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      success: true,
      data: { reply: "Open the search page to book." },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
    );
    expect(init?.headers).toMatchObject({ "x-goog-api-key": "test-only-key" });
    expect(String(init?.body)).not.toContain("test-only-key");

    const payload = JSON.parse(String(init?.body));
    expect(payload.system_instruction.parts[0].text).toContain("RailWay BD");
    expect(payload.system_instruction.parts[0].text).toContain("general-purpose");
    expect(payload.system_instruction.parts[0].text).toContain("Banglish");
    expect(payload.system_instruction.parts[0].text).toContain("beginner-friendly");
    expect(payload.system_instruction.parts[0].text).toMatch(/General questions are welcome/);
    expect(payload.contents).toEqual([
      { role: "user", parts: [{ text: "How do I book a ticket?" }] },
    ]);
    // Only the whitelisted read-only railway lookup is exposed - no grounding.
    expect(payload.tools).toEqual([
      {
        functionDeclarations: [
          expect.objectContaining({ name: "search_trains" }),
        ],
      },
    ]);
    expect(JSON.stringify(payload.tools)).not.toMatch(/google_search|google_maps/i);
    expect(payload).not.toHaveProperty("toolConfig");
  });

  it("defaults to gemini-3.8-flash when GEMINI_MODEL is not set", async () => {
    vi.stubEnv("GEMINI_MODEL", "");
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("Hello."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toContain(
      "/models/gemini-3.8-flash:generateContent",
    );
  });

  it("rejects invalid JSON", async () => {
    const response = await POST(chatRequest("{not-json"));

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe("BAD_REQUEST");
  });

  it("rejects an invalid conversation", async () => {
    const response = await POST(chatRequest({ messages: [] }));

    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("maps a Gemini rate limit to a friendly 429 without falling back", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () => new Response("{}", { status: 429 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("GEMINI_QUOTA_EXHAUSTED");
    expect(body.error.message).toMatch(/free Gemini quota/i);
    expect(body.error.message).toMatch(/বিনামূল্যের Gemini কোটা/);
    // No retry time is invented when upstream did not provide one.
    expect(body.error.message).not.toMatch(/\d+h\b/);
    expect(body.error.message).not.toContain("test-only-key");
    // Exactly one model call: no paid or alternate-model retry.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("gemini-3.8-flash");
  });

  it("preserves and formats a Gemini retry delay safely", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () =>
          new Response(
            JSON.stringify({
              error: {
                details: [
                  {
                    "@type": "type.googleapis.com/google.rpc.RetryInfo",
                    retryDelay: "5400s",
                  },
                ],
              },
            }),
            { status: 429 },
          ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error.code).toBe("GEMINI_QUOTA_EXHAUSTED");
    expect(body.error.details).toEqual({ retryAfterSeconds: 5400 });
    expect(body.error.message).toMatch(/1h 30m/);
    expect(body.error.message).toMatch(/১ ঘণ্টা ৩০ মিনিট/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("distinguishes the application's own rate limit from Gemini quota", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () => geminiReply("ok"),
      );
    vi.stubGlobal("fetch", fetchMock);

    let lastResponse: Response | undefined;
    for (let index = 0; index < 13; index += 1) {
      lastResponse = await POST(
        chatRequest({ messages: VALID_MESSAGES }, "local-limit-client"),
      );
    }

    expect(lastResponse?.status).toBe(429);
    const body = await lastResponse?.json();
    expect(body.error.code).toBe("CHAT_RATE_LIMITED");
    expect(body.error.message).toMatch(/Too many chat messages/i);
    expect(body.error.message).toMatch(/অনেকগুলো বার্তা/);
    expect(body.error.message).not.toMatch(/Gemini/i);
    expect(body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(12);
  });

  it("returns a clear 503 when the configured model is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 404 })),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/unavailable/i);
  });

  it("blocks personal data before calling Gemini", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({
        messages: [{ role: "user", content: "My phone number is 01712345678" }],
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.message).toContain("personal details");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an upstream failure to 503 without leaking details", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () =>
          new Response(JSON.stringify({ error: { message: "internal detail" } }), {
            status: 500,
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).not.toContain("internal detail");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns a clear 503 when the free tier is refused", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 403 })),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/free tier/i);
  });

  it("handles a network failure without leaking the raw error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.message).toMatch(/could not be reached/i);
    expect(body.error.message).not.toContain("fetch failed");
  });

  it("handles a request timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const pending = POST(chatRequest({ messages: VALID_MESSAGES }));
    await vi.advanceTimersByTimeAsync(20_000);
    const response = await pending;

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/too long/i);
    // Local timeout is not retried as a transient HTTP 503 response.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("handles an invalid upstream response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not-json", { status: 200 })),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.message).toMatch(/invalid response/i);
  });

  it("skips transient retry when overall deadline budget is exhausted", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockImplementationOnce(async () => {
      // Simulate a fast transient 503 response but little overall budget left.
      vi.setSystemTime(new Date("2026-01-01T00:00:28Z"));
      return new Response(JSON.stringify({ error: { status: "UNAVAILABLE" } }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/temporarily busy/i);
    // No second attempt: remaining budget cannot cover retry delay + attempt.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("maps transient 502 unavailable to a safe bilingual 503", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () =>
          new Response(
            JSON.stringify({ error: { status: "UNAVAILABLE", message: "upstream detail" } }),
            { status: 502 },
          ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/temporarily busy/i);
    expect(body.error.message).toMatch(/সাময়িকভাবে ব্যস্ত/);
    expect(body.error.message).not.toContain("upstream detail");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("retries the same model once after a transient 503", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(geminiReply("Recovered."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toBe("Recovered.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      String(fetchMock.mock.calls[1][0]),
    );
  });

  it("returns 503 after the transient retry is exhausted", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
        async () =>
          new Response(
            JSON.stringify({
              error: { status: "UNAVAILABLE", message: "high demand secret-detail" },
            }),
            { status: 503 },
          ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).toMatch(/temporarily busy/i);
    expect(body.error.message).toMatch(/সাময়িকভাবে ব্যস্ত/);
    expect(body.error.message).not.toMatch(/Gemini quota/i);
    expect(body.error.message).not.toContain("secret-detail");
    expect(body.error.message).not.toContain("UNAVAILABLE");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("returns a helpful reply when the response hits the token limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS" }] }),
            { status: 200, headers: { "content-type": "application/json" } },
          ),
      ),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toMatch(/couldn't finish/i);
  });

  it("uses the whitelisted read-only railway lookup", async () => {
    listStationsMock
      .mockResolvedValueOnce({
        items: [
          {
            _id: FROM_STATION_ID,
            name: "Dhaka",
            code: "DAC",
            district: "Dhaka",
            division: "Dhaka",
          },
        ],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        items: [
          {
            _id: TO_STATION_ID,
            name: "Chattogram",
            code: "CTG",
            district: "Chattogram",
            division: "Chattogram",
          },
        ],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      });

    searchSchedulesMock.mockResolvedValue({
      items: [
        {
          scheduleId: "schedule-1",
          train: {
            _id: "train-1",
            name: "Suborno Express",
            code: "SUBORNO",
            trainType: "INTERCITY",
          },
          route: { _id: "route-1", name: "Dhaka - Chattogram", code: "DAC-CTG" },
          journeyDate: "2030-01-01",
          from: {
            station: { _id: FROM_STATION_ID, name: "Dhaka", code: "DAC" },
            sequence: 1,
            departureAt: "2030-01-01T04:00:00.000Z",
          },
          to: {
            station: { _id: TO_STATION_ID, name: "Chattogram", code: "CTG" },
            sequence: 2,
            arrivalAt: "2030-01-01T10:00:00.000Z",
          },
          durationMinutes: 360,
          fare: { perPassenger: 450, currency: "BDT" },
          availability: {
            scope: "WHOLE_JOURNEY",
            status: "AVAILABLE",
            totalSeats: 80,
            availableSeats: 12,
          },
          scheduleStatus: "SCHEDULED",
        },
      ],
      meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock
      .mockResolvedValueOnce(
        geminiFunctionCall("search_trains", {
          fromStation: "Dhaka",
          toStation: "Chattogram",
          date: "2030-01-01",
        }),
      )
      .mockResolvedValueOnce(geminiReply("Suborno Express is available."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({
        messages: [
          {
            role: "user",
            content: "Dhaka to Chattogram train on 2030-01-01",
          },
        ],
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toContain("Verified public schedules");
    expect(body.data.reply).toContain("Suborno Express (SUBORNO)");
    expect(body.data.reply).toContain("BDT 450");
    expect(body.data.reply).toContain("12 of 80 seats available (whole journey)");
    expect(body.data.reply).toContain("/trains");
    expect(body.data.reply).toContain("/search");

    expect(listStationsMock).toHaveBeenNthCalledWith(1, {
      page: 1,
      limit: 8,
      search: "Dhaka",
    });
    expect(searchSchedulesMock).toHaveBeenCalledWith({
      fromStationId: FROM_STATION_ID,
      toStationId: TO_STATION_ID,
      date: "2030-01-01",
      page: 1,
      limit: 5,
    });
    // The verified result is rendered locally; Gemini is not asked to restate it.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("matches Bangla station names and replies in Bangla", async () => {
    listStationsMock
      .mockResolvedValueOnce({
        items: [{ _id: FROM_STATION_ID, name: "ঢাকা", code: "DAC" }],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        items: [{ _id: TO_STATION_ID, name: "চট্টগ্রাম", code: "CTG" }],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      });
    searchSchedulesMock.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 5, total: 0, totalPages: 0 },
    });

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValueOnce(
      geminiFunctionCall("search_trains", {
        fromStation: "ঢাকা",
        toStation: "চট্টগ্রাম",
        date: "2030-01-01",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({
        messages: [{ role: "user", content: "ঢাকা থেকে চট্টগ্রাম 2030-01-01" }],
      }),
    );

    expect(response.status).toBe(200);
    expect(searchSchedulesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStationId: FROM_STATION_ID,
        toStationId: TO_STATION_ID,
      }),
    );

    const body = await response.json();
    expect(body.data.reply).toMatch(/কোনো পাবলিক সময়সূচি পাওয়া যায়নি/);
    expect(body.data.reply).toContain("/trains");
  });

  it("never guesses when a station name is ambiguous", async () => {
    listStationsMock.mockResolvedValueOnce({
      items: [
        { _id: "station-1", name: "Chattogram", code: "CTG" },
        { _id: "station-2", name: "Chattogram Court", code: "CTGC" },
      ],
      meta: { page: 1, limit: 8, total: 2, totalPages: 1 },
    });

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValueOnce(
      geminiFunctionCall("search_trains", {
        fromStation: "Chatt",
        toStation: "Dhaka",
        date: "2030-01-01",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({ messages: [{ role: "user", content: "Chatt to Dhaka" }] }),
    );

    expect(response.status).toBe(200);
    expect(listStationsMock).toHaveBeenCalledTimes(1);
    expect(searchSchedulesMock).not.toHaveBeenCalled();

    const body = await response.json();
    expect(body.data.reply).toMatch(/ambiguous/i);
    expect(body.data.reply).toContain("Chattogram (CTG)");
    expect(body.data.reply).toContain("Chattogram Court (CTGC)");
  });

  it("marks unverified railway fields as unavailable", async () => {
    listStationsMock
      .mockResolvedValueOnce({
        items: [{ _id: FROM_STATION_ID, name: "Dhaka", code: "DAC" }],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        items: [{ _id: TO_STATION_ID, name: "Chattogram", code: "CTG" }],
        meta: { page: 1, limit: 8, total: 1, totalPages: 1 },
      });
    searchSchedulesMock.mockResolvedValue({
      items: [
        publicScheduleItem({
          from: {
            station: { _id: FROM_STATION_ID, name: "Dhaka", code: "DAC" },
            sequence: 1,
            departureAt: null,
          },
          to: {
            station: { _id: TO_STATION_ID, name: "Chattogram", code: "CTG" },
            sequence: 2,
            arrivalAt: null,
          },
          durationMinutes: null,
          fare: null,
          availability: {
            scope: "WHOLE_JOURNEY",
            status: "NOT_AVAILABLE",
            totalSeats: null,
            availableSeats: null,
          },
        }),
      ],
      meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
    });

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValueOnce(
      geminiFunctionCall("search_trains", {
        fromStation: "Dhaka",
        toStation: "Chattogram",
        date: "2030-01-01",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({ messages: [{ role: "user", content: "Dhaka to Chattogram" }] }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toContain("time not published");
    expect(body.data.reply).toContain("fare unavailable");
    expect(body.data.reply).toContain("Inventory not open");
    expect(body.data.reply).toContain("/trains");
    expect(body.data.reply).toContain("/search");
  });

  it("never executes a function outside the whitelist", async () => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock
      .mockResolvedValueOnce(geminiFunctionCall("delete_booking", { id: "x" }))
      .mockResolvedValueOnce(geminiReply("I can't do that."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toMatch(/can't perform that action/i);
    expect(listStationsMock).not.toHaveBeenCalled();
    expect(searchSchedulesMock).not.toHaveBeenCalled();
    // The unsupported function is not echoed back to Gemini.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("uses owned stored context for a follow-up question", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "PASSENGER",
      emailVerified: true,
    });
    const conversationId = "64b7f0c2a1b2c3d4e5f60718";
    findConversationMock.mockResolvedValue({
      _id: conversationId,
      userId: "user-1",
      title: "React",
    });
    listRecentMessagesMock.mockResolvedValue([
      { role: "user", content: "What is React?" },
      { role: "assistant", content: "React is a UI library." },
    ]);
    buildMemoryContextMock.mockResolvedValue(
      "Saved user memories:\n- Prefers short answers",
    );

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("Use it for components."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({
        messages: [{ role: "user", content: "How do I use it?" }],
        conversationId,
      }),
    );

    expect(response.status).toBe(200);
    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload.contents).toEqual([
      { role: "user", parts: [{ text: "What is React?" }] },
      { role: "model", parts: [{ text: "React is a UI library." }] },
      { role: "user", parts: [{ text: "How do I use it?" }] },
    ]);
    expect(payload.system_instruction.parts[0].text).toContain(
      "Prefers short answers",
    );
    expect(findConversationMock).toHaveBeenCalledWith(conversationId, "user-1");
    expect(listRecentMessagesMock).toHaveBeenCalledWith(
      conversationId,
      "user-1",
      19,
    );
    expect(appendMessagesMock).toHaveBeenCalledWith(conversationId, "user-1", [
      { role: "user", content: "How do I use it?" },
      { role: "assistant", content: "Use it for components." },
    ]);
    expect(touchConversationMock).toHaveBeenCalledWith(conversationId, "user-1");
    expect(captureMemoryMock).toHaveBeenCalledWith("user-1", "How do I use it?");

    const body = await response.json();
    expect(body.data).toMatchObject({
      reply: "Use it for components.",
      conversationId,
      saved: true,
      memorySaved: true,
    });
  });

  it("creates a new conversation for the authenticated user", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "user-2",
      email: "user2@example.com",
      name: "User Two",
      role: "PASSENGER",
      emailVerified: true,
    });
    createConversationMock.mockResolvedValue({ _id: "conversation-2" });

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("Next.js is a React framework."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({ messages: [{ role: "user", content: "Explain Next.js." }] }),
    );

    expect(response.status).toBe(200);
    expect(createConversationMock).toHaveBeenCalledWith(
      "user-2",
      "Explain Next.js.",
    );
    expect(appendMessagesMock).toHaveBeenCalledWith("conversation-2", "user-2", [
      { role: "user", content: "Explain Next.js." },
      { role: "assistant", content: "Next.js is a React framework." },
    ]);

    const body = await response.json();
    expect(body.data.conversationId).toBe("conversation-2");
    expect(body.data.saved).toBe(true);
  });

  it("hides another user's conversation as not found", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "PASSENGER",
      emailVerified: true,
    });
    findConversationMock.mockResolvedValue(null);

    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({
        messages: [{ role: "user", content: "Continue this" }],
        conversationId: "64b7f0c2a1b2c3d4e5f60718",
      }),
    );

    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(appendMessagesMock).not.toHaveBeenCalled();
  });

  it("does not claim persistence when saving fails", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      name: "User",
      role: "PASSENGER",
      emailVerified: true,
    });
    appendMessagesMock.mockRejectedValue(new Error("database down"));

    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("Still answered."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({ messages: [{ role: "user", content: "Hello" }] }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.saved).toBe(false);
    expect(body.data.memorySaved).toBeUndefined();
    expect(captureMemoryMock).not.toHaveBeenCalled();
  });

  it("returns 503 when the API key is not configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const GENERAL_MESSAGES = [
  "হ্যালো",
  "তুমি কে?",
  "তুমি কি কি সাহায্য করতে পারো?",
  "বাংলাদেশের রাজধানী কোথায়?",
  "JavaScript কী?",
  "How can you help me?",
  "Explain Next.js.",
  "Write an email for me.",
  "What is the capital of Japan?",
  "Explain photosynthesis simply.",
  "How do I solve 2x + 3 = 11?",
  "Translate 'Good morning' into Bangla.",
  "How do I debug a React useEffect loop?",
  "ami kivabe JavaScript shikhte pari?",
  "আমি কীভাবে ট্রেনের টিকিট বুক করব?",
  "How can I find train schedules?",
];

describe("chat diagnostics logging", () => {
  it("logs a local timeout as a sanitized classification", async () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("Aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const pending = POST(chatRequest({ messages: VALID_MESSAGES }));
    await vi.advanceTimersByTimeAsync(20_000);
    const response = await pending;

    expect(response.status).toBe(503);
    const timeoutLog = warnSpy.mock.calls.find(
      ([message, meta]) =>
        message === "Gemini chat request failed" &&
        (meta as { category?: string } | undefined)?.category === "local_timeout",
    );
    expect(timeoutLog?.[1]).toMatchObject({
      category: "local_timeout",
      attempt: 1,
    });
    expect((timeoutLog?.[1] as { elapsedMs?: unknown }).elapsedMs).toEqual(
      expect.any(Number),
    );

    const serialized = JSON.stringify(warnSpy.mock.calls);
    expect(serialized).not.toContain("test-only-key");
    expect(serialized).not.toContain("How do I book a ticket?");
    expect(serialized).not.toContain("x-goog-api-key");

    warnSpy.mockRestore();
  });

  it("logs a network failure as a sanitized classification", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const networkLog = warnSpy.mock.calls.find(
      ([message, meta]) =>
        message === "Gemini chat request failed" &&
        (meta as { category?: string } | undefined)?.category === "network_error",
    );
    expect(networkLog?.[1]).toMatchObject({
      category: "network_error",
      attempt: 1,
    });
    expect((networkLog?.[1] as { elapsedMs?: unknown }).elapsedMs).toEqual(
      expect.any(Number),
    );

    const serialized = JSON.stringify(warnSpy.mock.calls);
    expect(serialized).not.toContain("test-only-key");
    expect(serialized).not.toContain("How do I book a ticket?");

    warnSpy.mockRestore();
  });

  it("logs actual transient HTTP 503 with attempt and elapsed time", async () => {
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
      async () =>
        new Response(JSON.stringify({ error: { status: "UNAVAILABLE", message: "secret-detail" } }), {
          status: 503,
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const transientLogs = warnSpy.mock.calls.filter(
      ([message, meta]) =>
        message === "Gemini chat request failed" &&
        (meta as { category?: string } | undefined)?.category === "transient_http_error",
    );
    expect(transientLogs.length).toBeGreaterThan(0);
    expect(transientLogs[0]?.[1]).toMatchObject({
      category: "transient_http_error",
      status: 503,
      attempt: 1,
    });
    expect((transientLogs[0]?.[1] as { elapsedMs?: unknown }).elapsedMs).toEqual(
      expect.any(Number),
    );

    const serialized = JSON.stringify(warnSpy.mock.calls);
    expect(serialized).not.toContain("secret-detail");
    expect(serialized).not.toContain("test-only-key");
    expect(serialized).not.toContain("How do I book a ticket?");

    warnSpy.mockRestore();
  });

  it("logs deadline exhaustion as a sanitized classification", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});
    const baseNow = Date.now();
    let nowCalls = 0;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => {
      nowCalls += 1;
      // Allow deadlineAt computation, then force an expired deadline.
      return nowCalls <= 2 ? baseNow : baseNow + 31_000;
    });
    vi.stubGlobal("fetch", vi.fn());

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const deadlineLog = warnSpy.mock.calls.find(
      ([message, meta]) =>
        message === "Gemini chat request failed" &&
        (meta as { category?: string } | undefined)?.category === "deadline_exhausted",
    );
    expect(deadlineLog?.[1]).toMatchObject({
      category: "deadline_exhausted",
      attempt: 1,
      remainingMs: 0,
    });

    const serialized = JSON.stringify(warnSpy.mock.calls);
    expect(serialized).not.toContain("test-only-key");
    expect(serialized).not.toContain("How do I book a ticket?");

    nowSpy.mockRestore();
    warnSpy.mockRestore();
  });
});

describe("ordinary conversation support", () => {
  it.each(GENERAL_MESSAGES)("forwards %s to Gemini", async (message) => {
    const fetchMock =
      vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    fetchMock.mockResolvedValue(geminiReply("A helpful answer."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      chatRequest({ messages: [{ role: "user", content: message }] }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data.reply).toBe("A helpful answer.");

    const payload = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(payload.contents).toEqual([
      { role: "user", parts: [{ text: message }] },
    ]);
  });
});
