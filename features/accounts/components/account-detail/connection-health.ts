import type { AccountDetail } from "@/lib/api-types";
import { formatDateTime } from "@/lib/format";
import { platformByCode } from "@/lib/platforms";

const DAY_MS = 86_400_000;

export interface AuthorizationProblem {
  title: string;
  /** Why, in plain words, and what reconnecting does. */
  detail: string;
  /** Syncing cannot work until the owner signs in again. */
  blocking: boolean;
}

/**
 * What is wrong with the account's sign-in, if anything, from the connection and account statuses the backend
 * reports. Public accounts have no sign-in and so no problem here.
 */
export function authorizationProblem(detail: AccountDetail, now: number): AuthorizationProblem | null {
  const { account, connection } = detail;
  if (!connection) return null;
  const meta = platformByCode(account.platform);
  const reason = connection.statusReason ? ` ${connection.statusReason}` : "";
  switch (connection.status) {
    case "EXPIRED":
      return {
        title: "Sign-in expired",
        detail: `${meta.name} ended this sign-in, so the dashboard can no longer read the account.${reason} Reconnect: the owner signs in on ${meta.name} again and the account continues where it stopped.`,
        blocking: true,
      };
    case "REVOKED":
      return {
        title: "Access removed",
        detail: `Access for this dashboard was removed on ${meta.name}, for example in the account's security or app settings.${reason} Reconnect and allow access again to continue syncing.`,
        blocking: true,
      };
    case "ERROR":
      return {
        title: "Sign-in error",
        detail: `The sign-in reported an error.${reason} Reconnect to sign in again.`,
        blocking: true,
      };
    case "INSUFFICIENT_SCOPE":
      return {
        title: "Permissions missing",
        detail: `Some permissions this dashboard asks for were not granted at the last sign-in, so some data cannot be read. Reconnect and allow every permission ${meta.name} shows.`,
        blocking: account.status === "PERMISSION_MISSING",
      };
    default:
      break;
  }
  if (account.status === "NEEDS_REAUTH") {
    return {
      title: "Reconnect needed",
      detail: `${account.statusReason ?? `${meta.name} no longer accepts the stored sign-in.`} Reconnect to continue syncing.`,
      blocking: true,
    };
  }
  if (account.status === "PERMISSION_MISSING") {
    return {
      title: "Permission missing",
      detail: `${account.statusReason ?? `${meta.name} refused a request for lack of permission.`} Reconnect and allow every permission requested.`,
      blocking: true,
    };
  }
  const endsAt = connection.authorizationExpiresAt ? Date.parse(connection.authorizationExpiresAt) : NaN;
  if (!Number.isNaN(endsAt) && endsAt - now < 2 * DAY_MS) {
    return {
      title: "Access ends soon",
      detail: `${meta.name} ends this sign-in on ${formatDateTime(connection.authorizationExpiresAt)}. Reconnect before then to keep syncing without a gap.`,
      blocking: false,
    };
  }
  return null;
}
