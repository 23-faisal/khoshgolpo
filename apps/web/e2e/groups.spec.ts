import { expect, test, type Page } from "@playwright/test";

function uniqueSuffix(): string {
  return `${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 1000)}`;
}

async function register(page: Page, name: string, email: string): Promise<void> {
  await page.goto("/en/sign-up");
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("password123");
  await page.getByLabel("Confirm password").fill("password123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/en\/chat$/);
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
}

async function createGroup(
  page: Page,
  name: string,
  visibility: "Public" | "Private" = "Private",
): Promise<void> {
  await page.getByRole("button", { name: "New group" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("Group name").fill(name);
  await dialog.getByLabel("Description").fill("A group created by an end-to-end test");
  await dialog.getByText(visibility, { exact: true }).click();
  await dialog.getByRole("button", { name: "Create group" }).click();

  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
}

test("a group invite lets another user join and chat", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const ownerName = `Owner ${suffix}`;
  const memberName = `Member ${suffix}`;
  const groupName = `Invite group ${suffix}`;

  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  const memberPage = await memberContext.newPage();

  await register(ownerPage, ownerName, `owner-${suffix}@example.com`);
  await register(memberPage, memberName, `member-${suffix}@example.com`);

  await createGroup(ownerPage, groupName);

  await ownerPage.getByRole("button", { name: "Group info" }).click();
  const infoDialog = ownerPage.getByRole("dialog");
  await expect(infoDialog.getByText(groupName, { exact: true })).toBeVisible();

  await infoDialog.getByRole("button", { name: "Create invite link" }).click();
  const inviteUrl = (await infoDialog.locator("p.font-mono").first().textContent())?.trim();
  expect(inviteUrl).toContain("/en/join/");

  await memberPage.goto(inviteUrl as string);
  await expect(memberPage.getByRole("heading", { name: groupName })).toBeVisible();
  await memberPage.getByRole("button", { name: "Join group" }).click();

  await expect(memberPage).toHaveURL(/\/en\/chat\?conversation=/);
  await expect(memberPage.getByText(groupName, { exact: true }).first()).toBeVisible();
  await expect(memberPage.getByRole("button", { name: "Group info" })).toBeVisible();

  const memberComposer = memberPage.getByPlaceholder("Write a message");
  await memberComposer.fill("Hello from the new member");
  await memberComposer.press("Enter");
  await expect(
    memberPage.getByTestId("message-list").getByText("Hello from the new member"),
  ).toBeVisible();

  await expect(
    ownerPage.getByTestId("message-list").getByText("Hello from the new member"),
  ).toBeVisible();

  await ownerContext.close();
  await memberContext.close();
});

test("a public group can be discovered and joined", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const ownerName = `Public Owner ${suffix}`;
  const joinerName = `Joiner ${suffix}`;
  const groupName = `Public group ${suffix}`;

  const ownerContext = await browser.newContext();
  const joinerContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  const joinerPage = await joinerContext.newPage();

  await register(ownerPage, ownerName, `public-owner-${suffix}@example.com`);
  await register(joinerPage, joinerName, `joiner-${suffix}@example.com`);

  await createGroup(ownerPage, groupName, "Public");

  await joinerPage.getByRole("button", { name: "Discover groups" }).click();
  const dialog = joinerPage.getByRole("dialog");
  await dialog.getByPlaceholder("Search public groups").fill(groupName);
  await expect(dialog.getByText(groupName, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Join", exact: true }).click();

  await expect(joinerPage.getByText(groupName, { exact: true }).first()).toBeVisible();
  await expect(joinerPage.getByRole("button", { name: "Group info" })).toBeVisible();

  await ownerContext.close();
  await joinerContext.close();
});

test("guests cannot create groups", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await expect(page).toHaveURL(/\/en\/chat$/);

  await expect(page.getByRole("button", { name: "New group" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Discover groups" })).toBeEnabled();
});
