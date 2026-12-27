import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { person, register } from './helpers.js';

const stage = (page) => page.locator('.ss-stage');

/** Waits for the light table to render with WebGPU or WebGL 2 (the CI browser has no GPU adapter). */
async function expectRenderer(page) {
  await expect(stage(page)).toHaveAttribute('data-renderer', /^(webgpu|webgl2)$/, { timeout: 30_000 });
}

const frames = (page) => stage(page).evaluate((element) => Number(element.dataset.frames ?? 0));

/**
 * The frame count stops changing: nothing is animating, so nothing is drawn. Pages opened with
 * ?stage-debug record why the last frame was drawn; a failure reports it.
 */
async function expectSettled(page, timeout = 40_000) {
  const deadline = Date.now() + timeout;
  let delta;
  do {
    const before = await frames(page);
    await page.waitForTimeout(700);
    delta = (await frames(page)) - before;
    if (delta === 0) return;
  } while (Date.now() < deadline);
  const debug = await stage(page).getAttribute('data-debug');
  throw new Error(`The stage kept drawing (${delta} frames in 700 ms). Last frame: ${debug}`);
}

// Software rendering (SwiftShader on CI runners without a GPU) makes the 3D tests slow.
const SLOW = 150_000;

test('visitors get the landing page at /, with working calls to action', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/SyncSpace/);
  await expect(page.getByRole('heading', { level: 1, name: 'Write together, even when the connection drops.' })).toBeVisible();

  await page.getByRole('main').getByRole('link', { name: 'Create an account' }).first().click();
  await expect(page).toHaveURL(/\/register$/);
  await page.goBack();
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: 'Try it without an account' }).click();
  await expect(page.getByRole('heading', { name: 'Now you try' })).toBeInViewport();
});

test('people signed in on this device still go straight to their workspaces', async ({ page }) => {
  await register(page, person('Returning'));
  await page.goto('/');
  await expect(page).toHaveURL(/\/w(\/|$)/);
  await expect(page.getByRole('heading', { name: 'Write together, even when the connection drops.' })).toHaveCount(0);
});

test('the light table renders, follows the story, and draws nothing while idle or off screen', async ({ page }) => {
  test.setTimeout(SLOW);
  await page.goto('/?stage-debug');
  await expectRenderer(page);
  await expect(page.locator('.ss-stage-canvas canvas')).toBeVisible();
  await expectSettled(page);

  // The opening's control lifts your copy aside: the scene animates, then settles again.
  const pull = page.getByRole('button', { name: 'Lift my copy' });
  const before = await frames(page);
  await pull.click();
  await expect(page.getByRole('button', { name: 'Put my copy back' })).toBeVisible();
  await expect.poll(() => frames(page)).toBeGreaterThan(before);
  await expectSettled(page);

  // Scrolling to a chapter changes what the stage shows (and says).
  await page.locator('#offline').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#offline').scrollIntoView({ block: 'start' }));
  await expect(page.locator('.ss-stage-caption')).toContainText('only on your copy');
  await expectSettled(page);

  // Off screen: no frames at all.
  await page.locator('footer').scrollIntoViewIfNeeded();
  await expect(stage(page)).toHaveAttribute('data-active', 'false');
  const offscreen = await frames(page);
  await page.waitForTimeout(1500);
  expect(await frames(page)).toBe(offscreen);
});

test('the demo’s copies merge, and the stage draws them', async ({ page }) => {
  test.setTimeout(SLOW);
  await page.goto('/?stage-debug#try');
  await expectRenderer(page);
  await expect(page.locator('.ss-stage-caption')).toContainText('The copies you are editing');

  await page.getByRole('button', { name: 'Take your laptop offline' }).click();
  await page.locator('#demo-laptop').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Bring the spare thermometer.');
  await page.locator('#demo-phone').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' Room 214.');
  await expect(page.getByText('Offline: your changes are only here').first()).toBeVisible();
  await page.getByRole('button', { name: 'Reconnect your laptop' }).click();

  const values = () => page.evaluate(() => ['laptop', 'server', 'phone'].map((key) => document.querySelector(`#demo-${key}`)).map((element) => element.value ?? element.textContent));
  await expect.poll(async () => new Set(await values()).size).toBe(1);
  const [merged] = await values();
  expect(merged).toContain('Bring the spare thermometer.');
  expect(merged).toContain('Room 214.');
  await expectSettled(page);
});

test('without WebGPU or WebGL the page shows the still drawing and stays fully usable', async ({ page }) => {
  await page.addInitScript(() => {
    delete Navigator.prototype.gpu;
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      return /webgl|webgpu/.test(type) ? null : original.call(this, type, ...rest);
    };
  });
  await page.goto('/');
  await expect(stage(page)).toHaveAttribute('data-renderer', 'poster');
  await expect(page.getByText('This browser has neither WebGPU nor WebGL 2, so the table is drawn as a still.')).toBeVisible();
  await expect(page.locator('.ss-poster').getByText('Lab notes, week 6').last()).toBeVisible();
  await expect(page.locator('.ss-stage canvas')).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Create an account' }).first().click();
  await expect(page).toHaveURL(/\/register$/);
});

