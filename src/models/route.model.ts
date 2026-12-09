import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const routeStopSchema = new Schema(
  {
    stationId: { type: Schema.Types.ObjectId, ref: "Station", required: true },
    sequence: { type: Number, required: true, min: 1 },
    distanceKm: { type: Number, required: true, min: 0 },
    /** Minutes after route departure. */
    arrivalOffsetMinutes: { type: Number, min: 0 },
    departureOffsetMinutes: { type: Number, min: 0 },
    haltMinutes: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

const routeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
    stops: { type: [routeStopSchema], default: [] },
    totalDistanceKm: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "routes" },
);

routeSchema.index({ "stops.stationId": 1 });
routeSchema.index({ name: 1, isActive: 1 });

export type Route = InferSchemaType<typeof routeSchema>;
export type RouteStop = InferSchemaType<typeof routeStopSchema>;

export const RouteModel: Model<Route> =
  (models.Route as Model<Route> | undefined) ?? model<Route>("Route", routeSchema);
