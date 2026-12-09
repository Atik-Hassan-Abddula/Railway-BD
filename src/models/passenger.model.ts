import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const passengerSchema = new Schema(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking" },
    userId: { type: String, index: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, min: 0, max: 120 },
    gender: { type: String, enum: ["MALE", "FEMALE", "OTHER"] },
    passengerType: { type: String, enum: ["ADULT", "CHILD", "STUDENT"], default: "ADULT" },
    idType: { type: String, enum: ["NID", "PASSPORT", "BIRTH_CERTIFICATE", "NONE"], default: "NONE" },
    idNumber: { type: String, trim: true },
    seatId: { type: Schema.Types.ObjectId, ref: "Seat" },
    seatNumber: { type: String, trim: true },
  },
  { timestamps: true, collection: "passengers" },
);

passengerSchema.index({ bookingId: 1 });

export type Passenger = InferSchemaType<typeof passengerSchema>;

export const PassengerModel: Model<Passenger> =
  (models.Passenger as Model<Passenger> | undefined) ??
  model<Passenger>("Passenger", passengerSchema);
