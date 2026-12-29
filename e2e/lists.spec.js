import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register } from './helpers.js';

/** Asks the server directly, as the person signed in on this page. */
async function send(page, method, path, data) {
  const response = await page.request.fetch(`/api${path}`, { method, data, headers: { 'X-SyncSpace-Request': '1', Origin: new URL(page.url()).origin } });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return response.status() === 204 ? null : response.json();
}
const workspaceId = (page) => page.url().match(/\/w\/([a-f0-9]{24})/)[1];
const addDocument = async (page, id, title) => (await send(page, 'POST', `/workspaces/${id}/documents`, { title })).document;
const sheet = (page, title) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title }) }).locator('[data-sheet]');
const shiftOf = (locator) => locator.evaluate((element) => Math.round(new DOMMatrix(getComputedStyle(element).transform).e));

test('a document with unsent edits slips out of the stack, says so, and slides back once they are stored', async ({ page, context }) => {
  await register(page, person('Stack'));
  await createWorkspace(page, 'Stacked');
  await addDocument(page, workspaceId(page), 'Beside it');
  await newDocument(page);
  await page.keyboard.type('River notes');
  await expectStatus(page, 'Stored on server');
  // The app shell is kept on this device once its service worker is in charge.
  await page.waitForFunction(() => navigator.serviceWorker?.ready);
  await page.reload();
  await expect(editor(page)).toContainText('River notes');

  await context.setOffline(true);
  await editor(page).locator('.ss-title').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' in flood');
  await expectStatus(page, 'Saved on this device only');
  await page.goBack();
  const river = sheet(page, 'River notes in flood');
  await expect(river).toContainText('9 unsent edits on this device');
  await expect.poll(() => shiftOf(river)).toBe(10);
  const beside = sheet(page, 'Beside it');
  await expect(beside).toContainText('Not on this device');
  expect(await shiftOf(beside)).toBe(0);

  // Opened again without a connection: the saved list, with the title as it is written here.
  await page.reload();
  await expect(page.getByText(/^2 documents, as saved on this device at /)).toBeVisible();
  await expect(river).toContainText('9 unsent edits on this device');
  expect(await shiftOf(river)).toBe(10);
  await page.getByRole('button', { name: 'New document' }).click();
  await expect(page.getByText('New documents need a connection.').last()).toBeVisible();

  // Back online it is stored and slides home from where it lay.
  await river.evaluate((element) => {
    window.places = [];
    const watch = () => {
      window.places.push(new DOMMatrix(getComputedStyle(element).transform).e);
      requestAnimationFrame(watch);
    };
    watch();
  });
  await context.setOffline(false);
  await expect.poll(() => shiftOf(river), { timeout: 20_000 }).toBe(0);
  await expect(river).not.toContainText('unsent');
  await expect(page.getByText('2 documents. You’re an owner.')).toBeVisible();
  const places = await page.evaluate(() => window.places);
  expect(places.filter((x) => x > 0.5 && x < 9.5).length).toBeGreaterThan(2);
  expect(places.every((x, index) => index === 0 || x <= places[index - 1] + 0.01), 'it never turns back on the way').toBe(true);
});

for (const width of [390, 1440]) {
  test(`nothing moves while the documents arrive (${width}px)`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await register(page, person('Still'));
    await createWorkspace(page, 'Arriving');
    const id = workspaceId(page);
    for (const title of ['One', 'A title long enough to need a second line on every telephone there is, and then some more', 'Three']) await addDocument(page, id, title);
    await page.addInitScript(() => {
      window.shifts = [];
      new PerformanceObserver((list) => window.shifts.push(...list.getEntries().map((entry) => entry.value))).observe({ type: 'layout-shift', buffered: true });
    });
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route(`**/api/workspaces/${id}/{documents,members,activity}`, async (route) => {
      await held;
      await route.continue();
    });
    await page.reload();
    await expect(page.getByText('Loading the documents…')).toBeAttached();
    const activity = page.getByRole('heading', { name: 'Recent activity' });
    const before = await activity.boundingBox();
    release();
    await expect(page.getByRole('link', { name: 'Three' }).first()).toBeVisible();
    await expect(page.getByText('created the workspace')).toBeVisible();
    expect(await activity.boundingBox()).toEqual(before);
    expect(await page.evaluate(() => window.shifts.reduce((sum, value) => sum + value, 0))).toBeLessThan(0.01);
    await context.close();
  });
}

