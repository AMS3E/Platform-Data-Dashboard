import type {
  AccessMode,
  AccountStatus,
  ConnectionStatus,
  IntegrationHealth,
  SyncStatus,
} from "@/lib/api-types";
import { Badge } from "@/components/ui/badge";
import { StatusPill, type StatusKind } from "@/components/ui/status-pill";

/** Every backend status mapped onto the shared status vocabulary (StatusPill). */
const CONNECTION: Record<ConnectionStatus, { label: string; kind: StatusKind }> = {
  ACTIVE: { label: "Connected", kind: "connected" },
  EXPIRED: { label: "Expired", kind: "expired" },
  REVOKED: { label: "Access revoked", kind: "error" },
  INSUFFICIENT_SCOPE: { label: "Missing permissions", kind: "attention" },
  ERROR: { label: "Error", kind: "error" },
  DISCONNECTED: { label: "Disconnected", kind: "disconnected" },
};

const ACCOUNT: Record<AccountStatus, { label: string; kind: StatusKind }> = {
  ACTIVE: { label: "Active", kind: "connected" },
  PAUSED: { label: "Paused", kind: "paused" },
  NEEDS_REAUTH: { label: "Needs reconnect", kind: "expired" },
  PERMISSION_MISSING: { label: "Permission missing", kind: "attention" },
  SYNC_FAILING: { label: "Sync failing", kind: "error" },
  REMOVED: { label: "Removed", kind: "disconnected" },
};

const HEALTH: Record<IntegrationHealth, { label: string; kind: StatusKind }> = {
  NOT_CONNECTED: { label: "Not connected", kind: "disconnected" },
  HEALTHY: { label: "Working", kind: "connected" },
  ATTENTION_REQUIRED: { label: "Needs attention", kind: "attention" },
};

const SYNC: Record<SyncStatus, { label: string; kind: StatusKind }> = {
  QUEUED: { label: "Queued", kind: "queued" },
  RUNNING: { label: "Running", kind: "syncing" },
  SUCCEEDED: { label: "Succeeded", kind: "connected" },
  PARTIAL: { label: "Partial", kind: "partial" },
  FAILED: { label: "Failed", kind: "error" },
  CANCELLED: { label: "Cancelled", kind: "disconnected" },
};

export function accountStatusKind(status: AccountStatus): StatusKind {
  return ACCOUNT[status].kind;
}

/** `prefix` names what the status is about when two statuses sit side by side ("Sign-in: Connected"). */
export function ConnectionStatusBadge({ status, prefix }: { status: ConnectionStatus; prefix?: string }) {
  const s = CONNECTION[status];
  return <StatusPill kind={s.kind} label={prefix ? `${prefix}: ${s.label}` : s.label} />;
}

export function AccountStatusBadge({ status, prefix }: { status: AccountStatus; prefix?: string }) {
  const s = ACCOUNT[status];
  return <StatusPill kind={s.kind} label={prefix ? `${prefix}: ${s.label}` : s.label} />;
}

export function IntegrationHealthBadge({ health }: { health: IntegrationHealth }) {
  const s = HEALTH[health];
  return <StatusPill kind={s.kind} label={s.label} />;
}

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  const s = SYNC[status];
  return <StatusPill kind={s.kind} label={s.label} />;
}

export function AccessModeBadge({ mode }: { mode: AccessMode }) {
  return mode === "PUBLIC" ? (
    <Badge variant="info" title="Public data via API key; stored for at most 30 days">
      Public data
    </Badge>
  ) : (
    <Badge variant="secondary" title="Authorized by the account owner">
      Authorized
    </Badge>
  );
}
