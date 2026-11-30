"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/spinner";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { AccountAvatar } from "@/components/platform/account-avatar";
import type { AccountSelectionResult, SelectionOutcome } from "@/lib/api-types";
import { formatCompact, formatInteger } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS, platformByCode } from "@/lib/platforms";
import { navigateToExternal } from "@/lib/navigation";
import { errorMessage } from "@/lib/problem";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import {
  useDiscoverAccountsQuery,
  useGetConnectionQuery,
  useReconnectMutation,
  useSelectAccountsMutation,
  useStartConnectMutation,
} from "../api/integrations-api";
import { useConnectOrigin } from "../connect-origin";
import { ManagedChannelLookup } from "./managed-channel-lookup";
import { isSystemUserConnection } from "./system-user-connect";

const OUTCOMES: Record<SelectionOutcome, { label: string; variant: BadgeVariant }> = {
  ADDED: { label: "Added — initial sync queued", variant: "success" },
  REACTIVATED: { label: "Added again", variant: "success" },
  RELINKED: { label: "Linked to this connection", variant: "success" },
  ALREADY_ADDED: { label: "Already added", variant: "secondary" },
  NOT_FOUND: { label: "No longer available", variant: "warning" },
  INELIGIBLE: { label: "Not eligible", variant: "warning" },
};

/** The Accounts page with the accounts just added (or linked again) highlighted, newest first. */
function addedAccountsHref(results: AccountSelectionResult[]): string {
  const ids = results
    .filter((r) => (r.outcome === "ADDED" || r.outcome === "RELINKED") && r.accountId)
    .map((r) => r.accountId as string);
  return ids.length ? `/accounts?added=${ids.join(",")}&sort=connected-desc` : "/accounts";
}

