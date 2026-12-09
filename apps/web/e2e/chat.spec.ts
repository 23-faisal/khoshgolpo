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

test("two users can start a chat, send messages, and see typing", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const aliceName = `E2E Alice ${suffix}`;
  const bobName = `E2E Bob ${suffix}`;

  const aliceContext = await browser.newContext();
  const bobContext = await browser.newContext();
  const alicePage = await aliceContext.newPage();
  const bobPage = await bobContext.newPage();

  await register(alicePage, aliceName, `alice-${suffix}@example.com`);
  await register(bobPage, bobName, `bob-${suffix}@example.com`);

  await expect(bobPage.getByText("No conversations yet")).toBeVisible();

  await alicePage.getByPlaceholder("Name or email").fill(bobName);
  const bobResult = alicePage
    .getByRole("listitem")
    .filter({ hasText: bobName })
    .getByRole("button");
  await expect(bobResult).toBeVisible();
  await bobResult.click();

  const aliceComposer = alicePage.getByPlaceholder("Write a message");
  await expect(aliceComposer).toBeVisible();

  await aliceComposer.fill("Hello from Alice");
  await aliceComposer.press("Enter");

  const aliceMessages = alicePage.getByTestId("message-list");
  await expect(aliceMessages.getByText("Hello from Alice")).toBeVisible();

  const bobConversation = bobPage.getByRole("button").filter({ hasText: aliceName }).first();
  await expect(bobConversation).toBeVisible();
  await bobConversation.click();

  const bobMessages = bobPage.getByTestId("message-list");
  await expect(bobMessages.getByText("Hello from Alice")).toBeVisible();

  await aliceComposer.fill("A second message");
  await expect(bobPage.getByText(`${aliceName} is typing...`)).toBeVisible();

  await aliceComposer.press("Enter");
  await expect(bobMessages.getByText("A second message")).toBeVisible();

  await aliceContext.close();
  await bobContext.close();
});

test("guests see the voice note restriction", async ({ page }) => {
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Continue as guest" }).click();
  await expect(page).toHaveURL(/\/en\/chat$/);

  await expect(
    page.getByText("Guests can chat and send images, but cannot send voice notes."),
  ).toBeVisible();
  await expect(page.getByText("Guest", { exact: true })).toBeVisible();
});
