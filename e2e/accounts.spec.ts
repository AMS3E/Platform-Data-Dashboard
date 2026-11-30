import { expect, test, type Page } from "@playwright/test";

/**
 * Accounts page: overview counts, platform tiles, the grouped view (collapsible platform sections) and the table view,
 * search and filters kept in the URL, sortable columns, selection and "Sync selected", the row menu, the details
 * drawer and the remove dialog. Uses a public YouTube channel and a Facebook Page.
 *
 * REQUIRES THE ISOLATED E2E STACK (infra/docker-compose.e2e.yml): YouTube and Facebook are WireMock stand-ins. With
 * E2E_SCREENSHOT_DIR set, full-page screenshots are saved there (light and dark, desktop, tablet and phone widths).
 */
test.describe.configure({ mode: "serial" });

const CHANNEL = process.env.E2E_YOUTUBE_CHANNEL ?? "@e2e-test-channel";
const PAGE_NAME = "E2E Coffee House";

async function registerAndSignIn(page: Page) {
  const email = `e2e-accounts-${Date.now()}@example.com`;
  const password = "e2e correct horse battery";
  await page.goto("/register");
  await page.getByLabel("Name").fill("E2E Accounts User");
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

/**
 * Light and dark at desktop, tablet and phone widths (only with E2E_SCREENSHOT_DIR). The theme is switched on the
 * page itself, without reloads: every reload refreshes the session, and the refresh endpoint is rate limited.
 */
async function screenshots(page: Page, name: string, ready: () => Promise<void>, widths = [1280, 768, 375]) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (!dir) return;
  const setTheme = (theme: string) => page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(theme);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(250);
      await ready();
      await page.screenshot({ path: `${dir}/${name}-${theme}-${width}.png`, fullPage: true });
    }
  }
  await setTheme("dark");
  await page.setViewportSize({ width: 1280, height: 900 });
  await ready();
}

