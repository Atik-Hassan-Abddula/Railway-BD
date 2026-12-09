import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const stationSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    district: { type: String, trim: true },
    division: { type: String, trim: true },
    address: { type: String, trim: true },
    contactPhone: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "stations" },
);

stationSchema.index({ name: "text", code: "text" });
stationSchema.index({ district: 1, isActive: 1 });

export type Station = InferSchemaType<typeof stationSchema>;

export const StationModel: Model<Station> =
  (models.Station as Model<Station> | undefined) ?? model<Station>("Station", stationSchema);
