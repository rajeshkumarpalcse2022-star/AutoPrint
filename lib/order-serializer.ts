type OrderLike = {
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
  paymentStatus: string;
  printStatus: string;
  fileDeleted: boolean;
  refundFlagged: boolean;
  failureReason?: string | null;
  paidAt?: Date | null;
  createdAt?: Date | null;
  completedAt?: Date | null;
  expiresAt?: Date | null;
};

export function serializeCustomerOrder(order: OrderLike) {
  const canDeleteFile =
    !order.fileDeleted && ["done", "failed"].includes(order.printStatus) && order.paymentStatus !== "pending";

  return {
    orderId: order.orderId,
    fileName: order.fileName,
    totalPages: order.totalPages,
    pagesToPrint: order.pagesToPrint,
    pageList: order.pageList,
    paperSize: order.paperSize,
    color: order.color,
    copies: order.copies,
    duplex: order.duplex,
    amount: order.amount,
    amountPaise: order.amountPaise,
    paymentStatus: order.paymentStatus,
    printStatus: order.printStatus,
    fileDeleted: order.fileDeleted,
    refundFlagged: order.refundFlagged,
    failureReason: order.failureReason ?? null,
    paidAt: order.paidAt ?? null,
    createdAt: order.createdAt ?? null,
    completedAt: order.completedAt ?? null,
    expiresAt: order.expiresAt ?? null,
    canDeleteFile,
  };
}

export function serializeAdminOrder(order: Record<string, unknown>) {
  return {
    id: String(order._id ?? ""),
    orderId: order.orderId,
    fileName: order.fileName,
    totalPages: order.totalPages,
    pagesToPrint: order.pagesToPrint,
    paperSize: order.paperSize,
    color: order.color,
    copies: order.copies,
    duplex: order.duplex,
    printerSystemName: order.printerSystemName,
    amount: order.amount,
    paymentStatus: order.paymentStatus,
    printStatus: order.printStatus,
    fileDeleted: order.fileDeleted,
    refundFlagged: order.refundFlagged,
    failureReason: order.failureReason ?? null,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    completedAt: order.completedAt,
  };
}
