"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useGetAccountsQuery } from "@/features/accounts/api/accounts-api";
import { continueToExternal, setExternalNavigationInterceptor } from "@/lib/navigation";

/** Facebook's Login dialog (also the e2e stand-in): any host, path ending in /dialog/oauth. */
function isFacebookLoginDialog(url: string): boolean {
  try {
    return new URL(url).pathname.endsWith("/dialog/oauth");
  } catch {
    return false;
  }
}

/**
 * Before any Facebook sign-in (Connect, Add Facebook account, Reconnect, Change shared Pages), reminds the user to
 * tick every Page on Facebook's screen. Facebook keeps one list of shared Pages for each Facebook profile and every
 * sign-in replaces it, so a Page left unticked stops syncing (seen when two Pages were connected one at a time).
 * Shown only when Facebook Pages are already added; a first connect goes straight to Facebook.
 */
export function FacebookPagesConfirm() {
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const pages = useGetAccountsQuery({ platform: ["FACEBOOK"], size: 100 }, { skip: pendingUrl === null });

  useEffect(
    () =>
      setExternalNavigationInterceptor((url) => {
        if (!isFacebookLoginDialog(url)) return false;
        setPendingUrl(url);
        return true;
      }),
    [],
  );

  const added = pages.data?.items ?? [];
  const nothingToKeep = pendingUrl !== null && !pages.isFetching && (pages.isError || added.length === 0);

  useEffect(() => {
    // No Page added yet (or the list cannot be read): nothing can be dropped, so go straight on to Facebook.
    if (nothingToKeep && pendingUrl) continueToExternal(pendingUrl);
  }, [nothingToKeep, pendingUrl]);

  const open = pendingUrl !== null && !nothingToKeep && !pages.isFetching;
  const names = added.map((page) => page.displayName.trim());

  return (
    <ConfirmDialog
      open={open}
      danger={false}
      title="Tick every Page on Facebook's screen"
      confirmLabel="Continue to Facebook"
      onCancel={() => setPendingUrl(null)}
      onConfirm={() => {
        if (pendingUrl) continueToExternal(pendingUrl);
      }}
      description={
        <>
          <p>
            Facebook keeps <strong>one list</strong> of the Pages each Facebook profile shares with this dashboard, and
            this sign-in <strong>replaces</strong> it. A Page you leave unticked stops syncing here.
          </p>
          <p className="mt-2">
            Choose <strong>Edit access</strong> and tick all the Pages you want, including the ones already added, or
            choose <strong>Opt in to all current and future Pages</strong>:
          </p>
        </>
      }
    >
      <ul className="list-disc space-y-0.5 pl-5 text-sm" aria-label="Facebook Pages already added">
        {names.map((name, index) => (
          <li key={`${name}-${index}`}>{name}</li>
        ))}
      </ul>
    </ConfirmDialog>
  );
}
