import "dotenv/config";
import { execFile, spawn } from "node:child_process";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PDFDocument } from "pdf-lib";

const execFileAsync = promisify(execFile);

const API_BASE_URL = (process.env.API_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const AGENT_API_KEY = process.env.AGENT_API_KEY?.trim() ?? "";
const SUMATRA_PATH = process.env.SUMATRA_PATH?.trim() ?? "";
const POLL_INTERVAL_MS = Math.max(2000, Number(process.env.POLL_INTERVAL_MS ?? 3000) || 3000);
const TEMP_DIR = process.env.TEMP_DIR?.trim() || path.join(os.tmpdir(), "autoprint-agent");

type DetectedPrinter = {
  systemName: string;
  name: string;
  driverName: string;
  portName: string;
};

type PrintJob = {
  orderId: string;
  claimToken: string;
  fileName: string;
  fileFormat: string;
  resourceType: "image" | "raw";
  signedUrl: string;
  paperSize: "A4" | "A3";
  color: boolean;
  copies: number;
  duplex: boolean;
  pagesToPrint: number;
  pageList: number[];
  pageRange: string;
  printerSystemName: string;
  amount: number;
};

const PAPER_POINTS = {
  A4: [595.28, 841.89] as const,
  A3: [841.89, 1190.55] as const,
};

let shuttingDown = false;
let heartbeatBusy = false;
let cachedPrinters: DetectedPrinter[] = [];
let activeOrderId: string | null = null;

function log(message: string) {
  const timestamp = new Date().toISOString().slice(11, 19);
  console.log(`[${timestamp}] ${message}`);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function api<T>(pathname: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${pathname}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": AGENT_API_KEY,
      ...(init?.headers ?? {}),
    },
    signal: init?.signal ?? AbortSignal.timeout(20_000),
    cache: "no-store",
  });

  if (!response.ok) {
    let detail = "";
    try {
      const body = (await response.json()) as { error?: string };
      detail = body.error ?? "";
    } catch {
      detail = "";
    }
    throw new Error(`${pathname} failed (${response.status})${detail ? `: ${detail}` : ""}`);
  }

  return (await response.json()) as T;
}

async function detectPrinters(): Promise<DetectedPrinter[]> {
  if (process.platform !== "win32") return [];

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "[Console]::OutputEncoding=[Text.UTF8Encoding]::UTF8; Get-Printer | Select-Object Name,DriverName,PortName | ConvertTo-Json -Compress",
      ],
      { timeout: 20_000, windowsHide: true, maxBuffer: 1024 * 1024 },
    );

    if (!stdout.trim()) return [];
    const parsed = JSON.parse(stdout) as
      | { Name?: string; DriverName?: string; PortName?: string }
      | Array<{ Name?: string; DriverName?: string; PortName?: string }>;
    const list = Array.isArray(parsed) ? parsed : [parsed];

    return list
      .filter((printer) => Boolean(printer.Name))
      .map((printer) => ({
        systemName: String(printer.Name),
        name: String(printer.Name),
        driverName: String(printer.DriverName ?? ""),
        portName: String(printer.PortName ?? ""),
      }));
  } catch (error) {
    log(`Printer detection failed: ${error instanceof Error ? error.message : "unknown"}`);
    return cachedPrinters;
  }
}

async function sendHeartbeat(forceRefresh = false) {
  if (heartbeatBusy || shuttingDown) return;
  heartbeatBusy = true;
  try {
    if (forceRefresh || cachedPrinters.length === 0) {
      cachedPrinters = await detectPrinters();
    }
    await api("/api/agent/heartbeat", {
      method: "POST",
      body: JSON.stringify({ printers: cachedPrinters, activeOrderId }),
    });
  } catch (error) {
    log(`Heartbeat failed: ${error instanceof Error ? error.message : "unknown"}`);
  } finally {
    heartbeatBusy = false;
  }
}

function safeExtension(job: PrintJob): string {
  const format = job.fileFormat.toLowerCase();
  if (format === "pdf") return "pdf";
  if (format === "png") return "png";
  return "jpg";
}

async function downloadFile(job: PrintJob): Promise<string> {
  await mkdir(TEMP_DIR, { recursive: true });
  const extension = safeExtension(job);
  const filePath = path.join(TEMP_DIR, `${job.orderId}.${extension}`);

  const response = await fetch(job.signedUrl, {
    signal: AbortSignal.timeout(60_000),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength === 0) throw new Error("Downloaded file is empty");
  await writeFile(filePath, bytes);
  return filePath;
}

async function imageToPdf(inputPath: string, extension: string, paperSize: "A4" | "A3"): Promise<string> {
  const bytes = await readFile(inputPath);
  const document = await PDFDocument.create();
  const image = extension === "png" ? await document.embedPng(bytes) : await document.embedJpg(bytes);
  const [pageWidth, pageHeight] = PAPER_POINTS[paperSize];
  const margin = 18;
  const page = document.addPage([pageWidth, pageHeight]);
  const scale = Math.min(
    (pageWidth - margin * 2) / image.width,
    (pageHeight - margin * 2) / image.height,
  );
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  });

  const output = inputPath.replace(/\.(png|jpg|jpeg)$/i, ".print.pdf");
  const pdfBytes = await document.save();
  await writeFile(output, pdfBytes);
  return output;
}

