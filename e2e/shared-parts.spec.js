import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, newDocument, person, register, statusButton } from './helpers.js';

const strip = (page) => page.getByRole('status').filter({ hasText: 'You’re offline.' });

test('offline, the banner and the copies panel never disagree about what is unsent', async ({ page, context }) => {
  await register(page, person('Count'));
  await createWorkspace(page, 'Counting');
  await newDocument(page);
  await page.keyboard.type('Tally');
  await page.keyboard.press('Enter');
  await expectStatus(page, 'Stored on server');

  await context.setOffline(true);
  await expect(strip(page)).toBeVisible();
  await expect(strip(page)).not.toContainText('waiting');
  // Offline with nothing unsent must not look like "Stored on server": both squares are dashed.
  await expect(statusButton(page).locator('rect[stroke-dasharray]')).toHaveCount(2);
  await page.keyboard.type('Twenty characters ok');
  const copies = page.getByRole('region', { name: 'Copies of this document' });
  await expect(copies).toContainText('20 edits are only on this device');
  // The banner counts documents: it says nothing about how many edits, so it cannot be wrong.
  await expect(strip(page)).toContainText('1 document has edits waiting to sync.');
  await expect(strip(page)).not.toContainText(/\d+ edits? /);

  // Once everything is stored, going offline again has nothing waiting.
  await context.setOffline(false);
  await expectStatus(page, 'Stored on server');
  await context.setOffline(true);
  await expect(strip(page)).toBeVisible();
  await expect(strip(page)).not.toContainText('waiting');
});

test('dialogs open ready to type and give focus back', async ({ page }) => {
  await register(page, person('Focus'));
  await createWorkspace(page, 'Focusing');
  await newDocument(page);
  await page.keyboard.type('Almanac');
  await expectStatus(page, 'Stored on server');

  // Search, opened from inside the document.
  await page.keyboard.press('Control+k');
  const search = page.getByRole('combobox', { name: 'Search titles and text' });
  await expect(search).toBeFocused();
  await page.keyboard.type('almanac');
  await expect(search).toHaveValue('almanac');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Search documents' })).toBeHidden();
  await expect(editor(page)).toBeFocused();

  // Closed while it is still opening, it closes; opened again, it is ready again.
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');

  // The link dialog.
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Add link' }).click();
  await expect(page.getByLabel('Web address or email')).toBeFocused();
});

