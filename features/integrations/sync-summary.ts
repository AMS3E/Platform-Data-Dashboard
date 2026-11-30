import type { BulkSyncResult } from "@/lib/api-types";
import { countAccounts, type PlatformMeta } from "@/lib/platforms";

export interface SyncSummary {
  variant: "success" | "info" | "warning";
  text: string;
}

/** "Sync queued for 2 channels; 1 already running; 1 needs reconnecting." */
export function describeBulkSync(result: BulkSyncResult, meta: PlatformMeta): SyncSummary {
  if (result.requested === 0) {
    return { variant: "info", text: `There are no ${meta.accountNounPlural} to sync yet.` };
  }
  const parts: string[] = [];
  if (result.queued > 0) parts.push(`Sync queued for ${countAccounts(meta, result.queued)}`);
  if (result.alreadyRunning > 0) {
    parts.push(`${countAccounts(meta, result.alreadyRunning)} already syncing`);
  }
  if (result.needsReauthorization > 0) {
    parts.push(`${countAccounts(meta, result.needsReauthorization)} must be reconnected first`);
  }
  const text = `${parts.join("; ")}.`;
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  if (result.needsReauthorization > 0) return { variant: "warning", text: sentence };
  return { variant: result.queued > 0 ? "success" : "info", text: sentence };
}
