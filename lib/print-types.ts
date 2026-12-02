export type Availability = {
  paperSizes: Array<"A4" | "A3">;
  blackWhite: boolean;
  color: boolean;
  duplex: boolean;
};

export type PrintOptions = {
  paperSize: "A4" | "A3";
  color: boolean;
  copies: number;
  duplex: boolean;
  pagesMode: "all" | "custom";
  pageRange: string;
};

export type Quote = {
  pagesToPrint: number;
  pageList: number[];
  paperRequired: number;
  ratePerPagePaise: number;
  amountPaise: number;
  amount: number;
  minPayable: boolean;
};

export type CheckoutConfig = {
  mode: "razorpay" | "mock";
  key: string;
  orderId: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: Record<string, string>;
  themeColor: string;
};

export type CreatedOrder = {
  orderId: string;
  amount: number;
  amountPaise: number;
  pagesToPrint: number;
  paperSize: "A4" | "A3";
  color: boolean;
  copies: number;
  duplex: boolean;
};

export type CustomerOrder = {
  orderId: string;
  fileName: string;
  totalPages: number;
  pagesToPrint: number;
  pageList: number[];
  paperSize: string;
  color: boolean;
  copies: number;
  duplex: boolean;
  amount: number;
  amountPaise: number;
  paymentStatus: "pending" | "paid" | "failed";
  printStatus: "queued" | "printing" | "done" | "failed";
  fileDeleted: boolean;
  refundFlagged: boolean;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  canDeleteFile: boolean;
};
