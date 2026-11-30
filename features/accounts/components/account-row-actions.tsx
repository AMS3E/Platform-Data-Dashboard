"use client";

import Link from "next/link";
import { useRef } from "react";
import { BarChart3, EllipsisVertical, Info, KeyRound, RefreshCw, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Account } from "@/lib/api-types";
import { platformByCode } from "@/lib/platforms";
import { RECONNECT_STATUSES } from "../account-filters";

/** Part of the details drawer to show first. */
export type DetailsSection = "overview" | "permissions";

export interface RowActionHandlers {
  onDetails: (account: Account, section?: DetailsSection) => void;
  onSync: (account: Account) => void;
  onReconnect: (account: Account) => void;
  onRemove: (account: Account) => void;
  /** Account id whose sync is being queued, and connection id whose reconnect is starting. */
  syncingId: string | null;
  reconnectingConnectionId: string | null;
}

/** The action that fixes or refreshes this account, shown inline; everything else is in the menu. */
function primaryAction(account: Account): "reconnect" | "retry" | "sync" | null {
  if (RECONNECT_STATUSES.has(account.status)) return account.connectionId ? "reconnect" : null;
  if (account.status === "SYNC_FAILING") return "retry";
  if (account.status === "PAUSED") return null;
  return "sync";
}

export function AccountRowActions({ account, handlers }: { account: Account; handlers: RowActionHandlers }) {
  // Items that open a drawer or dialog run once the menu has closed and returned focus to its trigger: opened any
  // earlier, the closing menu takes focus with it (it ends on <body>) and the overlay can't return it afterwards.
  const afterClose = useRef<(() => void) | null>(null);
  const meta = platformByCode(account.platform);
  const primary = primaryAction(account);
  const canSync = account.status !== "PAUSED" && !RECONNECT_STATUSES.has(account.status);
  const syncing = handlers.syncingId === account.id;
  const reconnecting = !!account.connectionId && handlers.reconnectingConnectionId === account.connectionId;

  return (
    <div className="flex items-center justify-end gap-1">
      {primary === "reconnect" ? (
        <Button variant="secondary" size="xs" onClick={() => handlers.onReconnect(account)} loading={reconnecting} aria-label={`Reconnect ${account.displayName}`} title="Reconnect">
          <KeyRound className="h-3 w-3" aria-hidden="true" /> <span className="hidden lg:inline">Reconnect</span>
        </Button>
      ) : primary === "retry" ? (
        <Button variant="secondary" size="xs" onClick={() => handlers.onSync(account)} loading={syncing} aria-label={`Retry syncing ${account.displayName}`} title="Retry sync">
          <RotateCcw className="h-3 w-3" aria-hidden="true" /> <span className="hidden lg:inline">Retry</span>
        </Button>
      ) : primary === "sync" ? (
        <Button variant="ghost" size="icon-xs" onClick={() => handlers.onSync(account)} loading={syncing} aria-label={`Sync ${account.displayName} now`} title="Sync now">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      ) : null}

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={`More actions for ${account.displayName}`}>
            <EllipsisVertical className="h-4 w-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={() => {
            const run = afterClose.current;
            afterClose.current = null;
            // After this handler the menu focuses its trigger; the overlay opens right after that.
            if (run) setTimeout(run, 0);
          }}
        >
          <DropdownMenuLabel className="truncate text-xs text-muted-foreground">{account.displayName}</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => {
              afterClose.current = () => handlers.onDetails(account);
            }}
          >
            <Info aria-hidden="true" /> View details
          </DropdownMenuItem>
          {account.accessMode === "AUTHORIZED" ? (
            <DropdownMenuItem
              onSelect={() => {
                afterClose.current = () => handlers.onDetails(account, "permissions");
              }}
            >
              <ShieldCheck aria-hidden="true" /> Manage permissions
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href={`/analytics/${meta.slug}/${account.id}`}>
              <BarChart3 aria-hidden="true" /> Open analytics
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!canSync || syncing} onSelect={() => handlers.onSync(account)}>
            {account.status === "SYNC_FAILING" ? <RotateCcw aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
            {account.status === "SYNC_FAILING" ? "Retry sync" : "Sync now"}
          </DropdownMenuItem>
          {account.connectionId ? (
            <DropdownMenuItem disabled={reconnecting} onSelect={() => handlers.onReconnect(account)}>
              <KeyRound aria-hidden="true" /> Reconnect {meta.signInNoun}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              afterClose.current = () => handlers.onRemove(account);
            }}
          >
            <Trash2 aria-hidden="true" /> Remove…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
