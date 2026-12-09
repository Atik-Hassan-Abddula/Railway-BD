import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { TRAIN_STATUS_VALUES } from "@/constants/train-status";

const trainSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    trainType: {
      type: String,
      enum: ["INTERCITY", "MAIL_EXPRESS", "LOCAL", "DEMU", "OTHER"],
      default: "INTERCITY",
    },
    status: { type: String, enum: TRAIN_STATUS_VALUES, default: "ACTIVE" },
    isActive: { type: Boolean, default: true },
    description: { type: String, trim: true },
  },
  { timestamps: true, collection: "trains" },
);

trainSchema.index({ status: 1, isActive: 1 });

export type Train = InferSchemaType<typeof trainSchema>;

export const TrainModel: Model<Train> =
  (models.Train as Model<Train> | undefined) ?? model<Train>("Train", trainSchema);
