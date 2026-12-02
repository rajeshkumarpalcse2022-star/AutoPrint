import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const printerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    systemName: { type: String, required: true, trim: true, unique: true, maxlength: 200 },
    color: { type: Boolean, required: true, default: false },
    paperSize: { type: String, enum: ["A4", "A3"], required: true, default: "A4" },
    duplex: { type: Boolean, required: true, default: true },
    rateBW: { type: Number, required: true, min: 0, default: 2 },
    rateColor: { type: Number, required: true, min: 0, default: 5 },
    rateDuplexExtra: { type: Number, required: true, min: 0, default: 0 },
    paperRemaining: { type: Number, required: true, min: 0, default: 0 },
    reservedPages: { type: Number, required: true, min: 0, default: 0 },
    alertLimit: { type: Number, required: true, min: 0, default: 10 },
    active: { type: Boolean, required: true, default: true },
    totalPrinted: { type: Number, required: true, min: 0, default: 0 },
    lastSeen: { type: Date, default: null },
  },
  { timestamps: true },
);

printerSchema.index({ active: 1, color: 1, paperSize: 1 });

export type PrinterType = InferSchemaType<typeof printerSchema> & { _id: unknown };

export const Printer: Model<InferSchemaType<typeof printerSchema>> =
  (models.Printer as Model<InferSchemaType<typeof printerSchema>>) ||
  model("Printer", printerSchema);
