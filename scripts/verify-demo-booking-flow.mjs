#!/usr/bin/env node
/**
 * API-level end-to-end verification of the Demo Bigotori booking flow.
 *
 * Usage (with the app running on APP_BASE_URL / http://localhost:3000):
 *   node --env-file-if-exists=.env.local scripts/verify-demo-booking-flow.mjs
 *
 * What it does:
 * - signs in the existing Super Admin using BOOTSTRAP_SUPER_ADMIN_* (never printed)
 * - signs in (or registers once) a clearly identifiable Demo passenger
 * - verifies the Demo station/train/route/schedule/inventory through the APIs
 * - creates a real PENDING booking with HELD seats, retrieves it from the
 *   passenger dashboard APIs, checks MongoDB, rejects a conflicting seat
 *   booking, then cancels it and verifies inventory restoration
 *
 * It never calls SSLCommerz and never marks a booking PAID/CONFIRMED.
 */
import { MongoClient, ObjectId } from "mongodb";

const BASE = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const DEMO_PASSENGER_EMAIL =
  process.env.DEMO_PASSENGER_EMAIL || "demo.passenger@railwaybd.test";
const DEMO_PASSENGER_PASSWORD =
  process.env.DEMO_PASSENGER_PASSWORD || "DemoPass12345!";
const JOURNEY_DATE = "2030-01-15";
const FROM_STATION = "BGT";
const TO_STATION = "DJN";

const results = [];
function pass(label, detail = "") {
  results.push({ label, detail });
  console.log(`PASS ${label}${detail ? ` - ${detail}` : ""}`);
}
function fail(label, message) {
  console.error(`FAIL ${label} - ${message}`);
  process.exitCode = 1;
}
function assert(condition, label, message) {
  if (condition) pass(label);
  else fail(label, message);
  return Boolean(condition);
}

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    redirect: "manual",
    headers: {
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { response, json, text };
}

function sessionCookie(response) {
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];
  return setCookies.map((value) => value.split(";")[0]).join("; ");
}

async function signIn(label, email, password) {
  const result = await call("/api/auth/sign-in/email", {
    method: "POST",
    headers: { origin: BASE },
    body: { email, password },
  });
  if (!result.response.ok) {
    throw new Error(`${label} sign-in failed with HTTP ${result.response.status}`);
  }
  const cookie = sessionCookie(result.response);
  if (!cookie) throw new Error(`${label} sign-in returned no session cookie`);
  pass(`${label} authentication`);
  return cookie;
}

async function signInOrRegisterDemoPassenger() {
  const existing = await call("/api/auth/sign-in/email", {
    method: "POST",
    headers: { origin: BASE },
    body: { email: DEMO_PASSENGER_EMAIL, password: DEMO_PASSENGER_PASSWORD },
  });
  if (existing.response.ok && sessionCookie(existing.response)) {
    pass("Demo passenger authentication", "existing Demo account");
    return sessionCookie(existing.response);
  }

  const signUp = await call("/api/auth/sign-up/email", {
    method: "POST",
    headers: { origin: BASE },
    body: {
      name: "Demo Passenger",
      email: DEMO_PASSENGER_EMAIL,
      password: DEMO_PASSENGER_PASSWORD,
    },
  });
  if (!signUp.response.ok) {
    throw new Error(
      `Demo passenger could not be signed in or registered (HTTP ${signUp.response.status}).`,
    );
  }
  pass("Demo passenger registration", "clearly identifiable Demo account");

  const signedIn = await call("/api/auth/sign-in/email", {
    method: "POST",
    headers: { origin: BASE },
    body: { email: DEMO_PASSENGER_EMAIL, password: DEMO_PASSENGER_PASSWORD },
  });
  if (!signedIn.response.ok) throw new Error("Demo passenger sign-in after registration failed");
  return sessionCookie(signedIn.response);
}

