// The members page, the search dialog, and signing out.
import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register, typeAtEnd } from './helpers.js';

const box = (page) => page.getByRole('combobox', { name: 'Search titles and text' });
const dialog = (page, name) => page.getByRole('dialog', { name });

async function write(page, title, ...lines) {
  await newDocument(page);
  await page.keyboard.type(title);
  for (const line of lines) {
    await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  await expectStatus(page, 'Stored on server');
  // The server reads a document's words for searching a moment after it stores them.
  const last = [title, ...lines].at(-1).slice(-90);
  await expect.poll(async () => (await (await page.request.get('/api/search', { params: { q: last } })).json()).results.length).toBeGreaterThan(0);
}

/** An owner on the members page and an editor who has joined, each in their own browser. */
async function two(browser, name) {
  const [owner, other] = [person('Olga'), person('Edwin')];
  const [ownerPage, otherPage] = await Promise.all([owner, other].map(async (account) => {
    const page = await (await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] })).newPage();
    await register(page, account);
    return page;
  }));
  await createWorkspace(ownerPage, name);
  const home = ownerPage.url();
  await otherPage.goto(await inviteLink(ownerPage, home, other.email));
  await otherPage.getByRole('button', { name: 'Join as editor' }).click();
  await otherPage.waitForURL(home);
  await ownerPage.goto(`${home}/members`);
  await expect(ownerPage.getByRole('button', { name: 'Role of Edwin: Editor' })).toBeVisible();
  return { ownerPage, otherPage, home, other };
}

const choices = (page, name) => page.getByRole('menu', { name: `Role of ${name}` });
const role = (page, name) => page.getByRole('button', { name: new RegExp(`^Role of ${name}:`) });

