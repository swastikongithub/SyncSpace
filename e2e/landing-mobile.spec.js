import { expect, test } from '@playwright/test';

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('the landing page fits a phone, with the stage pinned above the story', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // One button at a time: the header's appears once the opening's has scrolled away.
  const headerButton = page.getByRole('banner').getByRole('link', { name: 'Create an account' });
  await expect(page.getByRole('main').getByRole('link', { name: 'Create an account' }).first()).toBeInViewport();
  await expect(headerButton).toBeHidden();
  expect(await overflow(page)).toBe(0);

  await page.evaluate(() => document.querySelector('#offline').scrollIntoView({ block: 'start' }));
  const band = page.locator('.ss-story-stage');
  await expect(band).toBeInViewport();
  const box = await band.boundingBox();
  const header = await page.getByRole('banner').boundingBox();
  expect(Math.abs(box.y - (header.y + header.height))).toBeLessThan(2);
  await expect(page.getByRole('heading', { name: 'Lose the connection. Keep the sentence.' })).toBeInViewport();
  await expect(headerButton).toBeVisible();

  // The demo has the screen to itself, so the keyboard can open.
  await page.evaluate(() => document.querySelector('#try').scrollIntoView({ block: 'start' }));
  await expect(page.locator('#demo-laptop')).toBeInViewport();
  const [table, bar] = [await band.boundingBox(), await page.getByRole('banner').boundingBox()];
  expect(table.y + table.height, 'the table has gone behind the header').toBeLessThanOrEqual(bar.y + bar.height + 1);

  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await page.goto('/');
    expect(await overflow(page), `horizontal overflow at ${width}px`).toBe(0);
  }
});

test('on a phone the devices fit, the phone slides under a finger, and the page still scrolls', async ({ page }) => {
  await page.goto('/?stage=poster');
  const stage = page.locator('.ss-device-stage');
  await stage.evaluate((element) => window.scrollTo(0, window.scrollY + element.getBoundingClientRect().top - 80));
  const centre = (name) =>
    stage.locator(`[data-face=${name}]`).evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
  await expect(stage.getByText('Ana’s laptop')).toBeInViewport({ ratio: 0.99 });
  await expect(stage.getByText('Ana’s phone')).toBeInViewport({ ratio: 0.99 });

  const touch = await page.context().newCDPSession(page);
  const swipe = async (from, [dx, dy]) => {
    const at = (share) => [{ x: from.x + dx * share, y: from.y + dy * share }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (let step = 1; step <= 10; step += 1) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(step / 10) });
      await page.waitForTimeout(16);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe(await centre('phone'), [-70, 0]);
  await expect(page.getByRole('button', { name: 'Take the phone offline' })).toBeVisible();

  const before = await page.evaluate(() => window.scrollY);
  await swipe(await centre('phone'), [0, -120]);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 60);
  await expect(page.getByRole('button', { name: 'Take the phone offline' })).toBeVisible();
});
