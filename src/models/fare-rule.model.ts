import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const fareRuleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    trainType: { type: String, trim: true },
    coachType: { type: String, trim: true },
    baseRatePerKm: { type: Number, required: true, min: 0 },
    minimumFare: { type: Number, min: 0, default: 0 },
    reservationCharge: { type: Number, min: 0, default: 0 },
    vatPercent: { type: Number, min: 0, max: 100, default: 0 },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "fare_rules" },
);

fareRuleSchema.index({ isActive: 1, effectiveFrom: -1 });
fareRuleSchema.index({ trainType: 1, coachType: 1 });

export type FareRule = InferSchemaType<typeof fareRuleSchema>;

export const FareRuleModel: Model<FareRule> =
  (models.FareRule as Model<FareRule> | undefined) ??
  model<FareRule>("FareRule", fareRuleSchema);
