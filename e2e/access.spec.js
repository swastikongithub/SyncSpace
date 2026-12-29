import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register } from './helpers.js';

test('outsiders cannot open a workspace or document by URL, and viewers cannot edit', async ({ browser }) => {
  const owner = person('Owner');
  const viewer = person('Viewer');
  const outsider = person('Outsider');
  const ownerPage = await (await browser.newContext()).newPage();
  const viewerPage = await (await browser.newContext()).newPage();
  const outsiderPage = await (await browser.newContext()).newPage();

  await register(viewerPage, viewer);
  await register(outsiderPage, outsider);
  await register(ownerPage, owner);
  await createWorkspace(ownerPage, 'Private group');
  await newDocument(ownerPage);
  await ownerPage.keyboard.type('Confidential');
  await expectStatus(ownerPage, 'Stored on server');
  const docUrl = ownerPage.url();
  const workspaceUrl = docUrl.replace(/\/d\/.*$/, '');

  // An outsider who guesses the URL sees nothing of the content.
  await outsiderPage.goto(docUrl);
  await expect(outsiderPage.getByRole('heading', { name: 'Workspace not found' })).toBeVisible();
  await expect(outsiderPage.getByText('Confidential')).toHaveCount(0);

  // A viewer can read but not edit.
  const link = await inviteLink(ownerPage, workspaceUrl, viewer.email, 'viewer');
  await viewerPage.goto(link);
  await viewerPage.getByRole('button', { name: 'Join as viewer' }).click();
  await viewerPage.goto(docUrl);
  await expect(editor(viewerPage)).toContainText('Confidential');
  await expect(editor(viewerPage)).toHaveAttribute('contenteditable', 'false');
  await expect(viewerPage.getByText('You’re a viewer in this workspace')).toBeVisible();
  await expectStatus(viewerPage, 'Up to date');

  // An invitation link only works for the address it was sent to.
  const another = await inviteLink(ownerPage, workspaceUrl, 'someone-else@e2e.syncspace.test', 'editor');
  await outsiderPage.goto(another);
  await expect(outsiderPage.getByText(/This invitation is for someone-else@e2e\.syncspace\.test/)).toBeVisible();
  await expect(outsiderPage.getByRole('button', { name: /^Join as/ })).toHaveCount(0);
});

const preview = (changes) => ({
  invitation: {
    workspaceName: 'Thermodynamics study group',
    role: 'editor',
    email: 'ana@home.example',
    invitedBy: 'Dee Test',
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    status: 'pending',
    ...changes,
  },
});
const invitationSays = (page, status, body) =>
  page.route('**/api/invitations/*', (route) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));

test('an invitation says who sent it, to what and as what, and leads to an account and back', async ({ browser }) => {
  const owner = person('Inviter');
  const guest = person('Guest');
  const ownerPage = await (await browser.newContext()).newPage();
  await register(ownerPage, owner);
  await createWorkspace(ownerPage, 'Field trip');
  const link = await inviteLink(ownerPage, ownerPage.url(), guest.email, 'viewer');

  const page = await (await browser.newContext()).newPage();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'Join Field trip' })).toBeVisible();
  const sheet = page.getByRole('main');
  await expect(sheet).toContainText('FromInviter');
  await expect(sheet).toContainText(`For${guest.email}`);
  await expect(sheet).toContainText('Read documents, without changing them');

  // The address is filled in, so it can't be the wrong one; then straight back here.
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page.getByLabel('Email')).toHaveValue(guest.email);
  await page.getByLabel('Your name').fill(guest.name);
  await page.getByLabel('Password', { exact: true }).fill(guest.password);
  await page.getByRole('button', { name: 'Create account' }).click();

  // Joining goes through, but its answer is lost: the page finds out rather than guessing.
  await page.route('**/api/invitations/*/accept', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole('button', { name: 'Join as viewer' }).click();
  await expect(page.getByRole('heading', { name: 'You’ve already joined Field trip' })).toBeVisible();
  await page.getByRole('link', { name: 'Open your workspaces' }).click();
  await expect(page.getByText('Field trip').first()).toBeVisible();

  // For anyone else the link is spent.
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'This invitation has already been used' })).toBeVisible();
});

test('an invitation that cannot be used says why, and what to do', async ({ page }) => {
  for (const [status, title] of [['expired', 'This invitation has expired'], ['revoked', 'This invitation was withdrawn']]) {
    await invitationSays(page, 200, preview({ status }));
    await page.goto(`/invite/${status}-token`);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByText('Ask Dee Test for a new link to Thermodynamics study group.')).toBeVisible();
    await page.unroute('**/api/invitations/*');
  }
  await page.goto('/invite/no-such-token-anywhere');
  await expect(page.getByRole('heading', { name: 'This invitation link doesn’t work' })).toBeVisible();

  // Not reaching the server says nothing about the link.
  await page.route('**/api/invitations/*', (route) => route.abort());
  await page.goto('/invite/unlucky-token');
  await expect(page.getByRole('heading', { name: 'The invitation could not be opened' })).toBeVisible();
  await page.unroute('**/api/invitations/*');
  await invitationSays(page, 200, preview());
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Join Thermodynamics study group' })).toBeVisible();
});

test('an invitation for another account offers to switch to it', async ({ page }) => {
  await register(page, person('Someone'));
  await invitationSays(page, 200, preview());
  await page.goto('/invite/for-ana-only-token');
  await expect(page.getByText('This invitation is for ana@home.example.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out and switch account' }).click();
  await expect(page).toHaveURL(/\/signin\?next=/);
  await expect(page.getByLabel('Email')).toHaveValue('ana@home.example');
});

test('an invitation nobody answers for can be asked for again', async ({ page }) => {
  let answering = false;
  await page.route('**/api/invitations/*', (route) =>
    answering ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(preview()) }) : undefined,
  );
  await page.goto('/invite/silent-token');
  await expect(page.getByRole('heading', { name: 'Opening your invitation…' })).toBeVisible();
  await expect(page.getByText('SyncSpace hasn’t answered yet.')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Opening your invitation…' })).toBeVisible();
  await expect(page.getByText('SyncSpace hasn’t answered yet.')).toBeVisible({ timeout: 15_000 });
  answering = true;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Join Thermodynamics study group' })).toBeVisible();
});

test('an unknown address says so, and offers what the person has', async ({ page }) => {
  await page.goto('/no/such/page');
  await expect(page).toHaveTitle('SyncSpace: nothing at this address');
  await expect(page.getByRole('heading', { name: 'There’s nothing at this address' })).toBeVisible();
  const name = await page.getByRole('link', { name: 'SyncSpace', exact: true }).boundingBox();
  expect(name.height, 'as easy to press as on every other page').toBeGreaterThanOrEqual(44);
  await page.getByRole('link', { name: 'Go to SyncSpace' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Write together');

  await register(page, person('Lost'));
  await page.goto('/no/such/page');
  await page.getByRole('link', { name: 'Open your workspaces' }).click();
  await expect(page.getByRole('heading', { name: 'Start a workspace' })).toBeVisible();
});
