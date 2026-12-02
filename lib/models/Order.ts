import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const orderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, index: true },
    uploadId: { type: Schema.Types.ObjectId, ref: "Upload", required: true },
    cloudinaryPublicId: { type: String, required: true },
    cloudinaryResourceType: { type: String, enum: ["image", "raw"], required: true },
    fileFormat: { type: String, required: true },
    fileName: { type: String, required: true },
    totalPages: { type: Number, required: true, min: 1 },
    pagesToPrint: { type: Number, required: true, min: 1 },
    pageList: { type: [Number], required: true },
    paperSize: { type: String, enum: ["A4", "A3"], required: true },
    color: { type: Boolean, required: true },
    copies: { type: Number, required: true, min: 1 },
    duplex: { type: Boolean, required: true },
    printerId: { type: Schema.Types.ObjectId, ref: "Printer", required: true },
    printerSystemName: { type: String, required: true },
    paperRequired: { type: Number, required: true, min: 1 },
    ratePerPagePaise: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0.01 },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed"],
      default: "pending",
      required: true,
    },
    printStatus: {
      type: String,
      enum: ["queued", "printing", "done", "failed"],
      default: "queued",
      required: true,
    },
    fileDeleted: { type: Boolean, default: false, required: true },
    fileDeletedAt: { type: Date, default: null },
    reservationReleased: { type: Boolean, default: false, required: true },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String, default: null },
    lastPaymentError: { type: String, default: null },
    refundFlagged: { type: Boolean, default: false, required: true },
    failureReason: { type: String, default: null },
    paidAt: { type: Date, default: null },
    printingAt: { type: Date, default: null },
    printClaimToken: { type: String, default: null },
    completedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null, index: true },
  },
  { timestamps: true },
);

orderSchema.index({ paymentStatus: 1, printStatus: 1, paidAt: 1 });
orderSchema.index({ printStatus: 1, createdAt: 1 });
orderSchema.index({ expiresAt: 1, fileDeleted: 1 });
orderSchema.index({ createdAt: -1 });

export type OrderType = InferSchemaType<typeof orderSchema> & { _id: unknown };

export const Order: Model<InferSchemaType<typeof orderSchema>> =
  (models.Order as Model<InferSchemaType<typeof orderSchema>>) || model("Order", orderSchema);
