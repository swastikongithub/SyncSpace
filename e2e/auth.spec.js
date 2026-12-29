import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { person, register } from './helpers.js';

const table = (page) => page.locator('.ss-table');
const light = (page) => page.locator('.ss-lamp canvas');
const frames = (page) => light(page).evaluate((element) => Number(element.dataset.frames ?? 0));
const email = (page) => page.getByLabel('Email');
const password = (page) => page.getByLabel('Password', { exact: true });
const account = (page) => page.getByRole('navigation', { name: 'Account' });
const error = (code, status, message = code) => ({ status, contentType: 'application/json', body: JSON.stringify({ error: { code, message } }) });

/** An account made through the API in its own cookie jar, so the page stays signed out. */
async function existingAccount(request, name) {
  const who = person(name);
  const response = await request.post('/api/auth/register', {
    data: { name: who.name, email: who.email, password: who.password },
    headers: { 'X-SyncSpace-Request': '1' },
  });
  expect(response.ok()).toBe(true);
  return who;
}

async function fillIn(page, who) {
  await email(page).fill(who.email);
  await password(page).fill(who.password);
}

async function expectSettled(page, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let delta;
  do {
    const before = await frames(page);
    await page.waitForTimeout(600);
    delta = (await frames(page)) - before;
    if (delta === 0) return;
  } while (Date.now() < deadline);
  throw new Error(`The light kept drawing (${delta} frames in 600 ms).`);
}

/** Every part of the sheet is where it belongs, with nothing left over from moving. */
const atRest = (page) =>
  page.waitForFunction(() =>
    [...document.querySelectorAll('.ss-sheet [data-part]')].every((part) => {
      const style = getComputedStyle(part);
      return style.opacity === '1' && (style.transform === 'none' || new DOMMatrix(style.transform).isIdentity);
    }),
  );

