import { MAX_PAGES } from "@/lib/constants";

export type PageParseError = "empty" | "format" | "out_of_range" | "too_many";

export type PageParseResult =
  | { ok: true; pages: number[] }
  | { ok: false; reason: PageParseError };

export function parsePageList(input: string, totalPages: number): PageParseResult {
  const value = input.trim();
  if (!value) return { ok: false, reason: "empty" };
  if (value.length > 500) return { ok: false, reason: "format" };

  const pages = new Set<number>();
  const parts = value.split(",");

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) {
      return { ok: false, reason: "format" };
    }

    const match = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(part);
    if (!match) return { ok: false, reason: "format" };

    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;

    if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
      return { ok: false, reason: "out_of_range" };
    }
    if (start > end) return { ok: false, reason: "format" };

    for (let page = start; page <= end; page += 1) {
      pages.add(page);
      if (pages.size > MAX_PAGES) return { ok: false, reason: "too_many" };
    }
  }

  if (pages.size === 0) return { ok: false, reason: "empty" };

  return { ok: true, pages: Array.from(pages).sort((a, b) => a - b) };
}

export function pageListToRange(pages: number[]): string {
  if (pages.length === 0) return "";
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let previous = sorted[0];

  for (let index = 1; index <= sorted.length; index += 1) {
    const current = sorted[index];
    if (current === previous + 1) {
      previous = current;
      continue;
    }
    ranges.push(start === previous ? `${start}` : `${start}-${previous}`);
    start = current;
    previous = current;
  }

  return ranges.join(",");
}
