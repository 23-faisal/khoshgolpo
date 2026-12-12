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

/** Searches for the peer and opens the direct conversation. */
async function openDirectChat(page: Page, peerName: string): Promise<void> {
  await page.getByPlaceholder("Name or email").fill(peerName);
  const result = page.getByRole("listitem").filter({ hasText: peerName }).getByRole("button");
  await expect(result).toBeVisible();
  await result.click();
  await expect(page.getByPlaceholder("Write a message")).toBeVisible();
}

test("a call rings the other user, who can decline it", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const aliceName = `E2E Caller ${suffix}`;
  const bobName = `E2E Callee ${suffix}`;

  const aliceContext = await browser.newContext();
  const bobContext = await browser.newContext();
  const alicePage = await aliceContext.newPage();
  const bobPage = await bobContext.newPage();

  await register(alicePage, aliceName, `caller-${suffix}@example.com`);
  await register(bobPage, bobName, `callee-${suffix}@example.com`);

  await openDirectChat(alicePage, bobName);

  // A first message makes the new conversation appear in the other user's list.
  await alicePage.getByPlaceholder("Write a message").fill("Calling you soon");
  await alicePage.getByPlaceholder("Write a message").press("Enter");
  await expect(bobPage.getByRole("button").filter({ hasText: aliceName }).first()).toBeVisible();

  await alicePage.getByRole("button", { name: "Audio call", exact: true }).click();

  await expect(alicePage.getByRole("dialog", { name: /Calling/ })).toBeVisible();
  await expect(alicePage.getByText("Ringing...")).toBeVisible();

  const incoming = bobPage.getByRole("dialog", { name: "Incoming audio call" });
  await expect(incoming).toBeVisible();
  await expect(incoming.getByText(aliceName).first()).toBeVisible();

  await incoming.getByRole("button", { name: "Decline" }).click();

  // The chat typing indicator is a live region too, so scope to the call notice.
  await expect(alicePage.getByRole("status").filter({ hasText: "Call declined" })).toBeVisible();
  await expect(bobPage.getByRole("dialog", { name: "Incoming audio call" })).toHaveCount(0);

  await alicePage.getByRole("button", { name: "Call history", exact: true }).click();
  const history = alicePage.getByRole("dialog", { name: "Call history" });
  await expect(history).toBeVisible();
  await expect(history.getByText("Outgoing call")).toBeVisible();
  await expect(history.getByText("Not answered")).toBeVisible();

  const bobConversation = bobPage.getByRole("button").filter({ hasText: aliceName }).first();
  await expect(bobConversation).toBeVisible();
  await bobConversation.click();
  await bobPage.getByRole("button", { name: "Call history", exact: true }).click();
  const bobHistory = bobPage.getByRole("dialog", { name: "Call history" });
  await expect(bobHistory.getByText("Missed call")).toBeVisible();

  await aliceContext.close();
  await bobContext.close();
});

test("accepting a call opens the call view and hangs up both sides", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const aliceName = `E2E Video Caller ${suffix}`;
  const bobName = `E2E Video Callee ${suffix}`;

  const aliceContext = await browser.newContext();
  const bobContext = await browser.newContext();
  const alicePage = await aliceContext.newPage();
  const bobPage = await bobContext.newPage();

  await register(alicePage, aliceName, `video-caller-${suffix}@example.com`);
  await register(bobPage, bobName, `video-callee-${suffix}@example.com`);

  await openDirectChat(alicePage, bobName);

  await alicePage.getByRole("button", { name: "Video call", exact: true }).click();
  await expect(alicePage.getByText("Ringing...")).toBeVisible();

  const incoming = bobPage.getByRole("dialog", { name: "Incoming video call" });
  await expect(incoming).toBeVisible();
  await incoming.getByRole("button", { name: "Accept" }).click();

  // The e2e server runs without LiveKit credentials, so the call view reports
  // that calling is not configured instead of joining a real room.
  await expect(bobPage.getByText("Calling is not configured yet.")).toBeVisible();
  await expect(alicePage.getByText("Calling is not configured yet.")).toBeVisible();

  await bobPage.getByRole("button", { name: "Close" }).click();
  await expect(bobPage.getByText("Calling is not configured yet.")).toHaveCount(0);

  // Hanging up on one side ends the call for the other side too.
  await expect(alicePage.getByText("Calling is not configured yet.")).toHaveCount(0);

  await aliceContext.close();
  await bobContext.close();
});