test('the members page keeps its place while the people arrive', async ({ browser }) => {
  const { ownerPage: page, home } = await two(browser, 'Steady');
  await inviteLink(page, home, 'gus@people.example'); // one invitation waiting, which the page can't know beforehand
  for (const width of [360, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route('**/api/workspaces/*/{members,invitations}', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`${home}/members`);
    const list = page.locator('main ul[aria-busy]');
    await expect(list).toHaveAttribute('aria-busy', 'true');
    const before = await list.boundingBox();
    release();
    await expect(list).toHaveAttribute('aria-busy', 'false');
    await expect(role(page, 'Edwin')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Waiting to join' })).toBeVisible();
    const after = await list.boundingBox();
    expect(Math.abs(after.y - before.y), `top at ${width}px`).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - before.height), `height at ${width}px`).toBeLessThanOrEqual(1);
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('an owner invites, copies the link, withdraws it, changes a role and removes someone', async ({ browser }) => {
  const { ownerPage: page, otherPage, home } = await two(browser, 'Managing');

  await page.getByLabel('Email address').fill('not an address');
  await page.getByRole('button', { name: 'Create invite link' }).click();
  await expect(page.getByLabel('Email address')).toBeFocused();
  await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Email address').fill('dana@people.example');
  await page.keyboard.press('Enter');

  const copy = page.getByRole('button', { name: 'Copy link' });
  const size = await copy.boundingBox();
  await copy.click();
  const copied = page.getByRole('button', { name: 'Copied' });
  await expect(copied).toBeVisible();
  expect((await copied.boundingBox()).width).toBe(size.width);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.getByLabel('Invite link').inputValue());

  // A withdrawn link is not left on the page as if it still worked.
  await page.getByRole('button', { name: 'Withdraw the invitation for dana@people.example' }).click();
  await expect(page.getByLabel('Invite link')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Waiting to join' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'People in this workspace' })).toBeFocused();

  // Each role says what it means where it is chosen; the arrow keys alone change nothing.
  await role(page, 'Edwin').focus();
  await page.keyboard.press('Enter');
  const menu = choices(page, 'Edwin');
  await expect(menu.getByRole('menuitemradio', { name: /^Viewer .*can’t change anything/ })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(role(page, 'Edwin')).toHaveAccessibleName('Role of Edwin: Editor');
  await page.keyboard.press('Enter');
  await expect(role(page, 'Edwin')).toHaveAccessibleName('Role of Edwin: Viewer');
  await expect(role(page, 'Edwin')).toBeFocused();
  await expect(page.getByText('Edwin is now a viewer.').last()).toBeVisible();

  // What a viewer sees instead.
  await otherPage.goto(`${home}/members`);
  await expect(otherPage.getByText('You’re a viewer: only an owner can invite people or change roles.')).toBeVisible();
  await expect(otherPage.getByRole('button', { name: /^Role of/ })).toHaveCount(0);

  // Pressing Enter too soon keeps the person.
  await role(page, 'Edwin').click();
  await page.getByRole('menuitem', { name: 'Remove from workspace…' }).click();
  await expect(dialog(page, 'Remove Edwin?').getByRole('button', { name: 'Keep them' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page, 'Remove Edwin?')).toBeHidden();
  await expect(role(page, 'Edwin')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await dialog(page, 'Remove Edwin?').getByRole('button', { name: 'Remove' }).click();
  await expect(role(page, 'Edwin')).toHaveCount(0);
  await expect(page.getByText('1 person. You’re an owner.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'People in this workspace' })).toBeFocused();
});

test('near the bottom of the window a role menu opens upwards, and the page stays where it is', async ({ browser }) => {
  const { ownerPage: page } = await two(browser, 'Upwards');
  const button = role(page, 'Edwin');
  await page.evaluate(() => window.scrollTo(0, 0));
  const { y, height } = await button.boundingBox();
  await page.setViewportSize({ width: 1280, height: Math.ceil(y + height + 40) });
  await button.click();
  const menu = await choices(page, 'Edwin').boundingBox();
  expect(menu.y + menu.height).toBeLessThanOrEqual(y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('the only owner cannot step down or leave; with a second owner, stepping down asks first', async ({ browser }) => {
  const { ownerPage: page } = await two(browser, 'Owners');
  await role(page, 'Olga').click();
  await expect(page.getByText('You’re the only owner. Make someone else an owner before you change your own role.')).toBeVisible();
  await choices(page, 'Olga').getByRole('menuitemradio', { name: /^Viewer/ }).click({ force: true });
  await expect(dialog(page, /./)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Leave this workspace…' })).toHaveCount(0);

  await role(page, 'Edwin').click();
  await choices(page, 'Edwin').getByRole('menuitemradio', { name: /^Owner/ }).click();
  await expect(page.getByRole('button', { name: 'Leave this workspace…' })).toBeVisible();
  await role(page, 'Olga').click();
  await choices(page, 'Olga').getByRole('menuitemradio', { name: /^Editor/ }).click();
  await dialog(page, 'Stop being an owner?').getByRole('button', { name: 'Become an editor' }).click();
  // The page follows the new role at once.
  await expect(page.getByText('You’re an editor: only an owner can invite people or change roles.')).toBeVisible();
  await expect(page.getByLabel('Email address')).toHaveCount(0);
  await page.getByRole('button', { name: 'Leave this workspace…' }).click();
  await dialog(page, 'Leave Owners?').getByRole('button', { name: 'Leave workspace' }).click();
  await page.waitForURL(/\/w$/);
});

test('offline, the members page says why nothing can be changed, and recovers by itself', async ({ browser }) => {
  const { ownerPage: page, home } = await two(browser, 'Cut off');
  await page.context().setOffline(true);
  await role(page, 'Edwin').click();
  await expect(page.getByText('Changing who is here needs a connection.')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByLabel('Email address').fill('eli@people.example');
  await page.getByRole('button', { name: 'Create invite link' }).click();
  await expect(page.getByRole('alert')).toContainText('You’re offline');
  await expect(page.getByLabel('Email address')).toHaveValue('eli@people.example');
  await page.context().setOffline(false);

  // Opened without a connection, it has no list to show, and gets it when the connection is back.
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
  await page.context().setOffline(true);
  await page.goto(`${home}/members`);
  await expect(page.getByText('It isn’t kept on this device. The list appears here when you’re back online.')).toBeVisible();
  await page.context().setOffline(false);
  await expect(role(page, 'Edwin')).toBeVisible();
});

test('search marks what matched, from the start of a word, and works from the keyboard', async ({ page }) => {
  await register(page, person('Seeker'));
  await createWorkspace(page, 'Seeking');
  await write(page, 'Thermal notes', 'A long first line about many other things entirely, so the match is far along: the HEAT flows <b>out</b> of the block.');
  await page.goto(page.url().replace(/\/d\/.*/, ''));
  await write(page, 'Heat pumps', 'Nothing else.');

  await page.keyboard.press('Control+k');
  await expect(box(page)).toBeFocused();
  await page.keyboard.type('heat');
  const results = page.getByRole('listbox').getByRole('option');
  await expect(results).toHaveCount(2);
  await expect(results.nth(0).locator('mark')).toHaveText('Heat');
  await expect(results.nth(1).locator('mark')).toHaveText('HEAT');
  await expect(results.nth(1)).toContainText(/…(\w+ )+/);
  // Two words, and characters that would be markup or a pattern anywhere else.
  await box(page).fill('heat  flows <B>out</b>');
  await expect(results).toHaveCount(1);
  await expect(results.locator('mark')).toHaveText('HEAT flows <b>out</b>');

  await box(page).fill('heat');
  await expect(results).toHaveCount(2);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(results.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(editor(page)).toContainText('Thermal notes');
  await expect(dialog(page, 'Search documents')).toBeHidden();
});

test('while typing, results stay until newer ones come, never go back to older ones, and the dialog keeps its size', async ({ page }) => {
  await register(page, person('Typist'));
  await createWorkspace(page, 'Typing');
  let slow = false;
  const answers = { al: ['Alder', 'Alpine'], alp: ['Alpine'], alpx: [] };
  // The answer for “al” is slow, and arrives after the one for “alp”.
  await page.route('**/api/search?*', async (route) => {
    const q = new URL(route.request().url()).searchParams.get('q');
    if (q === 'al' && slow) await new Promise((resolve) => setTimeout(resolve, 900));
    const results = (answers[q] ?? []).map((title, index) => ({ id: `${index}`.padStart(24, '0'), workspaceId: '0'.repeat(24), title, snippet: null }));
    await route.fulfill({ json: { results } }).catch(() => {});
  });
  await page.getByRole('button', { name: 'Search' }).click();
  await box(page).fill('al');
  const results = page.getByRole('listbox').getByRole('option');
  await expect(results).toHaveCount(2);
  await page.evaluate(() => {
    const frame = document.querySelector('dialog[open]');
    window.seen = { heights: new Set(), empty: false };
    const watch = () => {
      window.seen.heights.add(Math.round(frame.getBoundingClientRect().height));
      if (!frame.querySelector('[role=option]')) window.seen.empty = true;
      requestAnimationFrame(watch);
    };
    watch();
  });
  await box(page).fill('alp');
  await expect(results).toHaveCount(1);
  expect(await page.evaluate(() => window.seen.empty)).toBe(false);

  slow = true;
  await box(page).fill('al');
  await page.waitForTimeout(300);
  await box(page).fill('alp');
  await page.waitForTimeout(1200);
  await expect(results).toHaveText(['Alpine']);

  await box(page).fill('alpx');
  await expect(page.getByText('No documents match “alpx”.')).toBeVisible();
  // Enter while the answer is on its way opens nothing that isn't an answer to these words.
  await box(page).fill('al');
  await page.keyboard.press('Enter');
  await expect(dialog(page, 'Search documents')).toBeVisible();
  expect(await page.evaluate(() => [...window.seen.heights])).toHaveLength(1);
});

test('search says when it failed, and offline that it looks only at titles on this device', async ({ page, context }) => {
  await register(page, person('Away'));
  await createWorkspace(page, 'Away');
  await write(page, 'Harbour log', 'Tide tables and moorings.');
  await page.route('**/api/search?*', (route) => route.fulfill({ status: 500, json: { error: { code: 'internal', message: 'Something went wrong on the server.' } } }));
  await page.keyboard.press('Control+k');
  await page.keyboard.type('harbour');
  await expect(page.getByText('Something went wrong on the server.')).toBeVisible();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(1);

  await context.setOffline(true);
  await expect(page.getByText('You’re offline, so this looks only at the titles of the one document on this device.')).toBeVisible();
  await expect(page.getByRole('listbox').getByRole('option').locator('mark')).toHaveText('Harbour');
  await box(page).fill('moorings');
  await expect(page.getByText(/None match “moorings”/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('listbox').getByRole('option').locator('mark')).toHaveText('moorings');
});

test('signing out: erasing unsent edits takes a choice, a tick and a press, and moves nothing', async ({ page, context }) => {
  await register(page, person('Leaver'));
  await createWorkspace(page, 'Leaving');
  await write(page, 'Draft');
  await context.setOffline(true);
  await typeAtEnd(page, 'unsent');
  await expectStatus(page, 'Saved on this device only');
  await page.getByRole('button', { name: /^Account:/ }).click();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  const signOut = dialog(page, 'Sign out');
  await expect(signOut.getByText('signing in again needs a connection')).toBeVisible();
  await expect(signOut.getByText(/^Draft: \d+ edits$/)).toBeVisible();
  const stay = signOut.getByRole('button', { name: 'Stay signed in' });
  await page.waitForTimeout(300);
  const before = [await signOut.boundingBox(), await stay.boundingBox()];
  await signOut.getByRole('radio', { name: /^Erase my documents/ }).check();
  const erase = signOut.getByRole('button', { name: 'Erase and sign out' });
  await expect(erase).toBeDisabled();
  expect([await signOut.boundingBox(), await stay.boundingBox()]).toEqual(before);
  await signOut.getByRole('checkbox', { name: /Erase the unsent edits too/ }).check();
  await expect(erase).toBeEnabled();
  // Changing one's mind goes back to the safe choice, and the tick has to be given again.
  await signOut.getByRole('radio', { name: /^Keep my documents/ }).check();
  await expect(signOut.getByRole('button', { name: 'Sign out' })).toBeEnabled();
  await signOut.getByRole('radio', { name: /^Erase my documents/ }).check();
  await expect(erase).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Account:/ })).toBeFocused();

  // Back online, the dialog sees the last edit stored while it is open.
  await page.getByRole('button', { name: /^Account:/ }).click();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  await expect(signOut.getByText('Some changes haven’t reached the server')).toBeVisible();
  await context.setOffline(false);
  await expect(signOut.getByText('Everything you wrote on this device is stored on the server.')).toBeVisible({ timeout: 20_000 });
});

test('a sign-out the server refuses says so and leaves you signed in', async ({ page }) => {
  await register(page, person('Refused'));
  await createWorkspace(page, 'Refusing');
  await page.route('**/api/auth/logout', (route) => route.fulfill({ status: 500, json: { error: { code: 'internal', message: 'Something went wrong on the server.' } } }));
  await page.getByRole('button', { name: /^Account:/ }).click();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  await dialog(page, 'Sign out').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('alert')).toHaveText('You’re still signed in: Something went wrong on the server.');
});

test('signing in again after the session ended keeps the page that was open', async ({ page, context }) => {
  const account = person('Returner');
  await register(page, account);
  await createWorkspace(page, 'Returning');
  await page.goto(`${page.url()}/members`);
  await expect(role(page, 'Returner')).toBeVisible();
  await context.clearCookies();
  await page.getByLabel('Email address').fill('fay@people.example');
  await page.getByRole('button', { name: 'Create invite link' }).click();
  const ended = dialog(page, 'Your session ended');
  await expect(ended.getByLabel('Password')).toBeFocused();

  // Put aside, it leaves a note that covers neither the header nor its menus.
  await ended.getByRole('button', { name: 'Keep working' }).click();
  await page.getByRole('button', { name: /^Account:/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await ended.getByLabel('Password').fill('not the password');
  await page.keyboard.press('Enter');
  await expect(ended.getByText('That password doesn’t match this account.')).toBeVisible();
  await expect(ended.getByLabel('Password')).toBeFocused();
  await ended.getByLabel('Password').fill(account.password);
  await page.keyboard.press('Enter');
  await expect(ended).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Members' })).toBeVisible();
  await expect(role(page, 'Returner')).toBeVisible();
  // What was typed is still there, and now it works.
  await expect(page.getByLabel('Email address')).toHaveValue('fay@people.example');
  await page.getByRole('button', { name: 'Create invite link' }).click();
  await expect(page.getByLabel('Invite link')).toBeVisible();
});
