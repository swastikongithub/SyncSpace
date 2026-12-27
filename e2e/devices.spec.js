// The landing page's laptop, server and phone (features/landing/DeviceStage.jsx).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const stage = (page) => page.locator('.ss-device-stage');
const status = (page) => page.locator('.ss-device-controls [role=status]');
const connect = (page) => page.getByRole('button', { name: 'Reconnect the phone' });
const cutOff = (page) => page.getByRole('button', { name: 'Take the phone offline' });
const drawn3d = (page) => expect(stage(page)).toHaveAttribute('data-renderer', /^(webgpu|webgl2)$/, { timeout: 30_000 });
const frames = (page) => stage(page).evaluate((element) => Number(element.dataset.frames));
const SLOW = 150_000; // software rendering

/** What the HTML drawing shows: the phone's middle across the page, and how much of each picture. */
const shown = (page) =>
  stage(page).evaluate((element) => {
    const box = element.querySelector('[data-face=phone]').getBoundingClientRect();
    const share = (name) => Number(element.querySelector(`[data-share=${name}]`).style.opacity);
    return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2), onLaptop: share('arrived'), waiting: share('waiting'), stored: share('stored'), offline: share('offline') };
  });

async function open(page, url) {
  await page.goto(url);
  await stage(page).evaluate((element) => window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top - 90));
  await expect(page.locator('.ss-device-drawing [data-share=arrived]')).toHaveCount(1);
}

test('the devices are drawn in 3D from this server alone, and rest when idle or out of view', async ({ page, baseURL }) => {
  test.setTimeout(SLOW);
  const elsewhere = [];
  page.on('request', (request) => {
    if (/^(https?|wss?):/.test(request.url()) && !request.url().startsWith(baseURL)) elsewhere.push(request.url());
  });
  await open(page, '/');
  await drawn3d(page);
  await expect(page.locator('.ss-device-canvas canvas')).toBeVisible();
  await expect(page.locator('.ss-device-drawing')).toBeHidden();

  await connect(page).click();
  await expect(status(page)).toHaveText('The phone is online. The line is on its way to the server and the laptop.');
  const settled = async () => {
    const before = await frames(page);
    await page.waitForTimeout(700);
    return (await frames(page)) - before;
  };
  await expect.poll(settled, { timeout: 40_000 }).toBe(0);

  await cutOff(page).click();
  await page.locator('footer').scrollIntoViewIfNeeded();
  await expect(stage(page)).toHaveAttribute('data-active', 'false');
  expect(await settled()).toBe(0);
  expect(elsewhere).toEqual([]);
});

test('reconnecting with the keyboard brings the phone’s line to the laptop', async ({ page }) => {
  await open(page, '/?stage=poster');
  const start = await shown(page);
  expect(start).toMatchObject({ onLaptop: 0, waiting: 1, stored: 0 });
  await expect(status(page)).toHaveText('The phone is offline. Its new line is only on the phone.');

  await connect(page).focus();
  await page.keyboard.press('Enter');
  await expect(cutOff(page)).toBeFocused();
  await expect.poll(async () => (await shown(page)).x).toBeLessThan(start.x - 60);
  await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, waiting: 0, stored: 1 });
  await expect(status(page)).toHaveText('The phone is online. The server and the laptop have the line too.');

  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText('The phone is offline. Nothing on it is waiting to be sent.');
  await expect.poll(() => shown(page)).toEqual({ ...start, onLaptop: 1, waiting: 0, offline: 1 });

  // It can be seen again, and focus does not go with the button that leaves.
  await page.getByRole('button', { name: 'Start again' }).press('Enter');
  await expect(connect(page)).toBeFocused();
  await expect(page.getByRole('button', { name: 'Start again' })).toHaveCount(0);
  await expect.poll(() => shown(page)).toEqual(start);
  await page.keyboard.press('Enter');
  await expect(page.locator('.ss-device-strip')).toHaveCSS('opacity', '1');
  await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, stored: 1 });
});

test('changing your mind quickly ends as last asked, without a jump', async ({ page }) => {
  await open(page, '/?stage=poster');
  const start = await shown(page);
  await stage(page).evaluate((element) => {
    const phone = element.querySelector('[data-face=phone]');
    window.path = [];
    const watch = () => {
      window.path.push(phone.getBoundingClientRect().x);
      requestAnimationFrame(watch);
    };
    watch();
  });
  const button = page.locator('.ss-device-controls button').first();
  for (const wait of [1200, 150, 150, 250, 120]) {
    await button.click();
    await page.waitForTimeout(wait);
  }
  await expect(cutOff(page)).toBeVisible();
  await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, stored: 1, offline: 0 });
  await expect.poll(async () => (await shown(page)).x).toBeLessThan(start.x - 60);
  const path = await page.evaluate(() => window.path);
  const way = Math.max(...path) - Math.min(...path);
  const jumps = path.slice(1).map((x, index) => Math.abs(x - path[index]));
  expect(Math.max(...jumps) / way, 'the largest step in one frame, by share of the way').toBeLessThan(0.45);
});

test('the button stays where it is when pressed', async ({ page }) => {
  await open(page, '/?stage=poster');
  const button = page.locator('.ss-device-controls button').first();
  await button.scrollIntoViewIfNeeded();
  // Other systems draw the letters a little wider or narrower.
  for (const spacing of ['0', '0.5px', '-0.3px']) {
    await button.evaluate((element, wide) => (element.style.letterSpacing = wide), spacing);
    const place = await button.boundingBox();
    for (let press = 0; press < 3; press += 1) {
      await button.click();
      expect(await button.boundingBox()).toEqual(place);
    }
  }
});

