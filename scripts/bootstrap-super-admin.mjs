#!/usr/bin/env node
/**
 * One-time SUPER_ADMIN bootstrap for RailWay BD.
 *
 * Usage (from the project root):
 *   node --env-file-if-exists=.env.local scripts/bootstrap-super-admin.mjs
 *
 * Required environment variables:
 *   MONGODB_URI
 *   BETTER_AUTH_SECRET
 *   BOOTSTRAP_SUPER_ADMIN_EMAIL
 *   BOOTSTRAP_SUPER_ADMIN_PASSWORD   (min 12 chars, never printed or stored in plaintext)
 * Optional:
 *   BOOTSTRAP_SUPER_ADMIN_NAME      (defaults to "Super Admin")
 *
 * Behavior:
 * - Refuses to run if a different SUPER_ADMIN already exists.
 * - Promotes the configured existing user, or creates one through Better Auth
 *   (which hashes the password) and then promotes it.
 * - Idempotent for the same bootstrap email.
 */
import { MongoClient, ObjectId } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";

const REQUIRED_ENV = [
  "MONGODB_URI",
  "BETTER_AUTH_SECRET",
  "BOOTSTRAP_SUPER_ADMIN_EMAIL",
  "BOOTSTRAP_SUPER_ADMIN_PASSWORD",
];

function fail(message) {
  console.error(`[bootstrap] ${message}`);
  process.exitCode = 1;
}

for (const name of REQUIRED_ENV) {
  if (!process.env[name]?.trim()) {
    fail(
      `Missing ${name}. Run: node --env-file-if-exists=.env.local scripts/bootstrap-super-admin.mjs`,
    );
  }
}

if (process.exitCode) {
  process.exit();
}

const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL.trim().toLowerCase();
const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
const name = process.env.BOOTSTRAP_SUPER_ADMIN_NAME?.trim() || "Super Admin";

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  fail("BOOTSTRAP_SUPER_ADMIN_EMAIL is not a valid email address.");
}
if (password.length < 12) {
  fail("BOOTSTRAP_SUPER_ADMIN_PASSWORD must be at least 12 characters long.");
}

if (process.exitCode) {
  process.exit();
}

async function ensureProfile(db, authUserId) {
  const now = new Date();
  await db.collection("user_profiles").updateOne(
    { authUserId },
    {
      $setOnInsert: {
        authUserId,
        isActive: true,
        stationIds: [],
        createdAt: now,
      },
      $set: { updatedAt: now },
    },
    { upsert: true },
  );
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function findUserByEmail(users, email) {
  return users.findOne({
    email: { $regex: `^${escapeRegExp(email)}$`, $options: "i" },
  });
}

const client = new MongoClient(process.env.MONGODB_URI);

try {
  await client.connect();
  const db = client.db();
  const users = db.collection("user");

  const existingSuperAdmin = await users.findOne({ role: "SUPER_ADMIN" });
  if (existingSuperAdmin && String(existingSuperAdmin.email).toLowerCase() !== email) {
    fail(
      `A SUPER_ADMIN already exists (${existingSuperAdmin.email}). Refusing to create another initial super admin.`,
    );
    process.exit();
  }

  const existingUser = await findUserByEmail(users, email);

  if (existingUser) {
    if (existingUser.role === "SUPER_ADMIN") {
      console.log(`[bootstrap] ${email} is already a SUPER_ADMIN. Nothing to do.`);
    } else {
      await users.updateOne(
        { _id: existingUser._id },
        { $set: { role: "SUPER_ADMIN", emailVerified: true, updatedAt: new Date() } },
      );
      console.log(`[bootstrap] Promoted existing user ${email} to SUPER_ADMIN.`);
    }
    await ensureProfile(db, String(existingUser.id ?? existingUser._id));
  } else {
    const auth = betterAuth({
      database: mongodbAdapter(db, { client, transaction: false }),
      secret: process.env.BETTER_AUTH_SECRET,
      ...(process.env.BETTER_AUTH_URL ? { baseURL: process.env.BETTER_AUTH_URL } : {}),
      emailAndPassword: { enabled: true },
    });

    const result = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    if (!result?.user?.id) {
      fail("Better Auth did not return a created user.");
    } else {
      await users.updateOne(
        { _id: new ObjectId(result.user.id) },
        { $set: { role: "SUPER_ADMIN", emailVerified: true, updatedAt: new Date() } },
      );
      await ensureProfile(db, result.user.id);
      console.log(`[bootstrap] Created SUPER_ADMIN ${email}.`);
    }
  }

  console.log(
    "[bootstrap] Done. Remove BOOTSTRAP_SUPER_ADMIN_PASSWORD from your environment/.env.local afterwards.",
  );
} catch (error) {
  console.error(
    "[bootstrap] Failed:",
    error instanceof Error ? error.message : "Unknown error",
  );
  process.exitCode = 1;
} finally {
  await client.close();
}