test('the list works from the keyboard: one stop for each document, described by its facts', async ({ page }) => {
  await register(page, person('Keys'));
  await createWorkspace(page, 'Keys');
  const id = workspaceId(page);
  await addDocument(page, id, 'First');
  await addDocument(page, id, 'Second');
  await page.reload();
  const second = page.getByRole('main').getByRole('listitem').getByRole('link', { name: 'Second', exact: true }).first();
  await expect(second).toHaveAccessibleDescription(/^Edited by you\s*just now$/);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); // Skip to content
  await page.getByRole('button', { name: 'New document' }).focus();
  await page.keyboard.press('Tab');
  await expect(second).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('main').getByRole('link', { name: 'First', exact: true }).first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(editor(page)).toContainText('First');
});

test('the trash restores and deletes, keeps the keyboard’s place, and a viewer is told who can', async ({ page, browser }) => {
  const viewer = person('Reader');
  const viewerPage = await (await browser.newContext()).newPage();
  await register(viewerPage, viewer);
  await register(page, person('Keeper'));
  await createWorkspace(page, 'Bins');
  const id = workspaceId(page);
  const home = page.url();
  for (const title of ['Old agenda', 'Draft letter', 'Shopping']) await send(page, 'POST', `/documents/${(await addDocument(page, id, title)).id}/trash`);
  await viewerPage.goto(await inviteLink(page, home, viewer.email, 'viewer'));
  await viewerPage.getByRole('button', { name: 'Join as viewer' }).click();
  await viewerPage.waitForURL(home);
  await expect(viewerPage.getByText('When an editor starts a document, it appears here.')).toBeVisible();
  await viewerPage.goto(`${home}/trash`);
  await expect(viewerPage.getByRole('heading', { name: 'Shopping' })).toBeVisible();
  await expect(viewerPage.getByText('Editors can bring these documents back, and owners can delete them permanently.')).toBeVisible();
  await expect(viewerPage.getByRole('button', { name: /Restore|Delete/ })).toHaveCount(0);

  await page.goto(`${home}/trash`);
  const row = (title) => page.getByRole('listitem').filter({ hasText: title });
  await row('Draft letter').getByRole('button', { name: 'Restore' }).focus();
  await page.keyboard.press('Enter');
  await expect(row('Draft letter')).toHaveCount(0);
  await expect(row('Old agenda').getByRole('button', { name: 'Restore' })).toBeFocused();

  await row('Shopping').getByRole('button', { name: 'Delete permanently' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete permanently?' });
  await expect(dialog).toContainText('Shopping, its history and every saved version are removed for everyone.');
  await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(row('Shopping').getByRole('button', { name: 'Delete permanently' })).toBeFocused();
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(row('Shopping')).toHaveCount(0);
  await row('Old agenda').getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText(/^Nothing here\./)).toBeVisible();

  await page.getByRole('link', { name: 'Bins', exact: true }).click();
  await expect(page.getByText('2 documents. You’re an owner.')).toBeVisible();
});

test('the tray opens with the current document in sight, and the workspace menu on the current workspace', async ({ page }) => {
  await register(page, person('Many'));
  await createWorkspace(page, 'Workspace 00');
  const id = workspaceId(page);
  const oldest = await addDocument(page, id, 'The oldest');
  for (let index = 0; index < 40; index += 1) await addDocument(page, id, `Document ${index}`);
  for (let index = 1; index < 16; index += 1) await send(page, 'POST', '/workspaces', { name: `Workspace ${String(index).padStart(2, '0')}` });
  await page.goto(`/w/${id}/d/${oldest.id}`);
  const tray = page.getByRole('navigation', { name: 'Documents in this workspace' });
  await expect(tray.getByRole('link', { name: 'The oldest' })).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  const { workspaces } = await send(page, 'GET', '/workspaces');
  await page.goto(`/w/${workspaces.at(-1).id}`);
  await page.getByRole('button', { name: 'Workspace 15' }).click();
  await expect(page.getByRole('menuitem', { name: /Workspace 15/ })).toBeFocused();
});

test('when the server stops answering, the lists come back by themselves once it does', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await register(page, person('Patient'));
  await createWorkspace(page, 'Patience');
  const home = page.url();
  await addDocument(page, workspaceId(page), 'Kept list');
  await page.reload();
  await expect(sheet(page, 'Kept list')).toBeVisible();

  // The browser has a network all along; only the server is silent.
  await page.route('**/api/**', (route) => route.abort());
  await page.goto(`${home}/trash`);
  await expect(page.getByText('It isn’t kept on this device. The server can’t be reached. The list appears here as soon as the server answers.')).toBeVisible();
  await expect(page.getByText('The SyncSpace server can’t be reached.')).toBeVisible();
  // Asking again by itself does not take the message away in between.
  await page.evaluate(() => {
    window.said = true;
    new MutationObserver(() => (window.said &&= document.body.textContent.includes('The trash needs a connection'))).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.waitForRequest('**/documents?trash=1', { timeout: 10_000 });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.said)).toBe(true);

  await page.getByRole('link', { name: 'Patience', exact: true }).click();
  await expect(page.getByText(/^1 document, as saved on this device at /)).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
  await expect(page.getByText('1 document. You’re an owner.')).toBeVisible({ timeout: 25_000 });
  await expect(page.getByText('The SyncSpace server can’t be reached.')).toHaveCount(0);
  await context.close();
});