test('a phone cut off before the server has its line says so', async ({ page }) => {
  await open(page, '/?stage=poster');
  await page.locator('.ss-device-controls button').first().evaluate(async (button) => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    button.click();
  });
  await expect(status(page)).toHaveText('The phone is offline. Its new line is only on the phone.');
  await expect.poll(() => shown(page)).toMatchObject({ waiting: 1, onLaptop: 0 });
});

test('cut off before the server has confirmed the line, the phone does not claim it is stored', async ({ page }) => {
  await open(page, '/?stage=poster');
  await page.locator('.ss-device-controls button').first().evaluate(async (button) => {
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    button.click();
  });
  await expect(status(page)).toHaveText('The phone is offline. The server has the line, but has not confirmed it.');
  await expect.poll(() => shown(page)).toMatchObject({ waiting: 1, stored: 0, onLaptop: 1 });
  await connect(page).click();
  await expect(status(page)).toHaveText('The phone is online. The server and the laptop have the line too.');
  await expect.poll(() => shown(page)).toMatchObject({ waiting: 0, stored: 1, onLaptop: 1 });
});

for (const [width, height] of [[1440, 900], [1366, 768], [1280, 720]]) {
  test(`at ${width} by ${height}, “The app” in the menu shows the devices with their button`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/?stage=poster');
    await page.getByRole('banner').getByRole('link', { name: 'The app' }).click();
    await expect(connect(page)).toBeInViewport({ ratio: 1 });
    await expect(stage(page).locator('[data-face=phone]')).toBeInViewport({ ratio: 0.99 });
    // The words never touch the phone, in line or out.
    for (const press of [0, 1]) {
      if (press) await connect(page).click();
      await page.waitForTimeout(press * 2600);
      const words = await status(page).boundingBox();
      const tab = await stage(page).getByText('Ana’s phone').boundingBox();
      expect(words.y + words.height).toBeLessThanOrEqual(tab.y + 2);
    }
  });
}

test('the phone can be pulled into line and flicked out of it', async ({ page }) => {
  await open(page, '/?stage=poster');
  const start = await shown(page);
  const pull = async (distance, { steps = 12, button = 'left', pause = 0 } = {}) => {
    const { x, y } = await shown(page);
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x + distance, y, { steps });
    const held = await shown(page);
    if (pause) await page.waitForTimeout(pause);
    await page.mouse.up({ button });
    return { moved: held.x - x };
  };
  const settled = (x) => expect.poll(async () => Math.abs((await shown(page)).x - x)).toBeLessThan(2);

  // Not with the other button, and a small move goes back.
  expect((await pull(-60, { button: 'right' })).moved).toBe(0);
  await pull(-20, { pause: 200 });
  await settled(start.x);
  await expect(connect(page)).toBeVisible();

  // It follows the hand, and connects when let go near its place.
  const { moved } = await pull(-80, { pause: 200 });
  expect(Math.abs(moved + 80)).toBeLessThan(8);
  await expect(cutOff(page)).toBeVisible();
  await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, stored: 1 });

  // A quick flick is enough to take it out again. On a busy computer the test's own can come out
  // slow; the phone then goes back into line, and it is flicked again.
  await expect(async () => {
    await page.waitForTimeout(700);
    const { x, y } = await shown(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 45, y, { steps: 2 });
    await page.mouse.up();
    await expect(connect(page)).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  await settled(start.x);
});

test('if the 3D code cannot load, the drawing stays and still works', async ({ page }) => {
  await page.route(/assets\/3d\/devices/, (route) => route.abort());
  await open(page, '/');
  await expect(stage(page)).toHaveAttribute('data-renderer', 'html', { timeout: 20_000 });
  await connect(page).click();
  await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, stored: 1 });
});

test('the devices follow the theme and pass axe in both', async ({ page }) => {
  await open(page, '/?stage=poster');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((to) => localStorage.setItem('syncspace:theme', to), theme);
    await page.emulateMedia({ colorScheme: theme });
    await open(page, '/?stage=poster');
    const pictures = await stage(page).locator('img').evaluateAll((all) => all.map((img) => img.getAttribute('src')));
    expect(pictures.filter((src) => !src.endsWith(`-${theme}.webp`))).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).include('.ss-app').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  }
});

test('switching the theme quickly, or while the 3D scene loads, ends in the last one', async ({ page }) => {
  test.setTimeout(SLOW);
  // Dark pictures come late, so they would be last if the scene did not check.
  await page.route(/landing\/.*-dark\.webp/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await open(page, '/');
  await drawn3d(page);
  const canvas = page.locator('.ss-device-canvas canvas');
  // The laptop's page: light paper, or dark.
  const brightness = async () => {
    const shot = await canvas.screenshot();
    return page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(bitmap.width * 0.45, bitmap.height * 0.45, 1, 1).data[1];
    }, shot.toString('base64'));
  };
  await expect(page.locator('.ss-device-drawing')).toBeHidden();
  expect(await brightness()).toBeGreaterThan(200);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForTimeout(2500);
  expect(await brightness()).toBeGreaterThan(200);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(brightness, { timeout: 15_000 }).toBeLessThan(80);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the phone is simply in its place, and nothing travels', async ({ page }) => {
    await open(page, '/?stage=poster');
    const start = await shown(page);
    await connect(page).click();
    await page.waitForTimeout(100);
    expect((await shown(page)).x).toBeLessThan(start.x - 60);
    await expect(page.locator('.ss-device-strip')).toHaveCSS('opacity', '0');
    await expect.poll(() => shown(page)).toMatchObject({ onLaptop: 1, stored: 1 });
  });
});