test('?stage=poster turns the 3D table off for the visit', async ({ page }) => {
  await page.goto('/?stage=poster');
  await expect(stage(page)).toHaveAttribute('data-renderer', 'poster');
  await page.waitForTimeout(1000);
  await expect(page.locator('.ss-stage canvas')).toHaveCount(0);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the headline does not animate and the table jumps straight to each state', async ({ page }) => {
    test.setTimeout(SLOW);
    await page.goto('/?stage-debug');
    await expect(page.locator('.ss-h1-copy')).toHaveCSS('opacity', '0');
    await expectRenderer(page);
    await expectSettled(page);
    const before = await frames(page);
    await page.evaluate(() => document.querySelector('#offline').scrollIntoView({ block: 'start' }));
    await expect(page.locator('.ss-stage-caption')).toContainText('only on your copy');
    await page.waitForTimeout(1200);
    // One or two frames to show the new state, not an animation.
    expect((await frames(page)) - before).toBeLessThanOrEqual(4);
  });
});

test('the landing page has no serious WCAG 2.2 AA violations (axe)', async ({ page }) => {
  await page.goto('/');
  await expectRenderer(page);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact));
  const summary = serious.map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(' ')).slice(0, 3).join(', ')})`);
  expect(summary).toEqual([]);
});

/** What a copy on the still drawing says (it shows the same pages as the 3D table). */
const sheet = (page, name) => page.locator('.ss-poster-sheet').filter({ has: page.getByText(name, { exact: true }) });

test('the table tells the story with the copies’ own words, and starts over when returned to', async ({ page }) => {
  await page.goto('/?stage=poster');
  const read = (id) => page.evaluate((target) => document.getElementById(target).scrollIntoView({ block: 'center' }), id);
  // It opens with a line only your copy has, which then reaches the others.
  await expect(sheet(page, 'Your laptop')).toContainText('Room 214 is booked from two.');
  await expect(sheet(page, 'Server')).toContainText('Room 214 is booked from two.', { timeout: 15_000 });

  // Both people's words, whole, on every copy.
  await read('together');
  for (const name of ['Server', 'Ana’s phone', 'Your laptop']) {
    await expect(sheet(page, name)).toContainText('I’ll bring the spare thermometer.', { timeout: 15_000 });
    await expect(sheet(page, name)).toContainText('Ben has the samples.');
  }

  // Cut off: your line is on your copy alone, in violet, and Ana's hasn't reached you.
  await read('offline');
  await expect(sheet(page, 'Your laptop')).toContainText('then the block.', { timeout: 15_000 });
  await expect(sheet(page, 'Server')).toContainText('Read sheet 4 first.', { timeout: 15_000 });
  await expect(sheet(page, 'Server')).not.toContainText('Method:');
  await expect(sheet(page, 'Your laptop')).not.toContainText('Read sheet 4 first.');
  await expect(sheet(page, 'Your laptop').getByText('Method: weigh the cup first, then the block.')).toHaveCSS('color', 'rgb(75, 63, 196)');

  // Reconnected: every copy ends the same.
  await read('stored');
  for (const name of ['Server', 'Ana’s phone', 'Your laptop']) {
    await expect(sheet(page, name)).toContainText('Read sheet 4 first.', { timeout: 15_000 });
    await expect(sheet(page, name)).toContainText('Method: weigh the cup first, then the block.');
  }

  await read('together');
  await expect(sheet(page, 'Your laptop')).not.toContainText('Method:');
});

test('visitors do not download the syncing engine before they need it', async ({ page }) => {
  const scripts = [];
  page.on('request', (request) => request.resourceType() === 'script' && scripts.push(request.url()));
  await page.goto('/signin');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(scripts.filter((url) => /yjs|sync-client|DocumentPage|LightTable/.test(url))).toEqual([]);
});

test('in a short window the words are never hidden, and focus stops clear of the header', async ({ page }) => {
  for (const [width, height] of [[844, 390], [683, 325]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/?stage=poster');
    for (const id of ['together', 'offline', 'stored', 'history']) {
      await page.evaluate((target) => document.getElementById(target).scrollIntoView(), id);
      const heading = page.locator(`#${id}-title`);
      await expect(heading).toBeInViewport({ ratio: 1 });
      // Nothing lies over the middle of it.
      expect(await heading.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.left + 20, box.top + box.height / 2));
      }), `${id} at ${width}x${height}`).toBe(true);
    }
  }
  // Backwards through the demo by keyboard.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.locator('#demo-phone').click();
  for (let step = 0; step < 3; step += 1) {
    await page.keyboard.press('Shift+Tab');
    const [focused, header] = await page.evaluate(() => [document.activeElement.getBoundingClientRect().top, document.querySelector('.ss-landing-header').getBoundingClientRect().bottom]);
    expect(focused).toBeGreaterThanOrEqual(header - 1);
  }
});
