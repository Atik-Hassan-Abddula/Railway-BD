#!/usr/bin/env node
/**
 * Idempotent Demo railway data for the existing `railwaybd` database.
 *
 * Usage:
 *   node --env-file-if-exists=.env.local scripts/seed-demo-railway-data.mjs
 *
 * Safety:
 * - Refuses to run unless the connected database name is exactly `railwaybd`.
 * - Only inserts missing Demo records. It never updates, resets or deletes.
 * - Unique indexes are respected (station/train/route codes, coach+seat,
 *   schedule inventory).
 * - The MONGODB_URI is never printed.
 */
import { MongoClient, ObjectId } from "mongodb";

const EXPECTED_DB = "railwaybd";
const APPLY = !process.argv.includes("--inspect");

const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.error("Missing MONGODB_URI. Run with --env-file-if-exists=.env.local.");
  process.exit(1);
}

const now = new Date();
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });

const created = [];
const reused = [];

function record(kind, id, label) {
  created.push(`${kind} ${id} (${label})`);
}

function reuse(kind, id, label) {
  reused.push(`${kind} ${id} (${label})`);
}

try {
  await client.connect();
  const db = client.db();

  // The database name is the only connection detail ever printed.
  if (db.databaseName !== EXPECTED_DB) {
    console.error(
      `Refusing to write: resolved database is "${db.databaseName}", expected "${EXPECTED_DB}".`,
    );
    process.exit(1);
  }
  console.log(`Database verified: ${db.databaseName}`);

  const stations = db.collection("stations");
  const trains = db.collection("trains");
  const coaches = db.collection("coaches");
  const seats = db.collection("seats");
  const routes = db.collection("routes");
  const schedules = db.collection("schedules");
  const inventories = db.collection("journey_inventories");
  const fareRules = db.collection("fare_rules");

  async function ensureStation(code, data) {
    const existing = await stations.findOne({ code });
    if (existing) {
      reuse("station", existing._id, `${existing.code} ${existing.name}`);
      return existing;
    }
    const doc = {
      _id: new ObjectId(),
      code,
      name: data.name,
      district: data.district,
      division: data.division,
      address: data.address,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await stations.insertOne(doc);
    record("station", doc._id, `${code} ${data.name}`);
    return doc;
  }

  const bigotori = await ensureStation("BGT", {
    name: "বিগতরী",
    district: "Demo District",
    division: "Demo Division",
    address: "Demo data - not a real station address",
  });
  const junction = await ensureStation("DJN", {
    name: "Demo Junction",
    district: "Demo District",
    division: "Demo Division",
    address: "Demo data - connecting station",
  });
  const terminal = await ensureStation("DTM", {
    name: "Demo Terminal",
    district: "Demo District",
    division: "Demo Division",
    address: "Demo data - terminal station",
  });

  // --- Demo train ---------------------------------------------------------
  let train = await trains.findOne({ code: "DEMO-BGT" });
  if (train) {
    reuse("train", train._id, `${train.code} ${train.name}`);
  } else {
    train = {
      _id: new ObjectId(),
      code: "DEMO-BGT",
      name: "Demo Bigotori Express",
      trainType: "DEMU",
      status: "ACTIVE",
      isActive: true,
      description:
        "Clearly identifiable DEMO train for the Bigotori verification corridor. Not a real Bangladesh Railway service.",
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await trains.insertOne(train);
    record("train", train._id, `${train.code} ${train.name}`);
  }

  // --- Demo coaches and seats --------------------------------------------
  const coachSpecs = [
    { code: "D1", coachType: "AC_CHAIR", capacity: 12, order: 1 },
    { code: "D2", coachType: "NON_AC_CHAIR", capacity: 12, order: 2 },
  ];
  const demoCoaches = [];

  for (const spec of coachSpecs) {
    let coach = await coaches.findOne({ trainId: train._id, code: spec.code });
    if (coach) {
      reuse("coach", coach._id, `${coach.code} ${coach.coachType}`);
    } else {
      coach = {
        _id: new ObjectId(),
        trainId: train._id,
        code: spec.code,
        coachType: spec.coachType,
        capacity: spec.capacity,
        order: spec.order,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        __v: 0,
      };
      if (APPLY) await coaches.insertOne(coach);
      record("coach", coach._id, `${coach.code} ${coach.coachType}`);
    }
    demoCoaches.push(coach);

    const seatTypes = ["WINDOW", "AISLE", "MIDDLE"];
    for (let number = 1; number <= coach.capacity; number += 1) {
      const seatNumber = String(number);
      const existingSeat = await seats.findOne({ coachId: coach._id, seatNumber });
      if (existingSeat) {
        reuse("seat", existingSeat._id, `${spec.code}-${seatNumber}`);
        continue;
      }
      const seat = {
        _id: new ObjectId(),
        coachId: coach._id,
        seatNumber,
        seatType: seatTypes[(number - 1) % seatTypes.length],
        order: number,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        __v: 0,
      };
      if (APPLY) await seats.insertOne(seat);
      record("seat", seat._id, `${spec.code}-${seatNumber}`);
    }
  }

  // --- Demo route ---------------------------------------------------------
  let route = await routes.findOne({ code: "DEMO-BGT-DTM" });
  if (route) {
    reuse("route", route._id, `${route.code} ${route.name}`);
  } else {
    route = {
      _id: new ObjectId(),
      name: "Demo Bigotori Corridor",
      code: "DEMO-BGT-DTM",
      stops: [
        {
          stationId: bigotori._id,
          sequence: 1,
          distanceKm: 0,
          arrivalOffsetMinutes: 0,
          departureOffsetMinutes: 0,
          haltMinutes: 0,
        },
        {
          stationId: junction._id,
          sequence: 2,
          distanceKm: 45,
          arrivalOffsetMinutes: 40,
          departureOffsetMinutes: 45,
          haltMinutes: 5,
        },
        {
          stationId: terminal._id,
          sequence: 3,
          distanceKm: 90,
          arrivalOffsetMinutes: 85,
          departureOffsetMinutes: 90,
          haltMinutes: 5,
        },
      ],
      totalDistanceKm: 90,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await routes.insertOne(route);
    record("route", route._id, `${route.code} ${route.name}`);
  }

  // --- Demo fare rules ----------------------------------------------------
  const fareSpecs = [
    {
      name: "Demo AC Chair Fare",
      coachType: "AC_CHAIR",
      baseRatePerKm: 3,
      minimumFare: 80,
      reservationCharge: 20,
    },
    {
      name: "Demo Non-AC Chair Fare",
      coachType: "NON_AC_CHAIR",
      baseRatePerKm: 2,
      minimumFare: 50,
      reservationCharge: 10,
    },
  ];
  for (const spec of fareSpecs) {
    const existing = await fareRules.findOne({ name: spec.name });
    if (existing) {
      reuse("fare rule", existing._id, existing.name);
      continue;
    }
    const rule = {
      _id: new ObjectId(),
      name: spec.name,
      trainType: "DEMU",
      coachType: spec.coachType,
      baseRatePerKm: spec.baseRatePerKm,
      minimumFare: spec.minimumFare,
      reservationCharge: spec.reservationCharge,
      vatPercent: 0,
      effectiveFrom: new Date("2020-01-01T00:00:00+06:00"),
      effectiveTo: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await fareRules.insertOne(rule);
    record("fare rule", rule._id, rule.name);
  }

  // --- Future Demo schedule ----------------------------------------------
  const departureAt = new Date("2030-01-15T08:00:00+06:00");
  const arrivalAt = new Date("2030-01-15T12:00:00+06:00");
  let schedule = await schedules.findOne({
    trainId: train._id,
    routeId: route._id,
    departureAt,
  });
  if (schedule) {
    reuse("schedule", schedule._id, `departure ${departureAt.toISOString()}`);
  } else {
    schedule = {
      _id: new ObjectId(),
      trainId: train._id,
      routeId: route._id,
      departureAt,
      arrivalAt,
      status: "SCHEDULED",
      fareMultiplier: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await schedules.insertOne(schedule);
    record("schedule", schedule._id, `departure ${departureAt.toISOString()}`);
  }

  // --- Journey inventory --------------------------------------------------
  const journeyDate = new Date("2030-01-15T00:00:00+06:00");
  let inventory = await inventories.findOne({
    scheduleId: schedule._id,
    journeyDate,
  });
  if (inventory) {
    reuse(
      "inventory",
      inventory._id,
      `available ${inventory.availableSeats}/${inventory.totalSeats}`,
    );
  } else {
    const activeSeats = await seats.countDocuments({
      coachId: { $in: demoCoaches.map((coach) => coach._id) },
      isActive: { $ne: false },
    });
    inventory = {
      _id: new ObjectId(),
      scheduleId: schedule._id,
      journeyDate,
      totalSeats: activeSeats,
      availableSeats: activeSeats,
      status: "OPEN",
      createdAt: now,
      updatedAt: now,
      __v: 0,
    };
    if (APPLY) await inventories.insertOne(inventory);
    record("inventory", inventory._id, `available ${activeSeats}/${activeSeats}`);
  }

  console.log("\nDemo relationships:");
  console.log(`  Bigotori station: ${bigotori._id} (BGT)`);
  console.log(`  Demo Junction:    ${junction._id} (DJN)`);
  console.log(`  Demo Terminal:    ${terminal._id} (DTM)`);
  console.log(`  Demo train:       ${train._id} (${train.code})`);
  console.log(`  Demo route:       ${route._id} (${route.code})`);
  console.log(`  Demo schedule:    ${schedule._id} (${departureAt.toISOString()})`);
  console.log(`  Journey inventory:${inventory._id} (available ${inventory.availableSeats}/${inventory.totalSeats})`);

  console.log(`\nCreated (${created.length}):`);
  for (const line of created) console.log(`  + ${line}`);
  console.log(`Reused (${reused.length}):`);
  for (const line of reused) console.log(`  = ${line}`);

  if (!APPLY) {
    console.log("\nInspection only (--inspect): nothing was written.");
  }
} catch (error) {
  console.error(
    "Demo seed failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
} finally {
  await client.close();
}
