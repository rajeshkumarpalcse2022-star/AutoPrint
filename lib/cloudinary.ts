import { v2 as cloudinary } from "cloudinary";
import { PDFDocument } from "pdf-lib";
import { ALLOWED_FORMATS, MAX_FILE_BYTES, MAX_PAGES } from "@/lib/constants";
import { getCloudinaryConfig } from "@/lib/env";

export type CloudinaryResourceType = "image" | "raw";

type CloudinaryAsset = {
  public_id: string;
  resource_type: CloudinaryResourceType;
  type: string;
  format: string;
  bytes: number;
};

export class PdfReadError extends Error {
  code: "PDF_DELIVERY_DISABLED" | "PDF_ENCRYPTED" | "PDF_INVALID" | "PDF_TOO_LARGE";

  constructor(code: PdfReadError["code"], message: string) {
    super(message);
    this.name = "PdfReadError";
    this.code = code;
  }
}

function configure() {
  const config = getCloudinaryConfig();
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });
  return config;
}

export function getUploadFolder(sessionId: string): string {
  const config = configure();
  return `${config.folder}/${sessionId}`;
}

export function createUploadSignature(sessionId: string) {
  const config = configure();
  const folder = getUploadFolder(sessionId);
  const timestamp = Math.floor(Date.now() / 1000);
  const allowedFormats = ALLOWED_FORMATS.join(",");
  const paramsToSign = {
    folder,
    timestamp,
    type: "private",
    allowed_formats: allowedFormats,
  };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, config.apiSecret);

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    folder,
    timestamp,
    signature,
    type: "private" as const,
    allowedFormats,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/auto/upload`,
  };
}

export async function getPrivateAsset(
  publicId: string,
  resourceType: CloudinaryResourceType,
): Promise<CloudinaryAsset> {
  configure();
  const asset = (await cloudinary.api.resource(publicId, {
    resource_type: resourceType,
    type: "private",
  })) as CloudinaryAsset;

  return asset;
}

export function getSignedDownloadUrl(
  publicId: string,
  resourceType: CloudinaryResourceType,
  format: string,
  ttlSeconds = 600,
): string {
  configure();
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: resourceType,
    type: "private",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
}

export async function listOldPrivateAssets(
  olderThan: Date,
  maxPerType = 100,
): Promise<Array<{ publicId: string; resourceType: CloudinaryResourceType; createdAt: Date }>> {
  const config = configure();
  const assets: Array<{
    publicId: string;
    resourceType: CloudinaryResourceType;
    createdAt: Date;
  }> = [];

  for (const resourceType of ["image", "raw"] as const) {
    try {
      const result = (await cloudinary.api.resources({
        type: "private",
        resource_type: resourceType,
        prefix: `${config.folder}/`,
        max_results: maxPerType,
        direction: "asc",
      })) as {
        resources?: Array<{ public_id: string; created_at: string }>;
      };

      for (const resource of result.resources ?? []) {
        const createdAt = new Date(resource.created_at);
        if (Number.isFinite(createdAt.getTime()) && createdAt < olderThan) {
          assets.push({
            publicId: resource.public_id,
            resourceType,
            createdAt,
          });
        }
      }
    } catch (error) {
      console.warn(
        "[autoprint] Cloudinary asset list failed:",
        error instanceof Error ? error.message : "unknown error",
      );
    }
  }

  return assets;
}

export async function deletePrivateAsset(
  publicId: string,
  resourceType: CloudinaryResourceType,
): Promise<boolean> {
  configure();
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: "private",
      invalidate: true,
    });
    return result?.result === "ok" || result?.result === "not found";
  } catch (error) {
    console.warn(
      "[autoprint] Cloudinary delete failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return false;
  }
}

export async function countPdfPages(
  publicId: string,
  resourceType: CloudinaryResourceType,
  format: string,
): Promise<number> {
  const signedUrl = getSignedDownloadUrl(publicId, resourceType, format, 300);
  const response = await fetch(signedUrl, { cache: "no-store" });

  if (!response.ok) {
    throw new PdfReadError(
      "PDF_DELIVERY_DISABLED",
      "PDF file read nahi ho payi. Cloudinary me PDF delivery setting check karo.",
    );
  }

  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new PdfReadError("PDF_TOO_LARGE", "File 25 MB se badi hai.");
  }

  try {
    const pdf = await PDFDocument.load(bytes, {
      updateMetadata: false,
    });
    const pageCount = pdf.getPageCount();
    if (pageCount < 1) {
      throw new PdfReadError("PDF_INVALID", "Is PDF me koi page nahi mila.");
    }
    if (pageCount > MAX_PAGES) {
      throw new PdfReadError(
        "PDF_TOO_LARGE",
        `Ek baar me maximum ${MAX_PAGES} pages print ho sakte hain.`,
      );
    }
    return pageCount;
  } catch (error) {
    if (error instanceof PdfReadError) throw error;
    throw new PdfReadError(
      "PDF_ENCRYPTED",
      "PDF password-protected ya kharab lag rahi hai. Dusri PDF try karo.",
    );
  }
}
