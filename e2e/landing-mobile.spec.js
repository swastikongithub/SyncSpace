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
