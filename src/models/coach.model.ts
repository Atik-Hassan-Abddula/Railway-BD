import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const coachSchema = new Schema(
  {
    trainId: { type: Schema.Types.ObjectId, ref: "Train", required: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    coachType: {
      type: String,
      enum: ["AC_CHAIR", "AC_SLEEPER", "NON_AC_CHAIR", "SLEEPER", "FIRST_CLASS", "OTHER"],
      default: "NON_AC_CHAIR",
    },
    capacity: { type: Number, required: true, min: 1 },
    /**
     * Optional Admin-configured base fare per seat in BDT. It replaces only
     * the distance/minimum-fare base component; matched fare rules still
     * contribute reservation charge, VAT and the schedule multiplier.
     * Missing/null means "use the fare rule base".
     */
    baseFare: { type: Number, min: 0, max: 1_000_000 },
    order: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "coaches" },
);

coachSchema.index({ trainId: 1, code: 1 }, { unique: true });
coachSchema.index({ trainId: 1, order: 1 });

export type Coach = InferSchemaType<typeof coachSchema>;

export const CoachModel: Model<Coach> =
  (models.Coach as Model<Coach> | undefined) ?? model<Coach>("Coach", coachSchema);
