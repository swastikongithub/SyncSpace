import { expect, test } from '@playwright/test';
import { createWorkspace, editor, expectStatus, inviteLink, newDocument, person, register, typeAtEnd } from './helpers.js';

const copies = (page) => page.getByRole('region', { name: 'Copies of this document' });

async function start(page, name) {
  await register(page, person(name));
  await createWorkspace(page, name);
  await newDocument(page);
  await page.keyboard.type('Ledger');
  await page.keyboard.press('Enter');
  await expectStatus(page, 'Stored on server');
}

/** Everything the panel says and where its sheets and lines are, on every frame from here on. */
const watch = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('#copies-heading').closest('section');
    const sheet = document.querySelector('[data-copy="device"]');
    const rows = panel.querySelector('ul');
    window.said = [];
    window.apart = [];
    window.tops = new Set();
    const look = () => {
      const words = panel.querySelector('p').textContent;
      if (window.said.at(-1) !== words) window.said.push(words);
      window.tops.add(Math.round(rows.getBoundingClientRect().top));
      // The sheet is violet while the words say that edits are only here, and until it is home again.
      const here = /only on this device/.test(words);
      const violet = sheet.hasAttribute('data-out');
      const sliding = new DOMMatrix(getComputedStyle(sheet).transform).e > 0;
      if (here ? !violet : violet && !sliding) window.apart.push(words);
      requestAnimationFrame(look);
    };
    look();
  });

test('the panel’s words hold still while someone writes, and change once with the sheet', async ({ page, context }) => {
  await start(page, 'Scribe');
  await expect(copies(page)).toContainText('Everything here is stored');
  await watch(page);
  await page.keyboard.type('Typed at an ordinary speed on a good connection.', { delay: 50 });
  await expect(copies(page)).toContainText('Everything here is stored');
  expect(await page.evaluate(() => window.said)).toEqual(['Everything here is stored', 'Sending your edits…', 'Everything here is stored']);

  await context.setOffline(true);
  await expect(copies(page)).toContainText('Nothing is waiting to be sent');
  await page.keyboard.type('Six on');
  await expect(copies(page)).toContainText('6 edits are only on this device');
  await context.setOffline(false);
  await expect(copies(page)).toContainText('Everything here is stored');
  const { said, apart, tops } = await page.evaluate(() => ({ said: window.said, apart: window.apart, tops: window.tops.size }));
  // Coming back, the words go straight from one truth to the next, without a flash of "Sending…".
  expect(said.at(-2)).toBe('6 edits are only on this device');
  expect(apart, 'the picture and the words disagreed').toEqual([]);
  expect(tops, 'the lines below moved').toBe(1);
});

test('a collaborator’s unsent edits show on their sheet and beside their name together', async ({ browser }) => {
  const ana = await (await browser.newContext()).newPage();
  const ben = await (await browser.newContext()).newPage();
  const account = person('Ben');
  await register(ben, account);
  await start(ana, 'Pair');
  const url = ana.url();
  const link = await inviteLink(ana, url.replace(/\/d\/.*$/, ''), account.email);
  await ben.goto(link);
  await ben.getByRole('button', { name: 'Join as editor' }).click();
  // Ben's connection carries everything except the server's confirmations, once `hold` is set.
  let hold = false;
  await ben.routeWebSocket(/\/ws\//, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => server.send(message));
    server.onMessage((message) => {
      if (!hold) socket.send(message);
    });
  });
  await ben.goto(url);
  await ana.goto(url);
  const here = ana.getByRole('region', { name: 'Here now' });
  await expect(here).toContainText('Ben');
  await expect(here).toContainText('Editing');
  hold = true;
  await typeAtEnd(ben, 'Held up');
  await expect(here).toContainText('Has edits still on the way');
  await expect(copies(ana)).toContainText('Ben has edits still on the way');
  await expect(copies(ana)).toContainText('Yours are stored.');
  // Ben leaves; Ana's panel says only what it still knows.
  await ben.context().close();
  await expect(here).toContainText('No one else has this document open.');
  await expect(copies(ana)).toContainText('Everything here is stored');
});

test('a document that opens at once shows its paper, never a loading picture', async ({ page }) => {
  await start(page, 'Swift');
  await page.addInitScript(() => {
    window.lines = 0;
    window.places = new Set();
    const look = () => {
      if (document.querySelector('main [aria-busy] [aria-hidden]')) window.lines += 1;
      const sheet = document.querySelector('main .bg-sheet.shadow-sheet');
      if (sheet) window.places.add(`${sheet.getBoundingClientRect().left} ${sheet.getBoundingClientRect().width}`);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.reload();
  await expect(editor(page)).toContainText('Ledger');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.lines)).toBe(0);
  expect(await page.evaluate(() => window.places.size), 'the sheet stays where it was').toBe(1);
});

test('a second tab says so and can take over with everything written', async ({ page, context }) => {
  await start(page, 'Tabs');
  await page.keyboard.type('Written in the first tab.');
  await expectStatus(page, 'Stored on server');
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByRole('heading', { name: 'This document is open in another tab' })).toBeVisible();
  await second.getByRole('button', { name: 'Edit here instead' }).click();
  await expect(editor(second)).toContainText('Written in the first tab.');
  await expect(page.getByRole('heading', { name: 'You’re now editing this document in another tab' })).toBeVisible();
});

test('where the browser keeps nothing, losing the connection leaves the words on screen and says so', async ({ page, context }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
  await start(page, 'Private');
  await expect(copies(page)).toContainText('Not kept here');
  await context.setOffline(true);
  await page.keyboard.type('Unsaved');
  await expectStatus(page, 'Not saved anywhere yet');
  await expect(editor(page)).toContainText('Unsaved');
  await expect(copies(page)).toContainText('7 edits are only in this tab');
  await context.setOffline(false);
  await expectStatus(page, 'Stored on server');
});
