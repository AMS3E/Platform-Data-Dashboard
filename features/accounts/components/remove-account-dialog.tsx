"use client";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Account } from "@/lib/api-types";
import { platformName } from "@/lib/platforms";
import { errorMessage } from "@/lib/problem";
import { useRemoveAccountMutation } from "../api/accounts-api";

/**
 * Removing an account stops its synchronisation and hides it from the dashboards. Its stored history is kept, and
 * nothing changes on the platform. The one exception is required by platform policy: YouTube's developer policies
 * oblige the app to delete the analytics stored for a channel its owner authorized once that access is removed.
 */
export function RemoveAccountDialog({
  account,
  onClose,
  onRemoved,
}: {
  account: Account | null;
  onClose: () => void;
  onRemoved?: (account: Account) => void;
}) {
  const [removeAccount, { isLoading, error, reset }] = useRemoveAccountMutation();
  const platform = account ? platformName(account.platform) : "the platform";
  const policyDeletes = account?.platform === "YOUTUBE" && account.accessMode === "AUTHORIZED";

  async function onConfirm() {
    if (!account) return;
    try {
      await removeAccount({ id: account.id, purgeData: false }).unwrap();
      onRemoved?.(account);
      onClose();
    } catch {
      /* shown in the dialog */
    }
  }

  return (
    <ConfirmDialog
      open={account !== null}
      title={`Remove ${account?.displayName ?? "account"}?`}
      description={`Synchronisation stops and the account no longer appears in your dashboards. Nothing changes on ${platform}.`}
      confirmLabel="Remove account"
      loading={isLoading}
      onConfirm={onConfirm}
      onCancel={() => {
        reset();
        onClose();
      }}
    >
      <p className="text-sm text-muted-foreground">
        {policyDeletes
          ? "YouTube's developer policies require deleting the analytics stored for a channel you signed in with when it is removed. Add the channel again later to re-import its history from YouTube."
          : "The history already stored is kept. Add the account again later to continue where it stopped."}
      </p>
      {error ? <p className="text-sm text-danger">{errorMessage(error)}</p> : null}
    </ConfirmDialog>
  );
}
