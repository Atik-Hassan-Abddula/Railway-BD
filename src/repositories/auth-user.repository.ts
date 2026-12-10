import { Types } from "mongoose";
import { connectToDatabase, getMongoDb } from "@/lib/mongodb";

/**
 * Minimal view of a Better Auth user document. Better Auth owns this
 * collection (credentials, sessions, role); the application never duplicates
 * it in Mongoose.
 */
export interface AuthUserRecord {
  email: string;
  name?: string;
  role?: string;
}

/** Better Auth's MongoDB adapter uses this collection name. */
const AUTH_USER_COLLECTION = "user";

async function authUsers() {
  await connectToDatabase();
  const db = await getMongoDb();
  return db.collection<AuthUserRecord>(AUTH_USER_COLLECTION);
}

/**
 * Administrative access to Better Auth users. Only role administration uses
 * this repository; never expose it to clients directly.
 */
export const authUserRepository = {
  async findById(authUserId: string) {
    if (!Types.ObjectId.isValid(authUserId)) return null;
    const users = await authUsers();
    return users.findOne({ _id: new Types.ObjectId(authUserId) });
  },

  async updateRole(authUserId: string, role: string) {
    if (!Types.ObjectId.isValid(authUserId)) return null;
    const users = await authUsers();
    return users.findOneAndUpdate(
      { _id: new Types.ObjectId(authUserId) },
      { $set: { role, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
  },
};
