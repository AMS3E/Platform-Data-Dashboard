import { expect, test, type Page } from "@playwright/test";

/**
 * Facebook Pages, end to end: connect a Facebook account, choose a Page, sync it and read the grouped Page analytics.
 *
 * REQUIRES THE ISOLATED E2E STACK (infra/docker-compose.e2e.yml): the backend uses a test Meta app against the
 * facebook-mock WireMock stand-in, whose login dialog (127.0.0.1:3101) redirects straight back with a code. No real
 * Meta app, Facebook account or Page is used.
 */
test.describe.configure({ mode: "serial" });

const PAGE_NAME = "E2E Coffee House";

async function registerAndSignIn(page: Page) {
  const email = `e2e-fb-${Date.now()}@example.com`;
  const password = "e2e correct horse battery";
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E Facebook User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/login\?registered=1/);
  await page.getByLabel("Email").filter({ visible: true }).fill(email);
  await page.getByLabel("Password").filter({ visible: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test("connect Facebook → choose a Page → sync → grouped Page analytics, reactions and follower locations", async ({ page }) => {
  test.setTimeout(150_000);
  await registerAndSignIn(page);

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Connected platforms" }).click();
  const card = page.getByRole("group", { name: "Facebook" });
  await expect(card).toBeVisible();
  // Facebook's login dialog (the stand-in) sends the browser back to the dashboard's callback.
  await card.getByRole("button", { name: "Connect Facebook" }).click();
  await expect(page).toHaveURL(/\/platforms\/connections\/[0-9a-f-]{36}\/select\?result=connected/, { timeout: 20_000 });

  // Only the Pages shared in Facebook's dialog are listed, with their counts; a Page without Analyze cannot be added.
  await expect(page.getByText("Facebook lists only the Pages you shared")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change shared Pages on Facebook" })).toBeVisible();
  const pageCheckbox = page.getByRole("checkbox", { name: new RegExp(PAGE_NAME) });
  await expect(page.getByText("5.4K", { exact: true })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /E2E Moderated Page/ })).toBeDisabled();
  await screenshot(page, "facebook-select-1280");
  await pageCheckbox.check();
  await page.getByRole("button", { name: "Add 1 selected account" }).click();
  await expect(page.getByText("Added — initial sync queued")).toBeVisible();

  // The sign-in shows when Meta's data access ends (debug_token: 2030-01-01).
  await page.getByRole("link", { name: "Back to connected platforms" }).click();
  await expect(card.getByText(/Facebook access ends/)).toBeVisible();
  await expect(card.getByText("E2E Page Owner")).toBeVisible();

  // Before another Facebook sign-in, the dashboard lists the added Pages to tick: Facebook replaces the shared list.
  await card.getByRole("button", { name: "Reconnect E2E Page Owner" }).click();
  const reminder = page.getByRole("alertdialog", { name: "Tick every Page on Facebook's screen" });
  await expect(reminder).toBeVisible();
  await expect(reminder.getByRole("list", { name: "Facebook Pages already added" })).toContainText(PAGE_NAME);
  await screenshot(page, "facebook-tick-every-page");
  await reminder.getByRole("button", { name: "Cancel" }).click();
  await expect(reminder).toBeHidden();
  await expect(page).toHaveURL(/\/platforms$/);

  // The Page's analytics, once the first sync finished.
  // Cache Components keeps visited pages mounted but hidden (Connected platforms also links the Page): the link is
  // taken from the Analytics page's Facebook section once that page shows.
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Analytics" }).click();
  const facebookSection = page.getByRole("region", { name: /Facebook · 1 Page/ });
  await expect(facebookSection).toBeVisible();
  await facebookSection.getByRole("link", { name: PAGE_NAME, exact: true }).click();
  await expect(page).toHaveURL(/\/analytics\/facebook\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: PAGE_NAME })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Sync status: Synced/ })).toBeVisible({ timeout: 90_000 });
  await page.reload();

  // Cards in Facebook's rows: Page overview, Reach & views, Engagement.
  await expect(page.getByRole("tablist", { name: "Page overview" }).getByRole("tab", { name: /Followers/ }).first()).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Reach & views" }).getByRole("tab", { name: /^Views/ })).toBeVisible();
  // Viewers are unique per day: the newest day is shown, never a summed total or "no data".
  await expect(
    page.getByRole("tablist", { name: "Reach & views" }).getByRole("tab", { name: /Viewers.*counted per day, not added up/ }),
  ).toBeVisible();
  const engagement = page.getByRole("tablist", { name: "Engagement" });
  await expect(engagement.getByRole("tab", { name: /^Reactions/ })).toBeVisible();
  await expect(engagement.getByRole("tab", { name: /Action button clicks/ })).toBeVisible();
  await expect(engagement.getByRole("tab", { name: /Video view time/ })).toBeVisible();
  // Insights use Facebook's wording for follows.
  await expect(page.getByText(/Follows in this period:/)).toBeVisible();

  // Reactions per type, as Facebook names them, and follower locations under Audience.
  await expect(page.getByRole("heading", { name: "Reactions by type" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Like (with Care)" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Sad" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audience", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Followers by country" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Cambodia", exact: true })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Phnom Penh, Cambodia" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Open on Facebook/ })).toHaveAttribute("href", /facebook\.com\/900000000000001/);
  await screenshot(page, "facebook-page-1280");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: PAGE_NAME })).toBeVisible();
  await screenshot(page, "facebook-page-390");
});

test("a Business system user is connected with its token, and a wrong token says what to change", async ({ page }) => {
  test.setTimeout(90_000);
  await registerAndSignIn(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Connected platforms" }).click();
  const card = page.getByRole("group", { name: "Facebook" });
  await card.getByRole("button", { name: "Connect a system user" }).click();
  const dialog = page.getByRole("dialog", { name: "Connect a Business system user" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Assign assets")).toBeVisible();
  await screenshot(page, "facebook-system-user-dialog");

  // A person's token (the stand-in answers type USER) is refused with the reason.
  const tokenField = dialog.getByLabel("System user token");
  await tokenField.fill("e2e-person-token");
  await dialog.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(dialog.getByText(/not a Business system user token/)).toBeVisible();

  // The system user's token connects, and its assigned Pages are listed for adding.
  await tokenField.fill("e2e-system-user-token");
  await dialog.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(page).toHaveURL(/\/platforms\/connections\/[0-9a-f-]{36}\/select\?result=connected/, { timeout: 20_000 });
  await expect(page.getByText("Pages assigned to this Business system user")).toBeVisible();
  await page.getByRole("checkbox", { name: new RegExp(PAGE_NAME) }).check();
  await page.getByRole("button", { name: "Add 1 selected account" }).click();
  await expect(page.getByText("Added — initial sync queued")).toBeVisible();

  // On Connected platforms it is renewed with a new token, never with a Facebook login.
  await page.getByRole("link", { name: "Back to connected platforms" }).click();
  await expect(card.getByText("E2E Dashboard (system user)")).toBeVisible();
  await expect(card.getByRole("button", { name: "Replace token" })).toBeVisible();
  await expect(card.getByRole("button", { name: /Reconnect E2E Dashboard/ })).toHaveCount(0);
});
