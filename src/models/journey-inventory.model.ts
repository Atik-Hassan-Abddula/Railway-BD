import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Per-departure seat inventory. One document per schedule + journey date. */
const journeyInventorySchema = new Schema(
  {
    scheduleId: { type: Schema.Types.ObjectId, ref: "Schedule", required: true },
    journeyDate: { type: Date, required: true },
    totalSeats: { type: Number, required: true, min: 0, default: 0 },
    availableSeats: { type: Number, required: true, min: 0, default: 0 },
    baseFare: { type: Number, min: 0 },
    status: { type: String, enum: ["OPEN", "CLOSED", "SOLD_OUT"], default: "OPEN" },
  },
  { timestamps: true, collection: "journey_inventories" },
);

journeyInventorySchema.index({ scheduleId: 1, journeyDate: 1 }, { unique: true });
journeyInventorySchema.index({ journeyDate: 1, status: 1 });

export type JourneyInventory = InferSchemaType<typeof journeyInventorySchema>;

export const JourneyInventoryModel: Model<JourneyInventory> =
  (models.JourneyInventory as Model<JourneyInventory> | undefined) ??
  model<JourneyInventory>("JourneyInventory", journeyInventorySchema);
