import type { Account } from "./api-types";

/**
 * The account's name, followed by its handle when another of the given accounts has the same name (two YouTube
 * channels can both be called "AMS Infotainment"; their handles tell them apart).
 */
export function accountLabel(account: Pick<Account, "id" | "displayName" | "handle">, all: Pick<Account, "id" | "displayName">[]): string {
  const name = account.displayName.trim().toLowerCase();
  const duplicate = all.some((other) => other.id !== account.id && other.displayName.trim().toLowerCase() === name);
  return duplicate && account.handle ? `${account.displayName} (${account.handle})` : account.displayName;
}
