import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/v1/chat/route";

const VALID_MESSAGES = [{ role: "user", content: "How do I book a ticket?" }];

let requestCounter = 0;

function chatRequest(body: unknown): NextRequest {
  requestCounter += 1;
  return new NextRequest("http://localhost/api/v1/chat", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // Unique key per request so the in-memory limiter never leaks between tests.
      "x-forwarded-for": `test-client-${requestCounter}`,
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

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-only-key");
  vi.stubEnv("GEMINI_MODEL", "gemini-3.8-flash");
});

afterEach(() => {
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
    expect(payload.contents).toEqual([
      { role: "user", parts: [{ text: "How do I book a ticket?" }] },
    ]);
    // No Google Search or Google Maps grounding.
    expect(payload).not.toHaveProperty("tools");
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
    expect(body.error.code).toBe("TOO_MANY_REQUESTS");
    expect(body.error.message).toMatch(/free Gemini quota/i);
    expect(body.error.message).not.toContain("test-only-key");
    // Exactly one model call: no paid or alternate-model retry.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("gemini-3.8-flash");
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
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { message: "internal detail" } }), {
            status: 500,
          }),
      ),
    );

    const response = await POST(chatRequest({ messages: VALID_MESSAGES }));

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.error.code).toBe("SERVICE_UNAVAILABLE");
    expect(body.error.message).not.toContain("internal detail");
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
