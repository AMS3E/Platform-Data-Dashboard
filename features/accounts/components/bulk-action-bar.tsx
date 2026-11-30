"use client";

import { RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown while accounts are selected; stays in view at the bottom of the list while scrolling. */
export function BulkActionBar({
  count,
  onSync,
  onClear,
  syncing,
}: {
  count: number;
  onSync: () => void;
  onClear: () => void;
  syncing: boolean;
}) {
  if (count === 0) return null;
  return (
    <div
      role="region"
      aria-label="Actions for selected accounts"
      className="sticky bottom-4 z-20 mx-auto flex w-full max-w-xl items-center gap-2 rounded-lg border border-border-strong bg-surface-raised px-3 py-2 shadow-popover"
    >
      <span className="text-[13px] font-medium tabular-nums">
        {count} selected
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        <Button size="sm" onClick={onSync} loading={syncing}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Sync selected
        </Button>
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
        </Button>
      </div>
    </div>
  );
}