export function AccountSelectionView({ connectionId }: { connectionId: string }) {
  const origin = useConnectOrigin();
  const connection = useGetConnectionQuery(connectionId);
  const discovery = useDiscoverAccountsQuery(connectionId);
  const [selectAccounts, selectState] = useSelectAccountsMutation();
  const [startConnect, connectState] = useStartConnectMutation();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<AccountSelectionResult[] | null>(null);

  const accounts = useMemo(() => discovery.data?.items ?? [], [discovery.data]);
  const selectable = accounts.filter((a) => a.eligible && !a.alreadyAdded);
  const allSelected = selectable.length > 0 && selectable.every((a) => selected.has(a.externalAccountId));
  const names = new Map(accounts.map((a) => [a.externalAccountId, a.displayName]));

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(selectable.map((a) => a.externalAccountId)));
  }

  async function onSubmit() {
    try {
      const response = await selectAccounts({
        connectionId,
        body: { externalAccountIds: Array.from(selected) },
      }).unwrap();
      setResults(response.results);
      setSelected(new Set());
    } catch {
      /* shown below */
    }
  }

  const platform = connection.data?.platform;
  const meta = platform ? platformByCode(platform) : null;
  const title = meta ? `Choose ${meta.name} ${meta.accountNounPlural}` : "Choose accounts";

  async function onConnectAnotherChannel() {
    try {
      const { authorizationUrl } = await startConnect("youtube").unwrap();
      navigateToExternal(authorizationUrl);
    } catch {
      /* shown below */
    }
  }

  const [reconnect, reconnectState] = useReconnectMutation();

  /** Facebook shows its Page chooser again, so Pages that were not shared can be added. */
  async function onChangeSharedPages() {
    try {
      const { authorizationUrl } = await reconnect(connectionId).unwrap();
      navigateToExternal(authorizationUrl);
    } catch {
      /* shown below */
    }
  }

  // Pages added through this sign-in that can no longer be read: unticked on Facebook's screen at a later sign-in, or
  // ticked but refused by Facebook because the profile has no role on the Page that covers Insights.
  const added = useGetAccountsQuery({ platform: ["FACEBOOK"], connectionId: [connectionId], size: 100 }, { skip: platform !== "FACEBOOK" });
  const waiting = (added.data?.items ?? []).filter((a) => a.status === "PERMISSION_MISSING" || a.status === "NEEDS_REAUTH");
  const refused = waiting.filter((a) => a.statusReason?.includes("refuses its data"));
  const unshared = waiting.filter((a) => !refused.includes(a));
  const stillShared = (added.data?.items ?? []).filter((a) => a.status === "ACTIVE").map((a) => a.displayName);

  const refusedWarning =
    platform === "FACEBOOK" && refused.length > 0 ? (
      <Alert variant="warning" className="mb-4">
        <AlertTitle>Facebook refuses {refused.map((a) => a.displayName.trim()).join(", ")} to your Facebook profile</AlertTitle>
        <AlertDescription>
          <p>
            {refused.length === 1 ? "This Page is" : "These Pages are"} ticked on Facebook&apos;s screen, but your
            Facebook profile has no role on {refused.length === 1 ? "it" : "them"} that includes Insights, so Facebook
            gives no data. Give your profile Facebook access with full control or Insights in the Page&apos;s{" "}
            <strong>Settings → Page access</strong>, or in <strong>Meta Business Suite → Settings → People → Assign
            assets</strong>, then reconnect.
          </p>
        </AlertDescription>
      </Alert>
    ) : null;

  // A Business system user has no Facebook login screen: its Pages are assigned in Business Settings.
  const systemUser = connection.data ? isSystemUserConnection(connection.data) : false;

  const systemUserWarning =
    platform === "FACEBOOK" && systemUser && unshared.length > 0 ? (
      <Alert variant="warning" className="mb-4">
        <AlertTitle>
          {unshared.map((a) => a.displayName.trim()).join(", ")} {unshared.length === 1 ? "is" : "are"} no longer
          assigned to this system user
        </AlertTitle>
        <AlertDescription>
          In <strong>business.facebook.com/settings → Users → System users</strong>, choose{" "}
          <strong>Assign assets</strong> and add {unshared.length === 1 ? "the Page" : "the Pages"} again with access to
          insights. Syncing resumes by itself at the next sync.
        </AlertDescription>
      </Alert>
    ) : null;

  const unsharedWarning =
    platform === "FACEBOOK" && !systemUser && unshared.length > 0 ? (
      <Alert variant="warning" className="mb-4">
        <AlertTitle>
          {unshared.length === 1
            ? `${unshared[0].displayName.trim()} is no longer shared with this dashboard`
            : `${unshared.length} added Pages are no longer shared with this dashboard`}
        </AlertTitle>
        <AlertDescription>
          {unshared.length > 1 ? <p>{unshared.map((a) => a.displayName.trim()).join(", ")}</p> : null}
          <p>
            Facebook keeps one list of shared Pages for each Facebook profile, and the last sign-in replaced it. Choose{" "}
            <strong>Change shared Pages on Facebook</strong>, then <strong>Edit access</strong>, and tick every Page you
            want here{stillShared.length > 0 ? ` (including ${stillShared.map((n) => n.trim()).join(", ")})` : ""}, or
            choose <strong>Opt in to all current and future Pages</strong>. Their data is kept and syncing resumes by
            itself.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onChangeSharedPages} loading={reconnectState.isLoading}>
            Change shared Pages on Facebook
          </Button>
        </AlertDescription>
      </Alert>
    ) : null;

  const facebookPagesHint =
    platform === "FACEBOOK" && systemUser ? (
      <Alert variant="info" className="mb-4">
        <AlertTitle>Pages assigned to this Business system user</AlertTitle>
        <AlertDescription>
          <p>
            This list shows the Pages assigned to {connection.data?.externalUserName ?? "the system user"} in Meta Business
            Suite. To add another Page, open <strong>business.facebook.com/settings → Users → System users</strong>, choose{" "}
            <strong>Assign assets</strong> and add the Page with access to its insights, then reload this page. Adding a
            Page never removes the ones already here.
          </p>
        </AlertDescription>
      </Alert>
    ) : platform === "FACEBOOK" ? (
      <Alert variant="info" className="mb-4">
        <AlertTitle>Facebook lists only the Pages you shared</AlertTitle>
        <AlertDescription>
          <p>
            When you connect, Facebook asks which Pages this dashboard may use. Pages you did not select there are not
            listed here. To add one, reconnect and choose <strong>Edit access</strong> (or <strong>Edit previous settings</strong>)
            on Facebook&apos;s screen, then select the Page.
          </p>
          <p className="mt-2">
            <strong>Keep every Page you use ticked</strong>, or choose <strong>Opt in to all current and future Pages</strong>.
            Facebook keeps one list of shared Pages for each Facebook profile, and each sign-in replaces it: a Page you
            untick stops syncing here until you tick it again.
          </p>
          <p className="mt-2">
            A Page can be added when your Facebook profile has the <strong>Insights</strong> (Analyze) task on it. Meta
            provides Page Insights only for Pages with at least 100 likes.
          </p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onChangeSharedPages} loading={reconnectState.isLoading}>
            Change shared Pages on Facebook
          </Button>
          {reconnectState.isError ? <p className="mt-2 text-danger">{errorMessage(reconnectState.error)}</p> : null}
        </AlertDescription>
      </Alert>
    ) : null;

  return (
    <>
      <PageHeader
        title={title}
        description={
          connection.data?.externalUserName
            ? `Accounts that ${connection.data.externalUserName} gave this dashboard access to.`
            : "Accounts available through this authorization."
        }
        actions={
          origin === "/accounts" ? (
            <Link href="/accounts" className="text-sm font-medium text-primary hover:underline">
              Back to accounts
            </Link>
          ) : (
            <Link href="/platforms" className="text-sm font-medium text-primary hover:underline">
              Back to connected platforms
            </Link>
          )
        }
      />

      {platform === "YOUTUBE" ? (
        // YouTube issues one channel per sign-in: each Brand Account channel is its own Google identity.
        <Alert variant="info" className="mb-4">
          <AlertTitle>One YouTube channel per sign-in</AlertTitle>
          <AlertDescription>
            <p>
              Google lists only the channel you picked on Google&apos;s screen. To add a Brand Account channel, connect again
              and choose that channel when Google asks which account or channel to use.
            </p>
            <p className="mt-2">
              For a channel this Google account <strong>manages</strong> in YouTube Studio, enter its @handle or link under
              &ldquo;Add a channel you manage&rdquo;: it is added with full YouTube Analytics. Impressions are only shared with the
              channel owner&apos;s own sign-in.
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={onConnectAnotherChannel} loading={connectState.isLoading}>
              Connect another YouTube channel
            </Button>
            {connectState.isError ? <p className="mt-2 text-danger">{errorMessage(connectState.error)}</p> : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {platform === "YOUTUBE" && connection.data?.status === "ACTIVE" ? <ManagedChannelLookup connectionId={connectionId} /> : null}

      {refusedWarning}
      {systemUserWarning}
      {unsharedWarning}
      {facebookPagesHint}

      <div aria-live="polite" className="mb-4 space-y-3">
        {selectState.isError ? <Alert variant="destructive"><AlertDescription>{errorMessage(selectState.error)}</AlertDescription></Alert> : null}
        {results ? (
          <Card>
            <CardHeader>
              <CardTitle>Result</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col gap-2 text-sm">
                {results.map((r) => (
                  <li key={r.externalAccountId} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{names.get(r.externalAccountId) ?? r.externalAccountId}</span>
                    <span className="flex items-center gap-2">
                      <Badge variant={OUTCOMES[r.outcome].variant}>{OUTCOMES[r.outcome].label}</Badge>
                      {r.message ? <span className="text-xs text-muted-foreground">{r.message}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              {/* The Accounts page highlights the new accounts in their platform's section, newest first. */}
              <Link href={addedAccountsHref(results)} className={buttonVariants({ size: "sm", className: "mt-4" })}>
                Go to accounts <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardContent>
          </Card>
        ) : null}
      </div>

      {discovery.isLoading ? (
        <PageSpinner label="Discovering accounts" />
      ) : discovery.isError ? (
        <ErrorState error={discovery.error} onRetry={discovery.refetch} title="Accounts could not be discovered" />
      ) : accounts.length === 0 ? (
        platform === "YOUTUBE" ? (
          <EmptyState
            title="This Google sign-in has no YouTube channel"
            description={
              <>
                {connection.data?.externalUserName ?? "This Google account"} does not own a channel itself. If your
                channel is a Brand Account channel, connect again and pick that channel when Google asks which account
                or channel to use. While the app is in Google&apos;s Testing mode, the account you sign in with must be
                listed under Test users.
              </>
            }
            action={
              <Button size="sm" onClick={onConnectAnotherChannel} loading={connectState.isLoading}>
                Connect another YouTube channel
              </Button>
            }
          />
        ) : platform === "FACEBOOK" ? (
          <EmptyState
            title="No Facebook Pages were shared"
            description={
              <>
                {connection.data?.externalUserName ?? "This Facebook account"} did not share any Page with this dashboard,
                or manages none. Reconnect and select your Pages on Facebook&apos;s screen.
              </>
            }
            action={
              <Button size="sm" onClick={onChangeSharedPages} loading={reconnectState.isLoading}>
                Change shared Pages on Facebook
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No accounts were found"
            description="This authorization does not give access to any account. The owner may need to grant more permissions."
          />
        )
      ) : (
        <Card>
          <CardHeader>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox checked={allSelected} onCheckedChange={toggleAll} disabled={selectable.length === 0} />
              Select all available ({selectable.length})
            </label>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border" aria-label="Discovered accounts">
              {accounts.map((account) => {
                const disabled = !account.eligible || account.alreadyAdded;
                const inputId = `acc-${account.externalAccountId}`;
                return (
                  <li key={account.externalAccountId} className="flex items-center gap-3 py-3">
                    <Checkbox
                      id={inputId}
                      checked={selected.has(account.externalAccountId)}
                      onCheckedChange={() => toggle(account.externalAccountId)}
                      disabled={disabled}
                      aria-describedby={`${inputId}-desc`}
                    />
                    <AccountAvatar src={account.avatarUrl} name={account.displayName} platform={platform ?? "YOUTUBE"} />
                    <label htmlFor={inputId} className="flex-1 cursor-pointer">
                      <span className="block font-medium">{account.displayName}</span>
                      <span id={`${inputId}-desc`} className="block text-xs text-muted-foreground">
                        {ACCOUNT_TYPE_LABELS[account.accountType]} · {account.handle ?? account.externalAccountId}
                        {account.ineligibleReason ? ` · ${account.ineligibleReason}` : ""}
                        {account.availablePermissions.includes("channel-manager")
                          ? " · You manage this channel (not the owner): full analytics, but impressions need the owner's sign-in"
                          : ""}
                      </span>
                      {account.statistics.length > 0 ? (
                        // Counts exactly as the platform reports them (a hidden subscriber count is left out).
                        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                          {account.statistics.map((s) => (
                            <span key={s.code} title={`${formatInteger(s.value)} ${s.label.toLowerCase()}`}>
                              <span className="font-medium tabular-nums text-foreground">{formatCompact(s.value)}</span>{" "}
                              {s.label.toLowerCase()}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </label>
                    {account.availablePermissions.includes("channel-manager") ? <Badge variant="info">Managed channel</Badge> : null}
                    {account.alreadyAdded ? <Badge>Already added</Badge> : null}
                    {!account.eligible ? <Badge variant="warning">Not eligible</Badge> : null}
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex justify-end">
              <Button onClick={onSubmit} disabled={selected.size === 0} loading={selectState.isLoading}>
                Add {selected.size || ""} selected account{selected.size === 1 ? "" : "s"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
