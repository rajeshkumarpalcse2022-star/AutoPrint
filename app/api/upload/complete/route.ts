import { ALLOWED_FORMATS, MAX_FILE_BYTES, PUBLIC_UPLOAD_EXPIRY_HOURS } from "@/lib/constants";
import {
  PdfReadError,
  countPdfPages,
  deletePrivateAsset,
  getPrivateAsset,
  getUploadFolder,
  type CloudinaryResourceType,
} from "@/lib/cloudinary";
import { dbConnect } from "@/lib/db";
import { AppError, clientIp, handleRouteError, jsonOk, readJson } from "@/lib/http";
import { Upload } from "@/lib/models/Upload";
import { rateLimit } from "@/lib/rate-limit";
import { getSessionId } from "@/lib/session";
import { uploadCompleteSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeFileName(value: string): string {
  const base = value.split(/[/\\]/).pop() ?? "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (cleaned || "file").slice(0, 200);
}

export async function POST(request: Request) {
  let assetToDelete: { publicId: string; resourceType: CloudinaryResourceType } | null = null;

  try {
    const limit = rateLimit(`upload-complete:${clientIp(request)}`, 20, 10 * 60 * 1000);
    if (!limit.allowed) {
      throw new AppError("Bahut zyada upload try hue. Thodi der baad try karo.", 429, "RATE_LIMITED");
    }

    const sessionId = await getSessionId();
    if (!sessionId) {
      throw new AppError("Session expire ho gaya. Page refresh karke dobara try karo.", 401, "NO_SESSION");
    }

    const payload = uploadCompleteSchema.parse(await readJson(request));
    const folderPrefix = `${getUploadFolder(sessionId)}/`;

    if (!payload.publicId.startsWith(folderPrefix)) {
      throw new AppError("Upload verify nahi hua.", 400, "INVALID_UPLOAD");
    }

    assetToDelete = { publicId: payload.publicId, resourceType: payload.resourceType };

    const asset = await getPrivateAsset(payload.publicId, payload.resourceType);
    if (asset.public_id !== payload.publicId || asset.type !== "private") {
      throw new AppError("Upload private nahi hai. Dobara upload karo.", 400, "INVALID_UPLOAD");
    }

    const format = String(asset.format ?? "").toLowerCase();
    const bytes = Number(asset.bytes ?? 0);

    if (!ALLOWED_FORMATS.includes(format as (typeof ALLOWED_FORMATS)[number])) {
      throw new AppError("Sirf PDF, JPG ya PNG file chalegi.", 400, "INVALID_FILE_TYPE");
    }
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_FILE_BYTES) {
      throw new AppError("File 25 MB se badi hai.", 400, "FILE_TOO_LARGE");
    }

    let totalPages = 1;
    if (format === "pdf") {
      try {
        totalPages = await countPdfPages(payload.publicId, payload.resourceType, format);
      } catch (error) {
        if (error instanceof PdfReadError) {
          throw new AppError(error.message, 400, error.code);
        }
        throw error;
      }
    }

    await dbConnect();
    const existing = await Upload.findOne({ cloudinaryPublicId: payload.publicId }).lean();
    if (existing) {
      if (existing.sessionId !== sessionId) {
        throw new AppError("Upload verify nahi hua.", 400, "INVALID_UPLOAD");
      }
      return jsonOk({
        upload: {
          uploadId: String(existing._id),
          fileName: existing.fileName,
          totalPages: existing.totalPages,
          fileFormat: existing.fileFormat,
          bytes: existing.bytes,
        },
      });
    }

    const upload = await Upload.create({
      sessionId,
      cloudinaryPublicId: payload.publicId,
      cloudinaryResourceType: payload.resourceType,
      fileFormat: format,
      fileName: safeFileName(payload.fileName),
      bytes,
      totalPages,
      used: false,
      expiresAt: new Date(Date.now() + PUBLIC_UPLOAD_EXPIRY_HOURS * 60 * 60 * 1000),
    });

    assetToDelete = null;

    return jsonOk(
      {
        upload: {
          uploadId: String(upload._id),
          fileName: upload.fileName,
          totalPages: upload.totalPages,
          fileFormat: upload.fileFormat,
          bytes: upload.bytes,
        },
      },
      201,
    );
  } catch (error) {
    if (assetToDelete) {
      await deletePrivateAsset(assetToDelete.publicId, assetToDelete.resourceType);
    }
    return handleRouteError(error);
  }
}