for (const width of [320, 360, 390]) {
  test(`at ${width}px wide nothing in a header is cut off or nameless`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/');
    await page.evaluate(() => document.querySelector('#offline').scrollIntoView());
    await expect(page.getByRole('banner').getByRole('link', { name: 'Create an account' })).toBeVisible();
    for (const name of ['Sign in', 'Create an account']) {
      const link = page.getByRole('banner').getByRole('link', { name });
      const box = await link.boundingBox();
      expect(box.x, `${name} starts on screen`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} ends on screen`).toBeLessThanOrEqual(width);
      expect(await link.evaluate((element) => element.getClientRects().length && element.scrollWidth <= element.clientWidth + 1), `${name} fits its button`).toBe(true);
      expect(await link.evaluate((element) => { const range = document.createRange(); range.selectNodeContents(element); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size; }), `${name} is on one line`).toBe(1);
    }

    await register(page, person('Narrow'));
    await createWorkspace(page, 'Narrow');
    await newDocument(page);
    await page.keyboard.type('Thermodynamics revision notes');
    await expectStatus(page, 'Stored on server');
    await expect(page.getByRole('button', { name: 'History' })).toBeVisible();
    await expect(statusButton(page)).toContainText('Stored on server');
    const title = page.locator('[data-doc-bar-title]');
    await expect(title).toHaveText('Thermodynamics revision notes');
    expect((await title.boundingBox()).width, 'room for the title').toBeGreaterThan(110);
    const nameless = await page.locator('button:visible, a:visible').evaluateAll((controls) =>
      controls.filter((control) => !(control.getAttribute('aria-label') ?? control.innerText).trim()).map((control) => control.outerHTML.slice(0, 160)),
    );
    expect(nameless).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('menus work from the keyboard and can be reopened straight away', async ({ page }) => {
  await register(page, person('Menu'));
  await createWorkspace(page, 'Menus');
  const trigger = page.getByRole('button', { name: /^Theme:/ });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Theme' });
  await expect(menu.getByRole('menuitemradio', { name: 'Match this device' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  // Reopen during the closing movement.
  await page.keyboard.press('Enter');
  await expect(menu.getByRole('menuitemradio', { name: 'Match this device' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(menu).toBeHidden();
});


test('copying says what happened, also when the browser refuses', async ({ page }) => {
  await page.addInitScript(() => {
    window.refuse = true;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { if (window.refuse) throw new Error('denied'); } } });
  });
  await register(page, person('Copier'));
  await createWorkspace(page, 'Copying');
  await newDocument(page);
  const copy = async () => {
    await page.getByRole('button', { name: 'Document actions' }).click();
    await page.getByRole('menuitem', { name: 'Copy link' }).click();
  };
  await copy();
  await expect(page.getByText('This browser didn’t allow copying. Copy the address from the address bar.').last()).toBeVisible();
  // A failure stays until it is dismissed; it may say what to do next.
  await page.waitForTimeout(5500);
  await expect(page.getByText('This browser didn’t allow copying.').last()).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss message' }).click();
  await expect(page.getByRole('button', { name: 'Dismiss message' })).toBeHidden();
  await page.evaluate(() => { window.refuse = false; });
  await copy();
  await expect(page.getByText('Link copied.').last()).toBeVisible();
});

test('going offline does not move the page', async ({ page, context }) => {
  await register(page, person('Still'));
  await createWorkspace(page, 'Still');
  await newDocument(page);
  await page.keyboard.type('Steady');
  await expectStatus(page, 'Stored on server');
  const top = () => page.locator('.ss-prose').evaluate((element) => element.getBoundingClientRect().top);
  const before = await top();
  await context.setOffline(true);
  await expect(strip(page)).toBeVisible();
  expect(await top()).toBe(before);
});

test('an error goes away once the field is corrected, and a form says what is missing', async ({ page }) => {
  await register(page, person('Fixer'));
  await page.getByRole('button', { name: 'Create workspace' }).click();
  const name = page.getByLabel('Workspace name');
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await name.fill('Fixed');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
});

test('names without spaces wrap; nothing widens the page', async ({ page }) => {
  await register(page, { ...person('Long'), name: 'Aleksandra Wiśniewska-Kowalczyk von Hohenlohe-Langenburg' });
  await createWorkspace(page, 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerk planning, autumn 2026');
  const home = page.url();
  for (const width of [320, 390, 720]) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['', '/members']) {
      await page.goto(home + path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path || '/'} at ${width}px`).toBeLessThanOrEqual(0);
    }
    // The menu stays on screen, beside its button.
    await page.getByRole('button', { name: /^Donaudampf/ }).click();
    const box = await page.getByRole('menu', { name: 'Switch workspace' }).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await page.keyboard.press('Escape');
  }
});

test('an unavailable action says why, and the keyboard can reach it', async ({ page, context }) => {
  await register(page, person('Reason'));
  await createWorkspace(page, 'Reasons');
  await newDocument(page);
  await page.keyboard.type('Held');
  await expectStatus(page, 'Stored on server');
  await context.setOffline(true);
  await expect(strip(page)).toBeVisible();
  await page.getByRole('button', { name: 'Document actions' }).focus();
  await page.keyboard.press('Enter');
  const trash = page.getByRole('menuitem', { name: /Move to trash/ });
  await expect(trash).toHaveAccessibleName(/Needs a connection/);
  await page.keyboard.press('End');
  await expect(trash).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: /Move this document/ })).toBeHidden();
});

