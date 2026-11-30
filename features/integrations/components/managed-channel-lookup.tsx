"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/form-controls";
import { Input } from "@/components/ui/input";
import { AccountAvatar } from "@/components/platform/account-avatar";
import type { AccountSelectionResult } from "@/lib/api-types";
import { formatCompact, formatInteger } from "@/lib/format";
import { errorMessage } from "@/lib/problem";
import { useLazyLookupChannelQuery, useSelectAccountsMutation } from "../api/integrations-api";

/**
 * Google lists only the channel a sign-in owns. A channel the Google account manages in YouTube Studio (for example a
 * Brand Account channel) is found by its address instead: the backend resolves it and asks YouTube, with this
 * sign-in's token, whether its analytics can be read. Then it is added in one step with full YouTube Analytics.
 */
export function ManagedChannelLookup({ connectionId }: { connectionId: string }) {
  const [value, setValue] = useState("");
  const [lookup, found] = useLazyLookupChannelQuery();
  const [selectAccounts, selectState] = useSelectAccountsMutation();
  const [result, setResult] = useState<AccountSelectionResult | null>(null);
  const [empty, setEmpty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Arriving from "Add a channel you manage" (…/select#add-managed-channel): scroll here and focus the field.
  useEffect(() => {
    if (window.location.hash === "#add-managed-channel") {
      inputRef.current?.scrollIntoView({ block: "center" });
      inputRef.current?.focus();
    }
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    const channel = value.trim();
    setEmpty(channel === "");
    if (channel) await lookup({ connectionId, channel });
  }

  async function onAdd(externalAccountId: string) {
    try {
      const response = await selectAccounts({ connectionId, body: { externalAccountIds: [externalAccountId] } }).unwrap();
      setResult(response.results[0] ?? null);
    } catch {
      /* shown below */
    }
  }

  const channel = found.isSuccess && !found.isFetching ? found.data : null;
  const managed = channel?.availablePermissions.includes("channel-manager") ?? false;
  const accountId = result?.accountId ?? channel?.accountId ?? null;

  return (
    <Card id="add-managed-channel" className="mb-4 scroll-mt-20">
      <CardHeader>
        <CardTitle>Add a channel you manage</CardTitle>
        <CardDescription>
          Google lists only the channel this Google account owns. For a channel you manage in YouTube Studio, such as a Brand
          Account channel, enter its @handle or link. The dashboard asks YouTube whether this sign-in can read its analytics.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Channel @handle or link" error={empty ? "Enter the channel's @handle or link." : undefined} className="flex-1">
            {(p) => (
              <Input
                {...p}
                name="channel"
                ref={inputRef}
                placeholder="@AMSInfotainment or https://www.youtube.com/@AMSInfotainment"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="secondary" loading={found.isFetching}>
            Check access
          </Button>
        </form>

        <div aria-live="polite" className="mt-3 flex flex-col gap-3">
          {found.isError && !found.isFetching ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(found.error, "The channel could not be checked.")}</AlertDescription>
            </Alert>
          ) : null}
          {channel ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border p-3">
              <AccountAvatar src={channel.avatarUrl} name={channel.displayName} platform="YOUTUBE" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{channel.displayName}</p>
                <p className="text-xs text-muted-foreground">
                  {channel.handle ?? channel.externalAccountId} ·{" "}
                  {managed ? "You manage this channel: full analytics (impressions need the owner's own sign-in)" : "Your channel"}
                </p>
                {channel.statistics.length > 0 ? (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    {channel.statistics.map((s) => (
                      <span key={s.code} title={`${formatInteger(s.value)} ${s.label.toLowerCase()}`}>
                        <span className="font-medium tabular-nums text-foreground">{formatCompact(s.value)}</span> {s.label.toLowerCase()}
                      </span>
                    ))}
                  </p>
                ) : null}
              </div>
              <Badge variant={managed ? "info" : "secondary"}>{managed ? "Managed channel" : "Owned channel"}</Badge>
              {channel.alreadyAdded || result ? null : (
                <Button onClick={() => onAdd(channel.externalAccountId)} loading={selectState.isLoading} disabled={!channel.eligible}>
                  Add with full analytics
                </Button>
              )}
            </div>
          ) : null}
          {selectState.isError ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage(selectState.error, "The channel could not be added.")}</AlertDescription>
            </Alert>
          ) : null}
          {result && result.outcome !== "NOT_FOUND" && result.outcome !== "INELIGIBLE" ? (
            <Alert variant="success">
              <AlertDescription>
                {channel?.displayName ?? "The channel"} was added with full YouTube Analytics. Its whole history is being imported;
                this takes a few minutes for a large channel.
              </AlertDescription>
            </Alert>
          ) : result ? (
            <Alert variant="destructive">
              <AlertDescription>{result.message ?? "The channel could not be added."}</AlertDescription>
            </Alert>
          ) : null}
          {accountId && (channel?.alreadyAdded || result?.accountId) ? (
            <Link href={`/analytics/youtube/${accountId}`} className="text-sm font-medium text-primary hover:underline">
              Open {channel?.displayName ?? "the channel"}&apos;s analytics →
            </Link>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
