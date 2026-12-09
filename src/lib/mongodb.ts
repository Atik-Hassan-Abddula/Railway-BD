import "server-only";
import mongoose, { type Mongoose } from "mongoose";
import type { Db, MongoClient } from "mongodb";
import { getMongoUri } from "@/config/env";

/**
 * Mongoose connection cached on `globalThis` so Next.js dev hot-reloads and
 * route handler invocations reuse a single connection pool.
 */
interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };
if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

export async function connectToDatabase(): Promise<Mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(getMongoUri(), {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 10_000,
      })
      .catch((error: unknown) => {
        cached.promise = null;
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

/** Native MongoDB client backing the shared Mongoose connection. */
export async function getMongoClient(): Promise<MongoClient> {
  const connection = await connectToDatabase();
  return connection.connection.getClient();
}

/**
 * Native `Db` handed to Better Auth's MongoDB adapter. Sharing Mongoose's
 * client means one connection pool for the whole app.
 */
export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db();
}

export async function disconnectFromDatabase(): Promise<void> {
  if (cached.conn) {
    await mongoose.disconnect();
    cached.conn = null;
    cached.promise = null;
  }
}