test("accounts: counts, grouped and table views, URL filters, sorting, bulk sync, details drawer, remove dialog", async ({ page }) => {
  test.setTimeout(240_000);
  await registerAndSignIn(page);

  // An empty dashboard says what to do first.
  await page.goto("/accounts");
  await expect(page.getByText("No accounts yet")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Total accounts: 0/ })).toBeVisible();

  // Connect platform dialog (kept in the URL): every platform with its state, and the public channel form.
  const connect = page.getByRole("dialog", { name: "Connect a platform" });
  if (process.env.E2E_SCREENSHOT_DIR) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole("button", { name: "Connect platform", exact: true }).first().click();
      await expect(connect).toBeVisible();
      await page.waitForTimeout(400); // the opening animation
      await page.screenshot({ path: `${process.env.E2E_SCREENSHOT_DIR}/connect-dialog-dark-${width}.png` });
      await page.keyboard.press("Escape");
      await expect(connect).toBeHidden();
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.getByRole("button", { name: "Connect platform", exact: true }).first().click();
  await expect(connect).toBeVisible();
  await expect(page).toHaveURL(/[?&]connect=1/);
  await expect(connect.getByRole("list", { name: "Platforms" }).getByRole("listitem")).toHaveCount(4);
  await expect(connect.getByRole("button", { name: "Connect Facebook" })).toBeEnabled();

  // A public YouTube channel, from the dialog: it closes and the channel is announced and marked New.
  await connect.getByRole("button", { name: "Track a public channel" }).click();
  await expect(page).toHaveURL(/[?&]connect=public/);
  const publicDialog = page.getByRole("dialog", { name: "Track a public YouTube channel" });
  await publicDialog.getByLabel("Channel handle, ID or URL").fill(CHANNEL);
  await publicDialog.getByRole("button", { name: "Add channel" }).click();
  await expect(publicDialog).toBeHidden();
  await expect(page.getByText("1 account added")).toBeVisible();
  await expect(page.getByRole("region", { name: /^YouTube/ }).getByRole("row").getByText("New", { exact: true })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).not.toHaveURL(/added=/);

  // Facebook from the dialog: sign-in → selection page (leads back to Accounts) → the new Page highlighted.
  await page.getByRole("button", { name: "Connect platform", exact: true }).first().click();
  await connect.getByRole("button", { name: "Connect Facebook" }).click();
  await expect(page).toHaveURL(/\/platforms\/connections\/[0-9a-f-]{36}\/select/, { timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Back to accounts" })).toBeVisible();
  await page.getByRole("checkbox", { name: new RegExp(PAGE_NAME) }).check();
  await page.getByRole("button", { name: "Add 1 selected account" }).click();
  await expect(page.getByText("Added — initial sync queued")).toBeVisible();
  await page.getByRole("link", { name: "Go to accounts" }).click();
  await expect(page).toHaveURL(/\/accounts\?added=[0-9a-f-]{36}&sort=connected-desc/);
  await expect(page.getByText("1 account added")).toBeVisible();
  await expect(
    page.getByRole("region", { name: /^Facebook/ }).getByRole("row").filter({ hasText: PAGE_NAME }).getByText("New", { exact: true }),
  ).toBeVisible();
  await screenshots(page, "accounts-added", () => expect(page.getByText("1 account added")).toBeVisible(), [1280, 375]);
  // The notice opens the new account's details.
  await page.getByRole("list", { name: "Accounts added" }).getByRole("button", { name: new RegExp(PAGE_NAME) }).click();
  await expect(page.getByRole("dialog", { name: PAGE_NAME })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).not.toHaveURL(/added=/);

  await page.goto("/accounts");
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();

  // Overview counts and one tile per platform; a platform without accounts links to connecting.
  const overview = page.getByRole("region", { name: "Account overview" });
  await expect(overview.getByRole("button", { name: /^Total accounts: 2/ })).toBeVisible();
  const platforms = page.getByRole("region", { name: "Platforms" });
  await expect(platforms.getByRole("button", { name: /^YouTube: 1 channel/ })).toBeVisible();
  await expect(platforms.getByRole("button", { name: /^Facebook: 1 Page/ })).toBeVisible();
  await platforms.getByRole("button", { name: /Connect TikTok/ }).click();
  await expect(page.getByRole("dialog", { name: "Connect a platform" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/connect=/);

  // Grouped view (the default): one collapsible section per platform with accounts, in platform order.
  const youtube = page.getByRole("region", { name: /^YouTube/ });
  const facebook = page.getByRole("region", { name: /^Facebook/ });
  await expect(youtube.getByRole("row")).toHaveCount(2); // header + 1 channel
  await expect(facebook.getByRole("button", { name: PAGE_NAME, exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: /^TikTok/ })).toHaveCount(0);

  await screenshots(page, "accounts-grouped", () => expect(facebook.getByRole("button", { name: PAGE_NAME, exact: true })).toBeVisible());

  // Collapsing a section is remembered in this browser.
  const facebookToggle = page.getByRole("heading", { level: 3, name: /^Facebook/ }).getByRole("button");
  await expect(facebookToggle).toHaveAttribute("aria-expanded", "true");
  await facebookToggle.click();
  await expect(facebookToggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: PAGE_NAME, exact: true })).toBeHidden();
  await page.reload();
  await expect(facebookToggle).toHaveAttribute("aria-expanded", "false");
  await facebookToggle.click();
  await expect(page.getByRole("button", { name: PAGE_NAME, exact: true })).toBeVisible();

  // Searching hides sections without a match.
  await page.getByLabel("Search accounts by name, handle or ID").fill("coffee");
  await expect(page).toHaveURL(/[?&]q=coffee/);
  await expect(page.getByRole("region", { name: /^YouTube/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: PAGE_NAME, exact: true })).toBeVisible();
  await page.getByLabel("Search accounts by name, handle or ID").fill("no-such-account");
  await expect(page.getByText("No accounts match these filters")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByRole("region", { name: /^YouTube/ })).toBeVisible();

  // Details drawer: opened from the account name, kept in the URL, closed with Escape.
  await page.getByRole("button", { name: PAGE_NAME, exact: true }).click();
  const drawer = page.getByRole("dialog", { name: PAGE_NAME });
  await expect(drawer).toBeVisible();
  await expect(page).toHaveURL(/[?&]account=[0-9a-f-]{36}/);
  for (const heading of ["Connection", "Permissions", "Sync history"]) {
    await expect(drawer.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  // Header: account and sign-in status; overview facts with a copyable platform ID.
  await expect(drawer.getByText("Account: Active")).toBeVisible();
  await expect(drawer.getByText("Sign-in: Connected")).toBeVisible();
  await expect(drawer.getByRole("region", { name: "Overview" })).toContainText("Platform ID");
  await expect(drawer.getByRole("button", { name: "Copy platform ID" })).toBeVisible();
  // Connection health and who signed in.
  await expect(drawer.getByText("Sign-in working")).toBeVisible();
  await expect(drawer.getByText("E2E Page Owner")).toBeVisible();
  // Permissions: each one this dashboard asks for, with its state; the access Facebook reports for the Page.
  await expect(drawer.getByText("Every permission this dashboard asks for is granted.")).toBeVisible();
  await expect(
    drawer.getByRole("list", { name: "Requested permissions" }).getByRole("listitem").filter({ hasText: "pages_read_engagement" }),
  ).toContainText("Granted");
  await expect(drawer.getByRole("list", { name: "Access to this Page" })).toContainText("ANALYZE");
  // Sync history: a table whose rows expand; technical details stay folded until asked for.
  const history = drawer.getByRole("table", { name: `Latest syncs of ${PAGE_NAME}` });
  await expect(history.getByRole("row").nth(1)).toBeVisible({ timeout: 20_000 });
  // The history import always has a step log (one entry per platform call), written as it finishes.
  await expect(history.getByRole("row").filter({ hasText: "History import" })).toContainText("Succeeded", { timeout: 60_000 });
  await history.getByRole("button", { name: "History import" }).click();
  await expect(history.getByText("Technical details")).toBeVisible();
  await expect(history.getByRole("list", { name: "Step log" })).toBeHidden();
  await history.getByText("Technical details").click();
  await expect(history.getByRole("list", { name: "Step log" })).toBeVisible();
  // Sync now: the result shows in the drawer, and a running sync is not asked for twice.
  const syncNow = drawer.getByRole("button", { name: "Sync now" });
  await expect(syncNow).toBeEnabled({ timeout: 60_000 });
  await syncNow.click();
  await expect(drawer.getByText(/Sync started|Syncing now|Sync finished/).first()).toBeVisible();
  // The management menu holds the other actions.
  await drawer.getByRole("button", { name: "Manage account" }).click();
  for (const item of [/Reconnect/, "Manage permissions", "Copy platform ID", "Open full page", "Remove account…"]) {
    await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
  }
  await page.keyboard.press("Escape");
  // The menu closes (its closing animation ends) before the next Escape is meant for the drawer.
  await expect(page.getByRole("menu")).toHaveCount(0, { timeout: 3_000 });
  if (process.env.E2E_SCREENSHOT_DIR) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${process.env.E2E_SCREENSHOT_DIR}/accounts-drawer-dark-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).not.toHaveURL(/account=/);
  // Focus goes back to what opened it.
  await expect(page.getByRole("button", { name: PAGE_NAME, exact: true })).toBeFocused();

  // "Manage permissions" opens the drawer at its Permissions section.
  const pageRow = page.getByRole("row").filter({ hasText: PAGE_NAME });
  await pageRow.getByRole("button", { name: `More actions for ${PAGE_NAME}` }).click();
  await page.getByRole("menuitem", { name: "Manage permissions" }).click();
  await expect(drawer.getByRole("heading", { name: "Permissions", exact: true })).toBeFocused();
  await expect(drawer.getByRole("button", { name: "Reconnect to change permissions" })).toBeVisible();
  await expect(drawer.getByRole("link", { name: /Review in Facebook settings/ })).toHaveAttribute("target", "_blank");
  // The account's full sync history.
  await drawer.getByRole("link", { name: "View all history" }).click();
  await expect(page).toHaveURL(/\/sync-history\?account=[0-9a-f-]{36}/);
  await expect(page.getByText(`Only ${PAGE_NAME}`)).toBeVisible();
  await page.goBack();

  // Table view: every platform in one sortable, paged list.
  await page.goto("/accounts");
  await page.getByRole("radio", { name: "Table" }).click();
  await expect(page).toHaveURL(/[?&]view=table/);
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(3); // header + 2 accounts
  await screenshots(page, "accounts-table", () => expect(page.getByRole("table")).toBeVisible(), [1280]);

  // A platform tile filters the list and is kept in the URL (and after a reload).
  await platforms.getByRole("button", { name: /^Facebook: 1 Page/ }).click();
  await expect(page).toHaveURL(/[?&]platform=FACEBOOK/);
  await expect(platforms.getByRole("button", { name: /^Facebook/ })).toHaveAttribute("aria-pressed", "true");
  await expect(rows).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Platform", exact: true })).toHaveValue("FACEBOOK");
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/platform=/);
  await expect(rows).toHaveCount(3);

  // Sortable column headers announce their direction.
  const nameHeader = page.getByRole("columnheader", { name: /Account/ });
  await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/[?&]sort=name-desc/);
  await page.getByRole("columnheader", { name: /Connected/ }).getByRole("button").click();
  await expect(page.getByRole("columnheader", { name: /Connected/ })).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/[?&]sort=connected-desc/);

  // Select all on the page → Sync selected → one result line.
  await page.getByRole("checkbox", { name: "Select all accounts on this page" }).check();
  const bulk = page.getByRole("region", { name: "Actions for selected accounts" });
  await expect(bulk).toContainText("2 selected");
  await bulk.getByRole("button", { name: "Sync selected" }).click();
  await expect(page.getByText(/Sync queued for \d account|already syncing/)).toBeVisible();
  await expect(bulk).toBeHidden();

  // Row menu: every action for the account; Remove explains that history is kept.
  await rows.filter({ hasText: PAGE_NAME }).getByRole("button", { name: `More actions for ${PAGE_NAME}` }).click();
  const menu = page.getByRole("menu");
  for (const item of ["View details", "Manage permissions", "Open analytics", /Sync now|Retry sync/, /Reconnect/, "Remove…"]) {
    await expect(menu.getByRole("menuitem", { name: item })).toBeVisible();
  }
  await menu.getByRole("menuitem", { name: "Remove…" }).click();
  const dialog = page.getByRole("alertdialog", { name: `Remove ${PAGE_NAME}?` });
  await expect(dialog).toContainText("The history already stored is kept.");
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  // Focus goes back to the menu button of that row.
  await expect(rows.filter({ hasText: PAGE_NAME }).getByRole("button", { name: `More actions for ${PAGE_NAME}` })).toBeFocused();
  await expect(rows).toHaveCount(3);

  // Phones: a card per account instead of the table (nothing scrolls sideways), with the same actions.
  await page.setViewportSize({ width: 375, height: 900 });
  await expect(page.getByRole("table")).toBeHidden();
  await expect(page.getByRole("button", { name: PAGE_NAME, exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: `More actions for ${PAGE_NAME}` })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
