import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  try {
    const text = readFileSync(resolve(root, ".env"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // .env optional if vars already in process.env
  }
}

loadEnv();

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI missing (.env mei daalo).");
  process.exit(1);
}

const printerSchema = new mongoose.Schema(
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
  { timestamps: true, collection: "printers" },
);

const Printer = mongoose.models.Printer || mongoose.model("Printer", printerSchema);

const demos = [
  {
    name: "Demo B&W Printer",
    systemName: "DEMO-BW-A4",
    color: false,
    paperSize: "A4",
    duplex: true,
    rateBW: 2,
    rateColor: 5,
    rateDuplexExtra: 0,
    paperRemaining: 1000,
    reservedPages: 0,
    alertLimit: 20,
    active: true,
    totalPrinted: 0,
    lastSeen: new Date(),
  },
  {
    name: "Demo Color Printer",
    systemName: "DEMO-COLOR-A4",
    color: true,
    paperSize: "A4",
    duplex: true,
    rateBW: 2,
    rateColor: 5,
    rateDuplexExtra: 1,
    paperRemaining: 1000,
    reservedPages: 0,
    alertLimit: 20,
    active: true,
    totalPrinted: 0,
    lastSeen: new Date(),
  },
  {
    name: "Demo A3 Printer",
    systemName: "DEMO-BW-A3",
    color: false,
    paperSize: "A3",
    duplex: true,
    rateBW: 5,
    rateColor: 10,
    rateDuplexExtra: 0,
    paperRemaining: 500,
    reservedPages: 0,
    alertLimit: 10,
    active: true,
    totalPrinted: 0,
    lastSeen: new Date(),
  },
];

async function main() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log("Connected to MongoDB.");

  for (const demo of demos) {
    const result = await Printer.updateOne(
      { systemName: demo.systemName },
      { $setOnInsert: demo },
      { upsert: true },
    );
    if (result.upsertedCount > 0) {
      console.log(`Seeded: ${demo.name} (${demo.systemName})`);
    } else {
      console.log(`Already exists: ${demo.systemName} (skipped)`);
    }
  }

  const count = await Printer.countDocuments({ active: true });
  console.log(`Done. Active printers: ${count}`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
