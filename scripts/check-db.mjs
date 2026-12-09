#!/usr/bin/env node
/**
 * Safe MongoDB connection check for RailWay BD.
 *
 * Usage:
 *   npm run db:check
 *
 * Loads .env.local (never printed), connects with the same MONGODB_URI used by
 * src/lib/mongodb.ts, runs a `ping`, prints only the result and database name,
 * and always closes the connection.
 */
import { MongoClient } from "mongodb";
import { fileURLToPath } from "node:url";

const envPath = fileURLToPath(new URL("../.env.local", import.meta.url));

try {
  // Existing process env values take precedence; nothing is printed.
  process.loadEnvFile(envPath);
} catch {
  // .env.local is optional - MONGODB_URI may come from the environment.
}

const uri = process.env.MONGODB_URI?.trim();

if (!uri) {
  console.error("MongoDB check failed: MONGODB_URI is not configured.");
  process.exit(1);
}

// Validate the scheme before handing the value to the driver so a malformed
// value produces a clean failure instead of a driver stack trace.
if (!uri.startsWith("mongodb://") && !uri.startsWith("mongodb+srv://")) {
  console.error(
    "MongoDB check failed: MONGODB_URI is not a valid MongoDB connection string (expected mongodb:// or mongodb+srv://).",
  );
  process.exit(1);
}

let client;

try {
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000 });
  await client.connect();

  const db = client.db();
  const result = await db.command({ ping: 1 });

  if (result?.ok !== 1) {
    throw new Error("ping was not acknowledged");
  }

  console.log(`MongoDB check passed. Database: ${db.databaseName}`);
} catch {
  // Deliberately generic: never echo the URI or driver error details.
  console.error(
    "MongoDB check failed. Verify MONGODB_URI, network access and the Atlas IP allowlist.",
  );
  process.exitCode = 1;
} finally {
  await client?.close();
}
