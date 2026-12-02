import { getSettings } from "@/lib/models/Settings";

export async function getAutoDeleteHours(): Promise<number> {
  const settings = await getSettings();
  return settings?.autoDeleteHours ?? 24;
}
