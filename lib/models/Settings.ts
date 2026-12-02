import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";
import { DEFAULT_AUTO_DELETE_HOURS } from "@/lib/constants";

const detectedPrinterSchema = new Schema(
  {
    systemName: { type: String, required: true },
    name: { type: String, required: true },
    driverName: { type: String, default: "" },
    portName: { type: String, default: "" },
    lastSeen: { type: Date, required: true },
  },
  { _id: false },
);

const settingsSchema = new Schema(
  {
    key: { type: String, unique: true, required: true, default: "main" },
    autoDeleteHours: {
      type: Number,
      enum: [1, 6, 24],
      default: DEFAULT_AUTO_DELETE_HOURS,
      required: true,
    },
    detectedPrinters: { type: [detectedPrinterSchema], default: [] },
    agentLastSeen: { type: Date, default: null },
    scannerConfig: {
      enabled: { type: Boolean, default: false },
      note: { type: String, default: "Scanner integration coming soon" },
    },
  },
  { timestamps: true },
);

export type SettingsType = InferSchemaType<typeof settingsSchema> & { _id: unknown };

export const Settings: Model<InferSchemaType<typeof settingsSchema>> =
  (models.Settings as Model<InferSchemaType<typeof settingsSchema>>) ||
  model("Settings", settingsSchema);

export async function getSettings() {
  return Settings.findOneAndUpdate(
    { key: "main" },
    { $setOnInsert: { key: "main", autoDeleteHours: DEFAULT_AUTO_DELETE_HOURS } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
}
