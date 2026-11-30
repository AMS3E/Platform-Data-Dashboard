"use client";

import { CircleCheck, KeyRound, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConnectionStatusBadge } from "@/components/platform/status-badges";
import { useNow } from "@/hooks/use-now";
import type { AccountDetail } from "@/lib/api-types";
import { EM_DASH, formatDateTime, formatRelativeTime } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import { authorizationProblem } from "./connection-health";
import { DetailCard } from "./detail-card";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-break-word">{children}</dd>
    </>
  );
}

/** The sign-in behind the account: who, its state, when it was checked and when it ends; why to reconnect. */
export function ConnectionCard({
  detail,
  onReconnect,
  reconnecting,
}: {
  detail: AccountDetail;
  onReconnect: () => void;
  reconnecting: boolean;
}) {
  const now = useNow();
  const { account, connection } = detail;
  const meta = platformByCode(account.platform);
  const problem = authorizationProblem(detail, now);

  if (!connection) {
    return (
      <DetailCard title="Connection">
        <p className="text-[13px] text-muted-foreground">
          No sign-in: this {meta.accountNoun} is tracked from public data with {meta.name}&apos;s API key, so only public statistics are
          available and kept for a limited time. To read its full analytics, its owner connects {meta.name} and adds it.
        </p>
      </DetailCard>
    );
  }

  return (
    <DetailCard title="Connection">
      <div
        className={cn(
          "flex items-start gap-2 rounded-md border px-3 py-2 text-[13px]",
          problem
            ? problem.blocking
              ? "border-danger/30 bg-danger-soft"
              : "border-warning/30 bg-warning-soft"
            : "border-success/30 bg-success-soft",
        )}
      >
        {problem ? (
          <TriangleAlert className={cn("mt-0.5 h-4 w-4 shrink-0", problem.blocking ? "text-danger" : "text-warning")} aria-hidden="true" />
        ) : (
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
        )}
        <div className="min-w-0">
          <p className="font-medium">{problem ? problem.title : "Sign-in working"}</p>
          <p className="text-muted-foreground">
            {problem ? problem.detail : `The dashboard can read this ${meta.accountNoun} with the access granted at sign-in.`}
          </p>
          {problem && account.connectionId ? (
            <Button size="sm" variant={problem.blocking ? "default" : "secondary"} className="mt-2" onClick={onReconnect} loading={reconnecting}>
              {reconnecting ? null : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />} Reconnect {meta.signInNoun}
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-2 text-[13px]">
        <Row label="Connected user">{connection.externalUserName ?? meta.signInNoun}</Row>
        <Row label="Status">
          <ConnectionStatusBadge status={connection.status} />
        </Row>
        <Row label="Signed in">{formatDateTime(connection.connectedAt)}</Row>
        <Row label="Last authorization check">
          {connection.lastValidatedAt ? (
            <time dateTime={connection.lastValidatedAt} title={formatDateTime(connection.lastValidatedAt)}>
              {formatRelativeTime(connection.lastValidatedAt, now)}
            </time>
          ) : (
            EM_DASH
          )}
        </Row>
        <Row label="Access expires">
          {connection.authorizationExpiresAt ? (
            formatDateTime(connection.authorizationExpiresAt)
          ) : (
            <span className="text-muted-foreground">No end date reported by {meta.name}</span>
          )}
        </Row>
        <Row label="Accounts via this sign-in">{connection.accountCount}</Row>
      </dl>
    </DetailCard>
  );
}