test("a group call rings members and survives a decline", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const ownerName = `E2E Call Owner ${suffix}`;
  const memberName = `E2E Call Member ${suffix}`;
  const groupName = `Call group ${suffix}`;

  const ownerContext = await browser.newContext();
  const memberContext = await browser.newContext();
  const ownerPage = await ownerContext.newPage();
  const memberPage = await memberContext.newPage();

  await register(ownerPage, ownerName, `call-owner-${suffix}@example.com`);
  await register(memberPage, memberName, `call-member-${suffix}@example.com`);

  await ownerPage.getByRole("button", { name: "New group" }).click();
  const createDialog = ownerPage.getByRole("dialog");
  await createDialog.getByLabel("Group name").fill(groupName);
  await createDialog.getByLabel("Description").fill("A group call end-to-end test");
  await createDialog.getByText("Private", { exact: true }).click();
  await createDialog.getByRole("button", { name: "Create group" }).click();
  await expect(ownerPage.getByText(groupName, { exact: true }).first()).toBeVisible();

  await ownerPage.getByRole("button", { name: "Group info" }).click();
  const infoDialog = ownerPage.getByRole("dialog");
  await infoDialog.getByRole("button", { name: "Create invite link" }).click();
  const inviteUrl = (await infoDialog.locator("p.font-mono").first().textContent())?.trim();
  expect(inviteUrl).toContain("/en/join/");
  await infoDialog.getByRole("button", { name: "Close" }).click();
  await expect(ownerPage.getByRole("dialog", { name: "Group info" })).toHaveCount(0);

  await memberPage.goto(inviteUrl as string);
  await expect(memberPage.getByRole("heading", { name: groupName })).toBeVisible();
  await memberPage.getByRole("button", { name: "Join group" }).click();
  await expect(memberPage).toHaveURL(/\/en\/chat\?conversation=/);
  await expect(memberPage.getByText(groupName, { exact: true }).first()).toBeVisible();

  // The chat page opens before its socket connects; wait for the connection
  // banner to clear so the call invite cannot be missed during the handshake.
  await expect(memberPage.getByText("Connecting...")).toHaveCount(0);
  await expect(memberPage.getByText("Connection lost. Reconnecting...")).toHaveCount(0);

  // Any member can start a group call from the group header.
  await ownerPage.getByRole("button", { name: "Audio call", exact: true }).click();
  await expect(ownerPage.getByText("Calling is not configured yet.")).toBeVisible();

  const incoming = memberPage.getByRole("dialog", { name: /is calling the group/ });
  await expect(incoming).toBeVisible();
  await expect(incoming.getByText(groupName).first()).toBeVisible();
  await expect(incoming.getByText(ownerName).first()).toBeVisible();

  // Declining one invite must not end the call for the starter.
  await incoming.getByRole("button", { name: "Decline" }).click();
  await expect(memberPage.getByRole("dialog", { name: /is calling the group/ })).toHaveCount(0);
  await expect(ownerPage.getByText("Calling is not configured yet.")).toBeVisible();

  await ownerPage.getByRole("button", { name: "Close" }).click();
  await expect(ownerPage.getByText("Calling is not configured yet.")).toHaveCount(0);

  await ownerPage.getByRole("button", { name: "Call history", exact: true }).click();
  const history = ownerPage.getByRole("dialog", { name: "Call history" });
  await expect(history.getByText("Group call")).toBeVisible();

  await ownerContext.close();
  await memberContext.close();
});
