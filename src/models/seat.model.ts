import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const seatSchema = new Schema(
  {
    coachId: { type: Schema.Types.ObjectId, ref: "Coach", required: true },
    seatNumber: { type: String, required: true, trim: true },
    seatType: {
      type: String,
      enum: ["WINDOW", "AISLE", "MIDDLE", "BERTH_LOWER", "BERTH_UPPER", "OTHER"],
      default: "OTHER",
    },
    order: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "seats" },
);

seatSchema.index({ coachId: 1, seatNumber: 1 }, { unique: true });
seatSchema.index({ coachId: 1, order: 1 });

export type Seat = InferSchemaType<typeof seatSchema>;

export const SeatModel: Model<Seat> =
  (models.Seat as Model<Seat> | undefined) ?? model<Seat>("Seat", seatSchema);
