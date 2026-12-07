import { expect, type Page } from "@playwright/test";

/**
 * Creating an account and signing in each hash a password (BCrypt, strength 12), so the pages that follow get more
 * than the default five seconds. Every spec signs in from the same address: the e2e stack raises the sign-in, sign-up
 * and refresh rate limits (infra/docker-compose.e2e.yml), or a full run meets "Too many requests" at sign-in.
 */
export const AUTH_NAVIGATION_TIMEOUT = 20_000;

export const E2E_PASSWORD = "e2e correct horse battery";

/** Registers a new user (its own email per call) and signs in; ends on the overview. */
export async function registerAndSignIn(page: Page, who: { name: string; emailPrefix: string }): Promise<{ email: string }> {
  const email = `${who.emailPrefix}-${Date.now()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Name").fill(who.name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByLabel("Confirm password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  // Cache Components keeps the register page mounted but hidden: the sign-in fields are targeted by visibility.
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).filter({ visible: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/, { timeout: AUTH_NAVIGATION_TIMEOUT });
  return { email };
}
