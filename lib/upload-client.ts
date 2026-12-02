import { apiRequest, ApiClientError } from "@/lib/client-api";
import { ALLOWED_FORMATS, MAX_FILE_BYTES } from "@/lib/constants";

export type UploadedFileInfo = {
  uploadId: string;
  fileName: string;
  totalPages: number;
  fileFormat: string;
  bytes: number;
};

type SignResponse = {
  upload: {
    cloudName: string;
    apiKey: string;
    folder: string;
    timestamp: number;
    signature: string;
    type: string;
    allowedFormats: string;
    uploadUrl: string;
  };
};

type CloudinaryResponse = {
  public_id?: string;
  resource_type?: "image" | "raw";
  format?: string;
  error?: { message?: string };
};

export function validateSelectedFile(file: File): void {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_FORMATS.includes(extension as (typeof ALLOWED_FORMATS)[number])) {
    throw new ApiClientError("Only PDF, JPG or PNG files are supported.", "INVALID_FILE_TYPE");
  }
  if (file.size <= 0) {
    throw new ApiClientError("Empty file", "INVALID_FILE");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ApiClientError("File is larger than 25 MB.", "FILE_TOO_LARGE");
  }
}

function uploadToCloudinary(
  file: File,
  sign: SignResponse["upload"],
  onProgress: (percent: number) => void,
): Promise<CloudinaryResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sign.uploadUrl);
    xhr.responseType = "json";

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onerror = () => reject(new ApiClientError("Upload failed", "UPLOAD_FAILED"));
    xhr.onload = () => {
      const response = xhr.response as CloudinaryResponse | null;
      if (xhr.status >= 200 && xhr.status < 300 && response?.public_id) {
        resolve(response);
        return;
      }
      reject(
        new ApiClientError(
          response?.error?.message ?? "Upload failed",
          "UPLOAD_FAILED",
          xhr.status,
        ),
      );
    };

    const form = new FormData();
    form.append("api_key", sign.apiKey);
    form.append("timestamp", String(sign.timestamp));
    form.append("signature", sign.signature);
    form.append("folder", sign.folder);
    form.append("type", sign.type);
    form.append("allowed_formats", sign.allowedFormats);
    form.append("file", file);
    xhr.send(form);
  });
}

export async function uploadFile(
  file: File,
  onProgress: (percent: number) => void,
): Promise<UploadedFileInfo> {
  validateSelectedFile(file);

  const signResponse = await apiRequest<SignResponse>("/api/upload", { method: "POST" });
  const cloudinary = await uploadToCloudinary(file, signResponse.upload, onProgress);

  if (!cloudinary.public_id || !cloudinary.resource_type) {
    throw new ApiClientError("Upload failed", "UPLOAD_FAILED");
  }

  const complete = await apiRequest<{ upload: UploadedFileInfo }>("/api/upload/complete", {
    method: "POST",
    json: {
      publicId: cloudinary.public_id,
      resourceType: cloudinary.resource_type,
      fileName: file.name,
    },
  });

  return complete.upload;
}
