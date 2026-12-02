import { getShopOffsetMinutes } from "@/lib/env";

export function startOfShopDay(now = new Date()): Date {
  const offsetMs = getShopOffsetMinutes() * 60_000;
  const shifted = new Date(now.getTime() + offsetMs);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - offsetMs);
}
