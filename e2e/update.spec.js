import http from 'node:http';
import { expect, test } from '@playwright/test';
import { person } from './helpers.js';

const NOTICE = 'A new version of SyncSpace is ready.';

let proxy;
let origin;
let release;
let held;

// The real server, seen through a proxy that can release a new version: any changed byte in sw.js is one.
test.beforeEach(async ({ baseURL }) => {
  release = 1;
  held = null;
  proxy = http.createServer((request, response) => {
    // A download that takes as long as the test wants: the browser waits for it before it switches.
    if (request.url === '/assets/slow.woff2') {
      held = response;
      return;
    }
    const headers = { ...request.headers, host: new URL(baseURL).host, 'accept-encoding': 'identity' };
    if (headers.origin) headers.origin = baseURL;
    if (request.url === '/sw.js') {
      delete headers['if-none-match'];
      delete headers['if-modified-since'];
    }
    const forward = http.request(new URL(request.url, baseURL), { method: request.method, headers }, (answer) => {
      const changed = request.url === '/sw.js';
      const answerHeaders = { ...answer.headers };
      if (changed) delete answerHeaders['content-length'];
      response.writeHead(answer.statusCode, answerHeaders);
      answer.pipe(response, { end: !changed });
      if (changed) answer.on('end', () => response.end(`\n// release ${release}`));
    });
    forward.on('error', () => response.destroy());
    request.pipe(forward);
  });
  await new Promise((resolve) => proxy.listen(0, 'localhost', resolve));
  origin = `http://localhost:${proxy.address().port}`;
});

test.afterEach(async () => {
  proxy.closeAllConnections();
  await new Promise((resolve) => proxy.close(resolve));
});

const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null);

/** Opens a page that runs from the saved copy, and marks it, so a reload can be told from staying. */
async function openSaved(page, path) {
  await page.goto(`${origin}${path}`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await controlled(page);
  await page.evaluate(() => {
    window.sameVisit = true;
  });
}

async function createAccount(page) {
  const account = person('Updater');
  await page.getByLabel('Your name').fill(account.name);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL(/\/w$/);
}

const lookForUpdate = (page) => page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
const waiting = (page) => page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
const sameVisit = (page) => page.evaluate(() => window.sameVisit === true);

async function expectSwitched(page) {
  await page.waitForFunction(() => document.readyState === 'complete' && !window.sameVisit);
  await expect.poll(() => waiting(page)).toBe(false);
  await expect(page.getByText(NOTICE)).toBeHidden();
}

async function expectAsked(page) {
  await expect(page.getByText(NOTICE)).toBeVisible();
  // It goes on asking: nothing reloads behind the message.
  await page.waitForTimeout(700);
  expect(await sameVisit(page)).toBe(true);
  expect(await waiting(page)).toBe(true);
}

for (const [path, heading] of [
  ['/', /./],
  ['/signin?next=%2Fw', 'Sign in to SyncSpace'],
  ['/register', 'Create your account'],
]) {
  test(`${path} switches to a new version by itself, once`, async ({ page }) => {
    await openSaved(page, path);
    let loads = 0;
    page.on('load', () => (loads += 1));
    release = 2;
    await lookForUpdate(page);
    await expectSwitched(page);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    expect(page.url()).toBe(`${origin}${path}`);
    await page.waitForTimeout(700);
    expect(loads).toBe(1);
  });
}

test('a new version waits for an answer once something was typed or pressed', async ({ page }) => {
  await openSaved(page, '/signin');
  await page.getByLabel('Email').fill('someone@e2e.syncspace.test');
  release = 2;
  await lookForUpdate(page);
  await expectAsked(page);
  await expect(page.getByLabel('Email')).toHaveValue('someone@e2e.syncspace.test');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expectSwitched(page);

  await page.evaluate(() => {
    window.sameVisit = true;
  });
  await page.getByRole('button', { name: 'Show password' }).click();
  release = 3;
  await lookForUpdate(page);
  await expectAsked(page);
});

test('typing while the switch is still under way is not lost', async ({ page }) => {
  await openSaved(page, '/signin');
  await page.evaluate(() => void fetch('/assets/slow.woff2').catch(() => {}));
  await expect.poll(() => held !== null).toBe(true);
  release = 2;
  await lookForUpdate(page);
  await expect.poll(() => waiting(page)).toBe(true);
  await page.waitForTimeout(700);
  // Decided, but not done: nothing is shown yet, and the page is still the old one.
  await expect(page.getByText(NOTICE)).toBeHidden();
  await page.getByLabel('Email').fill('someone@e2e.syncspace.test');
  held.end();
  await expect(page.getByText(NOTICE)).toBeVisible({ timeout: 30_000 });
  expect(await sameVisit(page)).toBe(true);
  await expect(page.getByLabel('Email')).toHaveValue('someone@e2e.syncspace.test');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expectSwitched(page);
});

test('signing in while the switch is still under way is not interrupted', async ({ page }) => {
  await openSaved(page, '/register');
  await page.evaluate(() => void fetch('/assets/slow.woff2').catch(() => {}));
  await expect.poll(() => held !== null).toBe(true);
  release = 2;
  await lookForUpdate(page);
  await expect.poll(() => waiting(page)).toBe(true);
  await page.waitForTimeout(700);
  await createAccount(page);
  await page.getByLabel('Workspace name').fill('Not lost');
  held.end();
  await expect.poll(() => waiting(page), { timeout: 30_000 }).toBe(false);
  await page.waitForTimeout(700);
  expect(await sameVisit(page)).toBe(true);
  await expect(page.getByText(NOTICE)).toBeVisible();
  await expect(page.getByLabel('Workspace name')).toHaveValue('Not lost');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expectSwitched(page);
});

test('a new version waits for an answer while SyncSpace is open in another tab', async ({ page, context }) => {
  await openSaved(page, '/signin');
  const other = await context.newPage();
  await openSaved(other, '/register');
  release = 2;
  await lookForUpdate(page);
  await expectAsked(page);
  expect(await sameVisit(other)).toBe(true);
});

test('inside the app a new version always asks', async ({ page }) => {
  await page.goto(`${origin}/register`);
  await createAccount(page);
  await page.reload();
  await controlled(page);
  await page.evaluate(() => {
    window.sameVisit = true;
  });
  release = 2;
  await lookForUpdate(page);
  await expectAsked(page);
});
