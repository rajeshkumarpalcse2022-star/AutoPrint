import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const source = path.join(process.cwd(), "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
const destinationDir = path.join(process.cwd(), "public");
const destination = path.join(destinationDir, "pdf.worker.min.mjs");

if (!existsSync(source)) {
  console.warn("[postinstall] pdfjs-dist worker not found. Run npm install first.");
  process.exit(0);
}

await mkdir(destinationDir, { recursive: true });
await copyFile(source, destination);
console.log("[postinstall] Copied PDF.js worker to public/pdf.worker.min.mjs");
