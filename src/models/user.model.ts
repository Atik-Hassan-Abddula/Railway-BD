import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/**
 * Application profile linked to a Better Auth user.
 * This model never stores credentials or sessions - Better Auth owns those.
 */
const userProfileSchema = new Schema(
  {
    authUserId: { type: String, required: true, unique: true, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    /** Stations assigned to station managers / ticket checkers. */
    stationIds: [{ type: Schema.Types.ObjectId, ref: "Station" }],
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: "user_profiles" },
);

userProfileSchema.index({ stationIds: 1 });

export type UserProfile = InferSchemaType<typeof userProfileSchema>;

export const UserProfileModel: Model<UserProfile> =
  (models.UserProfile as Model<UserProfile> | undefined) ??
  model<UserProfile>("UserProfile", userProfileSchema);
