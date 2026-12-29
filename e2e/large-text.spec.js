// People who set a larger text size in their browser. The size is given when the browser starts, so
// this has a file of its own.
import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--blink-settings=defaultFontSize=32'] }, viewport: { width: 360, height: 780 } });

for (const address of ['/', '/signin', '/register', '/invite/none', '/no/such/page']) {
  test(`with text twice its size, ${address} fits a phone`, async ({ page }) => {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    if (address === '/') await expect(page.getByRole('button', { name: 'Take your laptop offline' })).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}
