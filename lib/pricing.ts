export type PriceInput = {
  pagesToPrint: number;
  copies: number;
  duplex: boolean;
  color: boolean;
  rateBW: number;
  rateColor: number;
  rateDuplexExtra: number;
};

export type PriceBreakdown = {
  ratePerPagePaise: number;
  amountPaise: number;
  amount: number;
  paperRequired: number;
};

export function calculatePaperRequired(pagesToPrint: number, copies: number, duplex: boolean): number {
  const sheetsPerCopy = duplex ? Math.ceil(pagesToPrint / 2) : pagesToPrint;
  return Math.max(1, sheetsPerCopy * copies);
}

export function calculatePrice(input: PriceInput): PriceBreakdown {
  const baseRate = input.color ? input.rateColor : input.rateBW;
  const ratePerPage = baseRate + (input.duplex ? input.rateDuplexExtra : 0);
  const ratePerPagePaise = Math.round(ratePerPage * 100);
  const amountPaise = ratePerPagePaise * input.pagesToPrint * input.copies;

  return {
    ratePerPagePaise,
    amountPaise,
    amount: Math.round(amountPaise) / 100,
    paperRequired: calculatePaperRequired(input.pagesToPrint, input.copies, input.duplex),
  };
}

export function formatINR(amount: number | null | undefined): string {
  const safeAmount = Number(amount ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
  }).format(safeAmount);
}

export function formatPaise(paise: number): string {
  return formatINR(paise / 100);
}
