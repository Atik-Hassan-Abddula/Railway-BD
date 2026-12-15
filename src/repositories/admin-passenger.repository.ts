import { Types } from "mongoose";
import { ROLES } from "@/config/roles.config";
import { connectToDatabase, getMongoDb } from "@/lib/mongodb";
import { buildPaginatedResult, escapeRegExp, getSkip } from "@/repositories/base.repository";

const AUTH_USER_COLLECTION = "user";
const USER_PROFILES_COLLECTION = "user_profiles";

export interface PassengerAccountListItem {
  _id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  phone: string | null;
  address: string | null;
  createdAt: Date | null;
  lastLoginAt: Date | null;
}

export interface PassengerAccountStats {
  totalPassengers: number;
  activePassengers: number;
  inactivePassengers: number;
  recentlyRegisteredPassengers: number;
}

export interface PassengerAccountListQuery {
  page: number;
  limit: number;
  search?: string;
  status?: "active" | "inactive";
  registeredFrom?: Date;
  registeredTo?: Date;
}

function passengerRoleFilter() {
  return {
    $or: [
      { role: ROLES.PASSENGER },
      { role: { $exists: false } },
      { role: null },
    ],
  };
}

export const adminPassengerRepository = {
  async list(query: PassengerAccountListQuery) {
    await connectToDatabase();
    const db = await getMongoDb();
    const users = db.collection(AUTH_USER_COLLECTION);

    const match: Record<string, unknown> = {
      ...passengerRoleFilter(),
    };

    const search = query.search?.trim();
    if (search) {
      const regex = new RegExp(escapeRegExp(search), "i");
      match.$and = [{ $or: [{ name: regex }, { email: regex }] }];
    }

    const createdAt: Record<string, Date> = {};
    if (query.registeredFrom) createdAt.$gte = query.registeredFrom;
    if (query.registeredTo) createdAt.$lte = query.registeredTo;
    if (Object.keys(createdAt).length > 0) {
      match.createdAt = createdAt;
    }

    const profileMatch: Record<string, unknown> = {};
    if (query.status === "active") profileMatch["profile.isActive"] = { $ne: false };
    if (query.status === "inactive") profileMatch["profile.isActive"] = false;

    const pipeline: object[] = [
      { $match: match },
      {
        $lookup: {
          from: USER_PROFILES_COLLECTION,
          let: { authUserId: { $toString: "$_id" } },
          pipeline: [
            { $match: { $expr: { $eq: ["$authUserId", "$$authUserId"] } } },
            {
              $project: {
                _id: 0,
                isActive: 1,
                phone: 1,
                address: 1,
                lastLoginAt: 1,
                createdAt: 1,
              },
            },
          ],
          as: "profile",
        },
      },
      { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
      ...(Object.keys(profileMatch).length > 0 ? [{ $match: profileMatch }] : []),
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $facet: {
          items: [
            { $skip: getSkip(query.page, query.limit) },
            { $limit: query.limit },
            {
              $project: {
                _id: { $toString: "$_id" },
                name: { $ifNull: ["$name", ""] },
                email: { $ifNull: ["$email", ""] },
                role: { $ifNull: ["$role", ROLES.PASSENGER] },
                isActive: { $ifNull: ["$profile.isActive", true] },
                phone: { $ifNull: ["$profile.phone", null] },
                address: { $ifNull: ["$profile.address", null] },
                createdAt: { $ifNull: ["$createdAt", null] },
                lastLoginAt: { $ifNull: ["$profile.lastLoginAt", null] },
              },
            },
          ],
          total: [{ $count: "count" }],
        },
      },
    ];

    const [result] = (await users.aggregate(pipeline).toArray()) as Array<{
      items: PassengerAccountListItem[];
      total: Array<{ count: number }>;
    }>;

    const items = result?.items ?? [];
    const total = result?.total?.[0]?.count ?? 0;
    return buildPaginatedResult(items, total, query.page, query.limit);
  },

  async findById(authUserId: string): Promise<PassengerAccountListItem | null> {
    if (!Types.ObjectId.isValid(authUserId)) return null;
    await connectToDatabase();
    const db = await getMongoDb();
    const users = db.collection(AUTH_USER_COLLECTION);

    const [result] = (await users
      .aggregate([
        { $match: { _id: new Types.ObjectId(authUserId), ...passengerRoleFilter() } },
        {
          $lookup: {
            from: USER_PROFILES_COLLECTION,
            let: { authUserId: { $toString: "$_id" } },
            pipeline: [
              { $match: { $expr: { $eq: ["$authUserId", "$$authUserId"] } } },
              { $project: { _id: 0, isActive: 1, phone: 1, address: 1, lastLoginAt: 1 } },
            ],
            as: "profile",
          },
        },
        { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: { $toString: "$_id" },
            name: { $ifNull: ["$name", ""] },
            email: { $ifNull: ["$email", ""] },
            role: { $ifNull: ["$role", ROLES.PASSENGER] },
            isActive: { $ifNull: ["$profile.isActive", true] },
            phone: { $ifNull: ["$profile.phone", null] },
            address: { $ifNull: ["$profile.address", null] },
            createdAt: { $ifNull: ["$createdAt", null] },
            lastLoginAt: { $ifNull: ["$profile.lastLoginAt", null] },
          },
        },
        { $limit: 1 },
      ])
      .toArray()) as PassengerAccountListItem[];

    return result ?? null;
  },

  async getStats(): Promise<PassengerAccountStats> {
    await connectToDatabase();
    const db = await getMongoDb();
    const users = db.collection(AUTH_USER_COLLECTION);

    const since = new Date();
    since.setDate(since.getDate() - 30);

    const [result] = (await users
      .aggregate([
        { $match: passengerRoleFilter() },
        {
          $lookup: {
            from: USER_PROFILES_COLLECTION,
            let: { authUserId: { $toString: "$_id" } },
            pipeline: [
              { $match: { $expr: { $eq: ["$authUserId", "$$authUserId"] } } },
              { $project: { _id: 0, isActive: 1 } },
            ],
            as: "profile",
          },
        },
        { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: null,
            totalPassengers: { $sum: 1 },
            activePassengers: {
              $sum: { $cond: [{ $ne: ["$profile.isActive", false] }, 1, 0] },
            },
            inactivePassengers: {
              $sum: { $cond: [{ $eq: ["$profile.isActive", false] }, 1, 0] },
            },
            recentlyRegisteredPassengers: {
              $sum: {
                $cond: [{ $gte: ["$createdAt", since] }, 1, 0],
              },
            },
          },
        },
      ])
      .toArray()) as Array<PassengerAccountStats>;

    return (
      result ?? {
        totalPassengers: 0,
        activePassengers: 0,
        inactivePassengers: 0,
        recentlyRegisteredPassengers: 0,
      }
    );
  },
};
