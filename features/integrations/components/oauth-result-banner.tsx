"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { platformBySlug } from "@/lib/platforms";

export const OAUTH_ERROR_MESSAGES: Record<string, { title: string; body: string }> = {
  "oauth-consent-denied": {
    title: "Authorization was cancelled",
    body: "Access was not granted on the platform’s page, so nothing was connected.",
  },
  "oauth-state-invalid": {
    title: "The authorization link expired",
    body: "The link was older than 10 minutes or had already been used. Please start the connection again.",
  },
  "oauth-state-mismatch": {
    title: "The authorization could not be verified",
    body: "It did not match this browser session. Start the connection again from this page in the same browser.",
  },
  "platform-token-exchange-failed": {
    title: "The platform did not complete the authorization",
    body: "The platform refused to issue access. Please try again later; if it keeps failing, check the app’s approval status.",
  },
  "connection-save-failed": {
    title: "The connection could not be saved",
    body: "The platform granted access, but saving it failed, so nothing was changed. Please try connecting again.",
  },
  "reconnect-identity-mismatch": {
    title: "A different account was used to reconnect",
    body: "Reconnect must use the same account as the connection. To add another account, use the Add account button instead; each account gets its own connection.",
  },
  "oauth-platform-error": {
    title: "The platform returned an error",
    body: "The platform did not grant access, so nothing was connected. Please try again.",
  },
};

/**
 * Google answers `access_denied` both when the person cancels and when the Google account is not allowed to use an
 * app that is still in Testing mode, so both causes are explained.
 */
const GOOGLE_ACCESS_DENIED: ReactNode = (
  <>
    <p>Google did not give this dashboard access. This happens when:</p>
    <ul className="mt-1 list-disc space-y-1 pl-4">
      <li>
        <span className="font-medium">Cancel</span> or <span className="font-medium">Back to safety</span> was chosen
        on Google’s screen. Try again; on the “Google hasn’t verified this app” screen choose{" "}
        <span className="font-medium">Continue</span>.
      </li>
      <li>
        The Google account you picked is not a <span className="font-medium">test user</span> of this app (Google shows
        “Access blocked”). In Google Cloud console open Google Auth Platform → Audience → Test users, add that account’s
        email address, then connect again. For a Brand Account channel, add the Google account you sign in with.
      </li>
    </ul>
  </>
);

/**
 * Facebook answers `access_denied` (reason `user_denied`) when the person cancels or closes the login dialog. An
 * account without a role on a Meta app in Development mode never gets this far: Facebook shows its own error page.
 */
const FACEBOOK_ACCESS_DENIED: ReactNode = (
  <>
    <p>Facebook did not give this dashboard access, so nothing was connected. This happens when:</p>
    <ul className="mt-1 list-disc space-y-1 pl-4">
      <li>
        <span className="font-medium">Cancel</span> was chosen, or the dialog was closed, on Facebook’s screen. Connect
        again and choose <span className="font-medium">Continue</span>, then select the Pages to share.
      </li>
      <li>
        The Facebook account is not allowed to use the Meta app yet. While the app is in Development mode, add the
        account under App roles → Roles in the Meta App Dashboard (Administrator, Developer or Tester), accept the
        invitation, and connect again.
      </li>
    </ul>
  </>
);

/**
 * TikTok returns `error` when the person cancels or is not eligible for third-party authorization. While the TikTok
 * app is not approved, only target users of its sandbox can authorize; TikTok may show its own error page for others.
 */
const TIKTOK_NOT_GRANTED: ReactNode = (
  <>
    <p>TikTok did not give this dashboard access, so nothing was connected. This happens when:</p>
    <ul className="mt-1 list-disc space-y-1 pl-4">
      <li>
        <span className="font-medium">Cancel</span> was chosen on TikTok’s screen. Connect again and confirm on
        TikTok’s page.
      </li>
      <li>
        The TikTok account is not allowed to use the app yet. Until TikTok approves the app, only{" "}
        <span className="font-medium">target users of its sandbox</span> can sign in: add the account under Sandbox →
        Target users in the TikTok developer portal (it can take up to an hour), then connect again.
      </li>
      <li>TikTok does not allow this account to use third-party login (for example because of its age settings).</li>
    </ul>
  </>
);

/** TikTok refuses the code when the redirect URI or the client credentials do not match the app it was issued for. */
const TIKTOK_EXCHANGE_FAILED =
  "TikTok refused to issue access for the authorization code. Check that TIKTOK_REDIRECT_URI is exactly the redirect URI registered under Login Kit → Web, and that TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET come from the same app or sandbox, then connect again.";

const GOOGLE_PLATFORM_ERRORS: Record<string, string> = {
  admin_policy_enforced:
    "The Google Workspace administrator of this account does not allow this app to access the requested data.",
  org_internal:
    "This Google OAuth client only accepts accounts of its own organization. Set the user type to External on the Google Auth Platform → Audience page.",
  disallowed_useragent: "Google does not allow sign-in from this embedded browser. Open the dashboard in a regular browser.",
  invalid_scope: "The app asked for a permission Google does not recognise. Check the OAuth client configuration.",
};

export function OAuthResultBanner() {
  const params = useSearchParams();
  const error = params?.get("oauthError");
  const result = params?.get("result");
  const meta = platformBySlug(params?.get("platform") ?? "");
  const platformError = params?.get("platformError");

  if (error) {
    const google = meta?.code === "YOUTUBE" || meta?.code === "GOOGLE_ANALYTICS";
    const message = OAUTH_ERROR_MESSAGES[error] ?? {
      title: "The connection could not be completed",
      body: `The platform authorization failed (${error}). Please try again.`,
    };
    const facebook = meta?.code === "FACEBOOK";
    const tiktok = meta?.code === "TIKTOK";
    let body: ReactNode = message.body;
    let title = message.title;
    if (tiktok && (error === "oauth-consent-denied" || error === "oauth-platform-error")) {
      body = TIKTOK_NOT_GRANTED;
      title = "TikTok did not grant access";
    } else if (tiktok && error === "platform-token-exchange-failed") {
      body = TIKTOK_EXCHANGE_FAILED;
    } else if (google && error === "oauth-consent-denied") {
      body = GOOGLE_ACCESS_DENIED;
      title = "Google did not grant access";
    } else if (facebook && error === "oauth-consent-denied") {
      body = FACEBOOK_ACCESS_DENIED;
      title = "Facebook did not grant access";
    } else if (google && platformError && GOOGLE_PLATFORM_ERRORS[platformError]) body = GOOGLE_PLATFORM_ERRORS[platformError];
    return (
      <Alert variant="destructive" className="mb-6">
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          {body}
          {platformError ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Error code from {meta?.name ?? "the platform"}: <code className="font-mono">{platformError}</code>
            </p>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }
  if (result === "connected") {
    return (
      <Alert variant="success" className="mb-6">
        <AlertTitle>Platform connected</AlertTitle>
        <AlertDescription>Choose which accounts to add from the connection below.</AlertDescription>
      </Alert>
    );
  }
  return null;
}
