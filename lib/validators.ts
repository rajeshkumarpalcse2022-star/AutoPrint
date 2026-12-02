import { z } from "zod";
import { MAX_COPIES, MIN_COPIES } from "@/lib/constants";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id");
const paperSize = z.enum(["A4", "A3"]);
const money = z.number().finite().min(0).max(10_000);

export const uploadCompleteSchema = z.object({
  publicId: z.string().trim().min(1).max(500),
  resourceType: z.enum(["image", "raw"]),
  fileName: z.string().trim().min(1).max(200),
});

export const quoteSchema = z.object({
  uploadId: objectId,
  paperSize,
  color: z.boolean(),
  copies: z.number().int().min(MIN_COPIES).max(MAX_COPIES),
  duplex: z.boolean(),
  pagesMode: z.enum(["all", "custom"]),
  pageRange: z.string().max(500).optional().default(""),
});

export const createOrderSchema = quoteSchema;

export const adminLoginSchema = z.object({
  password: z.string().min(1).max(200),
});

const adminPrinterBase = z.object({
  name: z.string().trim().min(1).max(80),
  systemName: z.string().trim().min(1).max(200),
  color: z.boolean(),
  paperSize,
  duplex: z.boolean().default(true),
  rateBW: money,
  rateColor: money,
  rateDuplexExtra: money,
  paperRemaining: z.number().int().min(0).max(1_000_000),
  alertLimit: z.number().int().min(0).max(100_000),
  active: z.boolean().default(true),
});

export const adminPrinterCreateSchema = adminPrinterBase;
export const adminPrinterUpdateSchema = adminPrinterBase.partial();

export const adminPaperSchema = z.object({
  action: z.enum(["refill", "correct"]),
  count: z.number().int().min(0).max(1_000_000),
});

export const adminSettingsSchema = z.object({
  autoDeleteHours: z.union([z.literal(1), z.literal(6), z.literal(24)]),
});

export const adminRefundFlagSchema = z.object({
  refundFlagged: z.boolean(),
});

export const agentHeartbeatSchema = z.object({
  printers: z
    .array(
      z.object({
        systemName: z.string().trim().min(1).max(200),
        name: z.string().trim().min(1).max(200),
        driverName: z.string().max(300).optional().default(""),
        portName: z.string().max(300).optional().default(""),
      }),
    )
    .max(50),
  activeOrderId: z.string().regex(/^AP[A-Z0-9]{8,16}$/).nullable().optional(),
});

export const agentResultSchema = z.object({
  claimToken: z.string().regex(/^[a-f0-9]{48}$/),
  success: z.boolean(),
  message: z.string().max(500).optional().default(""),
});

export type QuotePayload = z.infer<typeof quoteSchema>;