async function audit(page, label) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.help}`), label).toEqual([]);
}

/** The browser of the tests draws 3D with the processor; the light then stays still, unless told otherwise. */
const withGraphicsChip = (page) =>
  page.addInitScript(() => {
    const { getParameter } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getParameter = function named(name) {
      const UNMASKED_RENDERER_WEBGL = 0x9246;
      return name === UNMASKED_RENDERER_WEBGL ? 'A graphics chip' : getParameter.call(this, name);
    };
  });

test.describe('the light', () => {
  test('moves when the page changes, never while typing, and draws nothing once it has settled', async ({ page }) => {
    await withGraphicsChip(page);
    await page.goto('/signin');
    await expect(light(page)).toHaveAttribute('data-frames', /\d+/, { timeout: 30_000 });
    await expectSettled(page);

    const before = await frames(page);
    await email(page).pressSequentially('someone@home.example');
    await password(page).pressSequentially('a fake one');
    await page.waitForTimeout(400);
    expect(await frames(page)).toBe(before);

    // It never takes a drag or a click.
    expect(await page.evaluate(() => document.elementsFromPoint(20, innerHeight - 20).some((element) => element.tagName === 'CANVAS'))).toBe(false);

    // Another theme: new colours, then still again. Another page: the same light goes on.
    const canvas = await light(page).elementHandle();
    const lit = await frames(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => frames(page)).toBeGreaterThan(lit);
    await account(page).getByRole('link', { name: 'Create account' }).click();
    await expectSettled(page);
    expect(await canvas.evaluate((element) => element.isConnected)).toBe(true);
  });

  test('a lost graphics context leaves the still light and a working form', async ({ page, request }) => {
    const who = await existingAccount(request, 'Lost');
    await withGraphicsChip(page);
    await page.goto('/signin');
    await expect(light(page)).toHaveAttribute('data-frames', /\d+/, { timeout: 30_000 });
    await light(page).evaluate((element) => element.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await expect(light(page)).toHaveCount(0);
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/w(\/|$)/);
  });

  const noWebGL = () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      return /webgl/.test(type) ? null : original.call(this, type, ...rest);
    };
  };
  const saveData = () => Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
  for (const [who, setUp] of [
    ['a phone', (page) => page.setViewportSize({ width: 390, height: 844 })],
    ['reduced motion', (page) => page.emulateMedia({ reducedMotion: 'reduce' })],
    ['data saver', (page) => page.addInitScript(saveData)],
    ['no WebGL', (page) => page.addInitScript(noWebGL)],
    ['3D drawn by the processor', () => {}],
  ]) {
    test(`with ${who} it stands still`, async ({ page }) => {
      const fetched = [];
      page.on('request', (request) => request.url().includes('/assets/3d/') && fetched.push(request.url()));
      await setUp(page);
      await page.goto('/signin');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1500);
      await expect(light(page)).toHaveCount(0);
      expect(fetched, 'nothing is downloaded for it').toEqual([]);
      await expect(page.locator('.ss-lamp')).toHaveCSS('background-image', /gradient/);
      await register(page, person('Still'));
    });
  }
});

test.describe('the two tabs', () => {
  test('keep where you were going and what you typed', async ({ page }) => {
    await page.goto('/signin?next=%2Fw');
    await expect(page.getByRole('heading', { name: 'Sign in to SyncSpace' })).toBeVisible();
    await expect(account(page).getByRole('link', { name: 'Sign in' })).toHaveAttribute('aria-current', 'page');
    await email(page).fill('ana@home.example');
    await password(page).fill('the old one');

    await account(page).getByRole('link', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/register\?next=%2Fw$/);
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
    await expect(account(page).getByRole('link', { name: 'Create account' })).toHaveAttribute('aria-current', 'page');
    await expect(table(page)).toContainText('Not signed in on this device');
    await expect(email(page)).toHaveValue('ana@home.example');
    await expect(password(page), 'a new password is another password').toHaveValue('');

    await account(page).getByRole('link', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/signin\?next=%2Fw$/);
    await expect(password(page)).toHaveValue('the old one');
  });

  test('can be changed five times in a second, and typed in meanwhile', async ({ page }) => {
    await page.goto('/signin');
    await account(page).getByRole('link', { name: 'Create account' }).click({ trial: true });
    await page.evaluate(async () => {
      for (let i = 0; i < 5; i += 1) {
        window.dispatchEvent(new PointerEvent('pointerdown'));
        [...document.querySelectorAll('.ss-sheet-tab')].find((tab) => !tab.hasAttribute('aria-current')).click();
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    });
    await email(page).click();
    await page.keyboard.type('ana@home.example');
    await atRest(page);
    await expect(page).toHaveURL(/\/register$/);
    await expect(email(page)).toHaveValue('ana@home.example');
    await expect(page.getByLabel('Your name')).toHaveCount(1);
  });

  test('turn round from where they are when changed half way', async ({ page }) => {
    await page.goto('/signin');
    await page.waitForLoadState('networkidle');
    const seen = await page.evaluate(async () => {
      const top = () => document.querySelector('[data-part="send"]').getBoundingClientRect().top;
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const tab = () => {
        window.dispatchEvent(new PointerEvent('pointerdown'));
        document.querySelector('.ss-sheet-tab:not([aria-current])').click();
      };
      const start = top();
      tab();
      const until = performance.now() + 90;
      while (performance.now() < until) await frame();
      const before = top();
      tab();
      const after = top();
      await new Promise((resolve) => setTimeout(resolve, 600));
      return { start, before, after, end: top() };
    });
    expect(seen.before, 'it was on its way').toBeGreaterThan(seen.start + 5);
    expect(Math.abs(seen.after - seen.before), 'it did not jump').toBeLessThan(25);
    expect(Math.abs(seen.end - seen.start), 'it came back').toBeLessThan(1);
  });

  test('can be used while they are still moving', async ({ page }) => {
    const who = person('Hasty');
    await page.goto('/signin');
    await page.evaluate(({ email: address, password: secret, name }) => {
      const type = (field, value) => {
        const input = document.querySelector(`[name="${field}"]`);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      window.dispatchEvent(new PointerEvent('pointerdown'));
      document.querySelector('.ss-sheet-tab:not([aria-current])').click();
      // As soon as the new form is there, everything within the movement's 240 ms.
      requestAnimationFrame(function fill() {
        if (!document.querySelector('[name="name"]')) return requestAnimationFrame(fill);
        type('name', name);
        type('email', address);
        type('password', secret);
        return requestAnimationFrame(() => document.querySelector('.ss-auth-submit').click());
      });
    }, who);
    await page.waitForURL(/\/w(\/|$)/);
  });

  test('change at once from the keyboard', async ({ page }) => {
    await page.goto('/signin');
    await account(page).getByRole('link', { name: 'Create account' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Your name')).toBeVisible();
    expect(await page.locator('.ss-sheet [data-part]').evaluateAll((parts) => parts.map((part) => part.style.transform + part.style.opacity).join(''))).toBe('');
  });

  test('do not carry one form’s failure to the other', async ({ page }) => {
    let answer;
    await page.route('**/api/auth/register', (route) => new Promise((resolve) => (answer = () => resolve(route.fulfill(error('email_taken', 409))))));
    await page.goto('/register');
    await page.getByLabel('Your name').fill('Ana Test');
    await fillIn(page, { email: 'ana@home.example', password: 'a fake passphrase' });
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(table(page)).toHaveAttribute('data-phase', 'busy');
    await account(page).getByRole('link', { name: 'Sign in' }).click();
    await expect(table(page)).toHaveAttribute('data-phase', 'idle');
    answer();
    await page.waitForTimeout(300);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(table(page)).toHaveAttribute('data-phase', 'idle');

    // It is still there for whoever goes back, with the way on.
    await account(page).getByRole('link', { name: 'Create account' }).click();
    await page.getByRole('alert').getByRole('link', { name: 'Sign in instead' }).click();
    await expect(email(page)).toHaveValue('ana@home.example');
    await expect(page).toHaveURL(/\/signin$/);
  });
});

test.describe('the form', () => {
  test('names what is wrong beside each field, and goes to the first', async ({ page }) => {
    await page.goto('/register');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByLabel('Your name')).toBeFocused();
    await expect(page.getByLabel('Your name')).toHaveAccessibleDescription('Enter your name.');
    await expect(email(page)).toHaveAccessibleDescription('Enter a valid email address.');
    await expect(password(page)).toHaveAccessibleDescription('Use at least 10 characters.');
    await audit(page, 'Registration with every field wrong');

    // Once it has been changed, the verdict is out of date; and nothing below it moves.
    const top = () => page.getByRole('button', { name: 'Create account' }).evaluate((button) => button.getBoundingClientRect().top);
    const before = await top();
    await page.getByLabel('Your name').fill('Ana');
    await expect(page.getByLabel('Your name')).not.toHaveAttribute('aria-invalid');
    expect(await top()).toBe(before);
    await page.keyboard.press('Enter');
    await expect(email(page)).toBeFocused();
    await email(page).fill('ana@home.example');
    await page.keyboard.press('Enter');
    await expect(password(page)).toBeFocused();

    // What only the server can tell.
    await page.route('**/api/auth/register', (route) =>
      route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 'validation_failed', message: 'x', details: { fieldErrors: { email: ['Enter a valid email address.'] } } } }) }),
    );
    await password(page).fill('long enough now');
    await page.keyboard.press('Enter');
    await expect(email(page)).toBeFocused();
    await expect(email(page)).toHaveAccessibleDescription('Enter a valid email address.');
  });

  test('works with password managers, paste, and Caps Lock', async ({ page }) => {
    await page.goto('/signin');
    await expect(email(page)).toHaveAttribute('autocomplete', 'username');
    await expect(email(page)).toHaveAttribute('name', 'email');
    await expect(password(page)).toHaveAttribute('autocomplete', 'current-password');
    await expect(password(page)).toHaveAttribute('name', 'password');
    await password(page).focus();
    expect(await password(page).evaluate((input) => input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true })))).toBe(true);
    await password(page).evaluate((input) => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true, modifierCapsLock: true })));
    await expect(page.getByText('Caps Lock is on')).toBeVisible();
    await password(page).blur();
    await expect(page.getByText('Caps Lock is on')).toHaveCount(0);

    await account(page).getByRole('link', { name: 'Create account' }).click();
    await expect(password(page)).toHaveAttribute('autocomplete', 'new-password');
    await expect(page.getByLabel('Your name')).toHaveAttribute('autocomplete', 'name');
  });

  test('shows the password, how long a new one still has to be, and your name as others see it', async ({ page }) => {
    await page.goto('/register');
    await password(page).fill('short');
    await expect(password(page)).toHaveAttribute('type', 'password');
    await expect(page.getByText('5 more characters.')).toBeVisible();
    await page.getByRole('button', { name: 'Show password' }).click();
    await expect(password(page)).toHaveAttribute('type', 'text');
    await page.getByRole('button', { name: 'Hide password' }).click();
    await expect(password(page)).toHaveAttribute('type', 'password');
    await password(page).fill('long enough now');
    await expect(page.getByText('Long enough.')).toBeVisible();
    await page.getByLabel('Your name').fill('Ana Test');
    await expect(page.locator('.ss-page-caret')).toHaveText('Ana Test');
  });

  test('only ever leads to a page of this site', async ({ page, request }) => {
    const who = await existingAccount(request, 'Next');
    await page.goto(`/signin?next=${encodeURIComponent('/\\evil.example')}`);
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/w(\/|$)/);
  });

  for (const width of [320, 390, 1440]) {
    test(`at ${width}px everything fits, and is easy to press`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const [path, theme] of [['/signin', 'dark'], ['/register', 'light']]) {
        await page.emulateMedia({ colorScheme: theme });
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        for (const target of [page.getByRole('button', { name: 'Show password' }), page.getByRole('link', { name: 'SyncSpace', exact: true })]) {
          const box = await target.boundingBox();
          expect(Math.min(box.height, box.width)).toBeGreaterThanOrEqual(44);
        }
        await audit(page, `${path} at ${width}px, ${theme}`);
      }
    });
  }
});

test.describe('answers', () => {
  test('a wrong password is explained and the copy stays out of line', async ({ page, request }) => {
    const who = await existingAccount(request, 'Wrong');
    await page.goto('/signin');
    await fillIn(page, { ...who, password: 'not the right passphrase' });
    const top = () => page.locator('.ss-auth-submit').evaluate((button) => button.getBoundingClientRect().top);
    const before = await top();
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('That email and password do not match an account.');
    expect(await top(), 'the button is where it was').toBe(before);
    await expect(table(page)).toHaveAttribute('data-phase', 'error');
    await expect(password(page)).toHaveValue('not the right passphrase');
  });

  test('signing in brings the copy into line, then opens the app', async ({ page, request }) => {
    const who = await existingAccount(request, 'Snap');
    await page.goto('/signin');
    await fillIn(page, who);
    // Too short to catch reliably from outside: the page keeps a record.
    await table(page).evaluate((element) => {
      window.steps = [];
      const record = () => window.steps.push([element.dataset.phase, document.querySelector('.ss-auth-submit')?.textContent, element.textContent, performance.now()]);
      new MutationObserver(record).observe(element.closest('.ss-auth'), { attributes: true, childList: true, characterData: true, subtree: true });
    });
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/w(\/|$)/);
    const steps = await page.evaluate(() => window.steps);
    expect(steps.map(([phase]) => phase)).toContain('busy');
    const settled = steps.filter(([phase, button, words]) => phase === 'success' && button === 'Signed in' && words.includes('In step with the server'));
    expect(settled.length, 'the copy was shown in line, with the button saying so').toBeGreaterThan(0);
  });

  test('a server error, too many attempts, and no connection each say what to do', async ({ page, context }) => {
    await page.goto('/signin');
    await fillIn(page, { email: 'ana@home.example', password: 'a fake passphrase' });
    const send = page.locator('.ss-auth-submit');
    await page.route('**/api/auth/login', (route) => route.fulfill(error('internal_error', 500)));
    await send.click();
    await expect(page.getByRole('alert')).toHaveText('Something went wrong on the server. Try again.');
    await page.unroute('**/api/auth/login');
    await page.route('**/api/auth/login', (route) => route.fulfill(error('rate_limited', 429, 'Too many attempts. Wait a few minutes and try again.')));
    await send.click();
    await expect(page.getByRole('alert')).toHaveText('Too many attempts. Wait a few minutes and try again.');
    await page.unroute('**/api/auth/login');
    await page.route('**/api/auth/login', (route) => route.abort());
    await send.click();
    await expect(page.getByRole('alert')).toHaveText('SyncSpace could not be reached. Check your connection and try again.');

    await context.setOffline(true);
    await send.click();
    await expect(page.getByRole('alert')).toHaveText('You’re offline, so nothing was sent. Connect, then try again.');
    await context.setOffline(false);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a sign-in nobody answers ends with a message, and a late answer still counts', async ({ page, request }) => {
    const who = await existingAccount(request, 'Late');
    let answer;
    await page.route('**/api/auth/login', async (route) => {
      const response = await route.fetch();
      await new Promise((resolve) => (answer = resolve));
      await route.fulfill({ response });
    });
    await page.goto('/signin');
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('SyncSpace hasn’t answered yet.', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    answer();
    await page.waitForURL(/\/w(\/|$)/);
  });

  test('trying again after an unanswered registration signs in to the account it made', async ({ page }) => {
    const who = person('Doubt');
    let calls = 0;
    await page.route('**/api/auth/register', async (route) => {
      calls += 1;
      if (calls > 1) return route.continue();
      await route.fetch(); // The account is made; the answer never comes.
      return undefined;
    });
    await page.goto('/register');
    await page.getByLabel('Your name').fill(who.name);
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert')).toContainText('we don’t know yet whether your account was created', { timeout: 15_000 });
    await page.context().clearCookies(); // As on the person's side: no answer, no cookie.
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.waitForURL(/\/w(\/|$)/);
    expect(calls).toBe(2);
  });

  test('a session that ended is explained, with the address filled in', async ({ page, context }) => {
    const who = person('Ended');
    await register(page, who);
    await context.clearCookies();
    await page.goto('/signin');
    await expect(page.getByText('Your session ended.')).toBeVisible();
    await expect(email(page)).toHaveValue(who.email);
  });

  test('signing in again on top of the page tells a silent server and a lost connection from a wrong password', async ({ page, context }) => {
    const who = person('Silence');
    await register(page, who);
    await page.getByLabel('Workspace name').fill('Quiet');
    await context.clearCookies();
    await page.getByRole('button', { name: 'Create workspace' }).click();
    const ended = page.getByRole('dialog', { name: 'Your session ended' });
    const field = ended.getByLabel('Password');
    await field.press('Enter');
    await expect(ended.getByText('Enter your password.')).toBeVisible();
    await field.fill(who.password);
    const button = ended.getByRole('button', { name: 'Sign in' });
    await expect(ended).toHaveCSS('transform', 'none'); // It has arrived.
    const before = await button.boundingBox();

    await context.setOffline(true);
    await field.press('Enter');
    await expect(ended.getByRole('alert')).toContainText('You’re offline, so nothing was sent.');
    await context.setOffline(false);

    await page.route('**/api/auth/login', () => {});
    await field.press('Enter');
    await expect(ended.getByRole('button', { name: 'Signing in…' })).toBeVisible();
    await expect(ended.getByRole('alert')).toContainText('SyncSpace hasn’t answered.', { timeout: 15_000 });
    // It is not the password's fault, and it moves nothing.
    await expect(field).not.toHaveAttribute('aria-invalid');
    await expect(field).toHaveValue(who.password);
    const again = ended.getByRole('button', { name: 'Try again' });
    expect(await again.boundingBox()).toEqual(before);

    // As low as a phone's window with its keyboard up: the words are still in sight.
    await page.setViewportSize({ width: 390, height: 400 });
    await context.setOffline(true);
    await again.click();
    await expect(ended.getByRole('alert')).toContainText('You’re offline');
    await expect(ended.getByRole('alert')).toBeInViewport({ ratio: 1 });
    await context.setOffline(false);

    await page.unroute('**/api/auth/login');
    await again.click();
    await expect(ended).toBeHidden();
    await expect(page.getByLabel('Workspace name')).toHaveValue('Quiet');
  });

  test('an old answer about the session never undoes a new sign-in', async ({ page, request }) => {
    const who = await existingAccount(request, 'Quick');
    let answer;
    let first = true;
    await page.route('**/api/auth/session', async (route) => {
      if (!first) return route.continue();
      first = false;
      await new Promise((resolve) => (answer = resolve));
      return route.fulfill(error('unauthenticated', 401));
    });
    await page.goto('/signin');
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/w(\/|$)/);
    answer();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/w(\/|$)/);
    await expect(page.getByLabel('Workspace name')).toBeVisible();
  });

  test('says the server has ended a session only when it has', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('syncspace:pending-sign-out', 'true'));
    await page.route('**/api/auth/logout', (route) => route.fulfill(error('internal_error', 500)));
    await page.goto('/signin');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/the server hasn’t ended your session yet/)).toBeVisible();
    await page.unroute('**/api/auth/logout');
    await page.reload();
    await expect(page.getByText('The server has ended your session too.')).toBeVisible();
  });

  test('with reduced motion the app opens without waiting for the table', async ({ page, request }) => {
    const who = await existingAccount(request, 'Calm');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/signin');
    await fillIn(page, who);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/w(\/|$)/);
  });
});
