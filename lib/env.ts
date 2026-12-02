function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value.trim();
}

function optional(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

export function getMongoUri() {
  return required("MONGODB_URI");
}

export function getCloudinaryConfig() {
  return {
    cloudName: required("CLOUDINARY_CLOUD_NAME"),
    apiKey: required("CLOUDINARY_API_KEY"),
    apiSecret: required("CLOUDINARY_API_SECRET"),
    folder: optional("CLOUDINARY_FOLDER", "autoprint").replace(/^\/+|\/+$/g, ""),
  };
}

export function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

export function getRazorpayConfig() {
  return {
    keyId: required("RAZORPAY_KEY_ID"),
    keySecret: required("RAZORPAY_KEY_SECRET"),
    webhookSecret: required("RAZORPAY_WEBHOOK_SECRET"),
    currency: "INR",
  };
}

export function isRazorpayConfigured() {
  return Boolean(
    process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET &&
      process.env.RAZORPAY_WEBHOOK_SECRET,
  );
}

export function getAgentApiKey() {
  return required("AGENT_API_KEY");
}

export function getAdminPasswordHash() {
  return required("ADMIN_PASSWORD_HASH");
}

export function getAdminSessionSecret() {
  return required("ADMIN_SESSION_SECRET");
}

export function getCronSecret() {
  return required("CRON_SECRET");
}

export function getShopOffsetMinutes() {
  const parsed = Number(process.env.SHOP_TIMEZONE_OFFSET_MINUTES ?? "330");
  return Number.isFinite(parsed) ? parsed : 330;
}

export function getAppName() {
  return optional("NEXT_PUBLIC_APP_NAME", "AutoPrint");
}