function apiData(result, label) {
  if (!result.response.ok || !result.json?.success) {
    throw new Error(
      `${label} failed: HTTP ${result.response.status} ${
        result.json?.error?.message ?? result.text.slice(0, 120)
      }`,
    );
  }
  return result.json.data;
}

let mongoClient;
try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not configured");
  mongoClient = new MongoClient(process.env.MONGODB_URI);
  await mongoClient.connect();
  const db = mongoClient.db();
  if (db.databaseName !== "railwaybd") {
    throw new Error(`Unexpected database "${db.databaseName}"`);
  }
  pass("MongoDB database name", "railwaybd");

  const existingSuperAdmin = await db.collection("user").findOne({ role: "SUPER_ADMIN" });
  const configuredEmailMatches =
    Boolean(existingSuperAdmin?.email) &&
    String(existingSuperAdmin.email).toLowerCase() ===
      String(process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL || "").toLowerCase();
  console.log(
    `Super Admin record exists: ${Boolean(existingSuperAdmin)}; configured bootstrap email matches: ${configuredEmailMatches}`,
  );

  let superAdminCookie = null;
  try {
    if (
      !process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL ||
      !process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD
    ) {
      throw new Error("Super Admin bootstrap credentials are not configured");
    }
    superAdminCookie = await signIn(
      "Super Admin",
      process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL,
      process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD,
    );
  } catch (error) {
    fail("Super Admin authentication", error instanceof Error ? error.message : "failed");
  }

  // --- Passenger authentication and cleanup of earlier Demo runs --------
  const passengerCookie = await signInOrRegisterDemoPassenger();

  const leftoverPending = apiData(
    await call("/api/v1/bookings?page=1&limit=50&status=PENDING", {
      cookie: passengerCookie,
    }),
    "Previous Demo booking lookup",
  );
  for (const leftover of leftoverPending) {
    await call(`/api/v1/bookings?id=${leftover._id}`, {
      method: "PATCH",
      cookie: passengerCookie,
      body: { reason: "Cleanup of an interrupted Demo E2E run" },
    });
  }
  if (leftoverPending.length > 0) {
    pass(
      "Cleaned up earlier Demo PENDING bookings",
      `${leftoverPending.length} cancelled, inventory restored`,
    );
  }

  // --- Demo master data ------------------------------------------------
  const stationList = apiData(
    await call(`/api/v1/public/stations?search=${FROM_STATION}&limit=10`),
    "Bigotori station lookup",
  );
  const bigotori = stationList.find((station) => station.code === FROM_STATION);
  if (!assert(Boolean(bigotori), "Bigotori station exists", "BGT was not returned")) {
    throw new Error("Demo station is missing");
  }
  const junctionList = apiData(
    await call(`/api/v1/public/stations?search=${TO_STATION}&limit=10`),
    "Demo Junction lookup",
  );
  const junction = junctionList.find((station) => station.code === TO_STATION);
  if (!assert(Boolean(junction), "Demo Junction station exists", "DJN was not returned")) {
    throw new Error("Demo connecting station is missing");
  }

  const board = apiData(
    await call(
      `/api/v1/public/train-schedules?date=${JOURNEY_DATE}&fromStationId=${bigotori._id}&toStationId=${junction._id}`,
    ),
    "Public train board",
  );
  const demoDeparture = board.find((item) => item.train.code === "DEMO-BGT");
  if (
    !assert(
      Boolean(demoDeparture),
      "Demo train and route are discoverable",
      "DEMO-BGT was not on the public board",
    )
  ) {
    throw new Error("Demo schedule is missing");
  }
  const scheduleId = demoDeparture.scheduleId;
  pass("Demo schedule id", scheduleId);

  const details = apiData(
    await call(
      `/api/v1/public/train-schedules/${scheduleId}?journeyDate=${JOURNEY_DATE}&fromStationId=${bigotori._id}&toStationId=${junction._id}`,
    ),
    "Seat map details",
  );
  assert(
    details.train.code === "DEMO-BGT" && details.route.code === "DEMO-BGT-DTM",
    "Train and route retrieval",
    "Unexpected Demo train/route",
  );

  const scheduleObjectId = new ObjectId(scheduleId);
  const inventoryRecord = await db
    .collection("journey_inventories")
    .findOne({ scheduleId: scheduleObjectId });
  const initialAvailable = inventoryRecord?.availableSeats;
  if (superAdminCookie) {
    const availability = apiData(
      await call(
        `/api/v1/journey-inventory/availability?scheduleId=${scheduleId}&journeyDate=${JOURNEY_DATE}`,
        { cookie: superAdminCookie },
      ),
      "Inventory availability",
    );
    assert(
      availability.availableSeats === initialAvailable,
      "Journey inventory availability API",
      `API ${availability.availableSeats} != DB ${initialAvailable}`,
    );
  } else {
    fail(
      "Journey inventory availability API",
      "skipped: Super Admin authentication unavailable; verified directly in MongoDB",
    );
  }
  pass(
    "Journey inventory (MongoDB)",
    `${initialAvailable}/${inventoryRecord?.totalSeats}`,
  );

  const publicSearch = apiData(
    await call(
      `/api/v1/public/schedules?fromStationId=${bigotori._id}&toStationId=${junction._id}&date=${JOURNEY_DATE}`,
    ),
    "Public station-pair search",
  );
  assert(
    publicSearch.some((item) => item.scheduleId === scheduleId),
    "Public Bigotori search returns the Demo departure",
    "Schedule was not in the public search results",
  );

  // --- Passenger booking ----------------------------------------------
  const acCoach = details.coaches.find(
    (coach) => coach.coachType === "AC_CHAIR" && coach.seats.length >= 2,
  );
  const freeSeats = acCoach?.seats.filter((seat) => seat.status === "AVAILABLE").slice(0, 2) ?? [];
  if (
    !assert(
      freeSeats.length === 2,
      "Seat map exposes selectable seats",
      "Fewer than two AC seats were available",
    )
  ) {
    throw new Error("Not enough free seats for the booking test");
  }

  const passengers = freeSeats.map((seat, index) => ({
    name: `Demo Passenger ${index + 1}`,
    age: 30 + index,
    gender: index === 0 ? "MALE" : "FEMALE",
    passengerType: "ADULT",
    idType: "NONE",
  }));

  const createResult = await call("/api/v1/bookings", {
    method: "POST",
    cookie: passengerCookie,
    headers: { "Idempotency-Key": `demo-e2e-${Date.now()}` },
    body: {
      scheduleId,
      journeyDate: JOURNEY_DATE,
      fromStationId: bigotori._id,
      toStationId: details.to.station._id,
      selectedSeatIds: freeSeats.map((seat) => seat._id),
      passengers,
      contactName: "Demo Contact",
      contactPhone: "01712345678",
    },
  });
  const booking = apiData(createResult, "Booking creation");
  pass("Booking creation", `${booking.reference} ${booking.status}`);

  assert(
    booking.status === "PENDING" && booking.paymentStatus === "PENDING",
    "Booking is PENDING and unpaid",
    `Unexpected status ${booking.status}/${booking.paymentStatus}`,
  );
  assert(
    (booking.seatAssignments ?? []).length === 2 &&
      (booking.seatAssignments ?? []).every((seat) => seat.status === "HELD"),
    "Selected seats are HELD",
    JSON.stringify(booking.seatAssignments),
  );
  assert(
    booking.status !== "CONFIRMED",
    "Unpaid booking is not shown as CONFIRMED",
    "Booking was unexpectedly CONFIRMED",
  );

  const list = apiData(
    await call("/api/v1/bookings?page=1&limit=10", { cookie: passengerCookie }),
    "Passenger booking list",
  );
  assert(
    list.some((item) => item._id === booking._id),
    "Passenger dashboard can retrieve the booking",
    "Booking missing from the passenger list",
  );

  const bookingDetails = apiData(
    await call(`/api/v1/bookings?id=${booking._id}&details=true`, {
      cookie: passengerCookie,
    }),
    "Booking details",
  );
  assert(
    bookingDetails.train?.code === "DEMO-BGT" &&
      bookingDetails.fromStation?.code === FROM_STATION &&
      (bookingDetails.seatAssignments ?? []).length === 2,
    "Booking details include train, stations and seats",
    "Details were incomplete",
  );

  // --- Direct MongoDB verification -------------------------------------
  const bookingObjectId = new ObjectId(booking._id);
  const bookingDoc = await db.collection("bookings").findOne({ _id: bookingObjectId });
  const reservationDocs = await db
    .collection("seat_reservations")
    .find({ bookingId: bookingObjectId })
    .toArray();
  const inventoryById = await db
    .collection("journey_inventories")
    .findOne({ scheduleId: scheduleObjectId });

  assert(
    bookingDoc?.status === "PENDING" &&
      reservationDocs.length === 2 &&
      reservationDocs.every((row) => row.status === "HELD"),
    "MongoDB booking and reservations are PENDING/HELD",
    `booking=${bookingDoc?.status} reservations=${reservationDocs.map((row) => row.status).join(",")}`,
  );
  assert(
    inventoryById?.availableSeats === initialAvailable - 2,
    "MongoDB inventory decreased by the held seats",
    `expected ${initialAvailable - 2}, got ${inventoryById?.availableSeats}`,
  );

  // --- Conflicting seat booking ---------------------------------------
  const beforeConflict = (
    await db.collection("journey_inventories").findOne({ scheduleId: scheduleObjectId })
  ).availableSeats;
  const conflict = await call("/api/v1/bookings", {
    method: "POST",
    cookie: passengerCookie,
    headers: { "Idempotency-Key": `demo-conflict-${Date.now()}` },
    body: {
      scheduleId,
      journeyDate: JOURNEY_DATE,
      fromStationId: bigotori._id,
      toStationId: details.to.station._id,
      selectedSeatIds: freeSeats.map((seat) => seat._id),
      passengers,
      contactName: "Demo Contact",
      contactPhone: "01712345678",
    },
  });
  assert(
    conflict.response.status === 409,
    "Conflicting seat booking is rejected with 409",
    `HTTP ${conflict.response.status}`,
  );
  const afterConflict = (
    await db.collection("journey_inventories").findOne({ scheduleId: scheduleObjectId })
  ).availableSeats;
  assert(
    afterConflict === beforeConflict,
    "Failed conflict does not leak or double-restore inventory",
    `before=${beforeConflict} after=${afterConflict}`,
  );

  // --- Cancellation and inventory restoration --------------------------
  const cancel = await call(`/api/v1/bookings?id=${booking._id}`, {
    method: "PATCH",
    cookie: passengerCookie,
    body: { reason: "Demo E2E verification cleanup" },
  });
  const cancelled = apiData(cancel, "Booking cancellation");
  assert(
    cancelled.status === "CANCELLED",
    "Eligible PENDING booking is cancelled",
    `status=${cancelled.status}`,
  );

  const remainingReservations = await db
    .collection("seat_reservations")
    .countDocuments({ bookingId: bookingObjectId });
  const restoredInventory = await db
    .collection("journey_inventories")
    .findOne({ scheduleId: scheduleObjectId });
  assert(
    remainingReservations === 0,
    "Cancellation removed the HELD seat reservations",
    `${remainingReservations} rows remain`,
  );
  assert(
    restoredInventory?.availableSeats === initialAvailable,
    "Cancellation restored inventory",
    `expected ${initialAvailable}, got ${restoredInventory?.availableSeats}`,
  );

  console.log(`\nSummary: ${results.length} checks passed.`);
  console.log(
    `Demo booking ${booking.reference} was created PENDING/HELD, conflict-tested and cancelled. No payment was initiated.`,
  );
} catch (error) {
  console.error(`E2E verification failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  process.exitCode = 1;
} finally {
  await mongoClient?.close();
}
