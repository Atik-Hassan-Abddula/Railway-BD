import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const scheduleSchema = new Schema(
  {
    trainId: { type: Schema.Types.ObjectId, ref: "Train", required: true },
    routeId: { type: Schema.Types.ObjectId, ref: "Route", required: true },
    departureAt: { type: Date, required: true },
    arrivalAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["SCHEDULED", "DELAYED", "CANCELLED", "COMPLETED"],
      default: "SCHEDULED",
    },
    fareMultiplier: { type: Number, min: 0.1, default: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "schedules" },
);

scheduleSchema.index({ trainId: 1, departureAt: 1 });
scheduleSchema.index({ routeId: 1, departureAt: 1 });
scheduleSchema.index({ departureAt: 1, status: 1 });

export type Schedule = InferSchemaType<typeof scheduleSchema>;

export const ScheduleModel: Model<Schedule> =
  (models.Schedule as Model<Schedule> | undefined) ??
  model<Schedule>("Schedule", scheduleSchema);