test('a document titled a moment ago keeps its title in the tray when the next one is started', async ({ page }) => {
  await register(page, person('Quick'));
  await createWorkspace(page, 'Quickly');
  await newDocument(page);
  await page.keyboard.type('Field notes');
  const tray = page.getByRole('navigation', { name: 'Documents in this workspace' });
  await expect(tray.getByRole('link', { name: 'Field notes' })).toBeVisible();
  await page.evaluate(() => {
    window.lost = 0;
    const watch = () => {
      if (!document.querySelector('nav[aria-label^="Documents"]')?.textContent.includes('Field notes')) window.lost += 1;
      requestAnimationFrame(watch);
    };
    watch();
  });
  const first = page.url();
  const recorded = page.waitForResponse((response) => /\/workspaces\/\w+\/documents$/.test(response.url()) && response.request().method() === 'GET');
  await tray.getByRole('button', { name: 'New document' }).click();
  await expect(tray.getByRole('link', { name: 'Untitled' })).toHaveAttribute('aria-current', 'page');
  expect(page.url()).not.toBe(first);
  expect((await (await recorded).json()).documents.map((document) => document.title).sort()).toEqual(['', 'Field notes']);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.lost)).toBe(0);
});

test('every page has its bar and its heading in the same place, and its name on the browser tab', async ({ page }) => {
  await register(page, person('Tidy'));
  await createWorkspace(page, 'Tidy');
  const home = page.url();
  const places = {};
  for (const [name, path] of [['Members', `${home}/members`], ['Trash', `${home}/trash`], ['New workspace', '/w?new=1']]) {
    await page.goto(path);
    const heading = page.getByRole('heading', { level: 1, name });
    await expect(heading).toBeVisible();
    await expect(page).toHaveTitle(name === 'New workspace' ? 'New workspace - SyncSpace' : `${name}, Tidy - SyncSpace`);
    const at = async (locator) => (({ x, y, height }) => [x, y, height].map(Math.round))(await locator.boundingBox());
    places[name] = { brand: await at(page.getByRole('link', { name: 'SyncSpace' })), search: await at(page.getByRole('button', { name: 'Search' })), heading: await at(heading) };
  }
  expect(places.Trash).toEqual(places.Members);
  expect(places['New workspace'].search).toEqual(places.Members.search);
  expect(places['New workspace'].brand[0]).toBe(places.Members.brand[0]);
  await page.goto(home);
  await expect(page).toHaveTitle('Tidy - SyncSpace');
});
