export type AdminPrinter = {
  id: string;
  name: string;
  systemName: string;
  color: boolean;
  paperSize: "A4" | "A3";
  duplex: boolean;
  rateBW: number;
  rateColor: number;
  rateDuplexExtra: number;
  paperRemaining: number;
  reservedPages: number;
  alertLimit: number;
  active: boolean;
  totalPrinted: number;
  lastSeen: string | null;
  createdAt?: string;
};

export type DetectedPrinter = {
  systemName: string;
  name: string;
  driverName: string;
  portName: string;
  lastSeen: string;
};

export type AdminSettings = {
  autoDeleteHours: number;
  agentLastSeen: string | null;
  agentOnline: boolean;
  detectedPrinters: DetectedPrinter[];
  scannerConfig: { enabled: boolean; note?: string };
  razorpayConfigured: boolean;
  cloudinaryConfigured: boolean;
  paymentMode: "razorpay" | "mock";
};

export type AdminRecentOrder = {
  id: string;
  orderId: string;
  fileName: string;
  totalPages: number;
  pagesToPrint: number;
  paperSize: string;
  color: boolean;
  copies: number;
  duplex: boolean;
  printerSystemName: string;
  amount: number;
  paymentStatus: string;
  printStatus: string;
  fileDeleted: boolean;
  refundFlagged: boolean;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  completedAt: string | null;
};

export type AdminSummary = {
  ordersDone: number;
  pagesPrinted: number;
  incomePaise: number;
  failedJobs: number;
  pendingJobs: number;
  agentOnline: boolean;
  agentLastSeen: string | null;
  recentOrders: AdminRecentOrder[];
};
