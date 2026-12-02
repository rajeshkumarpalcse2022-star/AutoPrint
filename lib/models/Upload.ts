import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const uploadSchema = new Schema(
  {
    sessionId: { type: String, required: true, index: true },
    cloudinaryPublicId: { type: String, required: true, unique: true },
    cloudinaryResourceType: { type: String, enum: ["image", "raw"], required: true },
    fileFormat: { type: String, required: true },
    fileName: { type: String, required: true, maxlength: 200 },
    bytes: { type: Number, required: true, min: 1 },
    totalPages: { type: Number, required: true, min: 1 },
    used: { type: Boolean, default: false, required: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

uploadSchema.index({ expiresAt: 1, used: 1 });

export type UploadType = InferSchemaType<typeof uploadSchema> & { _id: unknown };

export const Upload: Model<InferSchemaType<typeof uploadSchema>> =
  (models.Upload as Model<InferSchemaType<typeof uploadSchema>>) || model("Upload", uploadSchema);
