import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const systemSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, required: true },
    description: { type: String, trim: true },
    category: { type: String, trim: true, default: "GENERAL" },
    isPublic: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "system_settings" },
);

systemSettingSchema.index({ category: 1 });

export type SystemSetting = InferSchemaType<typeof systemSettingSchema>;

export const SystemSettingModel: Model<SystemSetting> =
  (models.SystemSetting as Model<SystemSetting> | undefined) ??
  model<SystemSetting>("SystemSetting", systemSettingSchema);