test('closing the history on a wide window opens nothing when the window narrows', async ({ page }) => {
  await register(page, person('Resize'));
  await createWorkspace(page, 'Resizing');
  await newDocument(page);
  await page.getByRole('button', { name: 'History' }).click();
  await page.getByRole('button', { name: 'Close history' }).click();
  await page.setViewportSize({ width: 900, height: 800 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('dialogs opened from a menu give focus back to its button, at any width', async ({ page }) => {
  await register(page, person('Return'));
  await createWorkspace(page, 'Returning');
  await newDocument(page);
  await page.keyboard.type('Kept');
  await expectStatus(page, 'Stored on server');
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    for (const [button, item, title] of [
      [/^Account:/, /Sign out/, 'Sign out'],
      ['Document actions', /Move to trash/, /Move this document/],
    ]) {
      const trigger = page.getByRole('button', { name: button });
      await trigger.focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('End');
      await expect(page.getByRole('menuitem', { name: item })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: title })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(trigger, `${title} at ${width}px`).toBeFocused();
    }
  }
});

test('nothing moves beside the words while they are being stored; a copy that is cut off slips out', async ({ page, context }) => {
  await register(page, person('Calm'));
  await createWorkspace(page, 'Calm');
  await newDocument(page);
  await page.keyboard.type('Quiet');
  await page.keyboard.press('Enter');
  await expectStatus(page, 'Stored on server');
  await page.waitForTimeout(500);
  // Every position the mark and this device's sheet are given from here on.
  await page.evaluate(() => {
    const mark = document.querySelector('main button[aria-label^="Sync status"] .ss-plate');
    const sheet = document.querySelector('[data-copy="device"]');
    const place = () => `${mark.getAttribute('transform')} ${sheet.style.transform}`;
    window.places = new Set([place()]);
    const watch = () => {
      window.places.add(place());
      requestAnimationFrame(watch);
    };
    watch();
  });
  const places = () => page.evaluate(() => window.places.size);
  await page.keyboard.type('Forty characters typed at a normal speed.', { delay: 60 });
  await expectStatus(page, 'Stored on server');
  expect(await places()).toBe(1);

  await context.setOffline(true);
  await page.keyboard.type('Out');
  await expect.poll(places).toBeGreaterThan(3);

  // It is violet for as long as it is out of line, on the way back too.
  await page.evaluate(() => {
    const sheet = document.querySelector('[data-copy="device"]');
    const now = () => ({ away: new DOMMatrix(getComputedStyle(sheet).transform).e, color: getComputedStyle(sheet).borderTopColor });
    window.wayBack = [now()];
    const watch = () => {
      window.wayBack.push(now());
      requestAnimationFrame(watch);
    };
    watch();
  });
  await context.setOffline(false);
  await expectStatus(page, 'Stored on server');
  await expect.poll(() => page.evaluate(() => window.wayBack[0].color !== window.wayBack.at(-1).color)).toBe(true);
  const colors = await page.evaluate(() => [...new Set(window.wayBack.filter(({ away }) => away > 0.05).map(({ color }) => color))]);
  expect(colors).toHaveLength(1);
});

test('a dialog opened from the keyboard is there at once; opened with the pointer it arrives', async ({ page }) => {
  await register(page, person('Instant'));
  await createWorkspace(page, 'Instant');
  // The opacity of the open dialog on the first frames it exists.
  const firstFrames = () =>
    page.evaluate(() => {
      window.seen = [];
      const watch = () => {
        const dialog = document.querySelector('dialog[open]');
        if (dialog) window.seen.push(Number(getComputedStyle(dialog).opacity));
        if (window.seen.length < 4) requestAnimationFrame(watch);
      };
      watch();
    });
  const seen = async () => {
    await page.waitForFunction(() => window.seen.length === 4);
    return page.evaluate(() => window.seen);
  };
  const account = page.getByRole('button', { name: /^Account:/ });
  await account.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await firstFrames();
  await page.keyboard.press('Enter');
  expect(await seen()).toEqual([1, 1, 1, 1]);
  await page.keyboard.press('Escape');

  await account.click();
  await firstFrames();
  await page.getByRole('menuitem', { name: /Sign out/ }).click();
  expect((await seen())[0]).toBeLessThan(1);
});