function buildPrintSettings(job: PrintJob): string {
  const settings = [
    job.pageRange || "1",
    ...(job.copies > 1 ? [`${job.copies}x`] : []),
    job.duplex ? "duplexlong" : "simplex",
    job.paperSize === "A3" ? "paper=A3" : "paper=A4",
    job.color ? "color" : "monochrome",
    "fit",
    "ignore-pdf-print-settings",
  ];
  return settings.join(",");
}

async function runSumatra(job: PrintJob, filePath: string): Promise<void> {
  if (!SUMATRA_PATH) throw new Error("SUMATRA_PATH is not set");

  const settings = buildPrintSettings(job);
  log(`Sending ${job.orderId} to "${job.printerSystemName}" (${settings})`);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      SUMATRA_PATH,
      [
        "-print-to",
        job.printerSystemName,
        "-print-settings",
        settings,
        "-silent",
        filePath,
      ],
      { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] },
    );

    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString().slice(0, 1000);
    });

    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Printer timed out"));
    }, 5 * 60 * 1000);

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr.trim() || `SumatraPDF exited with code ${code}`));
      }
    });
  });
}

async function reportResult(job: PrintJob, success: boolean, message: string) {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await api(`/api/agent/jobs/${job.orderId}/result`, {
        method: "POST",
        body: JSON.stringify({
          claimToken: job.claimToken,
          success,
          message: message.slice(0, 500),
        }),
      });
      return;
    } catch (error) {
      lastError = error;
      log(`Result upload attempt ${attempt} failed for ${job.orderId}`);
      await sleep(attempt * 2000);
    }
  }

  log(
    `Could not report result for ${job.orderId}: ${
      lastError instanceof Error ? lastError.message : "unknown"
    }`,
  );
}

async function processJob(job: PrintJob) {
  let filePath: string | null = null;
  let printPath: string | null = null;
  activeOrderId = job.orderId;

  try {
    filePath = await downloadFile(job);
    await stat(filePath);

    printPath = job.fileFormat === "pdf" ? filePath : await imageToPdf(filePath, safeExtension(job), job.paperSize);
    await runSumatra(job, printPath);
    log(`Printed ${job.orderId}`);
    await reportResult(job, true, "");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown printer error";
    log(`Failed ${job.orderId}: ${message}`);
    await reportResult(job, false, message);
  } finally {
    if (printPath && printPath !== filePath) {
      await rm(printPath, { force: true }).catch(() => undefined);
    }
    if (filePath) {
      await rm(filePath, { force: true }).catch(() => undefined);
    }
    activeOrderId = null;
  }
}

async function pollLoop() {
  while (!shuttingDown) {
    try {
      const response = await api<{ job: PrintJob | null }>("/api/agent/jobs");
      if (response.job) {
        await processJob(response.job);
      } else {
        await sleep(POLL_INTERVAL_MS);
      }
    } catch (error) {
      log(`Poll failed: ${error instanceof Error ? error.message : "unknown"}`);
      await sleep(Math.max(POLL_INTERVAL_MS, 5000));
    }
  }
}

async function main() {
  if (process.platform !== "win32") {
    console.error("AutoPrint Agent only runs on Windows.");
    process.exit(1);
  }
  if (!AGENT_API_KEY) {
    console.error("AGENT_API_KEY is required in agent/.env");
    process.exit(1);
  }
  if (!SUMATRA_PATH) {
    console.error("SUMATRA_PATH is required in agent/.env");
    process.exit(1);
  }
  if (!API_BASE_URL.startsWith("http")) {
    console.error("API_BASE_URL must be a valid URL");
    process.exit(1);
  }

  log(`AutoPrint Agent starting · ${API_BASE_URL}`);
  cachedPrinters = await detectPrinters();
  log(`Detected ${cachedPrinters.length} Windows printer(s)`);
  cachedPrinters.forEach((printer) => log(`  - ${printer.name}`));

  await sendHeartbeat(false);
  const heartbeatTimer = setInterval(() => void sendHeartbeat(false), 10_000);
  const refreshTimer = setInterval(() => void sendHeartbeat(true), 60_000);

  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(heartbeatTimer);
    clearInterval(refreshTimer);
    log("Shutting down...");
    setTimeout(() => process.exit(0), 500);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await pollLoop();
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
